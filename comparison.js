import { money, unitsPerEuro } from './economics.js?v=0.7.1';
import { rangeToReserve } from './journey.js?v=0.8.3';

export function createComparison(form, speedSlider, duration) {
    const byId = id => document.getElementById(id);
    // Keep the last valid edit separate from a longer-lived pinned comparison.
    let current;
    let previous;
    let pinned;
    let editing;
    let editName;
    const controls = [...form.elements].filter(el => el.matches('input, select')).concat(speedSlider);

    function snapshot(load, settings, sweep, pack, cost) {
        return {
            cost, distanceKm: settings.distanceKm,
            name: `${pack} · ${load.speedKmh} km/h · ${settings.distanceKm} km · ${settings.scenario}`,
            speed: load.speedKmh,
            rate: load.battery, range: rangeToReserve(load, settings),
            load,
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
            const worse = id === 'rangeDelta' ? change < 0 : change > 0;
            field.className = worse ? 'increase' : 'decrease';
        const suffix = unit === 'stops' && Math.abs(change) === 1 ? 'stop' : unit;
        field.textContent = `${sign}${Math.abs(change)} ${suffix}`;
        if (withPercent && base > 0) {
            field.textContent += ` (${sign}${(100 * Math.abs(diff) / base).toFixed(1)}%)`;
        }
    }

    function showImpact(load, settings, sweep, pack, cost) {
        current = snapshot(load, settings, sweep, pack, cost);
        const ref = pinned ?? previous;
        const factor = unitsPerEuro[settings.currency];
        byId('costNow').textContent = cost == null ? '—' : money(cost, settings.currency);
        delta('costDelta', cost == null ? null : cost * factor,
            ref?.cost == null ? ref?.cost : ref.cost * factor, 2, settings.currency);
        byId('reference').textContent = pinned ? 'Pinned · ' + pinned.name
            : previous ? 'Last edit · ' + editName + ' · vs ' + previous.rate.toFixed(1) + ' Wh/km'
            : 'Live results · Edit a setting to compare';
        byId('undo').disabled = !previous;
        byId('pin').textContent = pinned ? 'Unpin' : 'Pin baseline';
        byId('rateNow').textContent = current.rate.toFixed(1) + ' Wh/km';
        const km = current.range;
        const range = km == null ? '—' : km > 0 && km < 1 ? '<1 km' : Math.floor(km) + ' km';
        byId('rangeNow').textContent = 'Range ' + range;
        byId('rangeHint').textContent = km == null
            ? 'Range unavailable: the model predicts no continuing energy use.'
            : km === 0
                ? 'No range above reserve after departure loads. Raise starting charge or lower the reserve.'
                : `About ${range} from ${settings.startPct}% to your ${settings.reservePct}% reserve at ${load.speedKmh} km/h. You may stop earlier to charge.`;
        delta('rangeDelta', km, ref?.range, 0, 'km');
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

    function beginEdit(control) {
        if (editing === control && ['number', 'range'].includes(control.type)) return;
        editing = control;
        previous = current;
        editName = control === speedSlider ? 'Speed' : control.name === 'scenario' ? 'Planning scenario'
            : control === byId('pack') ? 'Battery pack'
            : control.labels[0].firstChild.textContent.trim() || control.labels[0].textContent.trim();
    }

    function undo() {
        controls.forEach((control, index) => {
            const value = previous.values[index];
            if (typeof value === 'boolean') control.checked = value;
            else control.value = value;
        });
        previous = editing = null;
    }

    return {
        beginEdit, showImpact, undo,
        get baseline() { return pinned ?? previous; },
        get isPinned() { return Boolean(pinned); },
        endEdit() { editing = null; },
        togglePin() { pinned = pinned ? null : current; },
        reset() { previous = pinned = editing = null; }
    };
}
