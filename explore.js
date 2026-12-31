import { calculateCost, money } from './economics.js?v=0.7.1';

const byId = id => document.getElementById(id);
const parts = {
    cd: 'A lower drag coefficient reduces the force needed to push air aside.',
    crr: 'Tyres flex as they roll. A lower rolling coefficient means less energy lost.',
    capacityKwh: 'More usable battery energy lets you travel farther between charges.',
    peakKw: 'The car can limit charging power even when the station can supply more.',
    heatPump: 'A heat pump moves heat into the cabin. A resistive heater makes heat directly.'
};

function components(load) {
    return {
        'Air resistance': load.airEnergy,
        'Tyre resistance': load.rollEnergy,
        'Cabin heating and cooling': load.climate + load.startup,
        'Accessories': load.auxiliary,
        'Battery warming': load.packHeat,
        'Drivetrain losses': load.loss,
        'Planning margin': load.adjustment
    };
}

export function explain(load, settings, baseline) {
    const previous = baseline && components(baseline);
    const changes = Object.entries(components(load)).map(([key, value]) =>
        [key, value - (previous?.[key] ?? 0)]);
    const [name, change] = changes.reduce((a, b) => Math.abs(a[1]) >= Math.abs(b[1]) ? a : b);
    let explanation = load.airEnergy < 0 ? 'The tailwind is helping the car move.'
        : change > 0 ? name + ' is the largest component.' : 'No energy demand at these settings.';
    if (previous) {
        const amount = Math.abs(change) < 0.05 ? 'under 0.1' : Math.abs(change).toFixed(1);
        explanation = change === 0 ? 'Energy use per kilometre is unchanged.'
            : `Largest change: ${name.toLowerCase()} accounts for ${amount} Wh/km ${change > 0 ? 'more' : 'less'}.`;
    }
    byId('plainResult').textContent = 'At this speed, ' + (load.battery / 10).toFixed(1)
        + ' kWh per 100 km. ' + explanation;
    byId('vehicle').classList.toggle('resistive', !settings.heatPump);
    byId('parts').querySelector('[data-target=heatPump]').textContent = settings.heatPump ? 'Heat pump' : 'Heater';
}

function setupParts(form) {
    const buttons = [...byId('parts').querySelectorAll('button')];
    const shapes = [...byId('vehicle').querySelectorAll('[data-part]')];
    const back = document.createElement('a');
    back.href = '#parts';
    back.className = 'experimentLink';
    back.textContent = 'Back to the vehicle ↑';
    function highlight(key) {
        for (const shape of shapes) shape.classList.toggle('lit', shape.dataset.part === key);
        for (const button of buttons) button.classList.toggle('lit', button.dataset.target === key);
        byId('partInfo').textContent = parts[key] ?? 'Select a part on the car or below the reading to find its settings.';
    }
    function visit(key) {
        const input = form.elements[key];
        const panel = input.closest('details');
        if (panel) panel.open = true;
        input.closest('.partSetting').append(back);
        back.onclick = event => {
            event.preventDefault();
            const button = buttons.find(item => item.dataset.target === key);
            button.focus({ preventScroll: true });
            button.scrollIntoView({ block: 'center' });
        };
        input.focus({ preventScroll: true });
        input.scrollIntoView({ block: 'center' });
    }
    for (const button of buttons) {
        const key = button.dataset.target;
        const field = form.elements[key];
        button.addEventListener('focus', () => highlight(key));
        button.addEventListener('pointerenter', () => highlight(key));
        button.addEventListener('click', () => visit(key));
        field.addEventListener('focus', () => highlight(key));
    }
    for (const shape of shapes) {
        shape.addEventListener('pointerenter', () => highlight(shape.dataset.part));
        shape.addEventListener('click', () => visit(shape.dataset.part));
    }
    return () => {
        back.remove();
        highlight(null);
    };
}

function prediction(sweep, settings) {
    const a = sweep[109].trip;
    const b = sweep[129].trip;
    if (!a || !b) return { text: 'Both speeds must reach the destination. Try closer chargers or a lower reserve.' };
    const saved = Math.round((a.totalHours - b.totalHours) * 60);
    const road = Math.round((a.drivingHours - b.drivingHours) * 60);
    const charging = Math.round((b.chargingHours - a.chargingHours) * 60);
    const stopCounts = a.stops.length === b.stops.length
        ? `Both trips have ${a.stops.length} charging ${a.stops.length === 1 ? 'stop' : 'stops'}.`
        : `Stops change from ${a.stops.length} to ${b.stops.length}, each with ${settings.stopMin} min overhead.`;
    const chargingTime = charging === 0 ? 'Charging time is about the same.'
        : `Charging takes ${Math.abs(charging)} min ${charging > 0 ? 'more' : 'less'}.`;
    const costA = calculateCost(a, settings).total;
    const costB = calculateCost(b, settings).total;
    const correct = saved <= 0 ? 0 : saved < 30 ? 1 : saved <= 60 ? 2 : 3;
    const verdict = saved === 0 ? 'Both trips take the same time to the nearest minute.'
        : `At 130 km/h you arrive ${Math.abs(saved)} min ${saved > 0 ? 'earlier' : 'later'}.`;
    const text = verdict
        + ` Driving takes ${road} min less. ${chargingTime} ${stopCounts} `
        + `Trip cost: ${money(costA, settings.currency)} → ${money(costB, settings.currency)}. `
        + (b.requiredKwh > a.requiredKwh ? 'Moving faster means pushing harder against the air. Try changing the wind.' : 'Try a different wind or station limit.');
    return { correct, text };
}

export function setupExplore(form) {
    const clearPart = setupParts(form);
    const buttons = [...byId('guesses').children];
    const trySpeed = byId('trySpeed');
    trySpeed.addEventListener('click', event => {
        event.preventDefault();
        const comparison = byId('speedComparison');
        comparison.open = true;
        comparison.querySelector('summary').focus({ preventScroll: true });
        comparison.scrollIntoView({ block: 'start' });
    });
    const attempts = new Map();
    const lengths = byId('tripLengths').querySelectorAll('button');
    for (const button of lengths) {
        button.addEventListener('click', () => {
            const distance = form.elements.distanceKm;
            distance.value = button.value;
            // Use the same validation, recalculation and undo path as a typed edit.
            distance.dispatchEvent(new Event('input', { bubbles: true }));
            distance.dispatchEvent(new Event('change', { bubbles: true }));
        });
    }
    let guess = null;
    let distanceKm;
    let answer;
    function reveal(index) {
        guess = index;
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === guess));
        const correct = guess != null && guess === answer.correct;
        const firstTry = guess != null && answer.correct != null && !attempts.has(distanceKm);
        if (firstTry) attempts.set(distanceKm, correct);
        const milestone = firstTry && correct && [...attempts.values()].filter(Boolean).length === 3;
        byId('answer').textContent = guess == null ? '' :
            (correct ? 'Correct! ' : '') + answer.text +
            (milestone ? ' You predicted the time difference on your first try at three different distances!' : '');
        trySpeed.hidden = guess == null;
    }
    buttons.forEach((button, i) => button.addEventListener('click', () => reveal(i)));
    const motion = byId('motion');
    motion.addEventListener('click', () => {
        const playing = byId('windScene').classList.toggle('playing');
        motion.textContent = playing ? 'Pause airflow' : 'Play airflow';
    });
    return {
        countChanges() {
            const count = [...byId('advanced').querySelectorAll('input')].filter(el =>
                el.type === 'checkbox' ? el.checked !== el.defaultChecked : el.valueAsNumber !== Number(el.defaultValue)).length;
            byId('changed').textContent = count ? count + ' modified' : '';
        },
        challenge(sweep, settings, newTrip) {
            distanceKm = settings.distanceKm;
            for (const button of lengths) button.disabled = Number(button.value) === distanceKm;
            byId('question').textContent = `Over ${settings.distanceKm} km, how much time would you save at 130 instead of 110 km/h, including charging stops? Both use your current conditions.`;
            answer = prediction(sweep, settings);
            reveal(newTrip ? null : guess);
        },
        reset() {
            attempts.clear();
            clearPart();
            reveal(null);
            if (byId('windScene').classList.contains('playing')) motion.click();
        }
    };
}

export function drawWind(speed, wind, head, still, tail) {
    const max = Math.max(head.dragN, 1);
    byId('windScene').innerHTML = [
        ['Headwind', speed + wind, head, 1],
        ['Still air', speed, still, 1],
        ['Tailwind', speed - wind, tail, -1]
    ].map(([label, air, leg, direction]) => {
        const length = Math.abs(leg.dragN) / max * 95;
        const force = -direction * Math.sign(leg.dragN);
        return `<div><b>${label} · ${direction > 0 ? '→' : '←'} ${speed} km/h</b>
            <svg viewBox="0 0 300 94" aria-hidden="true">
                ${label === 'Still air' ? '' : `<path class="gust" d="M0 13H300M0 23H300" stroke="#6983bd" stroke-dasharray="13 17" style="--period:${30 / wind}s"/><text x="150" y="12" text-anchor="middle" fill="#204fc4">← Wind ${wind} km/h</text>`}
                <g transform="translate(150 20) scale(${direction * .32} .32) translate(-240 0)" fill="none" stroke="currentColor" color="#204fc4" stroke-width="3"><use href="#carShape"/></g>
                <path d="M15 67H285" stroke="#bcc9dd"/>
                ${force ? `<path transform="translate(150 81) scale(${force} 1)" d="M0 0H${length}m-6 -5l6 5-6 5" fill="none" stroke="#b6550c" stroke-width="3"/>` : ''}
            </svg>
            <span>Air: ${Math.abs(air)} km/h ${air < 0 ? 'from behind' : air > 0 ? 'from ahead' : ''}</span>
            <span>${Math.abs(leg.dragN).toFixed(1)} N ${leg.dragN < 0 ? 'assist' : 'drag'}</span></div>`;
    }).join('');
}
