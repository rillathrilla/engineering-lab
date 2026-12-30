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

## Visual design

- [ ] Refine typography, spacing, icons and vehicle imagery while keeping comparisons legible on small screens.

## Real driving and validation

- [ ] Add a private trip entry form and history view. Capture distance, elapsed driving time, measured Wh/km, weather, cabin settings and the model inputs at prediction time. Keep observations separate from estimates.
- [ ] Compare predicted and measured energy on matched trips. Check for seasonal bias and validate adjustments on separate trips.
- [ ] Confirm the replacement pack and investigate an LG-specific charging curve.

## Later experiments

- [ ] Investigate voice queries and agent access. Prefer a structured scenario request and result over screen scraping. Verify in-car support before designing an integration.
