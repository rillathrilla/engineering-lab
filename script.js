import { calculateRoadLoad } from "./physics.js";
import { calculateJourney } from "./journey.js";

const byId = id => document.getElementById(id);
const speedSlider = byId('speed');
const form = byId('parameters');
const chart = byId('chart');

let sweep = [];
let best;
let fastest;

function recalculate() {
    const invalid = form.querySelector('input:invalid');
    byId('warning').textContent = invalid
        ? `Check ${invalid.labels[0].textContent}: enter ${invalid.min} to ${invalid.max}. Using the last valid settings.`
        : '';
    if (invalid) return;

    const params = {};
    for (const input of form.querySelectorAll('input')) {
        params[input.name] = input.valueAsNumber;
    }

    // One sample for every selectable speed; compare before rounding.
    sweep = Array.from({ length: Number(speedSlider.max) }, (_, index) => {
        const load = calculateRoadLoad(index + 1, params);
        return { ...load, trip: calculateJourney(load, params) };
    });
    fastest = sweep.reduce((a, b) => a.trip.totalHours <= b.trip.totalHours ? a : b);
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
    byId('driving').textContent = duration(trip.drivingHours);
    byId('charging').textContent = duration(trip.chargingHours);
    byId('elapsed').textContent = duration(trip.totalHours);
    byId('required').textContent = `${trip.requiredKwh.toFixed(1)} kWh`;
    byId('added').textContent = `${trip.chargeKwh.toFixed(1)} kWh`;
    const gap = trip.totalHours - fastest.trip.totalHours;
    byId('fastest').textContent = `Fastest modelled trip: ${duration(fastest.trip.totalHours)} at ${fastest.speedKmh} km/h. `
        + (gap === 0 ? 'Selected speed is optimal.' : `Time saved: ${duration(gap)}.`);
}

function updateSpeed() {
    const load = sweep[speedSlider.valueAsNumber - 1];
    showJourney(load);
    byId('speedValue').textContent = load.speedKmh;
    byId('metresPerSecond').textContent = `${load.speedMps.toFixed(2)} m/s`;
    byId('energy').textContent = load.battery.toFixed(1);
    byId('drag').textContent = `${load.dragN.toFixed(1)} N`;
    byId('rolling').textContent = `${load.rollingN.toFixed(1)} N`;
    byId('total').textContent = `${load.totalN.toFixed(1)} N`;
    byId('power').textContent = `${load.powerKw.toFixed(2)} kW`;
    byId('breakdown').textContent = `Energy breakdown at ${load.speedKmh} km/h`;
    for (const id of ['wheels', 'airEnergy', 'rollEnergy', 'loss', 'auxiliary']) {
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
form.addEventListener('reset', () => setTimeout(recalculate, 0));
window.addEventListener('resize', updateSpeed);
recalculate();
