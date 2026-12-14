/**
 * tokyo-theme.js — "Tokyo": a neon city on the Sumida. Glass/office skyscrapers with lit windows, a Tokyo Tower and a Skytree on the
 * skyline, Mt Fuji in the haze, neon signs and billboards, traditional wooden machiya, a pagoda, shrine halls and torii gates,
 * cherry blossom (sakura) lining the promenade, paper lanterns, street lamps, utility poles, moving traffic and a commuter train.
 *
 * Implements the theme contract documented in theme-manager.js. Repeated props are chunked InstancedMeshes (shared geometry +
 * material), geometry and materials are created once in init() and released in dispose(). No lights: windows, signs and lamps are
 * emissive and scaled by weatherState.emissiveMultiplier. Wind sway (sakura crowns, lanterns, banners) is a vertex-shader patch.
 */
(function (global) {
    'use strict';

    const U = global.ThemeUtils;
    const { createSeededRandom, normalizeForMerge, mergeParts, hexToLinear, makeColoredBox, makeColoredCyl, makeColoredSphere, makeCanvasTexture } = U;
    const CHUNK_LENGTH = 825;
    const BRIDGES = [575, 1275, 2210];
    const ROAD_OFF = 122;           // road centre line (m from the river centre line)
    const ROAD_Y = 5.2;
    const PROM_Y = 5.6;

    const C = {
        concrete: 0xaeb3ba, concreteDark: 0x8d929a, asphalt: 0x3c4047, pavers: 0xbba58a, grass: 0x5f9a45, plaster: 0xf0e8d6, timber: 0x4b3a2d,
        tile: 0x38424e, red: 0xd2381f, redDark: 0x9a2418, gold: 0xe8b73a, black: 0x1d1f23, white: 0xf5f5f0, pink: 0xee86b0, pinkLight: 0xf6adc9,
        pinkDeep: 0xdf6a98, trunk: 0x5a4030, indigo: 0x2a3566, steel: 0xb9c0c8
    };
    const rgb = (hex, k) => { const c = hexToLinear(hex); k = k || 1; return [c[0] * k, c[1] * k, c[2] * k]; };

    // ---- helpers ------------------------------------------------------------------------------------
    function flatMesh(tris, centre, colorFn) {
        const pos = [];
        for (const t of tris) {
            let [a, b, c] = t;
            const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
            const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            const mx = (a[0] + b[0] + c[0]) / 3 - centre[0], my = (a[1] + b[1] + c[1]) / 3 - centre[1], mz = (a[2] + b[2] + c[2]) / 3 - centre[2];
            if (nx * mx + ny * my + nz * mz < 0) { const t2 = b; b = c; c = t2; }
            pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        return normalizeForMerge(g, colorFn);
    }
    function frustum(wb, db, wt, dt, h, hex, y0, shade) {
        y0 = y0 || 0;
        const b = [[-wb / 2, y0, -db / 2], [wb / 2, y0, -db / 2], [wb / 2, y0, db / 2], [-wb / 2, y0, db / 2]];
        const t = [[-wt / 2, y0 + h, -dt / 2], [wt / 2, y0 + h, -dt / 2], [wt / 2, y0 + h, dt / 2], [-wt / 2, y0 + h, dt / 2]];
        const tris = [];
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tris.push([b[i], b[j], t[j]], [b[i], t[j], t[i]]); }
        tris.push([t[0], t[1], t[2]], [t[0], t[2], t[3]]);
        const col = hexToLinear(hex), k = shade || 1;
        return flatMesh(tris, [0, y0 + h * 0.5, 0], () => [col[0] * k, col[1] * k, col[2] * k]);
    }
    const box = (w, h, d, hex, x, y, z, ry) => makeColoredBox(w, h, d, hex, x, y, z, 0, ry || 0, 0);

    /**
     * Box whose side faces carry facade UVs in metres (u: horizontal metres / tile, v: world-y metres / tile, so floors line up
     * across stacked tiers) and whose top/bottom use the facade texture's plain wall cell. `tint` = vertex colour.
     */
    function facadeBox(w, h, d, x, y, z, tile, tintHex, ry) {
        const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
        const uv = g.attributes.uv, nrm = g.attributes.normal, pos = g.attributes.position;
        for (let i = 0; i < uv.count; i++) {
            const ny = Math.abs(nrm.getY(i)), nx = Math.abs(nrm.getX(i));
            const py = pos.getY(i) + y;
            if (ny > 0.5) uv.setXY(i, 0.012, 0.012);
            else if (nx > 0.5) uv.setXY(i, (pos.getZ(i) + z) / tile, py / tile);
            else uv.setXY(i, (pos.getX(i) + x) / tile, py / tile);
        }
        if (ry) g.rotateY(ry);
        g.translate(x, y, z);
        const col = hexToLinear(tintHex === undefined ? 0xffffff : tintHex);
        const out = normalizeForMerge(g, () => col);
        return out;
    }
    /** Plain box (no facade) using the wall cell UV so it can share a facade material. */
    function plainFacadeBox(w, h, d, hex, x, y, z) {
        const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.012, 0.012);
        g.translate(x, y, z);
        const col = hexToLinear(hex);
        return normalizeForMerge(g, () => col);
    }

    // ---- textures (procedural; no existing asset is a window grid) -------------------------------------
    /** Returns { map, emissive } canvas textures for a facade style. One tile = 32 m x 32 m, 8 x 8 window cells of 4 m. */
    function createFacadeTextures(style, seed) {
        const rng = createSeededRandom(seed);
        const S = 512, N = 8, cell = S / N;
        const wall = { glass: '#506a7e', office: '#b9bcc0', resid: '#d9cdb6', dark: '#262c36' }[style];
        const glass = { glass: ['#2f6b8f', '#9ed7ee'], office: ['#26394a', '#6a8aa4'], resid: ['#3b4f64', '#a4bcd0'], dark: ['#0f1722', '#44607c'] }[style];
        const lit = [];
        for (let r = 0; r < N; r++) { lit.push([]); for (let c = 0; c < N; c++) lit[r].push(rng() < 0.34); }
        const draw = (ctx, emissivePass) => {
            ctx.fillStyle = emissivePass ? '#000000' : wall;
            ctx.fillRect(0, 0, S, S);
            for (let r = 0; r < N; r++) {
                for (let c = 0; c < N; c++) {
                    const x = c * cell, y = r * cell;
                    // keep the top-left wall cell clean: roofs / plain boxes sample uv (0.012, 0.012) = bottom-left of the tile
                    const margin = style === 'glass' || style === 'dark' ? 3 : style === 'office' ? 6 : 9;
                    const wx = x + margin, wy = y + (style === 'office' ? cell * 0.28 : margin), ww = cell - margin * 2, wh = style === 'office' ? cell * 0.44 : cell - margin * 2;
                    if (r === N - 1 && c === 0) continue; // canvas bottom-left cell = uv (0,0) corner: plain wall
                    if (emissivePass) {
                        if (lit[r][c]) { ctx.fillStyle = (rng() > 0.25) ? '#ffe9a8' : '#bfe6ff'; ctx.fillRect(wx, wy, ww, wh); }
                    } else {
                        const gr = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
                        gr.addColorStop(0, glass[0]); gr.addColorStop(1, glass[1]);
                        ctx.fillStyle = gr; ctx.fillRect(wx, wy, ww, wh);
                        if (style === 'resid') { ctx.fillStyle = '#7d7468'; ctx.fillRect(x + 4, y + cell - 12, cell - 8, 6); }   // balcony rail
                        if (style === 'glass') { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(wx, wy, ww, 4); }
                    }
                }
            }
        };
        const mk = (emissivePass) => makeCanvasTexture(S, S, (ctx) => { rng(); draw(ctx, emissivePass); }, 1, 1, 8);
        // identical lit pattern for both passes: re-seed by redrawing with the same `lit` table (rng used only for hue)
        return { map: mk(false), emissive: mk(true) };
    }

    /** 4 x 2 atlas of neon signs (each cell 512 x 256), drawn as map AND emissive map. */
    function createNeonAtlas() {
        const words = [['RAMEN', '#ff4f9a'], ['KARAOKE', '#35e0ff'], ['SUSHI', '#ffd23f'], ['QUACK!', '#7dff6a'], ['HOTEL', '#ff8c3a'], ['GAME', '#b57bff'], ['IZAKAYA', '#ff4d4d'], ['TOKYO', '#3fffd0']];
        return makeCanvasTexture(1024, 1024, (ctx, w, h) => {
            ctx.fillStyle = '#0b0d16';
            ctx.fillRect(0, 0, w, h);
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            for (let i = 0; i < 8; i++) {
                const cx = (i % 2) * 512, cy = Math.floor(i / 2) * 256;
                const [text, col] = words[i];
                ctx.fillStyle = '#141826'; ctx.fillRect(cx + 8, cy + 8, 496, 240);
                ctx.lineWidth = 6; ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22;
                ctx.strokeRect(cx + 22, cy + 22, 468, 212);
                let size = 120;
                ctx.font = `bold ${size}px "Arial Black", Impact, sans-serif`;
                while (ctx.measureText(text).width > 410 && size > 40) { size -= 6; ctx.font = `bold ${size}px "Arial Black", Impact, sans-serif`; }
                ctx.fillStyle = col; ctx.fillText(text, cx + 256, cy + 130);
                ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.55; ctx.fillText(text, cx + 256, cy + 130); ctx.globalAlpha = 1;
            }
        }, 1, 1, 8);
    }

    // ---- geometries ---------------------------------------------------------------------------------------
    /** Skyscraper variants: { geo, mat } built from stacked facade boxes + rooftop kit. Dimensions in metres, base at y=0, faces +z = front. */
    function createTowerGeos() {
        const out = {};
        const roofKit = (parts, w, d, top, rng) => {
            parts.push(plainFacadeBox(w * 0.42, 3.2, d * 0.40, 0x6c727b, (rng() - 0.5) * w * 0.2, top + 1.6, (rng() - 0.5) * d * 0.2));
            parts.push(plainFacadeBox(w * 0.16, 2.2, d * 0.16, 0x4b5058, w * 0.28, top + 1.1, -d * 0.2));
        };
        const specs = [
            // [key, material, width, depth, height, kind]
            ['towerGlassA', 'facGlass', 44, 44, 230, 'slab'], ['towerGlassB', 'facGlass', 36, 52, 300, 'crown'], ['towerGlassC', 'facGlass', 30, 30, 360, 'spire'],
            ['towerOfficeA', 'facOffice', 52, 34, 160, 'slab'], ['towerOfficeB', 'facOffice', 40, 40, 210, 'stepped'], ['towerOfficeC', 'facOffice', 64, 30, 110, 'slab'],
            ['towerDarkA', 'facDark', 34, 34, 280, 'crown'], ['towerDarkB', 'facDark', 46, 28, 190, 'stepped'],
            ['towerResA', 'facResid', 56, 28, 96, 'slab'], ['towerResB', 'facResid', 30, 30, 120, 'slab'], ['midA', 'facOffice', 28, 22, 48, 'slab'],
            ['midB', 'facResid', 34, 24, 62, 'slab'], ['shopA', 'facResid', 22, 18, 26, 'slab'], ['shopB', 'facOffice', 26, 20, 32, 'slab']
        ];
        const tile = 32;
        let seed = 11;
        for (const [key, mat, w, d, h, kind] of specs) {
            const rng = createSeededRandom(seed += 7);
            const parts = [];
            const tint = [0xffffff, 0xf2f6ff, 0xfff6ea, 0xeaf2f8][Math.floor(rng() * 4)];
            if (kind === 'stepped') {
                const h1 = h * 0.62, h2 = h * 0.26;
                parts.push(facadeBox(w, h1, d, 0, h1 / 2, 0, tile, tint));
                parts.push(facadeBox(w * 0.72, h2, d * 0.72, 0, h1 + h2 / 2, 0, tile, tint));
                parts.push(facadeBox(w * 0.46, h - h1 - h2, d * 0.46, 0, h1 + h2 + (h - h1 - h2) / 2, 0, tile, tint));
                roofKit(parts, w * 0.46, d * 0.46, h, rng);
            } else if (kind === 'crown') {
                parts.push(facadeBox(w, h, d, 0, h / 2, 0, tile, tint));
                parts.push(plainFacadeBox(w * 1.04, 3, d * 1.04, 0x2b3038, 0, h + 1.5, 0));
                parts.push(frustum(w * 0.8, d * 0.8, w * 0.35, d * 0.35, 20, 0x7e8792, h + 3));
                parts.push(makeColoredCyl(0.5, 0.7, 40, 6, 0xc9ced4, 0, h + 43, 0));
                parts.push(makeColoredSphere(1.2, 0, 0xff3b30, 1, 1, 1, 0, h + 63, 0));
            } else if (kind === 'spire') {
                parts.push(facadeBox(w, h * 0.86, d, 0, h * 0.43, 0, tile, tint));
                const top = h * 0.86;
                parts.push(frustum(w, d, w * 0.5, d * 0.5, h * 0.14, 0x9fb8c8, top));
                parts.push(makeColoredCyl(0.4, 0.8, 70, 6, 0xdfe4e8, 0, h + 35, 0));
                parts.push(makeColoredSphere(1.3, 0, 0xff3b30, 1, 1, 1, 0, h + 71, 0));
            } else {
                parts.push(facadeBox(w, h, d, 0, h / 2, 0, tile, tint));
                roofKit(parts, w, d, h, rng);
                if (h > 120) { parts.push(makeColoredCyl(0.35, 0.5, 26, 6, 0xc9ced4, w * 0.25, h + 13, 0)); parts.push(makeColoredSphere(1.0, 0, 0xff3b30, 1, 1, 1, w * 0.25, h + 26.5, 0)); }
            }
            out[key] = { geo: mergeParts(parts), mat, w, d, h };
        }
        return out;
    }

    function createMachiya() {
        const parts = [];
        parts.push(box(14, 6.5, 16, C.plaster, 0, 3.25, 0));
        parts.push(box(14.3, 0.5, 16.3, C.timber, 0, 0.25, 0));                         // plinth
        for (let i = 0; i < 17; i++) parts.push(box(0.28, 5.4, 0.28, C.timber, -6.4 + i * 0.8, 3.2, 8.12));   // front lattice (koshi)
        parts.push(box(14.2, 0.5, 0.4, C.timber, 0, 6.0, 8.15));
        parts.push(box(3.0, 4.8, 0.3, C.indigo, 3.6, 3.7, 8.35));                      // noren curtain
        parts.push(frustum(17, 19.4, 15, 18.6, 1.2, C.tile, 6.4));                     // lower eaves roof
        parts.push(box(12.2, 5.4, 13.4, C.plaster, 0, 9.9, -0.4));
        for (let i = 0; i < 3; i++) { parts.push(box(2.8, 3.0, 0.3, C.timber, -3.6 + i * 3.6, 10.2, 6.5)); parts.push(box(2.4, 2.6, 0.2, 0xf6efd8, -3.6 + i * 3.6, 10.2, 6.65)); }
        parts.push(frustum(16.6, 18.8, 2.4, 14.6, 5.2, C.tile, 12.6));                  // hip roof with deep eaves
        parts.push(box(2.4, 0.5, 14.6, 0x56626e, 0, 17.9, 0));
        return mergeParts(parts);
    }

    function createPagoda() {
        const parts = [];
        parts.push(box(15, 1.4, 15, C.concreteDark, 0, 0.7, 0));
        let y = 1.4;
        for (let i = 0; i < 5; i++) {
            const w = 8.6 - i * 1.15, wallH = 4.4;
            parts.push(box(w, wallH, w, C.plaster, 0, y + wallH / 2, 0));
            for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box(0.55, wallH, 0.55, C.red, sx * w / 2, y + wallH / 2, sz * w / 2));
            parts.push(box(w + 0.1, 0.45, w + 0.1, C.redDark, 0, y + wallH, 0));
            parts.push(frustum(w + 7.4, w + 7.4, w * 0.30, w * 0.30, 2.6, 0x3d4a42, y + wallH, 1.0));
            parts.push(frustum(w + 7.8, w + 7.8, w + 7.2, w + 7.2, 0.35, C.gold, y + wallH - 0.05));
            y += wallH + 2.45;
        }
        parts.push(makeColoredCyl(0.35, 0.6, 9, 6, C.gold, 0, y + 4.0, 0));
        for (let i = 0; i < 6; i++) parts.push(makeColoredCyl(1.5 - i * 0.2, 1.5 - i * 0.2, 0.25, 10, C.gold, 0, y + 1.0 + i * 1.2, 0));
        return mergeParts(parts);
    }

    function createShrineHall() {
        const parts = [];
        parts.push(box(34, 2.2, 28, C.concreteDark, 0, 1.1, 0));
        for (let i = 0; i < 5; i++) parts.push(box(10 - i * 0.2, 0.55, 2.2, C.concrete, 0, 0.3 + i * 0.4, 15.2 - i * 0.2));  // steps
        parts.push(box(26, 8, 18, C.plaster, 0, 6.2, 0));
        for (let i = -4; i <= 4; i++) parts.push(box(0.8, 8, 0.8, C.red, i * 3.0, 6.2, 9.4));
        parts.push(box(26.4, 0.9, 1.0, C.redDark, 0, 10.2, 9.5));
        parts.push(box(20, 5.4, 0.5, 0x2a2224, 0, 5.0, 9.2));
        parts.push(frustum(38, 30, 3, 24, 11, 0x363f48, 10.4, 1.0));
        parts.push(box(2.6, 1.4, 25, 0x56626e, 0, 21.9, 0));
        for (const s of [-1, 1]) { parts.push(box(0.8, 3.2, 0.8, C.gold, 0, 23.2, s * 12.4, 0.4)); parts.push(box(0.8, 3.2, 0.8, C.gold, 0, 23.2, s * 12.4, -0.4)); }
        return mergeParts(parts);
    }

    function createTorii() {
        const parts = [];
        for (const s of [-1, 1]) {
            parts.push(makeColoredCyl(0.85, 1.0, 13, 8, C.red, s * 7.6, 6.5, 0));
            parts.push(makeColoredCyl(1.15, 1.15, 0.8, 8, C.black, s * 7.6, 0.4, 0));
        }
        parts.push(box(19.6, 1.0, 1.0, C.red, 0, 10.0, 0));                // nuki
        parts.push(box(22.6, 1.4, 1.9, C.black, 0, 13.3, 0));               // kasagi (black top)
        parts.push(box(23.4, 0.5, 2.1, C.black, 0, 14.2, 0));
        parts.push(box(22.0, 1.0, 1.6, C.red, 0, 12.2, 0));                // shimaki
        parts.push(box(2.0, 2.4, 0.5, C.gold, 0, 10.9, 0.6));              // name plaque
        return mergeParts(parts);
    }

    function createStoneLantern() {
        return mergeParts([
            box(1.6, 0.5, 1.6, C.concreteDark, 0, 0.25, 0), makeColoredCyl(0.3, 0.38, 2.2, 6, C.concrete, 0, 1.6, 0),
            box(1.5, 1.2, 1.5, C.concrete, 0, 3.2, 0), frustum(2.6, 2.6, 0.4, 0.4, 1.2, C.concreteDark, 3.8), makeColoredSphere(0.4, 0, C.concreteDark, 1, 1, 1, 0, 5.2, 0)
        ]);
    }

    function createLanternGlow() { // glowing core of the stone lantern (emissive)
        return box(0.9, 0.8, 0.9, 0xffd28a, 0, 3.2, 0);
    }

    function createChochin() {   // red paper lantern, ~1 m
        const g = new THREE.SphereGeometry(0.5, 10, 8);
        g.scale(1, 1.25, 1);
        return mergeParts([
            normalizeForMerge(g, (x, y) => rgb(y > 0.1 ? 0xff5a38 : 0xff3a22, 1.0)),
            makeColoredCyl(0.28, 0.28, 0.1, 8, C.black, 0, 0.64, 0), makeColoredCyl(0.28, 0.28, 0.1, 8, C.black, 0, -0.64, 0)
        ]);
    }

    function createSakura(seed, big) {
        const rng = createSeededRandom(seed);
        const parts = [];
        // gnarled trunk: leaning tapered segments with two forks
        const segs = 6;
        let tx = 0;
        for (let s = 0; s < segs; s++) {
            const t0 = s / segs, t1 = (s + 1) / segs;
            const x0 = 0.07 * t0 * t0, x1 = 0.07 * t1 * t1;
            const g = new THREE.CylinderGeometry(0.036 - 0.016 * t1, 0.036 - 0.016 * t0, 0.42 / segs, 7, 1, true);
            g.rotateZ(-Math.atan2(x1 - x0, 0.42 / segs));
            g.translate((x0 + x1) / 2, (t0 + t1) / 2 * 0.42, 0);
            parts.push(normalizeForMerge(g, () => rgb(s % 2 ? C.trunk : 0x4a3426)));
            tx = x1;
        }
        for (const a of [0.5, 2.7, 4.4]) {
            const limb = new THREE.CylinderGeometry(0.01, 0.022, 0.26, 5, 1, true);
            limb.translate(0, 0.13, 0); limb.rotateZ(-0.7); limb.rotateY(a); limb.translate(tx, 0.40, 0);
            parts.push(normalizeForMerge(limb, () => rgb(C.trunk)));
        }
        const cols = [C.pink, C.pinkLight, C.pinkDeep, 0xf49bbd];
        const lobes = [[0, 0, 0.62, 0.25], [0.8, 0.2, 0.60, 0.20], [2.6, 0.2, 0.63, 0.21], [4.2, 0.22, 0.58, 0.20]];
        const ring = big ? 9 : 6;
        for (let i = 0; i < ring; i++) lobes.push([i * Math.PI * 2 / ring + rng() * 0.4, 0.30 + rng() * 0.06, 0.50 + rng() * 0.10, 0.17 + rng() * 0.04]);
        for (let i = 0; i < lobes.length; i++) {
            const [ang, rad, ly, size] = lobes[i];
            const g = new THREE.IcosahedronGeometry(size, 1);
            const pa = g.attributes.position, seen = new Map();
            for (let v = 0; v < pa.count; v++) {
                const key = pa.getX(v).toFixed(4) + '|' + pa.getY(v).toFixed(4) + '|' + pa.getZ(v).toFixed(4);
                let j = seen.get(key);
                if (j === undefined) { j = 0.85 + rng() * 0.30; seen.set(key, j); }
                pa.setXYZ(v, pa.getX(v) * j, pa.getY(v) * j, pa.getZ(v) * j);
            }
            g.scale(1, 0.8, 1);
            g.translate(Math.cos(ang) * rad + tx, ly, Math.sin(ang) * rad);
            const base = rgb(cols[i % cols.length]);
            parts.push(normalizeForMerge(g, (x, y) => { const k = 0.82 + 0.3 * THREE.MathUtils.clamp((y - (ly - size)) / (size * 2), 0, 1); return [base[0] * k, base[1] * k, base[2] * k]; }));
        }
        return mergeParts(parts);
    }

    function createPetalPatch() {
        const g = new THREE.CircleGeometry(0.6, 10);
        g.rotateX(-Math.PI / 2);
        return normalizeForMerge(g, (x, y, z) => rgb(Math.hypot(x, z) > 0.35 ? C.pinkLight : C.pink, 1.0));
    }

    function createStreetLamp() {
        return mergeParts([
            makeColoredCyl(0.35, 0.5, 15, 6, 0x59606a, 0, 7.5, 0),
            box(0.4, 0.4, 5.2, 0x59606a, 0, 14.7, 2.2),
            box(1.2, 0.5, 2.2, 0xdde4ea, 0, 14.3, 4.6)
        ]);
    }
    function createLampGlow() { return box(1.0, 0.25, 1.9, 0xfff0c8, 0, 14.0, 4.6); }

    function createUtilityPole() {
        return mergeParts([
            makeColoredCyl(0.4, 0.55, 22, 6, 0x7b6f64, 0, 11, 0),
            box(7.0, 0.35, 0.35, 0x5a5048, 0, 20.6, 0), box(5.4, 0.35, 0.35, 0x5a5048, 0, 18.4, 0),
            makeColoredCyl(1.0, 1.0, 2.6, 8, 0x8c9096, 1.4, 16.2, 0.9)         // pole transformer
        ]);
    }
    function createWires() { // three wires along +z, unit length (scale z = span)
        return mergeParts([box(0.08, 0.08, 1, 0x1a1a1a, -3.2, 20.5, 0.5), box(0.08, 0.08, 1, 0x1a1a1a, 3.2, 20.5, 0.5), box(0.08, 0.08, 1, 0x1a1a1a, 0, 18.3, 0.5)]);
    }

    function createCar() {
        return mergeParts([
            box(5.6, 1.5, 12.5, 0xffffff, 0, 1.55, 0), box(4.8, 1.35, 6.4, 0xffffff, 0, 2.9, -0.6),
            box(4.9, 0.9, 5.8, 0x1c2733, 0, 2.95, -0.6), box(5.7, 0.55, 12.6, 0x303338, 0, 0.55, 0),
            box(1.0, 0.7, 0.4, 0xffeeb0, -1.8, 1.7, 6.3), box(1.0, 0.7, 0.4, 0xffeeb0, 1.8, 1.7, 6.3),
            box(1.0, 0.7, 0.4, 0xff2a2a, -1.8, 1.7, -6.3), box(1.0, 0.7, 0.4, 0xff2a2a, 1.8, 1.7, -6.3),
            box(2.2, 0.5, 1.2, 0xfff3c0, 0, 3.7, -0.6)                               // roof lamp
        ]);
    }

    function createTrainCar() {
        return mergeParts([
            box(26, 5.2, 4.6, 0xe9edf2, 0, 3.0, 0), box(26.1, 1.0, 4.65, 0x1e5fae, 0, 2.2, 0), box(26.1, 0.5, 4.65, 0xf2b01f, 0, 1.5, 0),
            box(24.5, 1.7, 4.7, 0x1d2a3a, 0, 4.1, 0), box(26, 0.5, 3.6, 0x9aa3ad, 0, 5.7, 0),
            box(2.6, 0.4, 3.6, 0x6b737c, 5, 6.1, 0), box(2.6, 0.4, 3.6, 0x6b737c, -5, 6.1, 0)
        ]);
    }

    function createMountFuji() {
        const prof = [[0, 1.0], [0.07, 0.93], [0.16, 0.80], [0.30, 0.58], [0.48, 0.34], [0.72, 0.14], [1.0, 0.0]];
        const pts = prof.map(([r, y]) => new THREE.Vector2(r, y));
        const g = new THREE.LatheGeometry(pts.reverse(), 24);
        return normalizeForMerge(g, (x, y) => y > 0.74 ? rgb(0xf4f6fa) : (y > 0.66 ? rgb(0xb9c3d4) : rgb(0x6f86a8, 0.9 + 0.2 * y)));
    }

    function createTokyoTower() {
        const parts = [];
        const sections = [[0, 0.30, 0.13, 0xe0431e], [0.30, 0.60, 0.22, 0xf4f4f0], [0.60, 0.80, 0.13, 0xe0431e], [0.80, 0.92, 0.07, 0xf4f4f0]];
        // lattice approximated by four tapering legs + cross bands
        const wBase = 1.0;
        const wAt = (t) => wBase * Math.pow(1 - Math.min(t, 0.95), 1.55) * 0.9 + 0.04;
        for (let i = 0; i < 10; i++) {
            const t0 = i / 10 * 0.92, t1 = (i + 1) / 10 * 0.92, w0 = wAt(t0), w1 = wAt(t1);
            const col = (i % 2) ? 0xf4f4f0 : 0xe0431e;
            parts.push(frustum(w0, w0, w1, w1, (t1 - t0) * 6, col, t0 * 6, 1.0));
        }
        parts.push(box(0.9, 0.12, 0.9, 0xe0431e, 0, 6 * 0.31, 0));
        parts.push(box(0.62, 0.10, 0.62, 0xe0431e, 0, 6 * 0.64, 0));
        parts.push(makeColoredCyl(0.014, 0.05, 1.3, 6, 0xf4f4f0, 0, 6 * 0.92 + 0.6, 0));
        parts.push(makeColoredSphere(0.025, 0, 0xff3b30, 1, 1, 1, 0, 6 * 0.92 + 1.3, 0));
        return mergeParts(parts);
    }
    function createSkytree() {
        const parts = [];
        const rings = [[0, 0.22, 0.12], [0.22, 0.55, 0.075], [0.55, 0.80, 0.05]];
        for (const [a, b, r] of rings) parts.push(makeColoredCyl(r * 0.78, r, (b - a) * 6, 8, 0xcdd5dc, 0, (a + b) / 2 * 6, 0));
        parts.push(makeColoredCyl(0.19, 0.19, 0.16, 12, 0xdfe6ec, 0, 0.58 * 6, 0));
        parts.push(makeColoredCyl(0.22, 0.22, 0.12, 12, 0xdfe6ec, 0, 0.68 * 6, 0));
        parts.push(makeColoredCyl(0.012, 0.04, 1.2, 6, 0xcdd5dc, 0, 0.80 * 6 + 0.6, 0));
        return mergeParts(parts);
    }

    function createNobori() {   // tall thin banner on a pole
        const pole = makeColoredCyl(0.04, 0.05, 1.0, 5, 0x6b5a48, 0, 0.5, 0);
        const g = new THREE.PlaneGeometry(0.16, 0.74);
        g.translate(0.10, 0.60, 0);
        return mergeParts([pole, normalizeForMerge(g, (x, y) => rgb(y > 0.8 ? 0xf5f5f0 : 0xd63a24))]);
    }

    function createRoadDash() { return box(1, 1, 1, 0xf2f2ea, 0, 0.5, 0); }
    function createUnitBox() { return box(1, 1, 1, 0xffffff, 0, 0.5, 0); }

    // sign planes: unit sizes baked, uv rect of atlas cell `i`; rotated => vertical text
    function createSignGeo(i, w, h, rotated) {
        const u0 = (i % 2) * 0.5, v0 = 1 - (Math.floor(i / 2) + 1) * 0.25;
        const g = new THREE.PlaneGeometry(w, h);
        const uv = g.attributes.uv;
        for (let k = 0; k < uv.count; k++) {
            let u = uv.getX(k), v = uv.getY(k);
            if (rotated) { const t = u; u = 1 - v; v = t; }
            uv.setXY(k, u0 + u * 0.5, v0 + v * 0.25);
        }
        g.translate(0, h / 2, 0);
        g.computeVertexNormals();
        // normalizeForMerge-compatible attributes
        const col = new Float32Array(g.attributes.position.count * 3).fill(1);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        return g;
    }

    // ---- terrain cross-section -------------------------------------------------------------------------------
    const SECTIONS = [
        { off: 59.0,  y: -4.5,  col: rgb(0x6d737c), jitter: 0.03 },
        { off: 60.4,  y: 0.7,   col: rgb(0x8f959d), jitter: 0.04 },         // quay wall face
        { off: 61.6,  y: PROM_Y - 0.1, col: rgb(0xb4b9c0), jitter: 0.03 },   // wall top
        { off: 70.0,  y: PROM_Y, col: rgb(0xb59f84), jitter: 0.10 },         // paved promenade
        { off: 97.0,  y: PROM_Y, col: rgb(0xc2ad90), jitter: 0.10 },
        { off: 98.5,  y: PROM_Y - 0.3, col: rgb(0x8a8f96), jitter: 0.03 },   // kerb
        { off: 104.0, y: ROAD_Y, col: rgb(0x33373e), jitter: 0.03 },         // carriageway
        { off: 140.0, y: ROAD_Y, col: rgb(0x383c43), jitter: 0.03 },
        { off: 142.0, y: ROAD_Y + 0.25, col: rgb(0x9a9c9f), jitter: 0.04 },  // pavement
        { off: 152.0, y: ROAD_Y + 0.25, col: rgb(0x9c9ea1), jitter: 0.05 },
        { off: 154.0, y: ROAD_Y, col: rgb(0x61666d), jitter: 0.06 },         // city ground
        { off: 420.0, y: ROAD_Y + 0.4, col: rgb(0x595e66), jitter: 0.08 },
        { off: 800.0, y: ROAD_Y + 1.0, col: rgb(0x535960), jitter: 0.08 },
        { off: 1150.0, y: 14, col: rgb(0x4d7a48), jitter: 0.10 },            // wooded hills on the horizon
        { off: 1450.0, y: 70, col: rgb(0x436f43), jitter: 0.10 },
        { off: 1700.0, y: 40, col: rgb(0x547d50), jitter: 0.08 }
    ];
    const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    function relief(off, z, side) {
        return smooth(1000, 1400, off) * (10 * Math.sin(z * 0.011 + off * 0.01 + side) + 7 * Math.sin(z * 0.029 - off * 0.006));
    }
    function terrainY(off, z, side) {
        let i = 0;
        while (i < SECTIONS.length - 2 && off > SECTIONS[i + 1].off) i++;
        const a = SECTIONS[i], b = SECTIONS[i + 1];
        const t = Math.min(1, Math.max(0, (off - a.off) / (b.off - a.off)));
        return a.y + (b.y - a.y) * t + relief(off, z, side);
    }

    // ---- theme -----------------------------------------------------------------------------------------------
    class TokyoThemeImpl {
        constructor() {
            this.id = 'tokyo';
            this.label = 'Tokyo';
            this._reset();
        }

        _reset() {
            this.group = null; this.surfaceGroup = null; this.sceneryGroup = null; this.bridgesGroup = null; this.trafficGroup = null;
            this.textureCache = null; this.geos = null; this.mats = null; this.towers = null; this.glow = []; this._glowVersion = -1;
            this.wind = { uWindTime: { value: 0 }, uWind: { value: 0.35 } };
            this.terrainMesh = null; this.bridgeGeo = null; this.ownedTextures = [];
            this.profile = null; this.carMesh = null; this.cars = []; this.trainMesh = null; this.train = null; this._dummy = null; this._color = null;
        }

        init(root, textureCache) {
            this.textureCache = textureCache;
            this.group = new THREE.Group();
            this.group.name = 'theme-tokyo';
            this.surfaceGroup = new THREE.Group(); this.sceneryGroup = new THREE.Group();
            this.bridgesGroup = new THREE.Group(); this.trafficGroup = new THREE.Group();
            this.group.add(this.surfaceGroup, this.bridgesGroup, this.sceneryGroup, this.trafficGroup);
            root.add(this.group);
            this._dummy = new THREE.Object3D();
            this._color = new THREE.Color();

            const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.4 }, o));
            const facade = (style, seed, base, glow) => {
                const t = createFacadeTextures(style, seed);
                this.ownedTextures.push(t.map, t.emissive);
                const m = std({ map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: base, roughness: style === 'glass' || style === 'dark' ? 0.35 : 0.8, metalness: style === 'glass' ? 0.25 : 0.0 });
                this.glow.push({ mat: m, base, glow });
                return m;
            };
            const atlas = createNeonAtlas();
            this.ownedTextures.push(atlas);
            this.mats = {
                terrain: std({ roughness: 1.0, envMapIntensity: 0.25 }),
                solid: std({}),
                facGlass: facade('glass', 3, 0.0, 1.6), facOffice: facade('office', 5, 0.0, 1.5), facDark: facade('dark', 7, 0.0, 1.8), facResid: facade('resid', 9, 0.0, 1.3),
                neon: new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: 0.55, side: THREE.DoubleSide, roughness: 0.6, vertexColors: true }),
                lamp: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffe2a0, emissiveIntensity: 0.1, roughness: 0.5 }),
                chochin: U.applyWindSway(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xff6a2a, emissiveIntensity: 0.25, roughness: 0.6 }), this.wind, 'clamp(0.5 - position.y * 0.5, 0.0, 1.0)', 1.6, 'chochin'),
                crown: U.applyWindSway(std({ side: THREE.DoubleSide, roughness: 0.9 }), this.wind, 'clamp(position.y * 1.6 - 0.15, 0.0, 1.0)', 1.5, 'sakura'),
                banner: U.applyWindSway(std({ side: THREE.DoubleSide }), this.wind, 'clamp(position.x * 5.0, 0.0, 1.0)', 5.0, 'nobori'),
                train: std({}), car: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 })
            };
            this.glow.push({ mat: this.mats.neon, base: 0.55, glow: 1.5 }, { mat: this.mats.lamp, base: 0.1, glow: 2.2 }, { mat: this.mats.chochin, base: 0.25, glow: 1.8 });

            this.towers = createTowerGeos();
            const geos = {
                machiya: createMachiya(), pagoda: createPagoda(), shrine: createShrineHall(), torii: createTorii(), toro: createStoneLantern(), toroGlow: createLanternGlow(),
                chochin: createChochin(), sakura: createSakura(1201, false), sakuraBig: createSakura(2203, true), petals: createPetalPatch(),
                lamp: createStreetLamp(), lampGlow: createLampGlow(), pole: createUtilityPole(), wires: createWires(), car: createCar(), trainCar: createTrainCar(),
                fuji: createMountFuji(), tokyoTower: createTokyoTower(), skytree: createSkytree(), nobori: createNobori(), dash: createRoadDash(), unit: createUnitBox()
            };
            const matOf = { machiya: 'solid', pagoda: 'solid', shrine: 'solid', torii: 'solid', toro: 'solid', toroGlow: 'lamp', chochin: 'chochin', sakura: 'crown', sakuraBig: 'crown', petals: 'solid',
                lamp: 'solid', lampGlow: 'lamp', pole: 'solid', wires: 'solid', car: 'car', trainCar: 'train', fuji: 'solid', tokyoTower: 'solid', skytree: 'solid', nobori: 'banner', dash: 'solid', unit: 'solid' };
            // vertical + horizontal neon signs
            for (let i = 0; i < 8; i++) {
                geos['signH' + i] = createSignGeo(i, 40, 15, false);
                geos['signV' + i] = createSignGeo(i, 11, 30, true);
                geos['signBig' + i] = createSignGeo(i, 70, 26, false);
                matOf['signH' + i] = matOf['signV' + i] = matOf['signBig' + i] = 'neon';
            }
            for (const [key, t] of Object.entries(this.towers)) { geos[key] = t.geo; matOf[key] = t.mat; }
            this.geos = geos; this.geoMat = matOf;

            const bridge = U.createArchBridge({ bodyHex: 0xcf3a22, parapetHex: 0xf2eee4, bankY: ROAD_Y });
            this.bridgeGeo = bridge;
            this.mats.bridge = std({ roughness: 0.7 });
        }

        getBridgePositions() { return BRIDGES; }

        build(ctx) {
            this.disposeBuild();
            const { profile, channel, track } = ctx;
            this.profile = profile;
            const raceDistance = ctx.raceDistance;
            const trackIdx = Math.max(0, RIVER_TRACKS.indexOf(track));
            const rng = createSeededRandom((trackIdx + 1) * 6101 + 17);

            const geo = U.buildBankGeometry(profile, channel, SECTIONS, {
                uvTile: 40, seed: 31 + trackIdx, heightFn: (off, z, side, baseY) => baseY + relief(off, z, side)
            });
            this.terrainMesh = new THREE.Mesh(geo, this.mats.terrain);
            this.terrainMesh.receiveShadow = true;
            this.terrainMesh.frustumCulled = false;
            this.surfaceGroup.add(this.terrainMesh);

            const batch = new U.SceneryBatcher();
            const at = (z, off, side) => {
                const pt = profile.getPoint(z);
                return { x: pt.x + side * off * pt.right.x, z: pt.z + side * off * pt.right.z, y: terrainY(off, z, side), h: pt.heading };
            };
            const nearBridge = (z, r) => BRIDGES.some(b => Math.abs(z - b) < r);
            const faceRiver = (side, h) => (side === -1 ? h + Math.PI / 2 : h - Math.PI / 2);
            const pick = (arr) => arr[Math.floor(rng() * arr.length)];
            const add = (geoKey, p, scale, yaw, tint, dy) => batch.add(geoKey, this.geoMat[geoKey], p.x, p.y + (dy || 0), p.z, scale, scale, scale, tint === undefined ? 0xffffff : tint, 0, yaw, 0);
            const zMin = -150, zMax = raceDistance + 560;
            const local = (p, yaw, lx, lz) => ({ x: p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw), y: p.y });

            // --- promenade: sakura, stone lanterns, paper lanterns, street lamps, road markings ---------------------------
            for (let z = zMin; z <= zMax; z += 34) {
                for (const side of [-1, 1]) {
                    if (nearBridge(z, 80)) continue;
                    const p = at(z + (side > 0 ? 17 : 0) + rng() * 6, 80 + rng() * 6, side);
                    add(rng() > 0.7 ? 'sakuraBig' : 'sakura', p, 22 + rng() * 8, rng() * 6.28, pick([0xffffff, 0xfff0f6, 0xffe6f0]));
                    batch.add('petals', 'solid', p.x, p.y + 0.18, p.z, 18, 1, 18, pick([0xffffff, 0xffe9f2]), 0, rng() * 6.28, 0);
                }
            }
            for (let z = zMin; z <= zMax; z += 90) {
                for (const side of [-1, 1]) {
                    if (nearBridge(z, 70)) continue;
                    const p = at(z + 45, 90.5, side);
                    add('lamp', p, 1.4, faceRiver(side, p.h) + Math.PI, 0xffffff);
                    add('lampGlow', p, 1.4, faceRiver(side, p.h) + Math.PI, 0xffffff);
                    // paper lantern string to the next lamp pole
                    if (!nearBridge(z + 90, 70)) {
                        const a = at(z + 45, 90.5, side), b = at(z + 135, 90.5, side);
                        const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
                        batch.add('dash', 'solid', a.x, a.y + 15.5, a.z, 0.12, 0.12, len, 0x2a2a2a, 0, Math.atan2(dx, dz), 0);
                        for (let k = 1; k < 10; k++) {
                            const t = k / 10, sag = Math.sin(t * Math.PI) * 1.6;
                            batch.add('chochin', 'chochin', a.x + dx * t, a.y + 14.3 - sag, a.z + dz * t, 2.4, 2.4, 2.4, 0xffffff, 0, 0, 0);
                        }
                    }
                }
            }
            for (let z = zMin; z <= zMax; z += 26) {
                for (const side of [-1, 1]) {
                    if (nearBridge(z, 40)) continue;
                    const p = at(z, ROAD_OFF, side);
                    batch.add('dash', 'solid', p.x, p.y + 0.12, p.z, 0.5, 0.08, 9, 0xffffff, 0, p.h, 0);
                    const e1 = at(z, 105.5, side), e2 = at(z, 138.5, side);
                    batch.add('dash', 'solid', e1.x, e1.y + 0.12, e1.z, 0.35, 0.08, 26, 0xffffff, 0, e1.h, 0);
                    batch.add('dash', 'solid', e2.x, e2.y + 0.12, e2.z, 0.35, 0.08, 26, 0xffffff, 0, e2.h, 0);
                }
            }
            // utility poles + wires along the back pavement
            for (const side of [-1, 1]) {
                let prev = null;
                for (let z = zMin; z <= zMax; z += 62) {
                    const p = at(z, 147.5, side);
                    add('pole', p, 1.0, p.h, 0xffffff);
                    if (prev) {
                        const dx = p.x - prev.x, dz = p.z - prev.z, len = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
                        batch.add('wires', 'solid', prev.x, prev.y, prev.z, 1, 1, len, 0xffffff, 0, yaw, 0);
                    }
                    prev = p;
                }
            }

            // --- city blocks: low shops/machiya by the river, mid-rise, then skyscrapers --------------------------------------
            const towerKeys = { low: ['shopA', 'shopB'], mid: ['midA', 'midB', 'towerResA', 'towerOfficeC', 'towerResB'], high: ['towerGlassA', 'towerGlassB', 'towerOfficeA', 'towerOfficeB', 'towerDarkA', 'towerDarkB'], giant: ['towerGlassC', 'towerGlassB', 'towerDarkA'] };
            const signs = [];
            const zoneShrine = (z, side) => (side === -1 && z > 420 && z < 880) || (side === 1 && z > 1380 && z < 1820);
            for (let z = zMin; z <= zMax; z += 52) {
                for (const side of [-1, 1]) {
                    if (nearBridge(z, 90) || zoneShrine(z, side)) continue;
                    const zz = z + rng() * 22;
                    const yawBase = faceRiver(side, profile.getPoint(zz).heading);
                    // front row (off ~ 172): machiya / shops, with neon
                    const frontPick = rng();
                    const p0 = at(zz, 186 + rng() * 10, side);
                    if (frontPick < 0.42) add('machiya', p0, 1.5 + rng() * 0.4, yawBase, pick([0xffffff, 0xf3ece0, 0xe9e1d2]));
                    else {
                        const key = pick(towerKeys.low);
                        add(key, p0, 1.0, yawBase, 0xffffff);
                        signs.push({ p: p0, yaw: yawBase, depth: this.towers[key].d, w: this.towers[key].w, h: this.towers[key].h });
                    }
                    // mid row
                    if (rng() < 0.9) {
                        const key = pick(towerKeys.mid);
                        const p1 = at(zz + rng() * 14, 230 + rng() * 40, side);
                        add(key, p1, 1.0, yawBase + (rng() - 0.5) * 0.12, 0xffffff);
                        if (rng() < 0.7) signs.push({ p: p1, yaw: yawBase, depth: this.towers[key].d, w: this.towers[key].w, h: this.towers[key].h });
                    }
                    // skyscrapers behind
                    if (rng() < 0.82) {
                        const key = pick(towerKeys.high);
                        const p2 = at(zz + rng() * 20, 340 + rng() * 120, side);
                        add(key, p2, 1.0 + rng() * 0.12, yawBase, 0xffffff);
                        if (rng() < 0.55) signs.push({ p: p2, yaw: yawBase, depth: this.towers[key].d, w: this.towers[key].w, h: this.towers[key].h, big: true });
                    }
                    if (rng() < 0.6) {
                        const p3 = at(zz + rng() * 30, 560 + rng() * 280, side);
                        add(pick(towerKeys.giant), p3, 1.0 + rng() * 0.25, yawBase + (rng() - 0.5) * 0.4, 0xffffff);
                    }
                }
            }
            // neon signs on facades facing the river (local +z = front of every building geometry)
            for (const s of signs) {
                const n = 1 + Math.floor(rng() * 2);
                for (let k = 0; k < n; k++) {
                    const i = Math.floor(rng() * 8);
                    const vertical = !s.big && rng() < 0.5;
                    const kind = s.big ? 'signBig' : (vertical ? 'signV' : 'signH');
                    const lx = (rng() - 0.5) * s.w * 0.55;
                    const hgt = s.big ? s.h * (0.5 + rng() * 0.3) : Math.min(s.h * 0.35, 12) + rng() * 4;
                    const q = local(s.p, s.yaw, lx, s.depth / 2 + 0.7);
                    batch.add(kind + i, 'neon', q.x, q.y + (s.big ? hgt : hgt * 0.6), q.z, 1, 1, 1, 0xffffff, 0, s.yaw, 0);
                }
            }

            // --- shrine / temple precincts (traditional): torii, pagoda, halls, lanterns, banners --------------------------------
            const precinct = (zc, side, withPagoda) => {
                const pt = profile.getPoint(zc);
                const yaw = faceRiver(side, pt.heading);
                const base = at(zc, 235, side);
                add('shrine', base, 1.5, yaw, 0xffffff);
                if (withPagoda) add('pagoda', at(zc + 150, 225, side), 1.8, yaw, 0xffffff);
                for (let k = 0; k < 3; k++) add('torii', at(zc - 20 - k * 60, 178 - k * 6, side), 1.6 - k * 0.1, yaw, 0xffffff);
                for (let k = -3; k <= 3; k++) {
                    const l = at(zc + k * 18, 160, side);
                    add('toro', l, 2.4, yaw, 0xffffff); add('toroGlow', l, 2.4, yaw, 0xffffff);
                    const b = at(zc + k * 18 + 8, 164, side);
                    batch.add('nobori', 'banner', b.x, b.y, b.z, 14, 14, 14, 0xffffff, 0, yaw, 0);
                }
                for (let k = 0; k < 9; k++) add(k % 2 ? 'sakuraBig' : 'sakura', at(zc - 120 + k * 34, 120 + (k % 3) * 40 + rng() * 20, side), 40 + rng() * 14, rng() * 6.28, pick([0xffffff, 0xfff0f6]));
                for (let k = 0; k < 5; k++) add('machiya', at(zc - 150 + k * 60, 290 + rng() * 20, side), 1.7, yaw, 0xffffff);
            };
            precinct(640, -1, true);
            precinct(1600, 1, true);

            // --- landmarks on the skyline ------------------------------------------------------------------------------------
            const tt = at(1180, 420, 1);   add('tokyoTower', tt, 60, faceRiver(1, tt.h), 0xffffff, -2);
            const sk = at(300, 640, -1);   add('skytree', sk, 68, 0, 0xffffff, -2);
            const fj = at(900, 1750, 1);   batch.add('fuji', 'solid', fj.x, fj.y - 6, fj.z, 800, 620, 800, 0xffffff, 0, 0, 0);

            // --- vermilion arch bridges + lantern posts ------------------------------------------------------------------------
            for (const bz of BRIDGES) {
                const bPt = profile.getPoint(bz);
                for (const [g, ds] of [[this.bridgeGeo.bodyGeo, 0], [this.bridgeGeo.parapetGeo, 1], [this.bridgeGeo.parapetGeo, -1]]) {
                    const m = new THREE.Mesh(g, this.mats.bridge);
                    m.position.set(bPt.x, 0, bPt.z);
                    m.rotation.y = bPt.heading;
                    if (ds) m.translateZ(ds * this.bridgeGeo.depth / 2);
                    m.receiveShadow = true;
                    this.bridgesGroup.add(m);
                }
                for (const side of [-1, 1]) for (const dz of [-14, 14]) {
                    const p = at(bz + dz, 100, side);
                    add('toro', p, 2.2, 0, 0xffffff); add('toroGlow', p, 2.2, 0, 0xffffff);
                }
                add('torii', at(bz, 120, -1), 2.2, faceRiver(-1, bPt.heading) + Math.PI / 2, 0xffffff);
            }

            batch.build(this.geos, this.mats, this.sceneryGroup, CHUNK_LENGTH);

            // --- traffic and a commuter train (matrices updated per frame, no allocation) -----------------------------------------
            this.buildTraffic(rng, zMin, zMax);
            this._glowVersion = -1;
        }

        buildTraffic(rng, zMin, zMax) {
            const nCars = 28;
            this.carMesh = new THREE.InstancedMesh(this.geos.car, this.mats.car, nCars);
            this.carMesh.frustumCulled = false;
            this.cars.length = 0;
            const palette = [0xf2c41a, 0xffffff, 0x2a2d33, 0xc7ccd2, 0xd23a2a, 0x2a5fa8, 0xffffff, 0xf2c41a];
            const span = zMax - zMin;
            for (let i = 0; i < nCars; i++) {
                const side = i % 2 ? 1 : -1;
                const dir = Math.floor(i / 2) % 2 ? 1 : -1;
                this.cars.push({ z: zMin + rng() * span, side, lane: 6 + (dir > 0 ? 0 : 1) * 9 + (rng() - 0.5) * 2, dir, speed: 11 + rng() * 9 });
                this.carMesh.setColorAt(i, this._color.setHex(palette[i % palette.length]));
            }
            this.carMesh.instanceColor.needsUpdate = true;
            this.carMesh.count = nCars;
            this.trafficGroup.add(this.carMesh);
            // train: 8 cars on the right-hand elevated line
            const nCar = 8;
            this.trainMesh = new THREE.InstancedMesh(this.geos.trainCar, this.mats.train, nCar);
            this.trainMesh.frustumCulled = false;
            this.train = { z: zMin, speed: 46, count: nCar, zMin, zMax, side: 1, off: 160 };
            this.trafficGroup.add(this.trainMesh);
            // viaduct for it (static): deck + pillars
            const viaduct = new U.SceneryBatcher();
            for (let z = zMin; z <= zMax; z += 24) {
                const pt = this.profile.getPoint(z);
                const x = pt.x + this.train.side * this.train.off * pt.right.x, zz = pt.z + this.train.side * this.train.off * pt.right.z;
                viaduct.add('unit', 'solid', x, ROAD_Y, zz, 8, 18.8, 8, 0x8e9299, 0, pt.heading, 0);                 // pillar
                viaduct.add('unit', 'solid', x, 24, zz, 14, 2.2, 26, 0x9aa0a8, 0, pt.heading, 0);                   // deck segment
                viaduct.add('unit', 'solid', x, 26.2, zz, 11, 0.6, 26, 0x4a4f57, 0, pt.heading, 0);                 // ballast / track bed
                viaduct.add('unit', 'solid', x + pt.right.x * 6.7, 27.0, zz + pt.right.z * 6.7, 0.5, 1.4, 26, 0xb9bec5, 0, pt.heading, 0);
                viaduct.add('unit', 'solid', x - pt.right.x * 6.7, 27.0, zz - pt.right.z * 6.7, 0.5, 1.4, 26, 0xb9bec5, 0, pt.heading, 0);
            }
            viaduct.build(this.geos, this.mats, this.sceneryGroup, CHUNK_LENGTH);
        }

        update(dt, elapsed, weather) {
            if (!this.group) return;
            this.wind.uWindTime.value = elapsed || 0;
            if (weather && weather.wind !== undefined) this.wind.uWind.value = weather.wind;
            if (weather && weather.version !== this._glowVersion) {
                this._glowVersion = weather.version;
                const m = weather.emissiveMultiplier;
                for (let i = 0; i < this.glow.length; i++) this.glow[i].mat.emissiveIntensity = this.glow[i].base + this.glow[i].glow * m;
            }
            this.updateTraffic(dt || 0.016);
        }

        updateTraffic(dt) {
            if (!this.profile || !this.carMesh) return;
            const d = this._dummy, prof = this.profile;
            const zMin = this.train.zMin, span = this.train.zMax - zMin;
            for (let i = 0; i < this.cars.length; i++) {
                const c = this.cars[i];
                c.z += c.dir * c.speed * dt;
                if (c.z > this.train.zMax) c.z -= span; else if (c.z < zMin) c.z += span;
                const pt = prof.getPoint(c.z);
                const off = ROAD_OFF + (c.dir > 0 ? -8 : 8) + c.lane * 0.2;
                d.position.set(pt.x + c.side * off * pt.right.x, ROAD_Y + 0.05, pt.z + c.side * off * pt.right.z);
                d.rotation.set(0, pt.heading + (c.dir < 0 ? Math.PI : 0), 0);
                d.scale.set(1, 1, 1);
                d.updateMatrix();
                this.carMesh.setMatrixAt(i, d.matrix);
            }
            this.carMesh.instanceMatrix.needsUpdate = true;
            const t = this.train;
            t.z += t.speed * dt;
            if (t.z - t.count * 27 > t.zMax) t.z = zMin;
            for (let k = 0; k < t.count; k++) {
                const z = Math.min(t.zMax, Math.max(zMin - 10, t.z - k * 27));
                const pt = prof.getPoint(z);
                d.position.set(pt.x + t.side * t.off * pt.right.x, 26.5, pt.z + t.side * t.off * pt.right.z);
                d.rotation.set(0, pt.heading + Math.PI / 2, 0);
                d.scale.set(1, 1, 1);
                d.updateMatrix();
                this.trainMesh.setMatrixAt(k, d.matrix);
            }
            this.trainMesh.instanceMatrix.needsUpdate = true;
        }

        disposeBuild() {
            if (this.terrainMesh) {
                this.surfaceGroup.remove(this.terrainMesh);
                this.terrainMesh.geometry.dispose();
                this.terrainMesh = null;
            }
            if (this.sceneryGroup) U.clearInstancedGroup(this.sceneryGroup, false);
            if (this.bridgesGroup) this.bridgesGroup.clear();
            if (this.trafficGroup) U.clearInstancedGroup(this.trafficGroup, false);
            this.carMesh = null; this.trainMesh = null; this.cars.length = 0; this.profile = null;
        }

        dispose() {
            if (!this.group) { this._reset(); return; }
            this.disposeBuild();
            if (this.geos) Object.values(this.geos).forEach(g => g.dispose());
            if (this.bridgeGeo) { this.bridgeGeo.bodyGeo.dispose(); this.bridgeGeo.parapetGeo.dispose(); }
            if (this.mats) Object.values(this.mats).forEach(m => { if (global.ResourceTracker) global.ResourceTracker.disposeMaterial(m); else m.dispose(); });
            this.ownedTextures.forEach(t => t.dispose());
            if (this.group.parent) this.group.parent.remove(this.group);
            this._reset();
        }
    }

    const theme = new TokyoThemeImpl();
    global.TokyoTheme = theme;
    if (global.ThemeManager) global.ThemeManager.register(theme);
})(window);
