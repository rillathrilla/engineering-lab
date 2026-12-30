// All energy terms are in Wh/km. Only propulsion passes through the drivetrain.
export function calculateRoadLoad(speedKmh, params) {
    const { density, cd, area, mass, payload, gravity, crr, efficiency, aux } = params;
    const speedMps = speedKmh / 3.6;
    const dragN = 0.5 * density * cd * area * speedMps ** 2;
    const rollingN = crr * (mass + payload) * gravity;
    const totalN = dragN + rollingN;
    const powerKw = totalN * speedMps / 1000;

    // Work over 1000 metres, converted from joules to Wh.
    const airEnergy = dragN * 1000 / 3600;
    const rollEnergy = rollingN * 1000 / 3600;
    const wheels = airEnergy + rollEnergy;
    const loss = wheels / (efficiency / 100) - wheels;
    const auxiliary = aux * 1000 / speedKmh;
    const battery = wheels + loss + auxiliary;
    return { speedKmh, speedMps, dragN, rollingN, totalN, powerKw,
        airEnergy, rollEnergy, wheels, loss, auxiliary, battery };
}
