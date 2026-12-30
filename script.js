import { calculateRoadLoad } from "./physics.js";
import { calculateJourney, chargingClock } from "./journey.js";

const byId = id => document.getElementById(id);
const speedSlider = byId('speed');
const form = byId('parameters');
const chart = byId('chart');
const modeHints = {
    simple: 'Trip essentials. Your detailed settings still apply.',
    detailed: 'Explore wind, cabin comfort and individual charging stops.',
    realistic: 'Fine-tune physical inputs, charging limits and planning margins.'
};

function setMode(mode) {
    document.body.dataset.mode = mode;
    byId('modeHint').textContent = modeHints[mode];
    for (const button of document.querySelectorAll('[data-view]')) {
        button.setAttribute('aria-pressed', button.dataset.view === mode);
    }
}

for (const button of document.querySelectorAll('[data-view]')) {
    button.addEventListener('click', () => setMode(button.dataset.view));
}
setMode('detailed');

let sweep = [];
let best;
let fastest;
let limit;
const packs = {
    panasonic: { name: 'Panasonic E3LD', capacity: 76, peak: 250 },
    lg: { name: 'LG E5D/E5CD', capacity: 72, peak: 210 }
};

function recalculate(event) {
    const fields = form.elements;
    for (const [selectId, field] of [['weather', 'outside'], ['windPreset', 'wind']]) {
        const select = byId(selectId);
        if (event?.target === select) fields[field].value = select.value;
        if (event?.target === fields[field]) {
            const value = String(fields[field].valueAsNumber);
            select.value = Array.from(select.options).some(o => o.value === value) ? value : 'custom';
        }
    }
    if (event?.target === byId('pack')) {
        const pack = packs[byId('pack').value];
        if (pack) {
            fields.capacityKwh.value = pack.capacity;
            fields.peakKw.value = pack.peak;
        }
    } else if (['capacityKwh', 'peakKw'].includes(event?.target.name)) {
        byId('pack').value = 'custom';
    }
    const invalid = form.querySelector('input:invalid');
    byId('warning').textContent = invalid
        ? `Check ${invalid.labels[0].textContent}: enter ${invalid.min} to ${invalid.max}. Using the last valid settings.`
        : '';
    if (invalid) return;

    const params = {
        scenario: fields.scenario.value,
        heatPump: fields.heatPump.checked,
        preconditioned: fields.preconditioned.checked
    };
    for (const input of form.querySelectorAll('input[type=number]')) {
        params[input.name] = input.valueAsNumber;
    }

    const wind = params.wind === 0 ? 'Still air'
        : `${Math.abs(params.wind)} km/h ${params.wind > 0 ? 'headwind' : 'tailwind'}`;
    byId('conditions').textContent = `${params.outside}°C · ${wind}`;
    const descriptions = {
        optimistic: `${params.discount}% below expected. Explore favourable conditions.`,
        expected: 'Uses the physical model without a planning adjustment.',
        conservative: `${params.margin}% above expected. Allow extra energy for adverse conditions.`
    };
    byId('scenarioHint').textContent = descriptions[params.scenario] + ' Applies to the journey and chart. Not a guaranteed range.';
    byId('energyLabel').textContent = 'Trip average · ' + fields.scenario.value;
    byId('profile').textContent = '2021 Model 3 LR AWD · ' + (packs[byId('pack').value]?.name ?? 'Custom battery');
    const clock = chargingClock(params);
    limit = params.speedCap;
    // One sample for every selectable speed; compare before rounding.
    sweep = Array.from({ length: Number(speedSlider.max) }, (_, index) => {
        const load = calculateRoadLoad(index + 1, params);
        return { ...load, trip: calculateJourney(load, params, clock) };
    });
    fastest = sweep.slice(0, limit).filter(point => point.trip)
        .reduce((a, b) => !a || b.trip.totalHours < a.trip.totalHours ? b : a, null);
    best = sweep.reduce((a, b) => a.battery <= b.battery ? a : b);
    byId('optimum').textContent = sweep.every(point => point.battery === best.battery)
        ? `All speeds: ${best.battery.toFixed(1)} Wh/km`
        : `Minimum: ${best.battery.toFixed(1)} Wh/km at ${best.speedKmh} km/h`;
    updateSpeed();
}

function duration(hours) {
    const minutes = Math.round(hours * 60);
    if (hours > 0 && minutes === 0) return '<1 min';
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function showJourney({ speedKmh, trip }) {
    byId('journeyHeading').textContent = `Journey at ${speedKmh} km/h`;
    const comparison = fastest
        ? `Fastest up to ${limit} km/h: ${duration(fastest.trip.totalHours)} at ${fastest.speedKmh} km/h.`
        : 'No speed within the cap can bridge the charger gaps with this reserve.';
    byId('fastest').textContent = comparison;
    byId('itinerary').hidden = !trip?.stops.length;
    byId('stops').replaceChildren();
    if (!trip) {
        for (const id of ['driving', 'charging', 'overhead', 'elapsed']) byId(id).textContent = '—';
        byId('tripInfo').textContent = 'Out of reach at this speed. Reduce charger spacing or adjust the reserve.';
        return;
    }
    byId('driving').textContent = duration(trip.drivingHours);
    byId('charging').textContent = duration(trip.chargingHours);
    byId('overhead').textContent = duration(trip.overheadHours);
    byId('elapsed').textContent = duration(trip.totalHours);
    if (speedKmh > limit) {
        byId('fastest').textContent += ' Selected speed exceeds the comparison cap.';
    } else if (fastest) {
        const gap = trip.totalHours - fastest.trip.totalHours;
        byId('fastest').textContent += gap === 0 ? ' Selected speed is fastest.' : ` Potential saving: ${duration(gap)}.`;
    }
    byId('tripInfo').textContent = `Trip: ${trip.requiredKwh.toFixed(1)} kWh · Added to battery: ${trip.chargeKwh.toFixed(1)} kWh · Arrival: ${trip.arrivalPct.toFixed(1)}%`
        + (trip.stops.length ? ` · Stops: ${trip.stops.length}` : ' · No charging needed');
    byId('stopCount').textContent = `Charging stops (${trip.stops.length}) · View itinerary`;
    for (const stop of trip.stops) {
        const row = document.createElement('li');
        row.textContent = `Km ${stop.km} · ${stop.arrival.toFixed(1)}% → ${stop.departure.toFixed(1)}% · +${stop.energy.toFixed(1)} kWh · ${duration(stop.hours)} charging`;
        byId('stops').append(row);
    }
}

function updateSpeed() {
    const load = sweep[speedSlider.valueAsNumber - 1];
    if (!load) return;
    showJourney(load);
    for (const [name, factor] of Object.entries(load.factors)) {
        byId(name).textContent = (load.expected * factor).toFixed(1);
    }
    const { climateKw, startupKwh, cop, savedKwh, heating, heatPump } = load.cabin;
    byId('thermal').textContent = `Cabin: ${climateKw.toFixed(2)} kW while driving · ${startupKwh.toFixed(2)} kWh at start. `
        + (climateKw === 0 ? 'No temperature difference.'
            : !heating ? `Cooling COP ${cop.toFixed(2)}. Heating choice does not affect cooling.`
            : `Heating COP ${cop.toFixed(2)} · ${savedKwh.toFixed(2)} kWh ${heatPump ? "saved vs resistive heating" : "extra vs a heat pump"} on this trip (before margins).`);
    byId('speedValue').textContent = load.speedKmh;
    byId('metresPerSecond').textContent = `${load.speedMps.toFixed(2)} m/s`;
    byId('energy').textContent = load.battery.toFixed(1);
    byId('drag').textContent = `${load.dragN.toFixed(1)} N`;
    byId('rolling').textContent = `${load.rollingN.toFixed(1)} N`;
    byId('total').textContent = `${load.totalN.toFixed(1)} N`;
    byId('power').textContent = `${load.powerKw.toFixed(2)} kW`;
    byId('breakdown').textContent = `Energy breakdown at ${load.speedKmh} km/h`;
    for (const id of ['wheels', 'airEnergy', 'rollEnergy', 'loss', 'auxiliary', 'climate', 'startup', 'adjustment']) {
        byId(id).textContent = `${load[id].toFixed(1)} Wh/km`;
    }
    drawChart(load);
}

const left = 64;
const right = 18;

function drawChart(selected) {
    const width = chart.clientWidth;
    const x = speed => left + (speed - 1) / (sweep.length - 1) * (width - left - right);
    const max = Math.max(1, ...sweep.map(point => point.battery));
    // At 1 km/h the heater alone can dwarf the rest of the curve.
    const logarithmic = best.battery > 0 && max > 5 * best.battery;
    const low = logarithmic ? Math.log(best.battery) : 0;
    const high = logarithmic ? Math.log(max) : max;
    const scale = value => logarithmic ? Math.log(value) : value;
    const y = value => 218 - 180 * (scale(value) - low) / (high - low);

    let axes = `<text x="0" y="15">Wh/km${logarithmic ? ' (log)' : ''}</text>`;
    for (let i = 0; i <= 4; i++) {
        const tick = low + (high - low) * i / 4;
        const value = logarithmic ? Math.exp(tick) : tick;
        const row = 218 - 45 * i;
        axes += `<path d="M${left} ${row} H${width - right}" stroke="#dce3ee"/>
            <text x="${left - 8}" y="${row + 4}" text-anchor="end">${Number(value.toPrecision(3))}</text>`;
    }
    for (const speed of [1, 50, 100, 150, 200]) {
        axes += `<text x="${x(speed)}" y="238" text-anchor="middle">${speed}</text>`;
    }
    const points = sweep.map(p => `${x(p.speedKmh)},${y(p.battery)}`).join(' ');
    chart.innerHTML = `<g font-size="12" fill="#526078">${axes}
        <text x="${width / 2}" y="257" text-anchor="middle">Speed (km/h)</text></g>
        <polyline points="${points}" fill="none" stroke="#204fc4" stroke-width="3"/>
        <path d="M${x(selected.speedKmh)} 30 V218" stroke="#204fc4" stroke-dasharray="4 4"/>
        <circle cx="${x(best.speedKmh)}" cy="${y(best.battery)}" r="9" fill="#087454"/>
        <circle cx="${x(selected.speedKmh)}" cy="${y(selected.battery)}" r="5" stroke="white" stroke-width="2" fill="#204fc4"/>`;
}

chart.addEventListener('click', event => {
    const fraction = (event.clientX - chart.getBoundingClientRect().left - left)
        / (chart.clientWidth - left - right);
    speedSlider.value = Math.round(1 + fraction * (sweep.length - 1));
    updateSpeed();
});
speedSlider.addEventListener('input', updateSpeed);
form.addEventListener('input', recalculate);
form.addEventListener('reset', () => {
    speedSlider.value = speedSlider.defaultValue;
    setTimeout(recalculate, 0);
});
window.addEventListener('resize', updateSpeed);
recalculate();
