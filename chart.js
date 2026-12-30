const left = 64;
const right = 18;

export function speedAtPosition(chart, clientX, count) {
    const fraction = (clientX - chart.getBoundingClientRect().left - left)
        / (chart.clientWidth - left - right);
    return Math.round(1 + Math.max(0, Math.min(1, fraction)) * (count - 1));
}

export function drawChart(chart, overlay, { selected, sweep, best, baseline, pinned }) {
    const width = chart.clientWidth;
    const x = speed => left + (speed - 1) / (sweep.length - 1) * (width - left - right);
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
    overlay.hidden = !baseline;
    const comparison = baseline?.curve.map((value, i) => x(i + 1) + "," + y(value)).join(" ");
    if (baseline) {
        const same = baseline.curve.every((value, i) => value === sweep[i].battery);
        overlay.textContent = (pinned ? "Pinned" : "Previous") + " · " + baseline.name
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
