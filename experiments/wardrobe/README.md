# Interactive Wardrobe · mechanics lab

This directory is a standalone NIK-12 experiment. No portfolio entry point imports it. Keep source photos, original measurements, voice notes and reference clips outside the repository. Generated pages belong in the ignored dist directory.

Use the root package installation so the interface reads the portfolio's pinned Toe Beans theme and fonts. Run the following from this directory with Node 22.13 or later.

```sh
node checks.mjs
node build.mjs
```

Open dist/Wardrobe-Lab.html in a browser. The build embeds fonts, licenses, posters and the renderer. It performs no network requests. The optional hosted review wrapper checks its own revision while visible. For a seven-second local performance sample, append ?profile to the page URL and select Measure 7 seconds. The results stay on that page.

- Zip the sample halfway, reverse direction and release. Drag beyond the canvas, then try Escape.
- Switch to Snap. Release the tab, turn the panel and fasten it again.
- In Cloth, hold Space or pull directly. Compare wool, satin and canvas under the same displacement.
- In Turn, reverse the transition partway. Inspect the stitched edge and inner details.
- Repeat with Authored, Springs and Hybrid. The three methods share paths and cameras. Springs supplies live response on a constrained surface. None is a free three-dimensional cloth solver.

The integration check builds and rasterizes all 12 combinations, verifies a changed image, checks settling and tests repeatability after reset. Browser and device testing remain separate. See [the research notes](Wardrobe-Research.md) and [capture guide](Jacket-Capture.md).
