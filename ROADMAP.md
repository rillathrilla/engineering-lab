# EV simulator roadmap

Check items when implemented. Unchecked ideas are candidates, not commitments.

## Working today

- [x] v0.1 — Speed slider, drag, rolling resistance and mechanical energy.
- [x] v0.2 — Editable inputs, battery consumption, energy breakdown and speed graph.
- [x] v0.3 — Journey time and comparison of cruising speeds.
- [x] v0.4 — Pack references, charging curve, stops and arrival reserve.
- [x] v0.5 — Three views, weather and wind presets, cabin conditioning, planning margins and [model tests](./simulation.test.mjs).
- [x] Explain why audio, infotainment and intermittent defogging share an auxiliary load.

## Explore next

- [ ] Show the impact of the last edit beside the controls: signed Wh/km, trip kWh and percentage versus a clearly named baseline. Start with the heat pump. Keep the comparison visible without relying on colour.
- [ ] Demonstrate why equal headwinds and tailwinds don't cancel. Compare two equal-distance legs at the same ground speed with a still-air round trip. Show drag and energy for each leg.
- [ ] Pin a baseline and compare two vehicles or scenarios with the same route and weather.

## Real driving and validation

- [ ] Add a private trip entry form and history view. Capture distance, elapsed driving time, measured Wh/km, weather, cabin settings and the model inputs at prediction time. Keep observations separate from estimates.
- [ ] Compare predicted and measured energy on matched trips. Check for seasonal bias and validate adjustments on separate trips.
- [ ] Confirm the replacement pack and investigate an LG-specific charging curve.

## Later experiments

- [ ] Investigate voice queries and agent access. Prefer a structured scenario request and result over screen scraping. Verify in-car support before designing an integration.
