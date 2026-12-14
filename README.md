# Quacky Races Simulator

**Version 2.0 – British River Regatta Edition**

Developed for Picket Piece Social Club, **Quacky Races** is a real-time 3D WebGL 2 British village river duck racing simulation powered by Three.js (`r180`, ESM + `AgXToneMapping`). Features include eight stylised 3D racing ducks, translucent Fresnel-reflective river water over an animated caustic pebble riverbed, Nano Banana PBR diffuse & tangent-space normal maps across five large British house archetypes, riverside 2-lane roads with moving British vehicles, traffic lights & zebra crossings, special countryside landmarks (Silver Dormouse Statue Plaza, Playgrounds, Football Pitch & Quack Industrial Park), craggy Cotswold cliff terraces, Cotswold stone arch bridges, festival bunting, river reeds, lily pad clusters, swooping British pigeons, and dual-screen tote betting.

---

## Key Features & Assets

* **8 Racing Duck Models (`models/*-duck.glb`)**: Red, Orange, Yellow, Green, Blue, Purple, Grey, and White Draco-compressed WebP PBR duck racers (`racerScale = 7.44`, 92s race pace over a 2.1 km course) with glossy goggles, checkered racing gear, organic fluid lane-free drift, elastic rubber bounce, V-chevron wakes, concentric ripples, and paddle splash droplets.
* **Modern WebGL 2 Engine (`index.html`, `script.js`, `river-world.js`)**:
  * **Three.js `r180` + AgX Daylight Grading**: ESM importmap with `SRGBColorSpace` output, `AgXToneMapping`, and `±340m` valley shadow frustum.
  * **Translucent Voronoi Water & Caustic Riverbed Shaders**: Large-scale dual-layer animated water (`water-normal.jpg`) with Voronoi shimmer, Schlick Fresnel sky reflection, sun glints, bank foam, and high translucency (`0.24–0.46`) revealing an animated 2-octave Voronoi caustic pebble riverbed (`riverbed-pebbles.jpg`) with deep river pebbles and swaying aquatic weeds below.
  * **Sky Dome Shader & PMREM IBL**: Smooth sky gradient with sun disc & Mie solar halo plus runtime PMREM environment map with aqua water bounce for glossy reflection on duck goggles, rainbow trout, chrome statues, and water.
* **Switchable Scenery Themes** (admin → Other → Theme, applied between races): **British Village** (default), **Ancient Egypt** (pyramids, sphinx, obelisks, temple ruins, mud-brick huts, date palms, papyrus, camel caravans, feluccas, sandstone arch bridges) and **Tokyo** (lit skyscrapers with a neon-sign atlas, Tokyo Tower / Skytree / Mt Fuji skyline, traditional machiya, pagoda & shrine halls with torii gates, wind-swayed cherry blossom, paper lanterns, an elevated commuter train and moving traffic). All themes are fully instanced, light-free (night glow is emissive) and share the weather presets.
* **Scaled British Village, Roads & Special Zones**:
  * **5 Architectural House Archetypes (78–92m)**: Grand brick terrace rows, cream-over-brick cross-gable houses with iron railings, detached brick homes with dormers & garages, buttercup dormer cottages, and slate/sage houses textured with 512×512 seamless maps and tangent-space normal maps (`images/textures/`), crisp sash windows, panelled doors, and road-connected driveways.
  * **Roads, Moving Traffic & Street Furniture**: 2-lane British tarmac roads (`asphalt-road.jpg`) connecting bridge junctions, arching street lights, zebra crossings with Belisha beacons, staggered Red/Amber/Green traffic lights, traffic cones, K6 red telephone & post boxes, and 44 moving low-poly British vehicles.
  * **Residential Countryside + Special Zones**: Natural English meadow grass & craggy cliff strata, 90–160m multi-lobe oaks & conifers, unobstructed sponsor hoardings, Silver Low-Poly Dormouse Statue Plaza, two colorful Village Playgrounds, a striped Football Pitch with goalposts & floodlights, and the Quack Industrial Park with warehouses, shipping containers, trucks, forklifts & water tower.
  * **Cotswold Stone Arch Bridges**: 3 normal-mapped arched bridges spanning the river (`z = 575, 1275, 2210`) with heritage bridge lamps, tarmac junctions, and automatic camera clearance.
  * **8 Unique River Courses (`tracks.js`)**: Smooth C2-continuous meandering river courses from *Picket Piece Paddle* to *Picket Piece Quack Cup*.
* **River Hazards, Wildlife & Audio**:
  * **River Rocks (`models/rocks.glb`)**: 8 emergent, impenetrable river boulders fairly distributed 1 per lane with animated water-contact foam collars that deflect ducks around them with rubbery bounce and speed slowdown.
  * **Lily Pad Clusters**: Notched pads with meniscus rings and lotus blossoms floating on the waves; slow ducks (`70%`) with dip animation and water splashes.
  * **River Reeds & Bulrushes**: Gently swaying reed stalks with velvet cattails; part dramatically when hit (`85%` slowdown) with flying splash droplets.
  * **Stylized Fish (`models/fish.glb`) & British Pigeons**: Pooled animated stylized fish swimming visibly beneath the translucent water and occasionally breaching with splash bursts, alongside swooping low-poly British pigeons.
  * **Ogg Vorbis Audio & Duck Favicons**: Native `.ogg` SFX suite (`start.ogg`, `winner.ogg`, `river-loop.ogg`, `splash.ogg`, `rock-bump.ogg`, `reeds.ogg`, `duck-bump.ogg`) and bespoke racing-duck favicon icons (`images/icons/`).
* **Dual-Screen Tote Controller (`admin.html`)**: Live tote ticket math, dividend rounding, CSV & XLSX ledger export, custom event rosters, and real-time BroadcastChannel sync with the projector screen (`index.html`).

---

## Attributions

See [ATTRIBUTIONS.md](ATTRIBUTIONS.md) and the in-app About dialog for full 3D asset credits, including:

* "Low-Poly Wooden Bench" (https://skfb.ly/orW89) by nick.3dartist is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).
* "Stylized Fish" (https://skfb.ly/ooUDD) by Batuhan13 is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).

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
