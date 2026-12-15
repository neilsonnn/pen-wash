# Pen & Wash

Explore live Three.js studies in pen and watercolor. Start with the Cornell box, then switch to Blue Boss or Mob Boss. The WebGPU renderer draws the meshes from the live camera. Reference paintings appear only in the comparison overlay.

## Quick start

Use Node.js 22.12+ and a browser with WebGPU and hardware acceleration enabled. Clone the repository and start the studio.

```sh
git clone https://github.com/neilsonnn/pen-wash.git
cd pen-wash
npm ci
npm run dev
```

Open [Pen & Wash](http://127.0.0.1:5327/). Choose Cornell, Blue Boss or Mob Boss in the top-left picker.

Run `npm test` to check the engine or `npm run build` to generate the static gallery in `dist/`. Serve it over HTTPS or localhost for WebGPU. Use `npm run preview` to check the build locally.

## Compare a drawing

Select a handwritten scene name in the upper left. The red ring marks the current scene. The sliders button in the upper right opens **Settings**. The live scene fills the window. The camera keeps each original composition centered and shows more of the 3D scene wherever the window extends beyond that frame.

- On either portrait, press **R** or move **Reference** to reveal the original from the left. In Cornell, move **Linework** to see the ink drawing of the moving solids. Drag the divider to move the split. You can orbit, pan and zoom from either side. The reference stays fixed. Click the circular **Reset view** arrow or press **0** to restore the camera without changing the split.
- With the divider focused, use the left and right arrows for 1% steps or hold **Shift** for 10%. **Home** hides the original and **End** reveals it in full.
- Open **Settings** and turn on **Topology** to see the triangles of the posed surfaces through the same lens. Turn it off to return to your previous paint and ink settings.
- In the upper-right panel, **View** selects a camera or an isolated model where available. Select a model to enable **Camera → Portrait**.
- In scenes with view presets, use the **Turnaround** icon left of **Reset view** or press **O**. The camera traces a small figure eight around the current view every six seconds. Click again to hold the angle, drag to take over, or reset to return to the reference.

## Scenes

| Key | Study | What to try |
| --- | --- | --- |
| **1** | [Cornell box](http://127.0.0.1:5327/#cornell) | Move the solids under one ceiling light and compare the dark default with the [light room](http://127.0.0.1:5327/?light=light#cornell). |
| **2** | [Blue boss](http://127.0.0.1:5327/#blue-boss) | Inspect the brow and the two-tone jacket on the portrait bust. |
| **3** | [Mob boss](http://127.0.0.1:5327/#boss) | Inspect the central figure, left profile and closed-eye portrait individually. |

### Recording

[Play the 24-second reel](http://127.0.0.1:5327/?reel=1#cornell) or choose **Settings → Recording → Play reel**. In the dark Cornell box a hand picks up the sphere, releases it, then lifts and drops the shorter block. The cursor follows the point of contact as each object rotates. Rapier simulates both throws at 120 Hz. Blue Boss and Mob Boss each wipe from the original painting into the live scene. The last six frames return to Cornell’s opening pose. The recording frame hides studio controls and Cornell callouts and fits the original aspect.

- **Reference**, **Watercolor** and **Clay AO** show the percentage of the frame occupied by each layer. Dragging a slider takes over from the automatic wipe. Cornell uses **Linework** for the first layer. **Clay AO** is available for manual inspection only.
- **Loop** plays just the current study. **Seconds** sets the duration of that loop. Cornell stays interactive in this mode. The other studies cycle between reference and watercolor.
- Press **F** to hide or show the controls, **P** to pause, and **Esc** to return to the full-window studio. Recordings belong in the ignored local proofs folder.
- [Clay AO](src/clay.wgsl) shades the same posed geometry with neutral studio lighting. It estimates occlusion from depth samples around each visible surface. Offscreen shapes cannot contribute to those samples. Cornell also uses the actual distance to each moving solid to ground the sphere and blocks.

### Character models

**Mob boss** shares one [tailored model](src/boss.js) across three 48-bone rigs. Only the central figure appears by default. **Settings → Side portraits** restores the left profile and the closed-eye portrait without changing the framing. The reference painting always shows all three. The boss holds the cigarette at his lips as he blinks and glances sideways. **Look at camera** moves his eyes alone. Smoke curls continuously from both nostrils in a [36-drawing 3D loop](src/boss-smoke.js). **Tailoring & hat** adjusts the jacket, shoulders, crown and brim. **Face & color** changes the facial proportions, eye wash and reflected blue. **Unpainted areas → Jacket cut** moves the sloping paint boundary on the central jacket.

### Cornell box

Hover over a block or the sphere until the pointer appears. Drag to grab it at that point, scroll while holding to change its depth and release to throw. Drag empty space to orbit. [Rapier](src/box-physics.js) loads on the first visit and simulates at 120 fixed steps per second. The two blocks and sphere show a new pose every three frames while the simulation continues between poses. Orbit on empty paper to see their angles catch up every four frames. The walls follow the camera continuously. A transparent front pane keeps the objects in the room.

In the [Cornell box](http://127.0.0.1:5327/#cornell), only the tall block starts as ink on paper. Its unpainted surface follows it when you drag it. Turn off **Unpainted areas → Authored reserves** to paint the block. **Cornell box → Unpaint** lifts pigment across the room and **Left cut** removes both ink and paint from the left side. Press **R** to show the labels, which start hidden.

In **Cornell box → Demonstrate**, choose **Linework**, **Underpainting**, **On-mesh wash**, **Pigment pooling**, **Unpainted areas** or **Delayed transforms**. Choose **None** to restore the previous settings. **Shader labels** shows the six leaders. The [room shader](src/cornell.wgsl) samples a square ceiling light against the moving solids and approximates color bounce. **Ink wash** controls the broad near-black washes outside the room. **Dark room** starts on by default, reduces reflected fill and narrows the light footprint without resetting the simulation.

## Shortcuts

| Input | Action |
| --- | --- |
| **1–3** or **← / →** | Select a scene or move through the list. |
| Drag, right-drag, scroll | Orbit, pan, zoom. |
| **[** / **]** | Orbit in 15° increments, within the scene limits. |
| **0** or double-click | Reset the camera. |
| **V** / **O** | Cycle views / toggle the camera sway in scenes with presets. |
| **R** | Toggle the reference overlay or the Cornell box labels. |
| **T** / **L** | Toggle topology / line art only. Topology takes precedence. |
| **G** | Toggle the unpainted vignette. |
| **P** | Pause or resume playback. |
| **,** / **.** | Pause and step backward / forward on the 24 fps timeline. Physics only steps forward. |
| **D** / **B** | Switch Cornell lighting / restore the three solids. |
| **S** | Open or close Settings. |
| **F** or **H** | Hide or show the drawing controls. |
| **Esc** | Release a grabbed solid, leave paint lifting, dismiss comparison, restore hidden controls or close Settings. |

## Watercolor and motion

**Refresh on 24s** is on across the studio. At 24 fps the entire drawing gets fresh ink and pigment once per second, including the background and stationary props. **Redraw on camera** adds an exposure when the view changes. This is on by default for character studies and Cornell box. Turn off **Refresh on 24s** to redraw only on a camera change. A blink or hand gesture then carries the existing paint through the pose.

**Poses** sets animation timing independently of **Orbit & redraw**. The defaults advance the pose every three frames and sample the camera every four. When the sampled transform changes, the whole scene gets fresh ink and watercolor. **Card orbit** holds the viewing angle of marked objects between these samples. The pivot follows the camera in position and scale. **Animation → Lock position** pins the entire projection between drawings. Compare [locked](http://127.0.0.1:5327/?cards=locked#boss) and [free orbit](http://127.0.0.1:5327/?cards=0#boss). Both rhythm menus offer twos, threes, fours and a repeating 2, 2, 5, 3 frame stutter. Try [the stutter preset in Blue Boss](http://127.0.0.1:5327/?cards=stutter#blue-boss).

**Redraw offset ×** changes the shape of the pen strokes. The renderer measures distance along each stroke and adjusts two control points, keeping the ends pinned. Short marks have less freedom to move. Automatic contours bend across the local surface edge and settle at corners. The locations of the pen lifts change with the drawing.

With **Card orbit** off, **Animation** offers separate smoke and eye rates on supported characters. To control ink and wash timing independently, turn off both redraw switches as well. With both switches off and **Card orbit** on, ink and wash follow **Poses**.

| Mapping | Behavior |
| --- | --- |
| **On mesh** | The default. Pigment follows the surface through a pose. The whole scene repaints on the main beat. Moving meshes can repaint between beats. |
| **Per pigment** | Each pigment samples a different part of the screen-space wash. Moving surfaces can refresh independently of the surrounding sheet. |
| **Static wash** | A single fixed pigment field stays on the screen. The ink can still animate. |

For motion-dependent pigment, switch off **Animation → Refresh on 24s** in the Cornell box and enable **Motion on 2s**. Drag one block. The block repaints on twos while the walls stay on 24s. When the block settles, it holds its last wash until the next full repaint.

**Watercolor → Brush** defaults to **Broad flat brush** for wide square-ended pulls. Choose **Granulated wash** for irregular wet pools, **Soft filbert** for fine downward strokes or **Dry bristle** for broken marks. **Brush size** scales the pattern. **Pooling** adjusts pigment buildup. **Underpainting** shifts the first deposit, **Ink offset** moves the wash relative to the pen and **Overpaint** lets color bleed past the drawing.

With **Soft filbert** and **On mesh**, the first wash pools across each piece of fabric. **Drying bands** adjusts the depth of those horizontal deposits. **Bristles** adjusts the finer tracks. The boss’s stitched panels share a continuous wash along matching edges. The crown, ribbon, brim and sleeves each have their own deposits. Broad pools stay in place while the finer pigment refreshes at the selected interval.

In **Ink**, **Line width** controls silhouettes and modeled strokes together. The renderer combines depth edges and authored strokes before applying the pen, so an accent on a silhouette receives one deposit. **Pigment tint** picks up local color. Only geometry determines the silhouette, so changes in light and pigment cannot add outlines. Filled shapes such as pupils and glints stay intact through a pen lift. Where two paper reserves overlap, the painter can set `seamInk` on each material. The pen follows the higher of those two pressures.

**Mesh irregularity** bends the surface, **Scribble** adds a second pen pass and **Pen lifts** breaks the line. **View-aware ink** changes the pressure of selected strokes as the head turns. Character and environment lighting have separate shadow and highlight controls.

## Leave paper exposed

**Cut paint & ink** removes both the surface and its linework. Zoom out in [Mob boss](http://127.0.0.1:5327/#boss) to see the three portraits floating above the paper. The cut has four modes.

| Space | Result |
| --- | --- |
| World | The plane stays in the scene as the camera moves. This is the boss default. |
| Object | Each prop or character carries the plane with it from its starting pose. The character's skin, clothes and separate ink share one frame at the root of the rig. |
| Screen | The cut stays on the page while the camera moves. |
| Off | All surfaces and strokes can draw. The other paint reserves still apply. |

**Height** is measured up from the bottom of the starting composition in frame heights. At 0.5 the plane crosses the center. Negative values expose more of the lower body. **Angle** rotates the edge and **Depth tilt** tips the 3D plane. **Rough edge** changes the texture of the cut. On the boss, **Shaped edge** follows the sleeve and shoulder. Turn it off and set roughness to zero for a straight edge. Isolated models are complete by default. Enable **Clip model views** to inspect a cut on one pose. Topology always shows the complete surface.

The [cut frame](src/cut-frames.js) drives clipping of the color, hand-drawn marks and shadow casters before depth testing. A small stencil suppresses automatic ink along the new boundary. **Paper edge → World cut** is a separate paint-only effect that leaves the drawing visible.

In **Paper edge → Vignette**, compare **Paper only** with **By surface**. The latter gives each piece a projected anchor, a delay and a wetting rate. Patches creep across the surface as it moves through the frame. **Follow surfaces** blends the two approaches, **Patch size** changes the scale and **Keep ink at edges** preserves the drawing. Enable **Sync across scenes** to carry edge settings into each subsequent study. Try [Blue Boss](http://127.0.0.1:5327/?edge=0.28#blue-boss) and [Mob boss](http://127.0.0.1:5327/?edge=0.28#boss) with the same vignette.

**Unpainted areas** can reserve an entire material region or up to 32 spots. Turn on **Lift paint** and click the model. The [picker](src/reserve.js) follows the refracted camera ray back to the surface. A mark on shared geometry follows the corresponding part of every pose. Turn on **World space** before placing a mark to keep it fixed in the scene. **Reset scene** restores the current study's defaults. Reloading clears edits.

## Renderer notes

- [TSL functions](shaders/tsl.js) define pigment concentration, palettes, view-dependent shadow thresholds and rim response. Vite compiles them into the [wash shader](src/wash.wgsl). The [renderer](src/renderer.js) sends the Three.js meshes, joint matrices and morph weights to WebGPU.
- [Motion tracking](src/moving-wash.js) compares each visible mesh's world transform, weighted joints and morph influence before projection at exposure boundaries. It ignores unrelated joints and tiny solver jitter. Instances sharing geometry keep independent exposure histories. The unit of repainting is a mesh draw, so pieces batched into that draw update together.
- The [wash cache](src/wash-cycle.js) retains one 1024 × 1024 texture for each distinct visible exposure. The [compute shader](src/repaint.wgsl) seeds the entire tile from the exposure and brush recipe. Moving objects share a new tile and stopped objects release earlier tiles at the next full repaint. **On mesh** blends three projections in the rest pose.
- [Surface batches](src/surfaces.js) preserve piece boundaries for the paper edge. A material can reserve a whole part with `unink: 1`, a spot with `reserve: [x, y, z, radius]`, or apply a tint with `glaze: true`. Glazes leave the receiving surface's depth and coverage intact.
- To delay a whole rig, import `markDelayed` from [orbit-cards.js](src/orbit-cards.js) and call `markDelayed(actor, head)`. The optional anchor can be a joint or a local point. Use `markDelayed(prop)` for an object with its origin at the contact point. A descendant can opt out with `child.userData.delayed = false`.
- The [paper pass](src/paper-pass.js) offsets two deposits, composites the authored drawing and packs a depth guide with a stroke stencil. The [ink pass](src/gpu-ink.js) follows depth and occlusion. A change in shadow or pigment alone creates no contour. Eyelids, cuffs and glass rims use shaped geometry, with additional [angle-dependent strokes](src/view-lines.js).
- The [topology shader](src/topology.wgsl) reads the original triangles and applies the same deformation as the painted surfaces. It skips the watercolor, ink, transparent glazes and light sprites so you can inspect the underlying mesh.

## License

The original code and artwork in this repository are available under the [MIT License](LICENSE).
