// Sampled EVKX Gen 1 LR 82 kWh reference: [state of charge %, DC output kW].
// A proxy, not a measured curve for every pack. See the sources in index.html.
const curve = [
    [0, 100], [5, 108], [6, 230], [10, 250], [15, 250], [20, 232],
    [30, 164], [40, 137], [50, 96], [60, 78], [70, 63], [80, 46],
    [90, 33], [95, 26], [98, 22], [99, 18], [100, 13]
];

function referencePower(pct) {
    if (pct === 100) return curve.at(-1)[1];
    const i = curve.findIndex(([end]) => end > pct);
    const [start, a] = curve[i - 1];
    const [end, b] = curve[i];
    return a + (b - a) * (pct - start) / (end - start);
}

// Station output before losses, shared by the graph and journey clock.
export function chargingPower(pct, { peakKw, conditioning, chargeKw }) {
    const carKw = Math.min(peakKw, referencePower(pct)) * conditioning / 100;
    return Math.min(chargeKw, carKw);
}

// Precompute elapsed hours at each 1% boundary once per settings change.
// Interpolate partial intervals so a small top-up never costs a whole 1%.
export function chargingClock(params) {
    const { capacityKwh, chargeEfficiency } = params;
    const hours = [0];
    for (let pct = 0; pct < 100; pct++) {
        const netKw = chargingPower(pct + 0.5, params) * chargeEfficiency / 100;
        hours.push(hours[pct] + capacityKwh / 100 / netKw);
    }
    return pct => {
        const i = Math.min(99, Math.max(0, Math.floor(pct)));
        return hours[i] + (pct - i) * (hours[i + 1] - hours[i]);
    };
}

export function compareStops(clock, overheadMinutes, start, end) {
    // Keep fractional percentages: rounding an odd-sized window changes the energy.
    const midpoint = (start + end) / 2;
    const long = 2 * (clock(end) - clock(start)) * 60;
    const short = 4 * (clock(midpoint) - clock(start)) * 60;
    return {
        midpoint,
        long, short, longTotal: long + 2 * overheadMinutes,
        shortTotal: short + 4 * overheadMinutes,
        breakEven: (long - short) / 2
    };
}

// Range ends at reserve, independent of the destination or charger locations.
export function rangeToReserve(load, { capacityKwh, startPct, reservePct }) {
    const availableKwh = capacityKwh * (startPct - reservePct) / 100 - load.initialKwh;
    if (availableKwh <= 0) return 0;
    return load.steadyWhKm > 0 ? availableKwh * 1000 / load.steadyWhKm : null;
}

export function calculateJourney(load, trip, clock = chargingClock(trip)) {
    const { distanceKm, capacityKwh, startPct, reservePct, spacingKm, targetPct, stopMin } = trip;
    const requiredKwh = load.battery * distanceKm / 1000;
    const initialPct = load.initialKwh * 100 / capacityKwh;
    const pctPerKm = load.steadyWhKm / (10 * capacityKwh);
    const stops = [];
    let soc = startPct;
    let chargeKwh = 0;
    let chargingHours = 0;

    // At each charging opportunity, skip it if the next leg is reachable.
    // Otherwise top up to the preferred target, or more for a long gap.
    for (let km = 0; km < distanceKm; km += spacingKm) {
        const remaining = distanceKm - km;
        const startup = km === 0 ? initialPct : 0;
        const legPct = Math.min(spacingKm, remaining) * pctPerKm + startup;
        const minimum = legPct + reservePct;
        if (minimum > 100 + 1e-9) return null;
        if (soc + 1e-9 < minimum) {
            const finish = remaining * pctPerKm + startup + reservePct;
            const departure = Math.min(100, finish, Math.max(targetPct, minimum));
            const energy = (departure - soc) * capacityKwh / 100;
            const hours = clock(departure) - clock(soc);
            stops.push({ km, arrival: soc, departure, energy, hours });
            chargeKwh += energy;
            chargingHours += hours;
            soc = departure;
        }
        soc = Math.max(0, soc - legPct);
    }

    const drivingHours = distanceKm / load.speedKmh;
    const overheadHours = stops.length * stopMin / 60;
    const totalHours = drivingHours + chargingHours + overheadHours;
    return { requiredKwh, chargeKwh, drivingHours, chargingHours, overheadHours,
        totalHours, stops, arrivalPct: soc };
}
