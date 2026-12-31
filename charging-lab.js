import { chargingClock, chargingPower, compareStops } from './journey.js?v=0.8.3';

const byId = id => document.getElementById(id);
const minutes = value => value < 0.05 && value > 0 ? '<0.1 min' : value.toFixed(1) + ' min';

function drawCurve(svg, params, start, midpoint, end) {
    const width = svg.clientWidth;
    const x = pct => 40 + (width - 62) * pct / 100;
    const ceiling = Math.max(50, Math.ceil(params.chargeKw / 50) * 50);
    const y = power => 200 - 175 * power / ceiling;
    const points = Array.from({ length: 101 }, (_, pct) =>
        `${x(pct)},${y(chargingPower(pct, params))}`);
    const labels = [];
    for (let i = 0; i <= 4; i++) {
        const power = ceiling * i / 4;
        labels.push(`<path d="M40 ${y(power)} H${x(100)}" stroke="#d5dbe5"/>
            <text x="34" y="${y(power) + 4}" text-anchor="end">${power}</text>
            <text x="${x(i * 25)}" y="221" text-anchor="middle">${i * 25}%</text>`);
    }
    svg.innerHTML = `<rect x="${x(start)}" y="25" width="${x(end)-x(start)}" height="175" fill="#e6efff"/>
        <path d="M${x(start)} 6 H${x(end)}" stroke="#204fc4" stroke-width="5"/>
        <path d="M${x(start)} 16 H${x(midpoint)}" stroke="#087454" stroke-width="5"/>
        <g fill="#526078" font-size="12"><text x="8" y="15">kW</text>${labels.join('')}
        <text x="${x(50)}" y="242" text-anchor="middle">Battery charge</text></g>
        <polyline points="${points.join(' ')}" fill="none" stroke="#204fc4" stroke-width="3"/>
        <path d="M40 ${y(params.chargeKw)} H${x(100)}" stroke="#b6550c" stroke-dasharray="6 5" stroke-width="2"/>
        ${[start, end].map(pct => `<circle cx="${x(pct)}" cy="${y(chargingPower(pct, params))}" r="5" fill="#204fc4" stroke="white" stroke-width="2"/>`).join('')}`;
}

export function setupChargingLab() {
    const panel = byId('chargeLab');
    const chart = byId('chargeChart');
    const from = byId('chargeFrom');
    const to = byId('chargeTo');
    const station = byId('labStation');
    const delay = byId('labDelay');
    let settings;

    function render() {
        if (!settings || !panel.open || !chart.clientWidth) return;
        const params = { ...settings, chargeKw: Number(station.value) || settings.chargeKw };
        const clock = chargingClock(params);
        const start = from.valueAsNumber;
        const end = to.valueAsNumber;
        const hours = clock(end) - clock(start);
        const energy = params.capacityKwh * (end - start) / 100;
        byId('fromValue').textContent = start + '%';
        byId('toValue').textContent = end + '%';
        byId('addedEnergy').textContent = energy.toFixed(2) + ' kWh';
        byId('chargeMinutes').textContent = minutes(hours * 60);
        byId('averagePower').textContent = (energy / hours * 100 / params.chargeEfficiency).toFixed(1) + ' kW';
        byId('curveInfo').textContent = `Station limit: ${params.chargeKw} kW · At ${start}%: ${chargingPower(start, params).toFixed(1)} kW · At ${end}%: ${chargingPower(end, params).toFixed(1)} kW`;
        const result = compareStops(clock, delay.valueAsNumber, start, end);
        drawCurve(chart, params, start, result.midpoint, end);
        byId('longWindow').textContent = `2 stops · ${start}–${end}%`;
        byId('shortWindow').textContent = `4 stops · ${start}–${result.midpoint}%`;
        byId('longDetail').textContent = `${energy.toFixed(2)} kWh per stop · ${minutes(result.long)} charging in total`;
        byId('shortDetail').textContent = `${(energy / 2).toFixed(2)} kWh per stop · ${minutes(result.short)} charging in total`;
        byId('delayValue').textContent = delay.value + ' min';
        byId('strategyInfo').textContent = `Both add ${(2 * energy).toFixed(2)} kWh. Four stops each add half the selected top-up. Assume a charger is available each time you reach ${start}%. Times include overhead, not driving.`;
        byId('longStops').textContent = minutes(result.longTotal);
        byId('shortStops').textContent = minutes(result.shortTotal);
        const gap = result.longTotal - result.shortTotal;
        const verdict = Math.abs(gap) < 0.05 ? 'Both take nearly the same time.'
            : (gap > 0 ? 'Four short stops' : 'Two long stops') + ' save ' + minutes(Math.abs(gap)) + '.';
        // Power can rise at low charge, making short stops slower even without overhead.
        byId('strategyResult').textContent = verdict + (result.breakEven < -1e-9
            ? ' Two stops are faster even without overhead.'
            : ' Break-even overhead: ' + minutes(result.breakEven < 1e-9 ? 0 : result.breakEven) + ' per stop.');
    }

    panel.addEventListener('input', event => {
        if (from.valueAsNumber >= to.valueAsNumber) {
            if (event.target === from) to.value = from.valueAsNumber + 1;
            else from.value = to.valueAsNumber - 1;
        }
        render();
    });
    panel.addEventListener('toggle', render);
    new ResizeObserver(render).observe(chart);
    return {
        update(params) { settings = params; render(); },
        reset() {
            for (const input of [from, to, delay]) input.value = input.defaultValue;
            station.selectedIndex = 0;
        }
    };
}
