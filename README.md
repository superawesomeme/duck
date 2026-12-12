# Quacky Races Simulator

**Version 2.0 – British River Regatta Edition**

Developed for Picket Piece Social Club, **Quacky Races** is a real-time 3D WebGL 2 British village river duck racing simulation powered by Three.js (`r180`, ESM + `AgXToneMapping`). Features include eight stylised 3D racing ducks, translucent Fresnel-reflective river water over an animated caustic pebble riverbed, Nano Banana PBR diffuse & tangent-space normal maps across five large British house archetypes, riverside 2-lane roads with moving British vehicles, traffic lights & zebra crossings, special countryside landmarks (Silver Dormouse Statue Plaza, Playgrounds, Football Pitch & Quack Industrial Park), craggy Cotswold cliff terraces, Cotswold stone arch bridges, festival bunting, river reeds, lily pad clusters, swooping British pigeons, and dual-screen tote betting.

---

## Key Features & Assets

* **8 Racing Duck Models (`models/*-duck.glb`)**: Red, Orange, Yellow, Green, Blue, Purple, Grey, and White Draco-compressed WebP PBR duck racers with glossy goggles and checkered racing gear, floating buoyantly with trailing V-wake foam and ripples.
* **Modern WebGL 2 Engine (`index.html`, `script.js`, `river-world.js`)**:
  * **Three.js `r180` + AgX Daylight Grading**: ESM importmap with `SRGBColorSpace` output, `AgXToneMapping`, and `±340m` valley shadow frustum.
  * **Translucent Reflective Water & Caustic Riverbed Shaders**: Normal-mapped dual-layer animated water (`water-normal.jpg`) with Schlick Fresnel sky/cloud reflection, sun glints, bank foam, and depth-based translucency revealing an animated sunlight-caustic pebble riverbed (`riverbed-pebbles.jpg`) with submerged boulders below.
  * **Sky Dome Shader & PMREM IBL**: Smooth sky gradient with sun disc & Mie halo plus runtime PMREM environment map for glossy reflection on duck goggles, chrome statues, and water.
* **Scaled British Village, Roads & Special Zones**:
  * **5 Architectural House Archetypes (78–92m)**: Grand brick terrace rows, cream-over-brick cross-gable houses with iron railings, detached brick homes with dormers & garages, buttercup dormer cottages, and slate/sage houses textured with 512×512 seamless maps and tangent-space normal maps (`images/textures/`), crisp sash windows, panelled doors, and road-connected driveways.
  * **Roads, Moving Traffic & Street Furniture**: 2-lane British tarmac roads (`asphalt-road.jpg`) connecting bridge junctions, arching street lights, zebra crossings with Belisha beacons, staggered Red/Amber/Green traffic lights, traffic cones, K6 red telephone & post boxes, and 44 moving low-poly British vehicles.
  * **Residential Countryside + Special Zones**: Natural English meadow grass & craggy cliff strata, 90–160m multi-lobe oaks & conifers, unobstructed sponsor hoardings, Silver Low-Poly Dormouse Statue Plaza, two colorful Village Playgrounds, a striped Football Pitch with goalposts & floodlights, and the Quack Industrial Park with warehouses, shipping containers, trucks, forklifts & water tower.
  * **Cotswold Stone Arch Bridges**: 3 normal-mapped arched bridges spanning the river (`z = 1150, 2550, 4420`) with heritage bridge lamps, tarmac junctions, and automatic camera clearance.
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
