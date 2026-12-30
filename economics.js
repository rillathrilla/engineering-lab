// Fixed illustrative conversion, not a live exchange rate.
export const unitsPerEuro = { EUR: 1, DKK: 7.5 };

export function money(euros, currency) {
    return new Intl.NumberFormat('en-IE', { style: 'currency', currency })
        .format(euros * unitsPerEuro[currency]);
}

// Store costs in euros so pinned trips remain comparable across display currencies.
export function calculateCost(trip, settings) {
    if (!trip) return null;
    const { currency, homePrice, publicPrice, homeEfficiency, chargeEfficiency, distanceKm } = settings;
    // Credit public top-ups against demand first. Any excess stays in the battery.
    const usedDC = Math.min(trip.requiredKwh, trip.chargeKwh);
    const publicStart = settings.startSource === 'public';
    const startEfficiency = publicStart ? chargeEfficiency : homeEfficiency;
    const startKwh = (trip.requiredKwh - usedDC) / (startEfficiency / 100);
    const startCost = startKwh * (publicStart ? publicPrice : homePrice) / unitsPerEuro[currency];
    const publicKwh = trip.chargeKwh / (chargeEfficiency / 100);
    const spending = publicKwh * publicPrice / unitsPerEuro[currency];
    const total = startCost + usedDC / (chargeEfficiency / 100) * publicPrice / unitsPerEuro[currency];
    return { startKwh, publicKwh, startCost, spending, total, per100: total * 100 / distanceKm };
}

export function extraCostPerHour(current, baseline) {
    if (!baseline || current.distanceKm !== baseline.distanceKm ||
        current.cost == null || baseline.cost == null) return null;
    const savedMinutes = baseline.minutes - current.minutes;
    return savedMinutes > 0 ? (current.cost - baseline.cost) * 60 / savedMinutes : null;
}
