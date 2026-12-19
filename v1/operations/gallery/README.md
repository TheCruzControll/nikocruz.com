# Motion studies

Run `npm run gallery` from the portfolio root. Open [Motion studies](http://127.0.0.1:5192/operations/gallery/). The gallery uses Vite on loopback. The site build only includes the public page entries. Keep source FBX and GLB files in the ignored `planning/refinement/source` directory, which the development server also blocks. The published figures use the site's own geometry and joint tracks.

## Audition a take

Choose a resident or **Studio draft**. The draft comes from the same browser and origin, so use [the local Studio](http://127.0.0.1:5192/playground/little-guy-studio) to edit it. Select a second performance to compare two takes on one clock. Each take loops at its own duration. **Hillside performance** applies the character's animation and pose corrections. The runner advances against a flat reference in place so its steps are repeatable when seeking. Use the homepage to judge a full crossing, slopes, contact with the grass and responses to other characters.

- Drag horizontally to orbit, scroll to zoom, or choose Front, Side or Back. Desktop and Phone use the character scales at 1440 × 900 and 390 × 844. Select Hillside to see the live grass and terrain shader.
- Select ¼× to inspect changes in acceleration. The slider and ±1 buttons step the interpolated 60 Hz timeline. Orange marks locate palms or glove cuffs. Green marks show feet within three pixels of the contact line. Red marks show foot clearance. Turn on Silhouette to inspect readability.
- Run `node tests/gallery.mjs` while the gallery is running to check playback, all takes, the cameras, marker controls and the placement of both gloves across the full routine.

## Import a Mixamo animation

Download a motion from [Mixamo](https://www.mixamo.com/) as FBX Binary, Without Skin, at 30 fps. Use the in-place option for locomotion when available. The importer also accepts animated glTF Binary files with Mixamo bone names. In Blender 5.3, run the following from the project root. On macOS the Blender executable is usually `/Applications/Blender.app/Contents/MacOS/Blender`.

```sh
blender -b --factory-startup --python-exit-code 1 -P operations/motion.py -- \
  "planning/refinement/source/Waving.fbx=wave" \
  --append -o operations/gallery/candidates.json
```

`file:action=key` selects a named action from a multi-action file. `file=key` uses the first action. Choose a unique key. Use `--start 0.5 --length 2` to take two seconds starting half a second in. The default sample rate is 24 Hz. `--append` preserves other takes and replaces the specified key. Omitting it rebuilds the whole destination. The gallery picks up changes on reload.

Blender reads the rest pose and derives facing from the hip joints. Each sample uses that coordinate frame to measure the limb directions, joint bends and gaze. The importer removes travel, normalizes hip offsets by torso length and stores thousandths as integers. The 21 channels are hip shift and lift, chest turn, lean and roll, head turn and pitch, then seven values per side. Each side records shoulder swing and spread, elbow flexion, thigh swing and spread, knee flexion and foot pitch. The right side of the performer comes first.

`src/guys/motion.mjs` interpolates those tracks. A toy has a rigid head, molded limbs, interchangeable garments and much shorter arms than the capture actor. Use `retarget` as an audition pose. Apply joint-specific corrections in `behavior.mjs` and use `stride.mjs` for the runner's contact solution. Keep pickup and recovery poses in `pickup.mjs`. For catch, the shoulder, elbow and wrist move before the hand socket is read. The change from wind-up to flight releases the shared ball.

When a take is ready, bake that key into `src/guys/motions.json` with `--append`, remove the same key from `candidates.json`, and reference it in the appropriate performance. Only the latter gallery file contains unused alternatives. Check the change at full speed and ¼× from both sides, then run the tests described in the root README.

## Source ledger

- The [Three.js additive animation example](https://threejs.org/examples/webgl_animation_skinning_additive_blending.html) supplies the Mixamo Xbot idle, walk, run and agree tracks. The [multiple-character example](https://threejs.org/examples/webgl_animation_multiple.html) supplies Soldier Idle and an alternate Run. The [FBX example](https://threejs.org/examples/webgl_loader_fbx.html) supplies the first four seconds of Samba Dancing for the DJ.
- The three supplied Mixamo files are Roundhouse Kick, Illegal Knee and Illegal Elbow Punch. The fighter uses the roundhouse for the free leg, hip and shoulder turn, with authored timing, punches, guard, second kick, planted-foot corrections and rests. Knee and elbow remain audition options. The second running take also stays in the gallery.
- The wave, headphone adjustment, typing, cat performances, ball handling and pickup reactions use authored layers. New custom gestures can use a captured base or directly animate the toy joints.

## Add a component

1. Author geometry at the original figure's unscaled coordinates in Blender. Assign an existing part key or a new `part` property. Keep wearables in the same space as their anchor and give left and right parts distinct keys. `operations/wardrobe.py` creates additional pieces in memory. Repack using the root README commands. Keep `parts.json` and `cast.bin` together.
2. Extend the catalog and any schema migrations in `src/guys/kit.mjs`. Update `pose.mjs` for the selected mesh, joint and material. Add articulated joints to `restPose` so interruption and recovery can restore them. Test existing saved recipes.
3. Add the illustration to `src/guys/catalog-art.mjs`. Use a 100-unit square, roughly 12 units of margin and a clear upper right corner. Reflect only relevant dimensions or colors in the tile key. Use `match` for context-dependent defaults. The picker uses Canvas 2D and keeps one drawing per active tile. Only the large figure uses WebGL.
4. Run `node tests/catalog.mjs` against the built local preview. Compare desktop and narrow widths. Check pairs of visually similar options, mixed heads, different statures, sleeves, hats and carried items.
