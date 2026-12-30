# How the EV simulator works · v0.6

Does driving faster get you there sooner once you include charging?
Try the [800 km example](./README.md):
set 110 km/h, pin the result, then move to 130 km/h. Watch driving time
fall and charging time rise. The difference between the two changes is
the time you save when the number of stops stays the same.

## Why the slider feels quick

Think of the graph as a table with one row per speed. Each row contains
both an energy estimate and a simulated journey. Changing the speed picks
a different row. Changing the weather changes the numbers in the table.

| Action | What the simulator does |
| --- | --- |
| Open the page | Read the defaults and calculate all 200 rows. |
| Move the slider or click the graph | Look up one row and refresh the display. |
| Change a setting such as wind or heating | Rebuild the table, then display the selected row. |
| Pin a result | Keep a copy of the results and curve to compare against later edits. |

## Follow one edit: switch off the heat pump on a cold day

1. **Read the controls.** The checkbox in [index.html](./index.html) sends an
   input event that reaches the surrounding form. In [script.js](./script.js),
   `beginEdit` remembers the previous result. `recalculate` collects the settings
   into one object. If a number is invalid, the last valid results stay on screen.
2. **Prepare the charging calculation.** In [journey.js](./journey.js),
   `chargingClock` builds a table of elapsed charging time at each battery
   percentage. Charging from 20% to 80% takes `clock(80) − clock(20)`.
   All 200 journeys reuse this table rather than working through the charging
   curve at every stop.
3. **Calculate consumption at each speed.** In [physics.js](./physics.js),
   `calculateRoadLoad` combines drag, rolling resistance, drivetrain losses,
   auxiliary power and cabin conditioning. With resistive heating, the same
   cabin heat can require more electricity. At 100 km/h, an extra 1 kW drawn
   for an hour adds 1 kWh over 100 km, or 10 Wh/km. Drag hasn't changed.
4. **Drive the journey on paper.** For each speed, `calculateJourney` checks
   whether the car can reach the next charging opportunity with the requested
   reserve. It counts cabin start-up energy only once. Extra heating can mean
   a longer charge or even another stop. If a leg is impossible even with a
   full battery, that speed cannot win the fastest-journey comparison.
5. **Choose and display results.** Back in [script.js](./script.js), the
   lowest Wh/km is found across all speeds. The fastest feasible journey is
   chosen only among speeds up to the configured cap. Neither replaces your
   selected speed. At 100 km/h, `updateSpeed` reads row 99 because JavaScript
   counts from zero, updates the figures and redraws the graph.

## What are the changes measured against?

Without a pin, the comparison uses the result before your last edit. One
continuous slider drag counts as one edit. Pinning keeps the reference fixed
through multiple edits. Undo restores the previous controls, not the pinned
scenario. The wind demonstration runs its own three calculations at the
selected speed without changing the journey settings.

The model assumes steady cruising and regularly spaced charging opportunities,
not a mapped route. The [simulation tests](./simulation.test.mjs) check model
behaviour independently of the page. They cannot establish how closely the
estimates match a real car.
