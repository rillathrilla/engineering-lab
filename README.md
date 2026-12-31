# Engineering Lab

A personal collection of interactive experiments in physics and software engineering.
Each experiment starts with a question, makes its assumptions visible and lets you
change the inputs to see what happens.

## Experiment 01 · EV energy simulator (v0.8.3)

**Where does the energy in an electric car go?**

Try 80% starting charge and a 10% reserve. Change speed or outside temperature
and watch the estimated range. It measures distance to reserve under constant
conditions, not the location of your first charging stop.

**Does driving faster save time once you include charging?**

With the default 800 km trip, increasing cruising speed from 110 to 130 km/h saves
about 67 minutes on the road but adds 23 minutes of charging. Both trips require
two stops. The net saving is about **44 minutes**, at the cost of roughly **28 kWh**
of additional battery energy.

At the illustrative home and public prices (€0.25 and €0.50 per kWh), that
raises trip cost from **€51.14 to €65.95**, or €20.05 per hour saved using
unrounded journey times. Change the prices to match your own trips.
Choose where you charged before leaving under **What does this trip cost?**
The example assumes a home start. Stops during the trip always use public DC.

| Cruise speed | Battery use | Driving | Charging | Stop overhead | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| 110 km/h | 159.7 Wh/km | 7 h 16 min | 36 min | 10 min | 8 h 02 min |
| 130 km/h | 194.9 Wh/km | 6 h 09 min | 59 min | 10 min | 7 h 18 min |

These are model outputs, not road measurements. To reproduce them, reset the
simulation, set 110 km/h, select **Pin baseline**, then move to 130 km/h.
Try changing the wind or cabin heating to see whether the comparison holds.
Explore opens directly on the experiment. Try **Make a prediction** or select
a part of the car to jump to its settings. Under **Understand the results**,
expand **Recommended speed for the fastest trip**. Advanced parameters and
equations are available at the bottom of the page.

Open **Charging experiment** below the prices. Compare 10–30%
with 70–90%: both add 14.4 kWh to the default pack but take about 4.5 and
20 minutes. Try switching the station to 50 kW. The experiment does not edit
the journey or the pinned baseline. The selected interval also sets the two
long stops. Four short stops each cover half that interval for equal energy.

For mixed routes, [why cruising speed differs from trip average](./FLOW.md#cruising-speed-is-not-trip-average-speed)
explains how to estimate separate stretches and what the slider cannot capture.

Under **Advanced parameters**, enable **Speed-dependent heating** to compare cabin power and
trip energy at 50 and 100 km/h. This optional experiment uses a published
vehicle test, not a Tesla calibration. See [the assumptions](./FLOW.md#cabin-power-versus-energy).

## Run locally

From the repository root, start a local server with Python 3:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://localhost:8000/). Stop the server with Ctrl+C.
Use HTTP rather than opening the HTML file directly so the browser can load
JavaScript modules. No build step or package installation is needed.
The server serves the whole directory, including Git-ignored files; keep it local.

## How it works

[Follow a change through the simulator](./FLOW.md) to see why moving the slider
or changing the maximum speed doesn't require simulating 200 journeys again.

- [physics.js](./physics.js) calculates forces and battery consumption. Drag depends on airspeed; wheel power depends on ground speed. Cabin conditioning has a one-off energy cost and a separate continuous load.
- [journey.js](./journey.js) tracks battery charge between stations. It adds charging time from a power curve and counts overhead for each stop.
- [economics.js](./economics.js) prices the energy used, distinguishes public spending from total trip cost and compares the cost of saving time.
- [script.js](./script.js) compares whole speeds from 1 to 200 km/h, finds the fastest reachable trip up to the selected cap and updates the [interface](./index.html) and [styles](./style.css).

The model assumes constant cruising speed on level ground and equally spaced
chargers. The stop policy is fixed, not a search for the best charging strategy.
The LG pack is a provisional reference; its charging curve is a capped proxy.
Weather presets set temperature, not forecasts. Planning margins are scenarios,
not confidence intervals. Expand **Model assumptions & equations** in the simulator
for formulas and sources.

## Check the model

With Node.js (tested on 18.19.1), run:

```sh
node --experimental-default-type=module simulation.test.mjs
```

The [tests](./simulation.test.mjs) check heating, wind, first-leg conditioning,
battery energy balance and arrival reserves. They check the maths, not the
browser interface or accuracy against real journeys.

## Development

The [roadmap](./ROADMAP.md) tracks completed work and proposed releases.
Use v0.x for feature milestones and v0.x.y for fixes within a milestone.
The simulator stays at the repository root until a separate lab homepage
needs that space. At that point, move the experiment and its tests together
under `experiments/ev-simulator/`.
