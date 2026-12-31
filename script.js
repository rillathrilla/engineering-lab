import { setupExplore, explain, drawWind } from "./explore.js?v=0.8.2";
import { calculateRoadLoad, windComparison } from "./physics.js?v=0.7.4";
import { calculateJourney, chargingClock } from "./journey.js?v=0.8.3";
import { setupChargingLab } from "./charging-lab.js?v=0.8.3";
import { drawChart, speedAtPosition } from "./chart.js?v=0.7.1";
import { createComparison } from "./comparison.js?v=0.8.3";
import { calculateCost, extraCostPerHour, money, unitsPerEuro } from "./economics.js?v=0.7.1";

const byId = id => document.getElementById(id);
const speedSlider = byId('speed');
const form = byId('parameters');
const chart = byId('chart');

let sweep = [];
let best;
let fastest;
let limit;
let settings;
const chargingLab = setupChargingLab();
const explore = setupExplore(form);
const comparison = createComparison(form, speedSlider, duration);
const packs = {
    panasonic: { name: 'Panasonic E3LD', capacity: 76, peak: 250 },
    lg: { name: 'LG E5D/E5CD', capacity: 72, peak: 210 }
};

function recalculate(event) {
    const fields = form.elements;
    if (event?.target === fields.currency) {
        const ratio = unitsPerEuro[fields.currency.value] / unitsPerEuro[fields.currency.dataset.previous];
        for (const price of [fields.homePrice, fields.publicPrice]) {
            if (Number.isFinite(price.valueAsNumber)) price.value = Number((price.valueAsNumber * ratio).toPrecision(12));
        }
    }
    fields.currency.dataset.previous = fields.currency.value;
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
    const invalid = [...fields].find(el => el.matches("input:invalid"));
    explore.countChanges();
    byId('warning').textContent = invalid
        ? `Check ${invalid.labels[0].textContent}: enter ${invalid.min} to ${invalid.max}. Using the last valid settings.`
        : '';
    if (invalid) return;

    const params = {
        startSource: fields.startSource.value,
        currency: fields.currency.value,
        scenario: fields.scenario.value,
        heatPump: fields.heatPump.checked,
        speedHeating: fields.speedHeating.checked,
        preconditioned: fields.preconditioned.checked
    };
    for (const input of fields) {
        if (input.type !== "number") continue;
        params[input.name] = input.valueAsNumber;
    }

    const wind = params.wind === 0 ? 'Still air'
        : `${Math.abs(params.wind)} km/h ${params.wind > 0 ? 'headwind' : 'tailwind'}`;
    byId('conditions').textContent = `${params.outside}°C · ${wind}`
        + (params.speedHeating && params.cabin > params.outside ? ' · Experimental heating' : '');
    const descriptions = {
        optimistic: `${params.discount}% below expected. Explore favourable conditions.`,
        expected: 'Uses the physical model without a planning adjustment.',
        conservative: `${params.margin}% above expected. Allow extra energy for adverse conditions.`
    };
    byId('scenarioHint').textContent = descriptions[params.scenario] + ' Applies to the journey and chart. Not a guaranteed range.';
    byId('energyLabel').textContent = 'Trip average · ' + fields.scenario.value;
    byId('profile').textContent = '2021 Model 3 LR AWD · ' + (packs[byId('pack').value]?.name ?? 'Custom battery');

    // Compare valid values, not the event target: undo and invalid edits can change multiple fields.
    const displayOnly = ['speedCap', 'currency', 'homePrice', 'publicPrice', 'homeEfficiency', 'startSource'];
    const reuse = settings && Object.keys(params).every(key =>
        displayOnly.includes(key) || params[key] === settings[key]);
    settings = params;
    chargingLab.update(params);
    limit = params.speedCap;
    if (!reuse) rebuildSweep(params);
    explore.challenge(sweep, settings, !reuse);
    fastest = sweep.slice(0, limit).filter(point => point.trip)
        .reduce((a, b) => !a || b.trip.totalHours < a.trip.totalHours ? b : a, null);
    updateSpeed();
}

function rebuildSweep(params) {
    const clock = chargingClock(params);
    // One sample for every selectable speed; compare before rounding.
    sweep = Array.from({ length: Number(speedSlider.max) }, (_, index) => {
        const load = calculateRoadLoad(index + 1, params);
        return { ...load, trip: calculateJourney(load, params, clock) };
    });
    best = sweep.reduce((a, b) => a.battery <= b.battery ? a : b);
    byId('optimum').textContent = sweep.every(point => point.battery === best.battery)
        ? `All speeds: ${best.battery.toFixed(1)} Wh/km`
        : `Minimum: ${best.battery.toFixed(1)} Wh/km at ${best.speedKmh} km/h`;
}

function duration(hours) {
    const minutes = Math.round(hours * 60);
    if (hours > 0 && minutes === 0) return '<1 min';
    if (minutes < 60) return minutes + ' min';
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function showCosts(load) {
    const cost = calculateCost(load.trip, settings);
    const recommended = calculateCost(fastest?.trip, settings);
    const format = value => value == null ? '—' : money(value, settings.currency);
    byId('totalCost').textContent = byId('chosenCost').textContent = format(cost?.total);
    byId('fastCost').textContent = format(recommended?.total);
    byId('publicCost').textContent = format(cost?.spending);
    byId('startCost').textContent = format(cost?.startCost);
    const publicStart = settings.startSource === 'public';
    byId('sourceHint').textContent = publicStart
        ? 'The public price applies to all trip energy. Charging before departure adds no journey time.'
        : cost && !cost.publicKwh
            ? 'No charging stops needed. Only the home price affects this trip.'
            : 'Starting energy uses the home price. Any charging stops use the public price.';
    byId('per100').textContent = format(cost?.per100);
    byId('purchases').textContent = cost
        ? `Before departure: ${cost.startKwh.toFixed(2)} kWh billed for starting energy used (${publicStart ? settings.chargeEfficiency : settings.homeEfficiency}% efficient). En route: ${cost.publicKwh.toFixed(2)} kWh purchased (${settings.chargeEfficiency}% efficient).`
        : 'No cost estimate for an unreachable trip.';

    const summary = (trip, price) => ({
        distanceKm: settings.distanceKm, minutes: trip?.totalHours * 60, cost: price?.total
    });
    const selected = summary(load.trip, cost);
    const hourly = load.speedKmh <= limit
        ? extraCostPerHour(summary(fastest?.trip, recommended), selected) : null;
    const timePrice = byId('timePrice');
    timePrice.hidden = hourly == null;
    if (hourly == null) {
        timePrice.textContent = '';
    } else {
        const difference = recommended.total - cost.total;
        const change = Math.abs(difference * unitsPerEuro[settings.currency]) < 0.005
            ? 'The two trips cost about the same.'
            : `The faster trip costs ${format(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'} in total.`;
        timePrice.textContent = change + ' ' + describeSaving(hourly);
    }
    return selected;
}

function describeSaving(hourly) {
    if (Math.abs(hourly * unitsPerEuro[settings.currency]) < 0.005) return 'The time saving costs virtually nothing.';
    const amount = money(Math.abs(hourly), settings.currency);
    return hourly > 0 ? `That’s equivalent to paying ${amount} extra for every hour you save.`
        : `That’s equivalent to spending ${amount} less for every hour you save.`;
}

function showRecommendation(speed, trip) {
    byId('capTitle').textContent = `Fastest ≤ ${limit} km/h`;
    function fillColumn(prefix, kmh, result) {
        byId(prefix + 'Speed').textContent = kmh ? kmh + ' km/h' : '—';
        byId(prefix + 'Time').textContent = result ? duration(result.totalHours) : '—';
        byId(prefix + 'Stops').textContent = result?.stops.length ?? '—';
        byId(prefix + 'Energy').textContent = result ? result.requiredKwh.toFixed(1) + ' kWh' : '—';
    }
    fillColumn('chosen', speed, trip);
    fillColumn('fast', fastest?.speedKmh, fastest?.trip);
    const message = byId('fastest');
    if (!fastest) {
        message.textContent = 'No speed within this limit can reach the next charger or destination with the requested reserve.';
    } else if (!trip) {
        message.textContent = `Your selected trip is out of reach. Try ${fastest.speedKmh} km/h instead.`;
    } else if (speed > limit) {
        message.textContent = `Your selection exceeds the limit. The fastest trip within it is at ${fastest.speedKmh} km/h.`;
    } else if (trip.totalHours === fastest.trip.totalHours) {
        message.textContent = 'Your selected speed already gives the shortest trip within this limit.';
    } else {
        const change = fastest.trip.requiredKwh - trip.requiredKwh;
        const energy = Math.abs(change) < 0.05 ? 'about the same energy'
            : `${Math.abs(change).toFixed(1)} kWh ${change > 0 ? 'more' : 'less'}`;
        message.textContent = `At ${fastest.speedKmh} km/h, save ${duration(trip.totalHours - fastest.trip.totalHours)} and use ${energy}.`;
    }
}

function showJourney({ speedKmh, trip }) {
    byId('journeyHeading').textContent = `Journey at ${speedKmh} km/h`;
    showRecommendation(speedKmh, trip);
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
    explain(load, settings, comparison.baseline?.load);
    showJourney(load);
    const selected = showCosts(load);
    comparison.showImpact(load, settings, sweep, packs[byId('pack').value]?.name ?? 'Custom', selected.cost);
    const pinned = comparison.isPinned ? comparison.baseline : null;
    const hourly = extraCostPerHour(selected, pinned);
    const note = byId('costComparison');
    if (!pinned) {
        note.textContent = 'Pin a baseline, then change speed to compare costs.';
    } else if (pinned.cost == null || selected.cost == null) {
        note.textContent = 'Both trips must be reachable to compare costs.';
    } else {
        const difference = selected.cost - pinned.cost;
        const change = Math.abs(difference * unitsPerEuro[settings.currency]) < 0.005
            ? 'Same cost' : money(Math.abs(difference), settings.currency) + (difference > 0 ? ' more' : ' less');
        const time = pinned.distanceKm !== settings.distanceKm ? 'Use the same distance to compare time savings.'
            : hourly == null ? 'No time saved.' : describeSaving(hourly);
        note.textContent = `${change} vs pinned trip (${money(pinned.cost, settings.currency)}). ${time}`;
    }
    showWind(load.speedKmh);
    for (const [name, factor] of Object.entries(load.factors)) {
        byId(name).textContent = (load.expected * factor).toFixed(1);
    }
    byId("environment").textContent = `Air density: ${load.density.toFixed(3)} kg/m³ · Rolling coefficient: ${load.crr.toFixed(5)} · Battery warming: ${settings.packHeatKwh} kWh at departure.`;
    const { climateKw, startupKwh, maintenanceKwh, totalKwh, heatLoss, cop, savedKwh, heating, heatPump } = load.cabin;
    byId('cabinStart').textContent = startupKwh.toFixed(2) + ' kWh';
    byId('cabinDrive').textContent = maintenanceKwh.toFixed(2) + ' kWh';
    byId('cabinTotal').textContent = totalKwh.toFixed(2) + ' kWh';
    byId('thermalInfo').textContent = `${heatLoss.toFixed(1)} W/K · ${climateKw.toFixed(2)} kW while driving · ${(load.climate + load.startup).toFixed(1)} Wh/km including start. `
        + (settings.cabin === settings.outside ? 'No temperature difference.'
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
    for (const id of ['wheels', 'airEnergy', 'rollEnergy', 'loss', 'auxiliary', 'climate', 'startup', 'packHeat', 'adjustment']) {
        byId(id).textContent = `${load[id].toFixed(1)} Wh/km`;
    }
    renderChart();
}

function renderChart() {
    drawChart(chart, byId('overlay'), {
        selected: sweep[speedSlider.valueAsNumber - 1], sweep, best,
        baseline: comparison.baseline, pinned: comparison.isPinned
    });
}

function showWind(speed) {
    const { legKm, head, still, tail, extraKwh } = windComparison(speed, settings, Number(byId('demoWind').value));
    byId('windSetup').textContent = `Two ${legKm} km legs at ${speed} km/h, compared with still air.`;
    drawWind(speed, Number(byId("demoWind").value), head, still, tail);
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

chart.addEventListener('click', event => {
    comparison.beginEdit(speedSlider);
    speedSlider.value = speedAtPosition(chart, event.clientX, sweep.length);
    comparison.endEdit();
    updateSpeed();
});
speedSlider.addEventListener('input', () => {
    comparison.beginEdit(speedSlider);
    updateSpeed();
});
document.addEventListener('input', event => {
    if (event.target.form !== form) return;
    comparison.beginEdit(event.target);
    recalculate(event);
});
document.addEventListener('change', event => {
    if (event.target === speedSlider || event.target.form === form) comparison.endEdit();
});
byId('pin').addEventListener('click', () => {
    comparison.togglePin();
    updateSpeed();
});
byId('undo').addEventListener('click', () => {
    comparison.undo();
    recalculate();
});
byId('demoWind').addEventListener('change', () => showWind(speedSlider.valueAsNumber));
form.addEventListener('reset', () => {
    explore.reset();
    chargingLab.reset();
    comparison.reset();
    speedSlider.value = speedSlider.defaultValue;
    byId('demoWind').value = '20';
    setTimeout(recalculate, 0);
});
window.addEventListener('resize', renderChart);
recalculate();
