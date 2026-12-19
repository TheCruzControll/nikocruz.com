# Niko Cruz

[nikocruz.com](https://nikocruz.com) is my portfolio and a tiny shared hillside. Meet the residents, scatter seeds from **Software engineer** or build a visitor in [Little Guy Studio](https://nikocruz.com/playground/little-guy-studio). [Grass Letters](https://nikocruz.com/playground/grass-letters) keeps an early version of my homepage playable.

## Editing and visitor chat

[Owner Mode](operations/OWNER.md) supports private drafts, passkeys, cast and animation editing, publishing and rollback. [Ask about Niko](operations/visitor-chat.md) answers portfolio questions and lets a visitor change the current page until reload.

## Run locally

I used Node 26, npm and Chrome. The site and Worker have separate lockfiles. Start in the repository root.

```sh
npm ci
npm --prefix server ci
npm run build
npm run preview
```

Open [the local preview](http://127.0.0.1:8787). It serves the compiled pages and an isolated local guest store. Rebuild after changing the source. For hot reloading of the UI alone, `npm run dev` uses Vite. The editor keeps manual mixing available if the service is offline. Live AI is disabled locally. The labeled example works offline.

## Motion and artwork

The current hillside builds six residents from the recipes in `src/guys/kit.mjs` and the geometry in `src/guys/resident.mjs`. Their motion is procedural. The site build uses the packed clothing in `src/guys/garments.json`. It needs neither Blender nor the private Model folder. To regenerate that pack from the original inputs, run `python3 operations/pack-workwear.py /path/to/Model` with FFmpeg installed.

### Export the current cast

Start Vite with `npm run dev -- --host 127.0.0.1 --port 5186 --strictPort`. In a second terminal, run these commands from the repository root with Chrome and Blender available. Each run makes a separate folder outside the site.

```sh
export SITE=http://127.0.0.1:5186
mkdir -p ../portfolio-memory/models
OUT=$(mktemp -d ../portfolio-memory/models/cast-XXXXXX)
export OUT
node operations/export-residents.mjs
blender -b --factory-startup --python-exit-code 1 -P operations/resident-study.py -- "$OUT"
blender -b --disable-autoexec "$OUT/Cast.blend" --python-exit-code 1 -P operations/check-resident-study.py
```

Open `Cast.blend` to pose the six armatures. The individual GLBs contain the neutral hierarchies, garment weights and embedded textures. They use the desktop hill's relative heights. The Blender import binds the clothing to the joints and saves a lineup in `roundtrip.png`. The last command reopens the saved scene, checks packed textures and tests deformation and the return to rest. The procedural face ink and fur markings are baked into textures for these exports. Expressions and interactions live in the web source.

### Earlier artwork

Run `npm run gallery` to audition the figures locally. The [gallery guide](operations/gallery/README.md) covers the Mixamo import workflow, rig corrections, motion sources and flat illustrations. The gallery and unused animation takes stay out of the public build.

## How it fits together

- `site/pages.mjs` renders the page shells, navigation, project index and stories at build time. Vite bundles the generated entries to `dist`. Only that directory contains public site files.
- `site/ui.tsx` renders shadcn/ui components for the header, [chat sidebar](operations/chat-sidebar.md) and character speech at build time. The generated fragments are loaded without a client React runtime. The Edit link reads only the lifetime of the verified owner session.
- `src/valley.ts` coordinates the hillside, grass, wildlife and pointer input. `src/guys/scene.mjs` places the residents and guests, and `src/guys/behavior.mjs` scores encounters and drives articulated movement. The story behind the scenery is in [Making nikocruz.com](https://nikocruz.com/projects/nikocruz).
- `src/showcase.mjs` owns expansion, navigation history and focus. Studio loads its editor on hover, focus or open. The 3D preview and Grass Letters start only when opened. `src/guys/kit.mjs` defines the versioned choices used by the editor, renderer and server.
- The packed character buffers and part catalog are checked in. Building the site requires no Blender installation. `operations/pack.mjs` can repack a compatible artist export. The original working scenes and private references stay outside this repository. To include the separate skirt, boot cuffs and hairstyles, run Blender with the collection open in background mode. The script adds parts in memory and writes a separate GLB.

```sh
blender -b Niko-little-guys.blend -P operations/wardrobe.py -- wardrobe.glb
node operations/pack.mjs wardrobe.glb
```

- `server/site.jsonc` serves the site and forwards API requests through a service binding to the private Worker in `server/api.jsonc`. One SQLite-backed Durable Object serializes admission, expiry, release receipts and rate limits. `server/wrangler.jsonc` combines these pieces for local testing.

## Check a build

```sh
npm test
# With npm run preview running in another terminal
npm run pages
BASE=http://127.0.0.1:8787 node tests/visitor.mjs
node tests/owner.mjs
node tests/interaction.mjs
node tests/studio-layout.mjs
node tests/catalog.mjs
node tests/play.mjs
node tests/runner.mjs
node tests/revisit.mjs
node tests/visit.mjs
npm run pace -- --quick
```

The visit test creates, edits and removes a guest. Use a clean local store. For WebKit, install it with `npx playwright-core install webkit` and set `ENGINE=webkit`. For the secure owner cookie in the WebKit visit test, use a local HTTPS preview.

```sh
npm run preview -- --local-protocol https --port 8788
# In another terminal
ENGINE=webkit BASE=https://127.0.0.1:8788 node tests/visit.mjs
```

To check a real race for the last place and a one-minute expiration, run these in separate terminals.

```sh
npm run preview -- --port 8789 --persist-to .wrangler/minute-test --var TTL_SECONDS:60
node tests/capacity.mjs
```

Run `npm run pace -- --load` for the long stationary-pointer sample, frame trace and throttled load. Add `--phone` for desktop mobile emulation or `--webkit` for a second engine. Set `OUT` to redirect the private captures or reports. Browser timings vary with hardware and background activity.

## Sharing and prompts

A private tryout lives in the tab. A draft stays in browser storage when available. Turn on Persist and choose Save to share. Turning it off keeps edits private and leaves an existing public guest unchanged. Three guests can stay for 24 hours each, one per first-party browser identity. Editing keeps the original expiry. Clearing site data removes the browser’s ability to edit its guest. Public characters contain only catalog choices and bounded numbers.

Ask uses [approved answers](site/chat.md), including published overrides, and the same server-side credentials as Studio. Both use the first enabled low-cost model in the catalog at low effort. The current options tie on standard rates. OpenAI wins the tie, and Anthropic works with its key alone. The model picker and effort controls are hidden. Check [OpenAI rates](https://developers.openai.com/api/docs/pricing) and [Anthropic rates](https://platform.claude.com/docs/en/about-claude/pricing) before changing that order or the request limits in `server/generate.mjs`.

Keep `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` and operator credentials in Worker secrets. The app saves no prompts. Hosted calls share up to 100 one-cent reservations per rolling 30 days and three attempts per network per day. Ask falls back to labeled notes. Studio keeps manual controls and validates generated edits before preview. Sharing still requires an explicit save. Local development and staging work without keys.

## Releases

Use a separate Worker pair with an isolated store for staging. Deploy the service first, then the asset Worker with the matching service binding. Keep the previous site version available for rollback. Stopping submissions and disabling hosted drafts are separate switches, `WRITES_PAUSED` and `AI_ENABLED`, on the private service. Preserve all other configuration and secrets when changing them.

The typefaces and Three.js license notices are in [public/licenses](public/licenses). The character designs, artwork and personal writing belong to Niko Cruz.
