# Noro Studio · review record

Build the lab first as described in the README. Run `node jacket-checks.mjs` and `node build.mjs archive`, then open `dist/Noro.html`. The standalone study has no portfolio route or production asset dependencies beyond the pinned Toe Beans package at build time. Studio is the hanging composition. Flat lay is the frontal comparison. Detail follows individual features. Contact sheet starts from four curated states.

## Evidence and corrections

- An early stylized shape was rejected. The first smoothed revision still had rounded shoulders, an oversized collar and a long hem. A matched reference check was more useful than adding shader detail. The flat pose uses proportional pattern coordinates referenced to the public DSM image. No private or retailer photos are embedded.
- The previous front mask overlapped the DSM flat lay by 0.809 IoU. The rebuilt version measured 0.975. For reproducibility, compare the 900 × 1080 image at yaw and pitch zero, 81% zip, flat pose, origin (450, 510), scale 1/0.62. Count garment where green is below 110 with 30 < x < 866, against nonzero model alpha. Intersection divided by union penalizes both excess and misses. The center chest region (310 < x < 610, 400 < y < 680) differed by roughly +0.3, +0.4, +1.0 encoded RGB levels. This is the same pose used for fitting. It does not establish a correct side view, perceptual color match, independent recognition or physical accuracy.
- A first pull inflated the opposite surface. The new test picks the frontmost triangle, rejects empty space and checks that a point on the opposite panel stays still. Local drag is constrained in three axes and recovers after release. One-sided displacement remains approximate near adjacent layers.
- A reviewer found a gap between the tapes at the top of the standing collar. Both tape endpoints now meet the slider. A test checks both poses in one-percent increments, along with 18 rotation states and 60 interrupted changes, recovery and reduced motion. The lab checks 12 swatch and method combinations.
- An early hosted bundle was truncated during file transfer. The hosted lab was repaired and retested. The build now references the already embedded poster. A software-rendering regression was addressed by retaining the same canvas for input, resizing and drawing. Use ?cpu and ?poster for isolation.
- Browser checks included a partial zip, a released right cuff, rotation while preserving both states, detail zoom, pause, reset and still view. The four lab modes exposed the expected controls. Desktop and 390 × 844 browser stills supplement the two scripted render sequences. The videos show the actual geometry in a deterministic CPU renderer. They are not physical device recordings.

## Browser observations

The timed path was WebGL in the Mac in-app browser with the optimized shared-vertex renderer and the hanging jacket. A seven-second local sequence changes angle, slider, cuff and lining. Skip the first second for frame interval and CPU submission samples. The GPU query includes startup samples. Latency is from pointer event timestamp to JS submission, not to display. The phone-width test ran on the same desktop hardware. Timings are one short sample of the procedural material version, before the final fallback guard.

| Metric | Desktop 1280 × 720 | Simulated 390 × 844 |
| --- | ---: | ---: |
| Backing buffer | 1781 × 920 | 390 × 456 |
| Frames sampled | 427 | 430 |
| Mean frames per second | 71.0 | 71.6 |
| Interval p50 / p95, ms | 16.4 / 17.6 | 16.6 / 17.2 |
| Submit p50 / p95, ms | 13.4 / 14.7 | 13.0 / 16.2 |
| GPU query p50 / p95, ms | 0.30 / 3.60 | 0.37 / 4.79 |
| Drag to submit p50 / p95, 8 samples, ms | 26.7 / 27.9 | 25.9 / 26.9 |
| Navigation load event, ms | 203.1 | 107.5 |
| First submitted frame from navigation, ms | 279.8 | 181.2 |
| JS heap before / after, MB | 32.78 / 32.81 | 42.59 / 53.53 |

Neither p95 meets a 16.67 ms frame budget. Timer queries measure elapsed GPU time, not utilization. Heap snapshots include transient allocations and do not prove a leak or recovery. Cache static geometry on rotation and profile CPU submission and garbage collection. Test sustained load on a real iPhone and Android handset. Measure device GPU utilization, process memory, thermal throttling and display latency separately.

## Review status

Independent specialist reviews of the successive builds identified excessive folds, overly uniform lighting, shape loss on opening, a missing cuff focus change, CPU fallback binding and incomplete inversion. The revised render reduces the repeated bands, moves cuff hardware to the rear, reframes either selected cuff and exposes a pausable introduction. The weakest remaining behaviors are panel area loss and the absence of physical inversion. The lining control is a guided preview. Hardware and motion still require real-world calibration.

Run interrupted gestures with pointer cancellation, touch hardware and assistive technology. Test context loss and restoration, back-forward cache, prolonged background idling, reduced motion at the OS level, and long active sessions on Safari, Chrome and Firefox. Record matched-angle and matched-light physical footage from a verified sample. Conduct a blind identification test and a first-use discovery session without hints. Re-run independent review before acceptance. No claim of production readiness or approval.
