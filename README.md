# Quacky Races Simulator

**Version 2.0 – British River Regatta Edition**

Developed for Picket Piece Social Club, **Quacky Races** is a real-time 3D WebGL British village river duck racing simulation powered by Three.js (r128). Features include eight stylised 3D racing ducks, custom GLSL faceted river water with shoreline foam & caustics, Nano Banana PBR textures across five British cottage archetypes, Cotswold stone arch bridges, festival bunting, river reeds, lily pad clusters, swooping British pigeons, live telemetry tracking, and dual-screen tote betting.

---

## Key Features & Assets

* **8 Racing Duck Models (`models/*-duck.glb`)**: Red, Orange, Yellow, Green, Blue, Purple, Grey, and White Draco-compressed WebP PBR duck racers with glossy goggles and checkered racing gear, floating buoyantly with trailing V-wake foam and ripples.
* **Custom WebGL Shaders (`river-world.js`)**:
  * **Faceted Low-Poly River Water Shader**: Vertex wave displacement with `dFdx`/`dFdy` faceted normals, shallow-to-deep turquoise gradient, downstream caustics, Fresnel sky reflection, sunlit glints, and animated bank shoreline foam.
  * **Sky Dome Shader & PMREM IBL**: Smooth sky gradient with sun disc & Mie halo plus runtime PMREM environment map for glossy reflection on duck goggles and water.
* **British Village & Layered Low-Poly Countryside**:
  * **5 British Cottage Archetypes**: Terracotta brick cottages, buttercup-yellow dormer cottages, sage-green bay houses, two-tone brick/render cross-gable houses, and teal village cottages textured with 512×512 seamless tiles under `images/textures/`.
  * **Cotswold Stone Arch Bridges**: 3 arched bridges spanning the river (`z = 1150, 2550, 4420`) with high clearance and automatic camera bridge avoidance.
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
