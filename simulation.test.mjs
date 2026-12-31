// Run with: node --experimental-default-type=module --test simulation.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRoadLoad, windComparison } from './physics.js';
import { calculateJourney, chargingClock, chargingPower, compareStops, rangeToReserve } from './journey.js';
import { calculateCost, extraCostPerHour } from './economics.js';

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

test('range spends departure energy once and does not depend on trip distance', () => {
    const trip = { ...settings, startPct: 80, packHeatKwh: 2 };
    const load = calculateRoadLoad(100, trip);
    const range = rangeToReserve(load, trip);
    close(range * load.steadyWhKm / 1000 + load.initialKwh, 50.4);
    close(rangeToReserve(calculateRoadLoad(100, { ...trip, distanceKm: 5 }), trip), range);
    assert.ok(rangeToReserve(calculateRoadLoad(100, { ...trip, outside: 15 }), trip) > range);
});

test('range distinguishes depleted starting energy from zero steady demand', () => {
    const load = { initialKwh: 0, steadyWhKm: 150 };
    close(rangeToReserve(load, { ...settings, startPct: 10 }), 0);
    close(rangeToReserve({ ...load, initialKwh: 2 }, { ...settings, startPct: 11 }), 0);
    assert.equal(rangeToReserve({ ...load, steadyWhKm: 0 }, settings), null);
});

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

test('a lower cabin target saves heating energy once, independently of general electrics', () => {
    const trip = cabin => calculateRoadLoad(100, { ...settings, distanceKm: 1600, cabin });
    const warm = trip(21);
    const cool = trip(16);
    // 5 K less: 0.5 kW of heat for 16 hours plus 0.3 kWh at departure.
    const savedKwh = (0.5 * 16 + 0.3) / 2.52;
    close(warm.auxiliary, cool.auxiliary);
    close(warm.cabin.totalKwh - cool.cabin.totalKwh, savedKwh);
    close((warm.battery - cool.battery) * 1.6, savedKwh);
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


const tariffs = { ...settings, currency: 'EUR', homePrice: 0.25, publicPrice: 0.5, homeEfficiency: 90 };

test('short trip bills only starting energy used, including home losses', () => {
    const p = { ...tariffs, distanceKm: 50 };
    const trip = calculateJourney(calculateRoadLoad(100, p), p);
    const cost = calculateCost(trip, p);
    close(cost.spending, 0);
    close(cost.total, trip.requiredKwh / 0.9 * 0.25);
    close(cost.per100, cost.total * 2);
});

test('multi-stop trip bills DC losses once and excludes unused reserve', () => {
    const trip = calculateJourney(calculateRoadLoad(130, tariffs), tariffs);
    assert.ok(trip.stops.length >= 2);
    const cost = calculateCost(trip, tariffs);
    close(cost.publicKwh, trip.stops.reduce((sum, s) => sum + s.energy, 0) / 0.95);
    close(cost.startKwh, (100 - trip.arrivalPct) * 0.72 / 0.9);
    close(cost.total, cost.startKwh * 0.25 + cost.publicKwh * 0.5);
    close(calculateCost(trip, { ...tariffs, currency: 'DKK', homePrice: 1.875, publicPrice: 3.75 }).total, cost.total);
});

test('public top-up left in the battery counts as spending, not consumption', () => {
    const cost = calculateCost({ requiredKwh: 9.5, chargeKwh: 19 }, tariffs);
    close(cost.startCost, 0);
    close(cost.spending, 10);
    close(cost.total, 5);
    assert.equal(calculateCost(null, tariffs), null);
});

test('cost per hour requires a reachable, shorter time over the same distance', () => {
    const base = { minutes: 120, distanceKm: 100, cost: 10 };
    const faster = { ...base, minutes: 90, cost: 15 };
    close(extraCostPerHour(faster, base), 10);
    close(extraCostPerHour({ ...faster, cost: 9 }, base), -2);
    for (const change of [{ minutes: 120 }, { minutes: 130 }, { distanceKm: 50 }, { cost: null }]) {
        assert.equal(extraCostPerHour({ ...faster, ...change }, base), null);
    }
});

test('public starting charge changes costs, not the need for a stop', () => {
    const trip = { requiredKwh: 19, chargeKwh: 0 };
    const publicOnly = { ...tariffs, startSource: 'public' };
    const cost = calculateCost(trip, publicOnly);
    close(cost.startKwh, 20);
    close(cost.total, 10);
    close(cost.spending, 0);
    close(calculateCost(trip, { ...publicOnly, publicPrice: 1 }).total, 20);
    close(calculateCost(trip, { ...tariffs, publicPrice: 1 }).total, 19 / 0.9 * 0.25);
    close(calculateCost({ ...trip, chargeKwh: 9.5 }, publicOnly).total, 10);
});

test('15°C reference, cold air and bounded tyre correction', () => {
    const at = outside => calculateRoadLoad(120, { ...settings, outside });
    const ref = at(15);
    close(ref.density, settings.density);
    close(ref.crr, settings.crr);
    close(at(4).dragN / ref.dragN, 288.15 / 277.15);
    close(at(4).rollingN / ref.rollingN, 1.066);
    close(at(-20).crr, at(0).crr);
    close(at(50).crr, at(40).crr);
    close(calculateRoadLoad(120, { ...settings, tyreSensitivity: 0 }).crr, settings.crr);
});

test('one-off pack warming is separate from cabin preconditioning and steady driving', () => {
    for (const distanceKm of [100, 800]) {
        const p = { ...settings, distanceKm, preconditioned: true };
        const base = calculateRoadLoad(120, p);
        const warmed = calculateRoadLoad(120, { ...p, packHeatKwh: 1 });
        close(warmed.initialKwh, 1);
        close(warmed.steadyWhKm, base.steadyWhKm);
        close(calculateJourney(warmed, p).requiredKwh - calculateJourney(base, p).requiredKwh, 1);
    }
});

test('charging slows at high state of charge unless the station limits both intervals', () => {
    const clock = chargingClock(settings);
    assert.ok(clock(90) - clock(70) > clock(30) - clock(10));
    const slow = chargingClock({ ...settings, chargeKw: 20 });
    close(slow(90) - slow(70), slow(30) - slow(10));
});

test('charging graph includes both endpoints and respects station and vehicle limits', () => {
    close(chargingPower(0, settings), 100);
    close(chargingPower(10, settings), 210);
    close(chargingPower(100, settings), 13);
    close(chargingPower(10, { ...settings, chargeKw: 50 }), 50);
    for (let pct = 0; pct <= 100; pct++) assert.ok(chargingPower(pct, settings) > 0);
});

test('equal-energy strategies change winner at the break-even overhead', () => {
    const clock = chargingClock(settings);
    const five = compareStops(clock, 5, 10, 80);
    const fifteen = compareStops(clock, 15, 10, 80);
    assert.ok(five.shortTotal < five.longTotal);
    assert.ok(fifteen.shortTotal > fifteen.longTotal);
    const tie = compareStops(clock, five.breakEven, 10, 80);
    close(tie.longTotal, tie.shortTotal);
    const limited = compareStops(chargingClock({ ...settings, chargeKw: 20 }), 5, 10, 80);
    close(limited.shortTotal - limited.longTotal, 10);
});

test('experimental cabin loss interpolates between measured speeds and holds endpoints', () => {
    const at = mph => calculateRoadLoad(mph * 1.609344, { ...settings, speedHeating: true }).cabin;
    for (const [mph, loss] of [[5, 47], [15, 47], [30, 72], [37.5, 75], [45, 78], [60, 115], [90, 115]]) {
        close(at(mph).heatLoss, loss);
    }
    const scaled = calculateRoadLoad(100, { ...settings, speedHeating: true, heatLoss: 80 });
    close(scaled.cabin.heatLoss, 92);
});

test('higher heating power can still mean less maintenance energy on the same route', () => {
    const p = { ...settings, speedHeating: true, distanceKm: 100, cabin: 20 };
    const slow = calculateRoadLoad(50, p).cabin;
    const fast = calculateRoadLoad(100, p).cabin;
    assert.ok(fast.climateKw > slow.climateKw);
    assert.ok(fast.maintenanceKwh < slow.maintenanceKwh);
    close(fast.startupKwh, slow.startupKwh);
    close(fast.totalKwh, (115 + 60) * 18 / 2520);
    const cooler = calculateRoadLoad(100, { ...p, cabin: 17 }).cabin;
    close(fast.totalKwh - cooler.totalKwh, (115 + 60) * 3 / 2520);
    const preheated = calculateRoadLoad(100, { ...p, preconditioned: true }).cabin;
    close(preheated.totalKwh, fast.maintenanceKwh);
});

test('speed profile is opt-in and does not change cooling or mechanical forces', () => {
    for (const outside of [2, 21, 28]) {
        const p = { ...settings, outside };
        const standard = calculateRoadLoad(50, p);
        const experimental = calculateRoadLoad(50, { ...p, speedHeating: true });
        close(standard.cabin.heatLoss, p.heatLoss);
        close(standard.totalN, experimental.totalN);
        if (outside >= p.cabin) close(standard.battery, experimental.battery);
    }
});

test('both charging strategies follow the selected interval without rounding half percentages', () => {
    const clock = chargingClock(settings);
    for (const [start, end] of [[20, 70], [17, 74], [99, 100], [0, 100]]) {
        const result = compareStops(clock, 5, start, end);
        close(4 * (result.midpoint - start), 2 * (end - start));
        close(result.longTotal, 120 * (clock(end) - clock(start)) + 10);
        close(result.shortTotal, 240 * (clock((start + end) / 2) - clock(start)) + 20);
    }
    assert.ok(compareStops(clock, 0, 0, 10).breakEven < 0);
});
