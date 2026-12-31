# How the EV simulator works · v0.8.3

Does driving faster get you there sooner once you include charging?
Try the [800 km example](./README.md):
set 110 km/h, pin the result, then move to 130 km/h. Watch driving time
fall and charging time rise. The difference between the two changes is
the time you save when the number of stops stays the same.

## Why range is independent of trip distance

A visitor had to change trip distance until a charging stop appeared to infer
range. That also depends on where stations are placed. Instead,
[journey.js](./journey.js) answers how far the battery alone can take you:

`range (km) = (usable kWh × (start % − reserve %) / 100 − departure kWh) × 1000 / steady Wh/km`

Trip-average Wh/km spreads departure energy over the chosen trip distance.
Using it here would change the estimated range just by moving the destination.
We deduct departure loads once and use the steady rate under the selected
scenario. No energy above reserve after departure means zero range; zero
steady demand with energy remaining means no finite estimate.

## Explore without switching modes

The vehicle and its five buttons link to the same controls. Some live in
**Advanced parameters** below the results. HTML's `form="parameters"`
associates those inputs with the journey form even though they are outside
it. Reading the form's elements includes them in validation, reset and undo.
Opening a panel changes visibility only.

[explore.js](./explore.js) compares each energy component to the pinned
or previous result and describes the largest absolute change. This is a
breakdown of the difference, not a claim that only one input caused it.
The optional prediction reads rows 109 and 129 (110 and 130 km/h) from
the speed table. It never moves the slider or replaces the pinned trip.
Distance shortcuts edit the actual trip. A new speed table clears the answer;
price-only changes update the explanation. The first valid guess at each
distance counts once until reset or reload. Nothing is stored on disk.
After a guess, the shortcut opens the fastest-trip comparison using the
current slider and speed cap, not the two fixed prediction speeds.
Selecting a car part moves one return link beside its setting. Following
it puts keyboard focus back on that part's button.

The wind diagram uses the separate round-trip comparison. Arrow lengths
show air force relative to the headwind leg; animation is optional.

## Cruising speed is not trip-average speed

Imagine 30 km at 60 km/h and 60 km at 120 km/h. Each stretch takes half an
hour, so driving 90 km at a constant 90 km/h gives the same time. But in still
air, drag energy is proportional to distance times speed squared:

- Two stretches: `30 × 60² + 60 × 120² = 972,000`
- Constant speed: `90 × 90² = 729,000`

The shared physical constants cancel in the ratio. The mixed drive takes
one third more **drag energy**, not one third more total battery energy.
For a rough estimate, calculate each stretch separately and sum driving times
and energy. Count cabin warm-up and battery warming only once. Don't sum
independently simulated charging stops: each leg needs the previous arrival charge.

## Why the slider feels quick

Think of the graph as a table with one row per speed. Each row contains
both an energy estimate and a simulated journey. Changing the speed picks
a different row. Changing the weather changes the numbers in the table.

| Action | What the simulator does |
| --- | --- |
| Open the page | Read the defaults and calculate all 200 rows. |
| Move the slider or click the graph | Look up one row and refresh the display. |
| Change only the maximum speed to consider | Search the saved rows again. The selected journey stays the same. |
| Change starting charge source, prices, currency or home efficiency | Reprice the selected and recommended trips without rebuilding the table. |
| Change a setting such as wind or heating | Rebuild the table, then display the selected row. |
| Pin a result | Keep a copy of the results and curve to compare against later edits. |

## Follow one edit: switch off the heat pump on a cold day

1. **Read the controls.** The checkbox in [index.html](./index.html) sends an
   input event. A document listener checks which form owns the control. In [script.js](./script.js),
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
   reserve. It counts cabin start-up and optional battery warming only once. Extra heating can mean
   a longer charge or even another stop. If a leg is impossible even with a
   full battery, that speed cannot win the fastest-journey comparison.
5. **Choose and display results.** Back in [script.js](./script.js), the
   lowest Wh/km is found across all speeds. The fastest feasible journey is
   chosen only among speeds up to the configured cap. Neither replaces your
   selected speed. At 100 km/h, `updateSpeed` reads row 99 because JavaScript
   counts from zero, updates the figures and redraws the graph.

## Why cold weather changes the result

At 15°C the entered air density and rolling coefficient apply directly.
Colder air increases drag at fixed pressure. Tyre resistance uses an editable
0.6% per degree estimate, extrapolated below 10°C and bounded at 0 and 40°C.
Cabin heating adds a continuous load and a start-up cost. Battery warming is
a separate one-off input, zero by default because pack temperature is unknown.

Try 100 km at 120 km/h in still air. Pin 15°C and change to 4°C. The model
adds 14.7 Wh/km with default heating. This is a prediction, not a calibration.

## Cabin power versus energy

The default heat loss is 100 W/K: each degree of temperature difference needs
100 watts of heat. Divide by the heat pump's coefficient of performance (COP)
to get electrical power. Multiply by driving hours, then add initial cabin
conditioning once. Preheating on mains removes only that initial battery draw.

The optional heating profile in [physics.js](./physics.js) interpolates approximate
points from [Laboe et al., figure 2](https://www.planetprogress.us/wp-content/uploads/TMSS_2025/Original_Submissions/107_Laboe_Kevin_2.pdf#page=8).
It uses ground speed because the experiment measured overall cabin heat loss,
including fresh air, not just airflow over the body. The endpoints stay fixed
outside 15–60 mph. Changing the base from 100 to 80 W/K scales the curve by 0.8.
Applying this one test configuration to other temperatures is an assumption.

At 2°C outside and 20°C inside over 100 km, the profile predicts 0.52 kW
for two hours at 50 km/h versus 0.82 kW for one hour at 100 km/h. These are
heating loads only; faster driving still increases aerodynamic drag.

The [experimental heat pump study](https://journals.sagepub.com/doi/10.1177/1687814019845806)
reports a COP of 1.9 at −1°C for its own system. Our assumed curve gives 2.34
there. The equipment and conditions differ, so this is not a Tesla calibration.
Neither cabin model has been validated against this car.

## Why charging slows down

[journey.js](./journey.js) interpolates a reference power curve at the midpoint
of each 1% interval. It applies vehicle and station limits and charging losses.
At the default 72 kWh capacity, 10–30% and 70–90% both add 14.4 kWh, but
take about 4.5 and 20 minutes respectively, excluding stop overhead. The
curve is a proxy, not a measurement of the replacement pack.

The [charging experiment](./charging-lab.js) uses the same power function
as the journey clock. Its graph includes 0% and 100%, while the clock samples
the middle of each 1% interval. Average station power is purchased energy
divided by charging hours, not the arithmetic mean of the power readings.

The sliders select the long interval. Each short stop starts at the same
percentage and ends halfway through the interval, without rounding. For
example, two 20–70% stops and four 20–45% stops both add one pack's capacity.
The four-stop strategy incurs two extra overheads. Its break-even overhead
per stop is therefore the difference in active charging minutes divided by two.
If the shorter stops already take longer to charge, no non-negative overhead
can make them faster. The comparison assumes identical driving time and
available stations whenever the pack reaches the selected starting percentage.
The experiment has its own controls outside the journey form, so moving a
slider here cannot change a trip, its comparison baseline or the speed sweep.

## Two different comparisons

The **Fastest** column compares your selected speed with other speeds under
the same conditions. At the default 100 km/h, lower the maximum from 130 to
110 km/h. The recommended journey changes, but you are still driving at
100 km/h. [script.js](./script.js) compares all valid settings except the
limit before reusing the table. Checking values rather than just the last
field edited also handles Undo and corrections after invalid inputs.

The **live results** compare edits instead. [comparison.js](./comparison.js)
stores the values needed for Undo and the reference curve for the graph.
[chart.js](./chart.js) draws the curves and converts a click back to a speed
using the same graph margins.

Without a pin, the comparison uses the result before your last edit. One
continuous slider drag counts as one edit. Pinning keeps the reference fixed
through multiple edits. Undo restores the previous controls, not the pinned
scenario. The wind demonstration runs its own three calculations at the
selected speed without changing the journey settings.

## From battery energy to cost

[economics.js](./economics.js) uses the journey's battery demand and total
top-ups. For example, adding 19 kWh at 95% DC efficiency means buying
20 kWh. At €0.50/kWh that costs €10. The charging clock already accounts for
the loss in **time**; the cost calculation uses it once to find **billed energy**.
Changing DC efficiency therefore affects journey time, unlike changing a price.

Public top-ups cover demand first. Any remaining demand is priced as starting
energy using the selected home AC or public DC price and efficiency.
Charging before leaving does not count as a stop or add time. On a trip with
no stops, only the selected source affects costs. Unused starting energy is not billed
to the trip. A surplus public top-up still counts as spending, not consumption.

Pinned costs stay in euros at their original tariffs. Switching currency converts
both prices and the displayed comparison using the illustrative 7.50 DKK per euro.
For two reachable trips of equal distance, divide the extra cost by hours saved
only when the new trip is faster. A negative result means it also costs less.

## Limits

The model assumes steady cruising and regularly spaced charging opportunities,
not a mapped route. The [simulation tests](./simulation.test.mjs) check model
behaviour independently of the page. They cannot establish how closely the
estimates match a real car.
