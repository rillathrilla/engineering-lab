// Run with: node --experimental-default-type=module --test simulation.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRoadLoad, windComparison } from './physics.js';
import { calculateJourney, chargingClock } from './journey.js';

const settings = {
    mass: 1919, payload: 0, area: 2.22, cd: 0.23, density: 1.225, wind: 0,
    gravity: 9.81, crr: 0.01, efficiency: 90, aux: 0.5,
    cabin: 21, outside: 2, heatPump: true, preconditioned: false,
    copAtZero: 2.4, coolingCop: 3, heatLoss: 100, thermalMass: 60,
    scenario: 'expected', discount: 10, margin: 15,
    capacityKwh: 72, distanceKm: 800, startPct: 100, reservePct: 10,
    spacingKm: 50, targetPct: 80, stopMin: 5, chargeKw: 250,
    peakKw: 210, chargeEfficiency: 95, conditioning: 100
};

function close(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
}

test('winter heating, cooling and mains preconditioning', () => {
    const load = changes => calculateRoadLoad(100, { ...settings, ...changes });
    const pump = load({});
    const resistive = load({ heatPump: false });
    close(resistive.cabin.climateKw, 1.9);
    close(pump.cabin.climateKw, 1.9 / 2.52);
    close((resistive.battery - pump.battery) * 0.8, pump.cabin.savedKwh);
    close(load({ outside: 28, heatPump: false }).battery, load({ outside: 28 }).battery);
    close(load({ preconditioned: true }).battery, pump.steadyWhKm);
});

test('relative airspeed sets drag, ground speed sets mechanical power', () => {
    const wind = calculateRoadLoad(100, { ...settings, wind: 20 });
    close(wind.dragN, calculateRoadLoad(120, settings).dragN);
    close(wind.powerKw, wind.totalN * 100 / 3600);
    close(calculateRoadLoad(10, { ...settings, wind: -10 }).dragN, 0);
});

test('initial conditioning is charged on the first leg, not spread across stops', () => {
    const load = { speedKmh: 100, steadyWhKm: 100, initialKwh: 1, battery: 110 };
    const trip = calculateJourney(load, { ...settings, distanceKm: 100, capacityKwh: 10, startPct: 65 });
    assert.equal(trip.stops[0].km, 0);
    close(trip.requiredKwh, 11);
    close(trip.arrivalPct, 10);
});

test('scenario margins and energy conservation across the speed sweep', () => {
    const clock = chargingClock(settings);
    for (const [scenario, factor] of Object.entries({ optimistic: 0.9, expected: 1, conservative: 1.15 })) {
        for (const distanceKm of [5, 50, 800, 875.5]) {
            const params = { ...settings, scenario, distanceKm };
            for (let speed = 1; speed <= 200; speed++) {
                const load = calculateRoadLoad(speed, params);
                close(load.battery, load.expected * factor);
                const trip = calculateJourney(load, params, clock);
                if (!trip) {
                    assert.ok(load.initialKwh + load.steadyWhKm * Math.min(distanceKm, 50) / 1000 > 64.8);
                    continue;
                }
                close(trip.requiredKwh, trip.chargeKwh + (100 - trip.arrivalPct) * 0.72);
                assert.ok(trip.arrivalPct >= 10 - 1e-8);
            }
        }
    }
});

test('equal opposing winds add drag work proportional to wind speed squared', () => {
    const calm = windComparison(100, settings, 0);
    const light = windComparison(100, settings, 10);
    const moderate = windComparison(100, settings, 20);
    close(calm.extraKwh, 0);
    assert.ok(light.extraKwh > 0);
    close(moderate.extraKwh, 4 * light.extraKwh);
    close(moderate.head.dragN, calculateRoadLoad(120, settings).dragN);
    close(moderate.tail.dragN, calculateRoadLoad(80, settings).dragN);
    close(moderate.still.kwh, calculateRoadLoad(100, settings).wheels * 0.4);
});
