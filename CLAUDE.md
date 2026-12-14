# CLAUDE.md — Quacky Races Simulator

Static, no-build web app (Three.js r180 via CDN importmap). Two pages share state in the browser:
the **projector** (`index.html`) and the **tote controller** (`admin.html`). Serve with
`node tools/serve.mjs` → `http://localhost:8000/index.html` and `/admin.html`.

## File map

| File | Role |
|---|---|
| `data.js` | Shared classic script (loaded by BOTH pages): `THEME_REGISTRY`, `WEATHER_PRESETS_META`, `COLORS`, `DUCK_TYPES`, `RACER_ASSETS`, `DEFAULT_RACES`, `DEFAULT_TOTE_SETTINGS`, `BROADCAST_CHANNEL_NAME`, `SESSION_STORAGE_KEY`, `calculateToteDividends()`, `load/save/resetSessionData()`, `load/savePersistentOtherSettings()`, `ensureCustomSceneryMap()` |
| `tracks.js` | `RIVER_TRACKS` (8 palettes + sine-wave meanders), `createRiverProfile(track).getPoint(z)`, `resolveRiverTrack(race)`, `updateCoursePreview(race)`. Aliases `SPOOKY_*` are legacy; keep them. |
| `admin.html` + `admin.js` | Tote controller UI (tabs: live, races, settings, other). Also loads `xlsx.full.min.js` for XLSX export. |
| `index.html` | Projector shell. Loads `data.js`, `tracks.js`, then an ES module that sets `window.THREE` (adds GLTFLoader, DRACOLoader, SkeletonUtils, mergeGeometries) and sequentially loads `js/themes/theme-utils.js` → `js/atmosphere-engine.js` → `js/themes/theme-manager.js` → `river-world.js` → each `THEME_REGISTRY[i].script` → `script.js` as classic scripts. |
| `river-world.js` (~1.6k lines) | `RiverWorld`: river core (water + riverbed shaders, channel mesh, hazard templates, trout, `WaterFXSystem`, regatta gates) plus a **facade** that keeps the old API (`sceneryGroup`, `benchGroup`, `bridgesGroup`, `streetAssets`, `getBridgePositions()`, `applyTrackTheme()`…) by delegating to the active theme / `AtmosphereEngine`. |
| `js/atmosphere-engine.js` | `AtmosphereEngine`: data-driven weather presets (`sunny`, `sunset`, `stormy`, `midnight`). Owns sky dome, PMREM env (built once), `FogExp2`, sun/fill/hemi light values, water/riverbed uniforms, clouds, rain, motes, lightning, `weatherState` + `sunOffset`. Allocated once; presets only retarget uniforms (2.5 s blend). |
| `js/themes/theme-manager.js` | `ThemeManager` registry/switcher, ref-counted `TextureCache`, `ResourceTracker`. Header comment is the **theme interface contract**. |
| `js/themes/theme-utils.js` | `ThemeUtils`: shared geometry/canvas helpers for themes (seeded RNG, `mergeParts`, coloured primitives, rock boulder) plus the scenery kit used by the Egypt/Tokyo themes: `SceneryBatcher` (chunked InstancedMeshes), `applyWindSway`, `buildBankGeometry` (vertex-coloured terrain ribbons), `createArchBridge`, `clearInstancedGroup`. |
| `js/themes/egypt-theme.js` | `EgyptTheme` ("Ancient Egypt"): pyramids, sphinx, obelisks, temple columns/pylons/colossi, mud-brick huts, palms, papyrus, camel caravans, moored feluccas, sandstone arch bridges; braziers glow via emissive. |
| `js/themes/tokyo-theme.js` | `TokyoTheme` ("Tokyo"): facade-textured skyscrapers (canvas map + emissive window map), neon sign atlas, machiya, pagoda, shrine halls + torii, sakura (wind-swayed), paper lanterns, elevated train + traffic (two InstancedMeshes updated per frame), Tokyo Tower / Skytree / Mt Fuji on the skyline. |

| `js/themes/village-theme.js` | `VillageTheme` ("British Village"): all riverbank terrain (ribbons merged per material), buildings (incl. the pub archetype), bridges, roads, foliage, Victorian lamps, dry-stone walls, moored rowing boats, willows, reeds, props, traffic, benches. `applyVillageShading()` patches materials with world-space colour variation and wind sway/boat bob (strength = per-material uniform so programs are shared). Scenery batches are chunked every `CHUNK_LENGTH` m (see the comment there before changing it). |
| `js/perf-stats.js` | Optional `?perf=1` overlay: fps / 1% low / draw calls / triangles / geometries / textures (console every 2 s + `window.__perf`). No-op without the parameter. Hooked after `renderer.render()` in `animate()`. |
| `script.js` (~3.1k lines) | Projector logic: race state machine, audio, hazards, duck racers, camera, leaderboard, fireworks, BroadcastChannel handler, `animate()` loop. |
| `tools/` | Servers, generators and tests (see Verification). `tools/package.json` is for GLB generation only (stale three@0.128). |
| `ATTRIBUTIONS.md`, `APP_INFO.credits` in `data.js` | CC-BY credits for bench, fish, rocks. Update both when adding third-party assets. |

## Course length

`COURSE_LENGTH_M = 2100` / `COURSE_TARGET_DURATION_S = 92` in `data.js` (was 4200 m / 184 s; duck speed `length / time` is unchanged). `tracks.js` derives the finish straight (`length - 120`), `CONFIG.raceDistance` reads it, hazard counts scale by `COURSE_LENGTH_M / COURSE_BASE_LENGTH_M`, and the village theme's bridges / landmark zones live in `COURSE_LAYOUT` (`village-theme.js`). Never hardcode a z beyond ~2100 in theme code.

## Architecture: admin → projector sync

Two channels carry state; both are same-origin browser APIs (admin and projector must be on the same origin/browser).

1. **localStorage (source of truth, persistent)**
   - `quackySession_v1` — session: `sessionId`, `currentRaceIndex`, `toteState` (`BETTING|SUBMITTED|RACING|FINISHED`), `settings`, `currentBets/StartTickets/NextTickets/Overrides/Dividends`, `betsSubmitted`, `history`. Managed only via `data.js` helpers.
   - `quackyRaceData_v2` — custom/edited race rosters (admin writes at `admin.js:~64`; projector reads in `loadRaceData()` / writes `saveRaceData()`).
   - `quacky_other_settings` (+ legacy `quacky_audio_settings`) — persisted audio/hazard/pace so they survive `NEW SESSION`.
   - Both pages listen to `window 'storage'` events (`admin.js:~134`, `script.js:~163`) as a fallback re-sync.
2. **BroadcastChannel `quacky_race_channel` (live commands, ephemeral)** — messages are `{type, ...}`.

| Direction | `type` | Effect |
|---|---|---|
| admin → projector | `SELECT_RACE`, `BETS_SUBMITTED`, `START_RACE`, `NEXT_RACE` | race selection / tote lifecycle |
| admin → projector | `ROSTER_UPDATED` | reload rosters from `quackyRaceData_v2` |
| admin → projector | `OTHER_SETTINGS_UPDATED` (also accepts legacy `AUDIO_SETTINGS_UPDATED`, `SETTINGS_UPDATED`) | projector calls `applyAudioSettings()` / `applySimulationSettings()`; hazard density is applied via `generateTrackHazards()` |
| admin → projector | `TOGGLE_FULLSCREEN`, `SESSION_RESET`, `ADMIN_HEARTBEAT`, `ADMIN_DISCONNECT` | remote control / presence |
| projector → admin | `PROJECTOR_STATUS` (reply to `PING`/`ADMIN_HEARTBEAT`) | status pill (green/amber/red) |
| projector → admin | `PROJECTOR_RACE_CHANGED`, `RACE_FINISHED {payload: session}` | admin updates selected race / records history |
| either | `SESSION_RESET` | both call reset helpers (`resetSessionData()`) |

Rules when changing sync:
- Add a new message type on **both** sides (`admin.js` switch ~L97 and `script.js` switch ~L74–160) and in `tools/test-projector-sync.mjs`.
- New persisted setting ⇒ update `DEFAULT_TOTE_SETTINGS`, `load/savePersistentOtherSettings`, `loadSessionData` + `resetSessionData` defaulting in `data.js`, the admin form in `admin.html`/`admin.js` (~L940 broadcast), and the projector apply function.
- Settings apply live during a race (volume, mute, **weather**); hazard density/pace take effect at the next race build. **Theme** applies at once when the projector is `READY`, otherwise it is queued (`ThemeManager.requestTheme`) and flushed by `setRaceState(READY)`.
- `theme` / `weather` are validated against `THEME_REGISTRY` / `WEATHER_PRESETS_META` in `data.js` (invalid ids fall back to defaults) and persist across `NEW SESSION` via `quacky_other_settings`. They travel in `OTHER_SETTINGS_UPDATED`; the projector applies them in `applySceneSettings()` (`script.js`).
- The projector locks admin-visible state via `setRaceState()` (`script.js:~212`); do not mutate `toteState` elsewhere.
- Built-in race ids are `race_1`…`race_8` → `RIVER_TRACKS[n-1]`; custom races get a hash-assigned `sceneryMap` (`ensureCustomSceneryMap`).

## Three.js performance rules (projector)

Target: a venue projector PC/laptop at steady 60 fps. Some current code predates these rules (e.g. `setPixelRatio(Math.min(dpr, 2))`, `PCFSoftShadowMap`, ±340 m shadow frustum at `script.js:~678–715`) — bring code toward them when touching it; never move away from them.

1. **Instance repeated riverbank props.** Trees, fences, reeds, rocks, bunting, lamps, bollards, etc. must be `THREE.InstancedMesh` (shared geometry + shared material, per-instance matrix/colour). Follow the chunked pattern at `river-world.js:~3606–3620` (per-chunk `boundingSphere` so frustum culling works in r180). Never add per-prop `Mesh` objects in loops; never clone materials per prop.
2. **Cap pixel ratio:** `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))` — also in the `resize` handlers (`script.js:~2173`, `~3135`).
3. **One shadow caster:** a single `DirectionalLight` with a **1024×1024** shadow map, its orthographic shadow camera sized tightly around the **ducks** (follow the lead pack; re-centre each frame/snapped). Scenery does not cast shadows (`castShadow=false`; receive-only where needed). Fill lights (`fillLight`) must not cast shadows. Existing blob `duckShadowTex` is acceptable as a cheap extra.
4. **No light farms at night/dusk.** Use `emissive` materials (+ `emissiveIntensity`, driven by `weatherState.emissiveMultiplier`) on windows, lamps, beacons, traffic bulbs, plus `THREE.FogExp2` for atmosphere (owned by `AtmosphereEngine`; water/riverbed shaders implement the same exp² fog via `uFogDensity`). Do not add `PointLight`/`SpotLight` per lamp or window; at most a couple of lights total beyond the sun/fill.
5. **Dispose on rebuild.** Whenever scenery/hazards/racers are rebuilt (`rebuildTrackLandscape()`, `generateTrackHazards()`, `initRacers()`, race change, `RiverWorld` clear paths): remove from parent, then `geometry.dispose()`, every `material.dispose()` (array-aware), every texture slot (`map`, `normalMap`, `emissiveMap`…) `.dispose()`, `InstancedMesh.dispose()`, and render targets/PMREM. Dispose only what you own — skip shared cached geometries/materials/textures (use the cache, don't re-create per rebuild). Cloned GLTF scenes via `SkeletonUtils` need materials disposed if cloned.
6. Per-frame (`animate()`): no allocations (`new Vector3/Color/Matrix4`) in hot loops — reuse scratch objects; update instance matrices only when changed and set `instanceMatrix.needsUpdate`; guard dev logging.
7. Keep `AgXToneMapping`, `SRGBColorSpace`, and the PMREM environment; new textures need `colorSpace = SRGBColorSpace` for colour maps (not for normal maps), anisotropy ≤ 8, and `RepeatWrapping` where tiled.

## Atmosphere & theme architecture

World geometry and atmosphere are separate. Nothing in a theme may touch sky, fog, lights, PMREM, or the water/riverbed materials.

**Weather presets** live in the `ATMOSPHERE_PRESETS` table in `js/atmosphere-engine.js` (sky colours, `fogColor/fogDensity`, sun/fill/hemi colours + intensities, `envIntensity`, `exposure`, water shallow/deep/reflectivity/chop/specular, `emissiveMultiplier`, rain/motes/lightning flags, `wind` 0..1 = foliage/reed sway strength, also published as `weatherState.wind`). To add a preset: add the table entry and an entry in `WEATHER_PRESETS_META` (`data.js`). `sunny` uses each track's own `RIVER_TRACKS` palette (`usesTrackPalette`); the others override it. Night/dusk glow comes from `emissiveIntensity` (never lights): themes receive `weatherState.emissiveMultiplier` in `update()`.

**Theme interface** (`ThemeManager.register(theme)` throws naming any missing member):

| Member | Contract |
|---|---|
| `id`, `label` | Unique id (matches `THEME_REGISTRY`), admin-visible label |
| `init(root, textureCache, coreMaterials)` | Once on activation. Parent everything under `root`; acquire textures via `textureCache.acquire(url, opts)` (shared, ref-counted); never dispose `coreMaterials`. May return a Promise (async GLB loads) |
| `build(ctx)` | Per race: `ctx = {track, profile, raceDistance, channel}`. Free the previous build first |
| `update(dt, elapsed, weatherState)` | Per frame; no allocations; only touch emissive when `weatherState.version` changes |
| `dispose()` | Free everything the theme owns (geometries, materials incl. arrays and all texture slots, InstancedMeshes, cache URLs) and remove its group |
| `getBridgePositions()` (optional) | Defaults to `[575, 1275, 2210]` |

**Adding a theme (e.g. Desert):** write `js/themes/desert-theme.js` that ends with `ThemeManager.register(DesertTheme)` and exposes `window.DesertTheme`; add `{id, label, script, factory}` to `THEME_REGISTRY` in `data.js`. No HTML or admin edits are needed (`index.html` loads each `script`; the admin select is built from the registry). Reuse `ThemeUtils`.

**Disposal when switching live:** weather switches allocate/free nothing (everything is built once in `AtmosphereEngine.init`). Race changes run the theme's `build()` which disposes the previous per-race geometry. Theme switches call `old.dispose()` then `new.init()` + `rebuildTrackLandscape()`. `tools/test-tracks.mjs` asserts `renderer.info.memory` is unchanged after weather cycles and forced theme rebuilds.

## Asset reuse rule

**Before writing procedural geometry or textures, reuse what exists.**
- Textures — `images/textures/`: `asphalt-road`, `british-brick`, `cliff-strata`, `cobble-towpath`, `cotswold-stone`, `meadow-grass` (+ `meadow-checkered`), `plaster-render`, `riverbed-pebbles`, `roof-slate`, `roof-terracotta`, `timber-bank` (each has a `-normal.jpg` except `meadow-checkered`), and `water-normal`. Load each once, share across materials, set wrap/repeat per use rather than duplicating textures. Fences/jetties → `timber-bank`; walls/bridges → `cotswold-stone`/`british-brick`; paths → `cobble-towpath`; roofs → `roof-*`.
- Models — `models/`: eight `*-duck.glb` (racers; loaded via `RACER_ASSETS` in `data.js`, Draco-compressed; 2048×1024 WebP atlases with 8 px UV-island gutters, so plain trilinear sampling is crack-free — do not re-add LOD-bias shader hacks; each also carries `Eyelid_L`/`Eyelid_R` morph-target meshes driven by `DuckBlinker` in `script.js`; pipeline in `tools/duck-assets/`), `rocks.glb`, `fish.glb`, `rainbow-trout.glb`, `bench.glb`. Use these (as `InstancedMesh` sources via merged geometry where repeated) instead of hand-built boulders, fish, benches.
- Only build procedural geometry when no existing asset fits; keep it low-poly, merged (`mergeGeometries`), and instanced. Do not add/rename/replace GLBs or textures without being asked; if a new third-party asset is added, update `ATTRIBUTIONS.md` and `APP_INFO.credits`.
- `tools/generate-monsters.mjs` / `export-glbs.html` / `validate-monsters.mjs` / `inspect-glb.mjs` are the GLB pipeline — use `inspect-glb.mjs` to check an asset before using it.

## Verification rule

Run the matching scripts from `tools/` after changes (Node scripts; run from repo root; start `node tools/serve.mjs` first if a script needs a server — read the script header for requirements):

| Change touches | Run |
|---|---|
| Admin settings (incl. theme/weather), tote math, rosters, `data.js` session/settings (`admin.html`, `admin.js`, `data.js`) | `node tools/test-admin-changes.mjs` and `node tools/test-other-settings.mjs` |
| Projector sync (BroadcastChannel messages, `localStorage` keys, `setRaceState`, `script.js` message switch) | `node tools/test-projector-sync.mjs` (+ both admin tests above) |
| Track rendering (`tracks.js`, `river-world.js`, `js/atmosphere-engine.js`, `js/themes/*`, track/scenery rebuild, camera) | `node tools/test-tracks.mjs` and `node tools/browser-test.mjs` |
| Anything broad, perf work, or before declaring done | all of the above; `tools/test-suite.html` can be opened in the browser for in-page checks |

Report failures verbatim; never skip, weaken, or delete a test to get green. If a test can't run (no browser/network for the CDN importmap), say so explicitly rather than claiming success.

## Conventions

- Plain ES2020 classic scripts + one module shim in `index.html`; no bundler, no npm install needed for the app. Don't introduce build steps.
- `river-world.js` and `script.js` are huge: use Grep/line-range Reads, never whole-file reads. Edit in place with small, targeted changes.
- `data.js` is shared by both pages — keep it DOM-free and free of Three.js dependencies (`tracks.js` uses `THREE.Vector3` and is only valid after `window.THREE` exists, i.e. on the projector).
- UK English, GBP (£) formatting, lane count is always 8.
