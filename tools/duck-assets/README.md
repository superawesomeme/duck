# Duck GLB pipeline (atlas padding + eyelids)

Reproduces the eight `models/*-duck.glb` files from the pre-padding sources. Not needed to run the app.
Needs: Python 3 + numpy + Pillow, and the global `gltf-transform` CLI (its bundled `sharp` / `draco3dgltf` are imported by `assemble.mjs`).

Work in an empty directory `W` (copy these scripts there), then, with `<colour>` in red orange yellow green blue purple grey white:

1. `mkdir -p W/raw W/orig/<colour> W/new/<colour>` and put the **original** unpadded GLBs in `git show 7a39e00:models/<colour>-duck.glb`.
2. `node extract.mjs <colour>` -> `orig/<colour>/img{0,1,2}.webp` (base colour, metal-rough, normal).
3. `gltf-transform copy <original>.glb raw/<colour>.glb` (decodes Draco).
4. `python3 repack.py <colour> 2048 1024 8` -> padded atlases `new/<colour>/{base,orm,normal}.png` + new `uv.npy`
   (every UV island gets its own rectangle with an 8 px gutter of its own edge colour; islands are only translated + uniformly scaled, never rotated, so the tangent-space normal map stays valid).
5. `python3 lids.py <colour>` -> `new/<colour>/lids.json` (finds the painted eyes, builds skin-coloured eyelid patches with 8 sweep morph targets).
   Also write the UVs as raw floats: `python3 -c "import numpy as n;n.load('new/<colour>/uv.npy').astype('<f4').tofile('new/<colour>/uv.f32')"`.
6. `node assemble.mjs <colour>` -> `new/<colour>.glb` (WebP textures q90, Draco body; scale/origin/vertex order untouched).

Runtime blinking lives in `script.js` (`DuckBlinker`).
