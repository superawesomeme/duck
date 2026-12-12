# Quacky Races Simulator

**Version 2.0 – British River Regatta Edition**

Developed for Picket Piece Social Club, **Quacky Races** is a real-time 3D WebGL 2 British village river duck racing simulation powered by Three.js (`r180`, ESM + `AgXToneMapping`). Features include eight stylised 3D racing ducks, custom GLSL faceted river water with shoreline foam & current streaks, Nano Banana PBR diffuse & tangent-space normal maps across five scaled British house archetypes, Cotswold stone arch bridges, stratified sandstone cliff terraces with overhanging grass lips and animated waterfalls, festival bunting, river reeds, lily pad clusters, swooping British pigeons, live telemetry tracking, and dual-screen tote betting.

---

## Key Features & Assets

* **8 Racing Duck Models (`models/*-duck.glb`)**: Red, Orange, Yellow, Green, Blue, Purple, Grey, and White Draco-compressed WebP PBR duck racers with glossy goggles and checkered racing gear, floating buoyantly with trailing V-wake foam and ripples.
* **Modern WebGL 2 Engine (`index.html`, `script.js`, `river-world.js`)**:
  * **Three.js `r180` + AgX Daylight Grading**: ESM importmap with `SRGBColorSpace` output, `AgXToneMapping`, and expanded valley shadow frustum.
  * **Faceted Low-Poly River & Waterfall Shaders**: Vertex wave displacement with faceted normals, shallow-to-deep turquoise gradient, downstream current streaks, Fresnel sky reflection, sunlit glints, animated shoreline foam, and four animated terraced cliff waterfalls.
  * **Sky Dome Shader & PMREM IBL**: Smooth sky gradient with sun disc & Mie halo plus runtime PMREM environment map for glossy reflection on duck goggles and water.
* **Scaled British Village & Terraced Countryside**:
  * **5 Architectural House Archetypes (48–56m)**: Grand brick terrace rows, cream-over-brick cross-gable houses with iron railings, detached brick homes with dormers & garages, buttercup dormer cottages, and slate/sage houses textured with 512×512 seamless maps and tangent-space normal maps (`images/textures/`), crisp sash windows, and panelled doors.
  * **Tactile Towpaths, Big Sidings & Multi-Lobe Trees**: Cobble/gravel promenades, 10.2m trackside sponsor hoardings, 21m bunting poles, 52–92m merged multi-lobe oaks & conifers, checkered mowed lawns, golden stratified cliffs with overhanging grass lips, hilltop watchtowers, and a grand church spire.
  * **Cotswold Stone Arch Bridges**: 3 normal-mapped arched bridges spanning the river (`z = 1150, 2550, 4420`) with heritage bridge lamps and automatic camera clearance.
  * **8 Unique River Courses (`tracks.js`)**: Smooth C2-continuous meandering river courses from *Picket Piece Paddle* to *Picket Piece Quack Cup*.
* **River Hazards & Wildlife**:
  * **Lily Pad Clusters**: Notched pads with lotus blossoms floating on the waves; slow ducks (`70%`) with dip animation and water splashes.
  * **River Reeds & Bulrushes**: Gently swaying reed stalks with velvet cattails; part dramatically when hit (`85%` slowdown) with flying splash droplets.
  * **British Pigeons**: Flocks of articulated low-poly pigeons swooping across the river valley along dynamic camera-relative flight paths.
* **Dual-Screen Tote Controller (`admin.html`)**: Live tote ticket math, dividend rounding, CSV & XLSX ledger export, custom event rosters, and real-time BroadcastChannel sync with the projector screen (`index.html`).

---

## Running Locally

```bash
node tools/serve.mjs
```

Then open:
* Projector screen: `http://localhost:8000/index.html`
* Tote Controller: `http://localhost:8000/admin.html`

---

## Automated Verification

```bash
node tools/test-tracks.mjs
node tools/test-projector-sync.mjs
node tools/test-admin-changes.mjs
node tools/test-other-settings.mjs
node tools/browser-test.mjs
```
