import { calculateRoadLoad, windComparison } from "./physics.js";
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
    settings = params;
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
    showImpact(load);
    showWind(load.speedKmh);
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
    const baseline = pinned ?? previous;
    const values = sweep.map(point => point.battery).concat(baseline?.curve ?? []);
    const min = Math.min(...values);
    const max = Math.max(1, ...values);
    // At 1 km/h the heater alone can dwarf the rest of the curve.
    const logarithmic = min > 0 && max > 5 * min;
    const low = logarithmic ? Math.log(min) : 0;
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
    byId("overlay").hidden = !baseline;
    const comparison = baseline?.curve.map((value, i) => x(i + 1) + "," + y(value)).join(" ");
    if (baseline) {
        const same = baseline.curve.every((value, i) => value === sweep[i].battery);
        byId("overlay").textContent = (pinned ? "Pinned" : "Previous") + " · " + baseline.name
            + (same ? " · Curves overlap" : " · Dashed orange curve") + " · Orange ring: reference speed";
    }
    const points = sweep.map(p => `${x(p.speedKmh)},${y(p.battery)}`).join(' ');
    chart.innerHTML = `<g font-size="12" fill="#526078">${axes}
        <text x="${width / 2}" y="257" text-anchor="middle">Speed (km/h)</text></g>
        <polyline points="${points}" fill="none" stroke="#204fc4" stroke-width="3"/>
        ${baseline ? `<polyline points="${comparison}" fill="none" stroke="#b6550c" stroke-dasharray="6 5" stroke-width="2"/>` : ""}
        <path d="M${x(selected.speedKmh)} 30 V218" stroke="#204fc4" stroke-dasharray="4 4"/>
        <circle cx="${x(best.speedKmh)}" cy="${y(best.battery)}" r="9" fill="#087454"/>
        <circle cx="${x(selected.speedKmh)}" cy="${y(selected.battery)}" r="5" stroke="white" stroke-width="2" fill="#204fc4"/>
        ${baseline ? `<circle cx="${x(baseline.speed)}" cy="${y(baseline.rate)}" r="11" fill="none" stroke="#b6550c" stroke-width="2"/>` : ""}`;
}

// Keep the last valid edit separate from a longer-lived pinned comparison.
let settings;
let current;
let previous;
let pinned;
let editing;
let editName;
const controls = [...form.querySelectorAll('input, select'), speedSlider];

function snapshot(load) {
    const pack = packs[byId('pack').value]?.name ?? 'Custom';
    return {
        name: `${pack} · ${load.speedKmh} km/h · ${settings.distanceKm} km · ${settings.scenario}`,
        speed: load.speedKmh,
        rate: load.battery,
        energy: load.battery * settings.distanceKm / 1000,
        minutes: load.trip ? load.trip.totalHours * 60 : null,
        stops: load.trip?.stops.length ?? null,
        curve: sweep.map(point => point.battery),
        values: controls.map(el => el.matches('[type=checkbox],[type=radio]') ? el.checked : el.value)
    };
}

function delta(id, value, base, digits, unit, withPercent = false) {
    const field = byId(id);
    field.className = '';
    if (base == null || value === null) {
        field.textContent = base === undefined ? '' : '—';
        return;
    }
    const diff = value - base;
    const change = Number(diff.toFixed(digits));
    if (!change) {
        field.textContent = diff ? `<${10 ** -digits} ${unit}` : 'Unchanged';
        return;
    }
    const sign = change > 0 ? '+' : '−';
    field.className = change > 0 ? 'increase' : 'decrease';
    const suffix = unit === 'stops' && Math.abs(change) === 1 ? 'stop' : unit;
    field.textContent = `${sign}${Math.abs(change)} ${suffix}`;
    if (withPercent && base > 0) {
        field.textContent += ` (${sign}${(100 * Math.abs(diff) / base).toFixed(1)}%)`;
    }
}

function showImpact(load) {
    current = snapshot(load);
    const ref = pinned ?? previous;
    byId('reference').textContent = pinned ? 'Pinned · ' + pinned.name
        : previous ? 'Last edit · ' + editName + ' · vs ' + previous.rate.toFixed(1) + ' Wh/km'
        : 'Live results · Edit a setting to compare';
    byId('undo').disabled = !previous;
    byId('pin').textContent = pinned ? 'Unpin' : 'Pin baseline';
    byId('rateNow').textContent = current.rate.toFixed(1) + ' Wh/km';
    byId('tripNow').textContent = current.energy.toFixed(2) + ' kWh';
    byId('timeNow').textContent = load.trip ? duration(load.trip.totalHours) : 'Out of reach';
    byId('stopsNow').textContent = load.trip ? current.stops + (current.stops === 1 ? ' stop' : ' stops') : '—';
    for (const [id, key, digits, unit] of [
        ['rateDelta', 'rate', 1, 'Wh/km'], ['tripDelta', 'energy', 2, 'kWh'],
        ['timeDelta', 'minutes', 0, 'min'], ['stopsDelta', 'stops', 0, 'stops']
    ]) {
        delta(id, current[key], ref?.[key], digits, unit, key === 'rate');
    }
}

function showWind(speed) {
    const { legKm, head, still, tail, extraKwh } = windComparison(speed, settings, Number(byId('demoWind').value));
    byId('windSetup').textContent = `Two ${legKm} km legs at ${speed} km/h, compared with still air.`;
    const bars = byId('windBars');
    bars.replaceChildren();
    for (const [name, leg] of [['Headwind →', head], ['Still air', still], ['Tailwind ←', tail]]) {
        const row = document.createElement('div');
        row.textContent = `${name} · ${leg.dragN.toFixed(1)} N · ${leg.kwh.toFixed(2)} kWh`;
        const bar = document.createElement('div');
        bar.style.width = (head.kwh ? 100 * leg.kwh / head.kwh : 0) + '%';
        row.append(bar);
        bars.append(row);
    }
    byId('windResult').textContent = `Round trip: ${(head.kwh + tail.kwh).toFixed(2)} vs ${(2 * still.kwh).toFixed(2)} kWh in still air · ${extraKwh.toFixed(3)} kWh extra`;
}

function beginEdit(control) {
    if (editing === control && ['number', 'range'].includes(control.type)) return;
    editing = control;
    previous = current;
    editName = control === speedSlider ? 'Speed' : control.name === 'scenario' ? 'Planning scenario'
        : control === byId('pack') ? 'Battery pack'
        : control.labels[0].firstChild.textContent.trim() || control.labels[0].textContent.trim();
}

chart.addEventListener('click', event => {
    const fraction = (event.clientX - chart.getBoundingClientRect().left - left)
        / (chart.clientWidth - left - right);
    beginEdit(speedSlider);
    speedSlider.value = Math.round(1 + fraction * (sweep.length - 1));
    editing = null;
    updateSpeed();
});
speedSlider.addEventListener('input', () => {
    beginEdit(speedSlider);
    updateSpeed();
});
form.addEventListener('input', event => {
    beginEdit(event.target);
    recalculate(event);
});
for (const el of [speedSlider, form]) {
    el.addEventListener('change', () => { editing = null; });
}
byId('pin').addEventListener('click', () => {
    pinned = pinned ? null : current;
    updateSpeed();
});
byId('undo').addEventListener('click', () => {
    controls.forEach((control, index) => {
        const value = previous.values[index];
        if (typeof value === 'boolean') control.checked = value;
        else control.value = value;
    });
    previous = editing = null;
    recalculate();
});
byId('demoWind').addEventListener('change', () => showWind(current.speed));
form.addEventListener('reset', () => {
    previous = pinned = editing = null;
    speedSlider.value = speedSlider.defaultValue;
    byId('demoWind').value = '20';
    setTimeout(recalculate, 0);
});
window.addEventListener('resize', () => drawChart(sweep[speedSlider.valueAsNumber - 1]));
recalculate();
