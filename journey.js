// Aggregate charging model: energy can be added anywhere along the route.
// Charging power is the average net rate of energy reaching the battery.
export function calculateJourney(load, trip) {
    const { distanceKm, capacityKwh, startPct, reservePct, chargeKw } = trip;
    const drivingHours = distanceKm / load.speedKmh;
    const requiredKwh = load.battery * distanceKm / 1000;
    const availableKwh = capacityKwh * (startPct - reservePct) / 100;
    const chargeKwh = Math.max(0, requiredKwh - availableKwh);
    const chargingHours = chargeKwh / chargeKw;
    const totalHours = drivingHours + chargingHours;
    return { requiredKwh, chargeKwh, drivingHours, chargingHours, totalHours };
}
