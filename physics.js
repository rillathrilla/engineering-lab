// Approximate W/K at 15, 30, 45 and 60 mph from Laboe, TMSS 2025, fig. 2.
// Ground speed, not relative airspeed: the test also includes ventilation.
const heatLossProfile = [47, 72, 78, 115];

function profileLoss(speedKmh) {
    const position = Math.max(0, Math.min(3, speedKmh / (15 * 1.609344) - 1));
    const i = Math.min(2, Math.floor(position));
    return heatLossProfile[i] + (position - i) * (heatLossProfile[i + 1] - heatLossProfile[i]);
}

// Illustrative steady-state cabin model, not a measured Tesla heat pump map.
export function cabinLoad(p) {
    const delta = p.cabin - p.outside;
    const heating = delta > 0;
    const pumpCop = Math.max(1, Math.min(4, p.copAtZero + 0.06 * p.outside));
    const cop = heating ? (p.heatPump ? pumpCop : 1) : p.coolingCop;
    // Scale the experimental curve relative to the original 100 W/K assumption.
    const heatLoss = heating && p.speedHeating ? profileLoss(p.speedKmh) * p.heatLoss / 100 : p.heatLoss;
    const thermalKw = Math.abs(delta) * heatLoss / 1000;
    const climateKw = thermalKw / cop;
    const startupKwh = p.preconditioned ? 0 : Math.abs(delta) * p.thermalMass / 1000 / cop;
    const maintenanceKwh = climateKw * p.driveHours;
    const totalKwh = maintenanceKwh + startupKwh;
    const thermalKwh = totalKwh * cop;
    const savedKwh = heating ? thermalKwh * (1 - 1 / pumpCop) : 0;
    return { climateKw, startupKwh, maintenanceKwh, totalKwh, heatLoss, cop, savedKwh, heating, heatPump: p.heatPump };
}

// Positive wind opposes travel. A faster tailwind assists, but we don't model regeneration.
export function calculateRoadLoad(speedKmh, params) {
    const { cd, area, mass, payload, gravity, efficiency, aux, wind, distanceKm,
        outside, tyreSensitivity = 0.6, packHeatKwh = 0 } = params;
    // Both editable reference values describe 15°C. Pressure is held constant.
    const density = params.density * 288.15 / (273.15 + outside);
    // Approximate road sensitivity; extrapolation below 10°C stops at freezing.
    const tyreTemperature = Math.max(0, Math.min(40, outside));
    const crr = params.crr * (1 + (15 - tyreTemperature) * tyreSensitivity / 100);
    const speedMps = speedKmh / 3.6;
    const relativeMps = (speedKmh + wind) / 3.6;
    const dragN = 0.5 * density * cd * area * relativeMps * Math.abs(relativeMps);
    const rollingN = crr * (mass + payload) * gravity;
    const totalN = Math.max(0, dragN + rollingN);
    const powerKw = totalN * speedMps / 1000;

    // Limit wind credit to the rolling work it can offset.
    const rollEnergy = rollingN / 3.6;
    const wheels = totalN / 3.6;
    const airEnergy = wheels - rollEnergy;
    const loss = wheels / (efficiency / 100) - wheels;
    const auxiliary = aux * 1000 / speedKmh;
    const cabin = cabinLoad({ ...params, speedKmh, driveHours: distanceKm / speedKmh });
    const climate = cabin.climateKw * 1000 / speedKmh;
    const startup = cabin.startupKwh * 1000 / distanceKm;

    const packHeat = packHeatKwh * 1000 / distanceKm;
    const steady = wheels + loss + auxiliary + climate;
    const expected = steady + startup + packHeat;
    const factors = { optimistic: 1 - params.discount / 100, expected: 1, conservative: 1 + params.margin / 100 };
    const factor = factors[params.scenario];
    const battery = expected * factor;
    return { speedKmh, speedMps, dragN, rollingN, totalN, powerKw, cabin, density, crr, packHeat,
        airEnergy, rollEnergy, wheels, loss, auxiliary, climate, startup,
        expected, factors, battery, adjustment: battery - expected,
        steadyWhKm: steady * factor, initialKwh: (cabin.startupKwh + packHeatKwh) * factor };
}

// Compare equal distances at the same ground speed, independent of trip wind.
export function windComparison(speed, params, windKmh) {
    const legKm = params.distanceKm / 2;
    function leg(wind) {
        const { dragN, wheels } = calculateRoadLoad(speed, { ...params, wind });
        return { dragN, kwh: wheels * legKm / 1000 };
    }
    const head = leg(windKmh);
    const still = leg(0);
    const tail = leg(-windKmh);
    return { legKm, head, still, tail, extraKwh: head.kwh + tail.kwh - 2 * still.kwh };
}
