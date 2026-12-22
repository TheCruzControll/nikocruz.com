# Interactive Wardrobe · the first jacket

**Recommendation.** Use calibrated photography to establish appearance, a measured sewing pattern to establish construction and short authored poses to establish the limits of motion. Drive the zipper and hardware directly. Add live cloth response near moving constraints. Compare to the same held-out angles and actions before expanding the collection.

The isolated prototype tests the interaction model. The production renderer, garment authoring package and solver remain open decisions. The fabric parameters are illustrative. No garment was physically measured, no scan was solved, and no external garment software was run as part of this comparison.

## What to show

An archive should let a visitor remember the jacket's shape before they read its name. The [Kyoto Costume Institute](https://www.kci.or.jp/en/archives/digital_archives/) places a garment within a dated collection. Keep that context one action away. The Museum at FIT's [Virtual Fashion Archive](https://www.fitnyc.edu/museum/news/archive/2019/virtual-fashion-archive.php) and [the interactive archive](https://virtualfashionarchive.com/) make a case for showing construction and motion that a still cannot explain. Use each interaction to reveal something specific, such as how a facing rolls down when the slider passes the neckline.

In [Maria Showalter’s console](https://mariashowalter.com/game-console/) the slot, power control, tray and objects do much of the explaining. A short cue teaches the first drag. Secondary utilities sit away from the object. Apply that hierarchy here with an exposed pull, one unambiguous response on contact, and reversible movement. A focused control and a native range offer different ways to make the same change. Hide the prompt during any blind discovery test. I could inspect the web example. The linked social example was unavailable.

### Four working directions

| View | Interaction and composition | What it should prove |
| --- | --- | --- |
| Studio | A jacket suspended against white. Short opening turn, then a stable front. Pause or take control. | Light reveals volume without an avatar or a pedestal. |
| Flat lay | Frontal pose with a taxonomy and material record. Dark inserts and full cuff span remain visible. | Shape recognition and calibrated outline comparison. |
| Detail | A close camera follows the zip, selected cuff, back pocket or lining. | Hardware must be legible at finger scale and survive arbitrary stops. |
| Contact sheet | Four fixed starting poses beside a working object. | Returning to a view is predictable. Compare lining to shell and front to back. |

The reference turntables show raised seams, individual creases, deep underarm occlusion and a broad, soft shadow. A constant camera and white field let the viewer track a sleeve through a turn. Keep the material response specific to the jacket. Wool should reflect less sharply than a glossy flight jacket.

The design vocabulary draws on material stories in [visvim's Indigo study](https://www.visvim.tv/dissertation/material/indigo.html), time and wear in [T.T](https://taigatakahashi.com/en/pages/biography), [Kapital](https://www.kapital.jp/) for close attention to textile variation, and Kiko Kostadinov for how seams determine volume. [Teenage Engineering](https://teenage.engineering/guides/op-1) suggests distinct, legible controls. Retain the early console's object selection and clear reset. The updated high-fidelity direction supersedes the early low-poly constraint for this garment. Toe Beans supplies type, identity, controls and focus.

## First article and evidence

The public [SSENSE record](https://www.ssense.com/en-sg/men/product/kiko-kostadinov/navy-noro-jacket/19042601) identifies the Kiko Kostadinov Noro in Abyss Blue, 261985M180000. The shell is listed as 84% virgin wool, 14% polyamide and 2% elastane. Trim is 97% virgin wool and 3% elastane. The full satin lining is viscose. These are listing specifications, not material test results. The [Dover Street Market front view](https://shop-us.doverstreetmarket.com/products/kiko-kostadinov-noro-blouson-abyssblu-kkss26j19-65-ss26) supplies a useful comparison pose.

| Evidence | Examples | Treatment |
| --- | --- | --- |
| Visible exterior | Cropped hem, angular dark yoke, high collar, oblique chest welt, low paired openings, rear patch pocket, cuff closures, loop pull | Trace proportions and match with branding obscured. Preserve the asymmetric landmarks. |
| Inferred | True depth, mass, concealed zipper path, cuff tab length, liner color, pocket bags and internal allowances | Show an estimate, name the uncertainty and request a physical check before acceptance. |
| Authored | Every surface, textile repeat, neutral neck tab, studs, opening behavior, hanging folds and sound | Keep editable separately. None is a measured reconstruction or recording of the actual jacket. |

## Building geometry

Assessments below are engineering judgments for a lined, interactive jacket. They are distinct from timing measurements of the current prototype.

| Method | Appearance and construction | Responsiveness and cost | Authoring and reuse |
| --- | --- | --- | --- |
| Multi-view photogrammetry | Excellent exterior when still and textured. Dark repeats, moving cuffs and reflections hurt matches. Interior occluded. | Raw meshes are costly. Decimate, retopologize and bake before live use. | Repeated capture for every state. High cleanup near holes and trims. |
| View synthesis or photographed turntable | Convincing at photographed poses. No guaranteed correspondence across openings or backside. | Fast frame scrubbing after decode. Many independent states multiply bytes. | Excellent visual benchmark. Expensive for arbitrary combinations. |
| Single-image mesh or generated pattern | Plausible starting volume. Hidden construction is guessed. | Offline preparation. Runtime depends on retopology and materials. | Quick candidate, extensive review for unusual pieces. |
| Measured CLO or Marvelous Designer pattern | Explicit fabric grain, paired seams and lining ease. Drape depends on fitting and calibration. | Simulate offline, bake poses, transfer to a light runtime mesh. | Skilled first pattern, strong family reuse for related cuts. |
| Hand-built parametric mesh | Precise control of identifiable features. Easy to overfit one photograph. | Direct parameter updates, CPU work scales with tessellation. | Good for early interaction work. Each new cut currently needs code. |

[Object Capture](https://developer.apple.com/documentation/realitykit/capturing-photographs-for-realitykit-object-capture) and [COLMAP](https://colmap.github.io/tutorial.html) support a stationary, overlapping image pass. Solve cameras per state. Inspect sparse matches at cuffs, hem and collar before investing in dense reconstruction. Use scale bars to compare geometry. Reserve alternate angles for evaluation.

[CLO Layer Clone](https://support.clo3d.com/hc/en-us/articles/115012378408-Layer-Clone-Over) gives a starting relationship between layers. Trace separate lining patterns, including ease and binding. In Marvelous Designer, use [segment sewing](https://support.marvelousdesigner.com/hc/en-us/articles/47358199517209-Segment-Sewing-2D) and [zipper authoring](https://support.marvelousdesigner.com/hc/en-us/articles/47358168494745-ZIPPER-Create-Zippers). In [Blender](https://docs.blender.org/manual/en/latest/physics/cloth/settings/shape.html), compare sewn cloth and pinned regions. Validate exports for stable point order, UV seams and separate rigid trims. A beautiful simulation that changes topology between samples cannot interpolate directly.

## Choosing motion

| Method | Physical behavior | Response and performance | Authoring and scalability |
| --- | --- | --- | --- |
| Pose interpolation | Accurate where sampled, weak between unusual combinations | Predictable. More poses cost memory. | Good for one slider. Full combinations grow rapidly. |
| Bones and skinning | Excellent for a rigid hinge or broad sleeve motion. Weak for local buckling. | Fast, predictable GPU transforms | Reusable hardware rigs, per-cut weights |
| Live constraints | Can express stretch, bend, collisions and friction when calibrated. Contact failures are conspicuous. | Needs bounded substeps, quality tiers and a collision budget | Shared solver, garment-specific areas and boundaries |
| Hybrid | Direct handle placement plus a constrained cloth response. Can lose area at extreme openings. | Keep input immediate and bound active simulation to nearby regions. | Reuse input semantics, author construction and guide poses per garment. |

[Macklin et al. on XPBD](https://mmacklin.com/xpbd.pdf) motivate compliant distance and bend constraints when solver iteration counts change. [Bridson et al.](https://graphics.stanford.edu/papers/cloth-sig02/) show why friction and contact merit a separate design. For the next comparison solve stretch along warp and weft, shear diagonally and bend across edges. Pin distal seams, evaluate a broad phase and reject interpenetration at the placket. Compare [Three.js with Ammo](https://github.com/mrdoob/three.js/blob/dev/examples/physics_ammo_cloth.html), [cannon-es](https://github.com/pmndrs/cannon-es/blob/master/examples/threejs_cloth.html) and [Babylon soft bodies](https://doc.babylonjs.com/legacy/physics/softBodies/) as reference implementations. Their examples do not establish performance for multilayer clothing.

### Controlled trials

The four swatches share a camera, input path, scale and timing across three columns in each review movie. Authored follows the gesture directly. Springs uses an inertial response on a 21 × 23 height field. Hybrid adds guided deformation or a tighter local constraint. The fixed step is 1/120 s. All methods retain geometric guidance. A backstop at −6 design units limits penetration in one direction. The material presets model relative mass, stiffness, damping and contact rebound. Neither Coulomb sliding friction nor full self-contact is implemented.

| Test | Observed distinction | Use for the next version |
| --- | --- | --- |
| Zip | Authored tracks well but stops abruptly. Springs gives motion with less persistent shaping. Hybrid retains shape and allows a release response. | Hybrid. Test paired tape lengths, tension at stops and descent across the collar. |
| Snap | The direct tab is predictable, a spring can overshoot, and a constrained tab plus a local impulse keeps the mate readable. | Guided hinge plus local recoil. Match the actual snap travel and impulse. |
| Cloth | Direct lifting vanishes on release. Springs settle, while hybrid stays closer to the pointer. | Use a surface pick and local dynamics. Upgrade to an area-preserving patch if the shell inflates or stretches. |
| Turn | Rolling the reveal keeps the action reversible. Live motion adds secondary movement. None of the three demonstrates true inversion. | Keep a labeled lining preview. Next build a nested sleeve and a hem sample with shared sewn boundaries. |

## Materials and browser delivery

Keep seam lines and anchors in material coordinates. Give piping, zipper teeth, welt lips and snaps enough geometry to cast or receive contact shadows. Use a repeating diagonal normal and roughness field in physical units, sampled with mipmaps. Preserve grain through folds. Compare the cloth sheen and roughness conventions in [Filament](https://google.github.io/filament/main/filament.html). Use a broad key and faint fill. Compare highlights while rotating, especially on the black yoke and satin. Render plated metal separately from dyed cloth.

The current renderer submits a single interleaved triangle stream to WebGL with a CPU rasterizer for comparison and a built-in poster. It uses procedural texture, smoothed normals and a simplified light model. The CPU repeats vertex transforms and shading. Cache undeformed patterns and move lighting to the GPU if profiling identifies CPU pressure. Test Three.js or a glTF viewer with compressed textures against this baseline after obtaining a production asset. Avoid choosing a renderer from library size alone.

[WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) and the [Three.js responsive rendering guide](https://threejs.org/manual/pages/responsive.html) inform a capped pixel budget and explicit resource ownership. At 60 Hz the entire interval is 16.67 ms. Track p50, p95 and long stalls separately from average throughput. Lower backing resolution first on thermally constrained devices. Preserve input, closure state and the static poster. Skip idle draws and stop work when hidden.

## Repeatable workflow and automation

1. Assign an ID and record evidence, usage permission, scale and condition. Use [the capture guide](Jacket-Capture.md). Keep source files private.
2. Separate the garment into sewn panels, closures and visible landmarks. Fit a constrained base pattern using measurements and the supported reference views. Score held-out masks, silhouette distances and landmark positions. Check pockets and cuff handedness manually.
3. Author drape at rest, intermediate slider positions and extremes. Fit a low-resolution dynamic cage. Bind trim anchors and the visible surface to it. Validate clearance and pocket occlusion.
4. Store panel identifiers, edge pairs, grain, materials, closure paths, interaction ranges, camera anchors, sound provenance and poster with a versioned garment manifest. Preserve the original source model separately.
5. Replay the same gesture suite for each item. Require matched angles, blind recognition without a logo, unscripted discovery, long phone traces and independent critique before publication.

Automate intake, sharpness checks, masks, pose estimates, scale, draft patterns, texture baking, export checks, camera previews and test replay. [GarmentCodeData](https://igl.ethz.ch/projects/GarmentCodeData/) demonstrates the value of explicit parametric sewing structure. [AIpparel](https://openaccess.thecvf.com/content/CVPR2025/papers/Nakayama_AIpparel_A_Multimodal_Foundation_Model_for_Digital_Garments_CVPR_2025_paper.pdf) and [Design2GarmentCode](https://openaccess.thecvf.com/content/CVPR2025/papers/Zhou_Design2GarmentCode_Turning_Design_Concepts_to_Tangible_Garments_Through_Program_Synthesis_CVPR_2025_paper.pdf) suggest useful starting points. Keep human review of hidden construction, uncommon cuts, textile response, patina, sound and consent. A single photograph does not determine lining topology or response to force. Prove the first jacket before investing in a general pipeline.
