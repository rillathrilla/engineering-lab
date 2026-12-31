# EV simulator roadmap

Check items when implemented. Unchecked ideas are candidates, not commitments.

## Working today

- [x] v0.1 — Speed slider, drag, rolling resistance and mechanical energy.
- [x] v0.2 — Editable inputs, battery consumption, energy breakdown and speed graph.
- [x] v0.3 — Journey time and comparison of cruising speeds.
- [x] v0.4 — Pack references, charging curve, stops and arrival reserve.
- [x] v0.5 — Three views, weather and wind presets, cabin conditioning, planning margins and [model tests](./simulation.test.mjs).
- [x] Explain why audio, infotainment and intermittent defogging share an auxiliary load.

## v0.6 — Exploration and comparison

- [x] Keep consumption, trip energy, time and stops visible while editing. Show signed changes and support one-step undo.
- [x] Pin a vehicle or scenario and overlay its consumption curve and selected speed on the same axes.
- [x] Compare drag and wheel energy on equal headwind and tailwind legs against a still-air round trip.

## v0.6.1 — Fastest journey and code organisation

- [x] Compare the selected trip with the fastest feasible trip within a limit. Reuse simulated journeys when only the limit changes.
- [x] Match charging hints to visible controls. Separate chart rendering and comparison state from the application coordinator.

## v0.7 — Journey economics

What does driving faster cost?

- [x] Set home and public electricity prices in EUR or DKK. Use editable examples from trips in Poland and Germany (€0.50/kWh at Tesla, €1.00/kWh at other fast chargers), not live tariffs.
- [x] Distinguish battery energy from purchased energy. Account for home and DC charging losses separately.
- [x] Show the cost of energy used, en-route spending and cost per 100 km. Don't bill unused starting energy as trip consumption.
- [x] Compare costs against a pinned baseline. Show the extra cost per hour saved only for comparable trips with a positive time saving.
- [x] Test a trip without a charging stop, one with multiple stops and an equal-time comparison.

## v0.7.1 — Charging before departure

- [x] Choose home AC or public DC for starting energy, distinguish en-route spending and explain charging efficiency.
- [x] Clarify that temperature presets change cabin conditioning, not all seasonal effects.

## v0.7.2 — Environmental physics

- [x] Adjust air density and tyre resistance with temperature. Show effective values and allow one-off battery warming.
- [x] Test high-charge taper and station power limits.

## v0.7.3 — Charging experiment and simpler entry

- [x] Start in Simple mode and separate the collapsed fastest-trip recommendation from journey settings.
- [x] Plot station-limited charging power, explore charge intervals and compare equal-energy strategies including overhead.
- [x] Investigate LG evidence. Keep the capped proxy until the replacement pack and a matching curve can be verified.

## v0.7.4 — Cabin heating

- [x] Review heat loss and heat pump evidence. Separate departure and driving energy and offer an experimental speed profile.
- [ ] Validate against matched measurements from the actual car before changing defaults.

## v0.7.5 — Interactive charging strategies

- [x] Link both equal-energy stop strategies to the graph sliders. Show the two windows, energy per stop, active charging and total times.
- [x] Distinguish steady cruising speed from trip-average speed.

## Product direction — what would you like to find out?

Open directly in **Explore**, with a working experiment and compact navigation.
Visitors should never have to choose a mode, dismiss an introduction or answer
a question to use the controls. Add other experiences to navigation as they become usable.

| Experience | Opening question | First useful result |
| --- | --- | --- |
| Explore | Where does my battery energy go? | Change one thing, see its effect and understand why. Compare with a dashboard reading after a drive. |
| Plan | What should I expect on this trip? | Estimate energy, arrival charge, stops, time and cost across plausible conditions. |
| Analyse (later) | Why did my car use more than predicted? | Compare a completed drive with the original prediction and explain possible differences. |
| Compare (later) | Would an EV suit my driving? | Compare fuel and electricity costs for the same driving pattern, plus charging access and time. Distinguish running costs from total ownership costs. |

Keep vehicle, physics, charging and pricing calculations shared. Give each
experience its own inputs and results. Moving a car or scenario between them
should be explicit: an experiment must not silently change a trip plan.

### First prototype — Explore

- [x] Put the speed slider and live result together on the first screen, including on mobile. Offer an optional “Make a prediction” challenge alongside them: “On an 800 km drive, how much sooner will I arrive at 130 instead of 110 km/h, including charging?”
- [ ] Give each experience a direct, bookmarkable link. Test a return visit: can someone adjust the simulator immediately or reopen their preferred tool without going through Explore first?
- [x] Explain the result in everyday language using the actual simulation outputs. Show time gained driving, time spent charging, cost and stops. Offer the physics on demand.
- [ ] Let visitors try again with a different wind or charger. Follow with “Is it worth lowering the cabin from 21°C to 17°C?” and a heat pump comparison.
- [ ] Test with a first-time visitor: within 30 seconds, can they change one thing and explain the trade-off without coaching?
- [ ] Consider a short video or classroom demonstration using the same prediction and reveal, with assumptions visible.

### v0.9 — Plan, separate from constant-speed experiments

- [ ] Enter distance and speed per stretch (city, rural, motorway). Carry battery charge and charger positions across stretches; count start-up only once.
- [ ] Compare faster, cheaper and fewer-stop options. Show optimistic, expected and conservative scenarios, not guaranteed bounds.
- [ ] Start with manual segments. Later investigate mapping providers, actual chargers, traffic and weather along the route, including wind direction. A speed limit is not an expected driving speed.

## v0.8 — Explore redesign

- [x] Replace the Simple / Detailed / Advanced switch with one continuous page. Opening or closing a section must never change the simulation.

| Section, in page order | What visitors can do | Initially |
| --- | --- | --- |
| Experiment | Move the cruising-speed slider and see live consumption, time and cost. Try an optional prediction. | Visible |
| Adjust conditions | Change distance, wind, temperature, cabin comfort and charging assumptions. | Visible |
| Understand the results | See what changed and why in plain language. Inspect the energy breakdown, graphs and charging experiment. | Visible |
| Advanced parameters | Fine-tune physical coefficients, efficiencies and model assumptions. | Collapsed |
| Equations and assumptions | Inspect formulas, sources, uncertainties and limitations. | Collapsed |

- [x] Indicate when advanced values differ from defaults, even with the section closed.

### Interactive engineering diagrams

Can the illustration explain what changes the results?

- [x] Refine the Model 3 silhouette while keeping the blueprint style. Review typography, spacing and technical icons on small screens.
- [x] Link selectable SVG parts to settings in both directions: tyres to rolling resistance, body to drag, battery to capacity and charge port to charging limits.
- [x] Explore a cutaway that switches between a heat pump and resistive heating.
- [x] Animate the existing wind experiment: equal ground speeds in opposite directions, one wind direction, relative airspeeds, force arrows and a still-air reference.
- [x] Keep diagrams usable by keyboard and provide a static alternative for reduced motion.

### v0.8.1 — Navigation

- [x] Return from all five vehicle settings to the corresponding part button.
- [x] Link the speed prediction answer to the fastest-trip comparison.

### v0.8.2 — Guided experiments

- [x] Retry the speed prediction at different distances, recognise first-try successes and link the recommendation back to the vehicle.

### v0.8.3 — Explain the purpose and show range

- [x] Lead with where battery energy goes. Put starting charge, reserve and trip distance beside the speed experiment and show live range and cost.
- [x] Show estimated distance to reserve, independent of charger locations. [Explain the decision](./FLOW.md#why-range-is-independent-of-trip-distance) and test depleted starting energy, departure heating and zero steady demand.
- [ ] Repeat the first visitor's task without hints: start at 80%, find the range to 10%, then explain what changed after lowering outside temperature. Changing only trip distance should not change this range.

### v0.8.4 — Keep vehicle settings in context

- [ ] Try a panel beside the car. Explain why tyres affect rolling resistance, show the effect of an edit and return focus to the selected part on close. Test on a phone and with a keyboard.

### v0.8.5 — Make experiments easier to discover

- [ ] Group optional predictions near the top. After each answer, link directly to the relevant experiment without changing the visitor's settings.
- [ ] Start with the wind paradox and charging dilemma. Then consider cabin comfort (21 vs 17°C), extra passengers and the cost of speed.

### v0.8.6 — Cabin comfort and cold starts

- [ ] Show each component's share of battery energy. Compare 16°C and 21°C in both cabin kWh and total trip percentage. Explain when the result changes.
- [ ] Compare one 100 km drive with five 20 km or twenty 5 km drives. Explicitly assume full cooling between trips. The current model charges for a complete warm-up even if the drive ends before the cabin reaches its target.

## Documentation and simulation confidence

Keep the [README](./README.md) for first-time visitors and [FLOW](./FLOW.md) for how the code works. Keep these notes short enough to update alongside the experiment.

- [ ] Start LEARNING.md with the findings below. For each new finding record the question, conditions, result, limitation and what decision it informed. Include surprises and rejected ideas.
- [ ] Add a confidence table to the model notes: distinguish physical laws, sourced vehicle specifications, measurements on other cars, estimates and unverified assumptions. Record source, vehicle variant, tested conditions and missing evidence. Surface the most important caveat beside each result.
- [ ] Separate verification (do the equations and code agree?) from validation (do predictions match independent drives?). Save the model version, inputs and predicted values before a drive. Report signed errors, sample size and conditions, including cases where the model underestimates consumption. Planning margins are not measured confidence intervals.

### Findings to preserve

- **Physics:** At 100 km/h over 1,600 km, 2°C outside, heat pump on and otherwise v0.8.2 defaults, raising the cabin from 16°C to 21°C increased simulated heating from 9.22 to 12.52 kWh (+36%) but trip energy from 242.24 to 245.53 kWh (+1.36%). Propulsion dominated this example. A longer drive spreads one warm-up over more kilometres; repeated cold starts do not. This is a [tested calculation](./simulation.test.mjs), not a measurement of this Tesla.
- **Driving style:** Reaching the same speed requires the same kinetic energy in the ideal model, but faster acceleration needs more power. With 90% drive and 75% recovery efficiency, 67.5% of battery energy returns, not 65%. The cruising model does not simulate these cycles.
- **Economics:** Compare the same journey, including charging and stop overhead. Show the total price difference before cost per hour saved. The latter only makes sense for a positive time saving. Energy consumed, electricity purchased and cash spent at stops are different quantities.
- **UX — one informal test:** A non-owner tried speed, hovered over car parts and followed the tyre link, but lost context and missed the return link and prediction. He set 80% charge, needed a hint to infer range, then tested temperature. The experiment's purpose was unclear. Retest these behaviours rather than assuming a redesign solves them.
- **Design hypothesis:** The author ranks energy breakdown → cost → speed vs charging → range. The author's estimate for the visitor is range → cost → speed vs charging → energy breakdown, not a ranking the visitor supplied. Try an educational headline with an immediately useful range result. Cost is a possible bridge.

## Vehicle and trip presets — version to decide

How do different cars perform on the same journey?

- [ ] Add editable vehicle presets alongside the Model 3. Candidates include the BYD Seal and other Chinese EVs, and European EVs such as the VW ID.4 and Škoda Enyaq. Specify market, model year and trim; distinguish sourced specifications from estimates, especially for charging curves.
- [ ] Add reusable trip presets, such as a short commute, a motorway journey and a long cross-border drive. Show the assumed distance, speed and conditions. Loading a trip should leave the vehicle unchanged, and vice versa.
- [ ] Build on pinned comparisons to show two models side by side at the same speed, distance, weather, cabin target, starting charge percentage and reserve. Compare Wh/km, trip kWh, stops, total time and cost at the same tariffs.

## Analyse — real driving and validation (version to decide)

How well does the model predict a trip it hasn't seen?

- [ ] Add private, browser-local trip entry and history with export. Record distance, driving time, measured Wh/km, weather, cabin settings, model version and inputs at prediction time.
- [ ] Keep measurements separate from estimates. Compare matched trips, check seasonal bias and validate adjustments on separate trips.
- [ ] Compare matched winter and summer drives to validate temperature effects and investigate battery heating and road conditions.
- [ ] Confirm the replacement battery variant and investigate an LG-specific charging curve. Document remaining uncertainty.

## v1.0 — Public release

- [ ] Test a question-led introduction on the homepage. On the simulator page, offer one quick comparison before explaining the controls. Link to [how the simulator works](./FLOW.md) for curious readers.
- [ ] Create the Engineering Lab homepage and give the simulator its own directory and technical notes. Update links and test paths.
- [ ] Review mobile layouts, keyboard navigation, contrast and accessibility.
- [ ] Run model tests automatically and verify the published simulator in a browser.
- [ ] Document assumptions, data sources and validation results. Publish the article “Is driving faster in an electric vehicle actually faster?”
- [ ] Deploy the public site to GitHub Pages without personal trip data or private notes.

## Later experiments

- [ ] Compare driving styles, tyre rolling resistance and aerodynamic wheel covers. Use matched measurements before naming products or estimating how far someone must drive to recover a purchase premium.

- [ ] Create a beginner walkthrough from an idea to a working page: what GitHub is, cloning a repository, setting up Python, serving locally and reviewing an AI agent’s changes.
- [ ] Multiple providers on a single journey, live tariffs and geographical routing.
- [ ] Additional vehicle illustrations and 3D views where they help explain the physics.
- [ ] Investigate voice queries and agent access. Prefer a structured scenario request and result over screen scraping. Verify in-car support before designing an integration.
