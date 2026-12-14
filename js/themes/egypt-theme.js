/**
 * egypt-theme.js — "Ancient Egypt": the Nile valley. Pyramids and a sphinx on the dunes, temple ruins (pylons, obelisks, papyrus
 * columns, colossi), mud-brick huts and granaries, market tents, date palms, papyrus fringes, camel caravans, feluccas, braziers.
 *
 * Implements the theme contract documented in theme-manager.js. Everything repeated is an InstancedMesh (chunked, per-chunk
 * bounding sphere); geometries and materials are created once in init() and freed in dispose(). No lights: night glow comes from
 * emissive materials driven by weatherState.emissiveMultiplier. Wind sway (palms, papyrus, cloth) is a vertex-shader patch.
 */
(function (global) {
    'use strict';

    const U = global.ThemeUtils;
    const { createSeededRandom, normalizeForMerge, mergeParts, hexToLinear, makeColoredBox, makeColoredCyl, makeColoredSphere } = U;
    const CHUNK_LENGTH = 825;
    const COURSE_LEN = (typeof COURSE_LENGTH_M !== 'undefined') ? COURSE_LENGTH_M : 2100;
    const BRIDGES = [575, 1275, 2210];
    const HALF_W = 60;        // water half-width owned by the core

    // ---- palette ------------------------------------------------------------------------------
    const C = {
        sand: 0xe2b160, sandLight: 0xeec777, sandDark: 0xb98a44, gold: 0xf5b82a, stone: 0xdcad62, stoneDark: 0xb78a4c,
        mud: 0xa9794a, mudDark: 0x7d5a38, thatch: 0xc9a85a, palm: 0x3f7d2c, palmLight: 0x6aa63a, trunk: 0x7a5a36,
        red: 0xb5382f, blue: 0x2a6fa8, teal: 0x2b9aa0, white: 0xf3ecdb, camel: 0xc99a5c, camelDark: 0xa57a44,
        green: 0x6f9a3a, black: 0x2a211a
    };

    // ---- small geometry helpers ---------------------------------------------------------------
    /** Flat-shaded polyhedron from triangles (each [a,b,c] of [x,y,z]); winding is corrected to face away from `centre`. */
    function flatMesh(tris, centre, colorFn) {
        const pos = [];
        for (const t of tris) {
            let [a, b, c] = t;
            const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
            const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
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

    /** Four-sided frustum (base wb x db at y0, top wt x dt at y0+h), optional top-centre offset (xo, zo). Open at the bottom. */
    function frustum(wb, db, wt, dt, h, hex, y0, xo, zo, shade) {
        y0 = y0 || 0; xo = xo || 0; zo = zo || 0;
        const b = [[-wb / 2, y0, -db / 2], [wb / 2, y0, -db / 2], [wb / 2, y0, db / 2], [-wb / 2, y0, db / 2]];
        const t = [[-wt / 2 + xo, y0 + h, -dt / 2 + zo], [wt / 2 + xo, y0 + h, -dt / 2 + zo], [wt / 2 + xo, y0 + h, dt / 2 + zo], [-wt / 2 + xo, y0 + h, dt / 2 + zo]];
        const tris = [];
        for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4;
            tris.push([b[i], b[j], t[j]], [b[i], t[j], t[i]]);
        }
        tris.push([t[0], t[1], t[2]], [t[0], t[2], t[3]]);
        const col = hexToLinear(hex);
        const k = shade || 1;
        return flatMesh(tris, [xo * 0.5, y0 + h * 0.5, zo * 0.5], () => [col[0] * k, col[1] * k, col[2] * k]);
    }

    /** Tapered ribbon (flat strip) along a polyline of [x,y,z] points; width tapers from w0 to w1. Double-sided material expected. */
    function ribbon(points, w0, w1, dirX, dirZ, colorFn) {
        const pp = [], idx = [];
        const n = points.length;
        for (let i = 0; i < n; i++) {
            const t = i / (n - 1), hw = (w0 + (w1 - w0) * t) / 2;
            pp.push(points[i][0] - dirX * hw, points[i][1], points[i][2] - dirZ * hw, points[i][0] + dirX * hw, points[i][1], points[i][2] + dirZ * hw);
        }
        for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        return normalizeForMerge(g, colorFn);
    }

    const rgb = (hex, k) => { const c = hexToLinear(hex); k = k || 1; return [c[0] * k, c[1] * k, c[2] * k]; };

    // ---- geometries ---------------------------------------------------------------------------
    /** Smooth-cased pyramid, base 1 x 1, height 1, courses alternate shade, gold capstone. */
    function createPyramid() {
        const tiers = 36, parts = [];
        for (let i = 0; i < tiers; i++) {
            const y0 = i / tiers, y1 = (i + 1) / tiers, w0 = 1 - y0, w1 = 1 - y1;
            const top = i >= tiers - 2;
            const hex = top ? C.gold : C.stone;
            parts.push(frustum(w0, w0, w1, w1, 1 / tiers, hex, y0, 0, 0, top ? 1 : (i % 2 ? 0.93 : 1.02) * (0.85 + 0.15 * (1 - y0))));
        }
        return mergeParts(parts);
    }

    function createObelisk() {
        const parts = [];
        parts.push(frustum(0.16, 0.16, 0.14, 0.14, 0.05, C.stoneDark, 0));
        parts.push(frustum(0.10, 0.10, 0.058, 0.058, 0.84, C.stone, 0.05));
        parts.push(frustum(0.058, 0.058, 0.0, 0.0, 0.11, C.gold, 0.89, 0, 0, 1.1));
        for (let i = 0; i < 5; i++) parts.push(makeColoredBox(0.0125, 0.06, 0.0125, C.mudDark, 0, 0.2 + i * 0.13, 0.052 - i * 0.0012)); // carved cartouches
        return mergeParts(parts);
    }

    function createColumn(broken) {
        const parts = [];
        const h = broken ? 0.46 : 1;
        parts.push(makeColoredCyl(0.12, 0.13, 0.05, 10, C.stoneDark, 0, 0.025, 0));
        parts.push(makeColoredCyl(0.085, 0.10, h - 0.30, 10, C.stone, 0, 0.05 + (h - 0.30) / 2, 0));
        if (!broken) {
            parts.push(makeColoredCyl(0.12, 0.085, 0.18, 10, C.sandLight, 0, h - 0.17 + 0.0, 0));
            parts.push(makeColoredCyl(0.13, 0.12, 0.05, 10, C.red, 0, h - 0.062, 0));
            parts.push(makeColoredCyl(0.12, 0.13, 0.03, 10, C.blue, 0, h - 0.035, 0));
            parts.push(makeColoredBox(0.26, 0.05, 0.26, C.stoneDark, 0, h - 0.0, 0));
            for (let i = 0; i < 3; i++) parts.push(makeColoredCyl(0.088, 0.088, 0.02, 10, i % 2 ? C.blue : C.gold, 0, 0.30 + i * 0.07, 0));
        } else {
            parts.push(makeColoredBox(0.12, 0.10, 0.10, C.stone, 0.03, h + 0.01, 0, 0.0, 0.5, 0.35));
            parts.push(makeColoredCyl(0.085, 0.085, 0.30, 10, C.stone, 0.25, 0.085, 0.06, 0, 0, Math.PI / 2));      // fallen drum
            parts.push(makeColoredCyl(0.085, 0.085, 0.22, 10, C.stoneDark, 0.40, 0.085, -0.12, 0, 0.8, Math.PI / 2));
        }
        return mergeParts(parts);
    }

    function createPylon() {
        const parts = [];
        for (const s of [-1, 1]) {
            const side = [
                frustum(0.30, 0.18, 0.23, 0.14, 0.72, C.stone, 0, 0, 0, 1.0),
                frustum(0.23, 0.14, 0.25, 0.16, 0.035, C.gold, 0.72),
                makeColoredBox(0.12, 0.34, 0.012, C.sandLight, 0, 0.36, 0.09, 0.05, 0, 0),   // relief panel
                makeColoredBox(0.14, 0.018, 0.012, C.red, 0, 0.45, 0.095),
                makeColoredBox(0.14, 0.018, 0.012, C.blue, 0, 0.58, 0.095)
            ];
            side.forEach(g => { g.translate(s * 0.27, 0, 0); parts.push(g); });
        }
        parts.push(makeColoredBox(0.30, 0.14, 0.17, C.stone, 0, 0.60, 0));          // lintel joining the towers
        parts.push(makeColoredBox(0.31, 0.03, 0.18, C.gold, 0, 0.685, 0));
        parts.push(makeColoredBox(0.17, 0.45, 0.10, C.black, 0, 0.225, 0));          // doorway
        parts.push(makeColoredBox(0.14, 0.07, 0.06, C.mudDark, 0, 0.10, 0.06));      // threshold
        return mergeParts(parts);
    }

    function createColossus() {
        const parts = [];
        parts.push(makeColoredBox(0.54, 0.34, 0.70, C.stoneDark, 0, 0.17, 0));              // throne block
        parts.push(makeColoredBox(0.30, 0.34, 0.50, C.stone, 0, 0.51, -0.06));              // seat + thighs
        parts.push(makeColoredBox(0.09, 0.30, 0.34, C.stone, -0.11, 0.49, 0.28, 0, 0, 0));
        parts.push(makeColoredBox(0.09, 0.30, 0.34, C.stone, 0.11, 0.49, 0.28, 0, 0, 0));
        parts.push(makeColoredBox(0.10, 0.12, 0.20, C.stoneDark, -0.11, 0.06, 0.40));
        parts.push(makeColoredBox(0.10, 0.12, 0.20, C.stoneDark, 0.11, 0.06, 0.40));
        parts.push(makeColoredBox(0.34, 0.50, 0.20, C.stone, 0, 0.85, -0.13));              // torso
        parts.push(makeColoredBox(0.07, 0.34, 0.09, C.stone, -0.21, 0.82, -0.08));          // arms
        parts.push(makeColoredBox(0.07, 0.34, 0.09, C.stone, 0.21, 0.82, -0.08));
        parts.push(makeColoredBox(0.20, 0.20, 0.18, C.sandLight, 0, 1.20, -0.13));          // head
        parts.push(frustum(0.28, 0.20, 0.22, 0.17, 0.16, C.blue, 1.15, 0, 0, 1.0));         // nemes headdress
        parts.push(makeColoredBox(0.06, 0.03, 0.02, C.black, 0, 1.22, -0.04));              // brow shadow
        parts.push(makeColoredBox(0.05, 0.10, 0.03, C.sand, 0, 1.15, -0.035));              // nose
        return mergeParts(parts);
    }

    function createSphinx() {
        const parts = [];
        parts.push(makeColoredBox(0.30, 0.24, 0.80, C.sand, 0, 0.12, -0.05));               // body
        parts.push(makeColoredBox(0.26, 0.18, 0.26, C.sandDark, 0, 0.13, -0.40));           // haunch
        parts.push(makeColoredBox(0.09, 0.09, 0.36, C.sand, -0.09, 0.045, 0.52));           // paws
        parts.push(makeColoredBox(0.09, 0.09, 0.36, C.sand, 0.09, 0.045, 0.52));
        parts.push(makeColoredBox(0.22, 0.34, 0.20, C.sand, 0, 0.36, 0.28));                // chest / neck
        parts.push(makeColoredBox(0.17, 0.19, 0.17, C.sandLight, 0, 0.58, 0.30));           // face
        parts.push(frustum(0.27, 0.22, 0.21, 0.16, 0.20, C.gold, 0.50, 0, -0.03, 1.0));     // nemes
        parts.push(makeColoredBox(0.035, 0.07, 0.04, C.sand, 0, 0.54, 0.395));              // nose
        parts.push(makeColoredBox(0.12, 0.02, 0.02, C.black, 0, 0.605, 0.385));
        parts.push(makeColoredBox(0.015, 0.12, 0.015, C.red, 0, 0.72, 0.30));               // uraeus
        return mergeParts(parts);
    }

    function createRuinWall() {
        const rng = createSeededRandom(1717);
        const parts = [];
        let x = -0.5;
        while (x < 0.5) {
            const w = 0.07 + rng() * 0.09, h = 0.035 + rng() * 0.12 * (1 - Math.abs(x) * 0.9);
            parts.push(makeColoredBox(w, h, 0.10, rng() > 0.5 ? C.stone : C.stoneDark, x + w / 2, h / 2, 0, 0, (rng() - 0.5) * 0.08, 0));
            if (rng() > 0.55) parts.push(makeColoredBox(0.05, 0.05, 0.05, C.stoneDark, x + w + 0.03, 0.025, 0.09 + rng() * 0.05, 0, rng() * 2, 0));
            x += w;
        }
        return mergeParts(parts);
    }

    function createSquareHut() {
        const parts = [];
        parts.push(makeColoredBox(1.0, 0.62, 0.9, C.mud, 0, 0.31, 0));
        parts.push(makeColoredBox(1.06, 0.06, 0.96, C.mudDark, 0, 0.65, 0));                     // roof slab
        for (const [sx, sz, w, d] of [[0, 0.46, 1.06, 0.05], [0, -0.46, 1.06, 0.05], [0.51, 0, 0.05, 0.96], [-0.51, 0, 0.05, 0.96]]) parts.push(makeColoredBox(w, 0.07, d, C.mud, sx, 0.71, sz));
        parts.push(makeColoredBox(0.26, 0.40, 0.04, C.black, 0.14, 0.20, 0.455));               // door
        parts.push(makeColoredBox(0.16, 0.14, 0.04, C.black, -0.28, 0.40, 0.455));              // window
        parts.push(makeColoredBox(0.26, 0.05, 0.05, C.trunk, 0.14, 0.42, 0.47));                // lintel beam
        // palm-mat shade over half the roof on posts
        for (const [px, pz] of [[-0.42, -0.36], [-0.42, 0.0], [0.0, -0.36], [0.0, 0.0]]) parts.push(makeColoredCyl(0.012, 0.012, 0.28, 5, C.trunk, px, 0.82, pz));
        parts.push(makeColoredBox(0.50, 0.03, 0.44, C.thatch, -0.21, 0.97, -0.18, 0.0, 0, 0.06));
        parts.push(makeColoredCyl(0.07, 0.05, 0.16, 8, C.sandDark, 0.36, 0.08, 0.60));           // water jar
        parts.push(makeColoredCyl(0.04, 0.07, 0.06, 8, C.sandDark, 0.36, 0.19, 0.60));
        return mergeParts(parts);
    }

    function createRoundHut() {
        const parts = [];
        parts.push(makeColoredCyl(0.46, 0.50, 0.58, 12, C.mud, 0, 0.29, 0));
        const roof = new THREE.ConeGeometry(0.66, 0.56, 12, 1, true);
        roof.translate(0, 0.86, 0);
        parts.push(normalizeForMerge(roof, (x, y) => rgb(C.thatch, 0.78 + 0.35 * Math.max(0, (y - 0.58) / 0.56))));
        parts.push(makeColoredCyl(0.02, 0.02, 0.12, 5, C.trunk, 0, 1.2, 0));
        parts.push(makeColoredBox(0.20, 0.36, 0.05, C.black, 0, 0.18, 0.49));
        parts.push(makeColoredBox(0.30, 0.04, 0.06, C.trunk, 0, 0.38, 0.50));
        return mergeParts(parts);
    }

    function createGranary() {
        const pts = [];
        const prof = [[0.0, 0.0], [0.50, 0.0], [0.52, 0.12], [0.50, 0.38], [0.40, 0.62], [0.26, 0.80], [0.12, 0.92], [0.0, 0.96]];
        for (const [r, y] of prof) pts.push(new THREE.Vector2(r, y));
        const g = new THREE.LatheGeometry(pts, 12);
        return mergeParts([normalizeForMerge(g, (x, y) => rgb(y > 0.5 ? C.mud : C.mudDark, 0.9 + 0.15 * y)), makeColoredBox(0.18, 0.20, 0.06, C.black, 0, 0.24, 0.49), makeColoredCyl(0.03, 0.05, 0.04, 6, C.mudDark, 0, 0.97, 0)]);
    }

    function createTent() {
        const parts = [];
        for (const [px, pz] of [[-0.45, -0.3], [0.45, -0.3], [-0.45, 0.3], [0.45, 0.3]]) parts.push(makeColoredCyl(0.014, 0.016, 0.62, 5, C.trunk, px, 0.31, pz));
        const cols = [C.red, C.white, C.blue, C.white, C.gold, C.white];
        const n = cols.length;
        for (let i = 0; i < n; i++) {
            const w = 1.0 / n;
            const x0 = -0.5 + i * w;
            parts.push(makeColoredBox(w, 0.025, 0.82, cols[i], x0 + w / 2, 0.66, 0, -0.18, 0, 0));
        }
        parts.push(makeColoredBox(0.85, 0.05, 0.40, C.mudDark, 0, 0.28, 0.12));               // counter
        for (let i = 0; i < 4; i++) parts.push(makeColoredCyl(0.045, 0.06, 0.09 + (i % 2) * 0.04, 8, i % 2 ? C.sandDark : C.red, -0.30 + i * 0.2, 0.36 + (i % 2) * 0.02, 0.12));
        return mergeParts(parts);
    }

    function createDatePalm() {
        const rng = createSeededRandom(9191);
        const parts = [];
        const segs = 9, lean = 0.10;
        let prev = null;
        const top = [0, 0, 0];
        for (let s = 0; s < segs; s++) {
            const t0 = s / segs, t1 = (s + 1) / segs;
            const x0 = lean * t0 * t0, x1 = lean * t1 * t1;
            const r0 = 0.035 - 0.014 * t0, r1 = 0.035 - 0.014 * t1;
            const g = new THREE.CylinderGeometry(r1, r0, 0.78 / segs, 7, 1, true);
            const dx = x1 - x0, dy = 0.78 / segs;
            g.rotateZ(-Math.atan2(dx, dy));
            g.translate((x0 + x1) / 2, (t0 + t1) / 2 * 0.78, 0);
            parts.push(normalizeForMerge(g, () => rgb(s % 2 ? C.trunk : 0x6a4c2c)));
            top[0] = x1; top[1] = t1 * 0.78;
        }
        // crown fronds: arching ribbons
        const n = 13;
        for (let f = 0; f < n; f++) {
            const a = (f / n) * Math.PI * 2 + (rng() - 0.5) * 0.3;
            const len = 0.34 + rng() * 0.08, rise = 0.10 + rng() * 0.08;
            const ca = Math.cos(a), sa = Math.sin(a);
            const pts = [];
            for (let i = 0; i <= 6; i++) {
                const t = i / 6;
                const r = len * t;
                const y = top[1] + 0.03 + rise * Math.sin(t * Math.PI * 0.75) - len * 0.55 * t * t;
                pts.push([top[0] + ca * r, y, sa * r]);
            }
            parts.push(ribbon(pts, 0.085, 0.01, -sa, ca, (x, y) => rgb(y > top[1] ? C.palmLight : C.palm, 0.85 + 0.3 * rng())));
        }
        for (let d = 0; d < 3; d++) parts.push(makeColoredSphere(0.022, 0, 0x6b3d1c, 1, 1.4, 1, top[0] + 0.04 * Math.cos(d * 2.1), top[1] - 0.03, 0.04 * Math.sin(d * 2.1)));
        return mergeParts(parts);
    }

    function createPapyrus() {
        const rng = createSeededRandom(5150);
        const parts = [];
        for (let i = 0; i < 9; i++) {
            const a = rng() * Math.PI * 2, lean = 0.04 + rng() * 0.16, h = 0.70 + rng() * 0.30;
            const g = new THREE.ConeGeometry(0.018, h, 3, 3);
            g.translate(0, h / 2, 0);
            g.rotateZ(lean);
            g.rotateY(a);
            parts.push(normalizeForMerge(g, (x, y) => rgb(C.green, 0.8 + 0.4 * (y / h))));
            const head = new THREE.ConeGeometry(0.11, 0.07, 7, 1, true);
            head.rotateX(Math.PI);                                   // umbrella of rays opening downward
            head.translate(-Math.sin(lean) * h * Math.cos(a), Math.cos(lean) * h + 0.02, Math.sin(lean) * h * Math.sin(a));  // stem tip after rotateZ(lean), rotateY(a)
            parts.push(normalizeForMerge(head, () => rgb(C.palmLight, 1.1)));
        }
        return mergeParts(parts);
    }

    function createCamel(kneeling) {
        const parts = [];
        const body = C.camel, dark = C.camelDark;
        const by = kneeling ? 0.30 : 0.56;
        const bodyG = (rx, ry, rz, x, y, z, hex) => parts.push(makeColoredSphere(1, 1, hex, rx, ry, rz, x, y, z));
        bodyG(0.17, 0.17, 0.43, 0, by, 0, body);
        bodyG(0.115, 0.15, 0.15, 0, by + 0.20, -0.06, body);                                // hump
        bodyG(0.13, 0.12, 0.14, 0, by - 0.02, 0.30, body);                                  // chest
        bodyG(0.13, 0.13, 0.16, 0, by + 0.0, -0.32, dark);                                  // rump
        if (!kneeling) {
            for (const [lx, lz] of [[-0.09, 0.27], [0.09, 0.27], [-0.09, -0.27], [0.09, -0.27]]) {
                parts.push(makeColoredCyl(0.05, 0.034, 0.30, 6, dark, lx, 0.40, lz));
                parts.push(makeColoredCyl(0.034, 0.026, 0.28, 6, body, lx, 0.15, lz + 0.01));
                parts.push(makeColoredBox(0.065, 0.025, 0.09, dark, lx, 0.012, lz + 0.02));
            }
        } else {
            for (const sx of [-1, 1]) {
                parts.push(makeColoredBox(0.07, 0.07, 0.32, dark, sx * 0.12, 0.05, 0.12));
                parts.push(makeColoredBox(0.07, 0.07, 0.30, dark, sx * 0.12, 0.05, -0.20));
            }
        }
        const neckBase = [0, by + 0.07, 0.34];
        parts.push(makeColoredCyl(0.045, 0.075, 0.40, 7, body, 0, by + 0.27, 0.43, 0.62, 0, 0));
        bodyG(0.055, 0.065, 0.13, 0, by + 0.50, 0.57, body);
        parts.push(makeColoredBox(0.06, 0.055, 0.11, dark, 0, by + 0.465, 0.69));               // muzzle
        parts.push(makeColoredBox(0.012, 0.03, 0.012, dark, -0.035, by + 0.57, 0.52));         // ears
        parts.push(makeColoredBox(0.012, 0.03, 0.012, dark, 0.035, by + 0.57, 0.52));
        parts.push(makeColoredCyl(0.012, 0.008, 0.22, 4, dark, 0, by - 0.10, -0.50, 0.3, 0, 0)); // tail
        parts.push(makeColoredBox(0.34, 0.03, 0.34, C.red, 0, by + 0.185, 0.08));               // saddle blanket
        parts.push(makeColoredBox(0.36, 0.012, 0.05, C.gold, 0, by + 0.20, 0.22));
        parts.push(makeColoredBox(0.36, 0.012, 0.05, C.blue, 0, by + 0.20, -0.04));
        parts.push(makeColoredBox(0.10, 0.12, 0.12, C.mudDark, -0.19, by + 0.08, 0.08));        // panniers
        parts.push(makeColoredBox(0.10, 0.12, 0.12, C.mudDark, 0.19, by + 0.08, 0.08));
        return mergeParts(parts);
    }

    function createFelucca() {
        const parts = [];
        const L = 16, B = 3.6, steps = 10, pos = [], idx = [];
        for (let i = 0; i <= steps; i++) {
            const t = i / steps, z = (t - 0.5) * L, e = Math.abs(t * 2 - 1);
            const half = (B / 2) * Math.pow(Math.max(0, 1 - Math.pow(e, 2.2)), 0.6);
            const lift = Math.pow(e, 2.6) * 1.8;
            pos.push(-half, 1.1 + lift, z, -half * 0.7, 0.1, z, 0, -0.7 + lift * 0.3, z, half * 0.7, 0.1, z, half, 1.1 + lift, z);
        }
        for (let i = 0; i < steps; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k, b = (i + 1) * 5 + k; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        const hull = new THREE.BufferGeometry();
        hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        hull.setIndex(idx);
        hull.computeVertexNormals();
        parts.push(normalizeForMerge(hull, (x, y) => y > 0.7 ? rgb(C.white, 0.95) : (y > 0.0 ? rgb(C.teal) : rgb(C.mudDark))));
        parts.push(makeColoredBox(B * 0.7, 0.16, L * 0.5, C.trunk, 0, 0.7, 0.4));
        parts.push(makeColoredCyl(0.10, 0.14, 11.5, 6, C.trunk, 0, 6.4, 1.4, 0, 0, -0.07));        // mast
        parts.push(makeColoredCyl(0.07, 0.07, 12.0, 5, C.trunk, 0, 8.3, 0.2, Math.PI / 2 - 0.46, 0, 0)); // yard
        return mergeParts(parts);
    }

    /** Lateen sail (cloth) for the felucca: triangle in the hull's YZ plane, own geometry/material so it can sway. */
    function createSail() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.8, 5.6, 0, 11.4, 1.0, 0, 2.2, -5.4, 0, 1.8, 5.6, 0, 2.2, -5.4, 0, 11.4, 1.0], 3));
        g.computeVertexNormals();
        return normalizeForMerge(g, (x, y) => rgb(C.white, 0.9 + 0.1 * (y / 11)));
    }

    function createBrazier() {
        return mergeParts([
            makeColoredCyl(0.05, 0.09, 0.46, 6, C.mudDark, 0, 0.23, 0),
            makeColoredCyl(0.26, 0.12, 0.16, 8, C.gold, 0, 0.54, 0),
            makeColoredCyl(0.27, 0.27, 0.03, 8, C.red, 0, 0.62, 0)
        ]);
    }
    function createFlame() {
        const lower = new THREE.ConeGeometry(0.19, 0.34, 7); lower.translate(0, 0.80, 0);
        const upper = new THREE.ConeGeometry(0.10, 0.34, 6); upper.translate(0, 0.98, 0);
        return mergeParts([normalizeForMerge(lower, () => rgb(0xff6a14)), normalizeForMerge(upper, () => rgb(0xffd04a))]);
    }

    function createFlag() {
        const pole = makeColoredCyl(0.01, 0.012, 1.0, 5, C.gold, 0, 0.5, 0);
        const pts = [[0.012, 0.98, 0], [0.12, 0.96, 0], [0.24, 0.94, 0], [0.36, 0.93, 0]];
        const pp = [], idx = [];
        pts.forEach((q, i) => { const t = i / 3, hw = 0.055 * (1 - t * 0.9); pp.push(q[0], q[1] - hw, 0, q[0], q[1] + hw, 0); });
        for (let i = 0; i < 3; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        const pennant = new THREE.BufferGeometry();
        pennant.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
        pennant.setIndex(idx);
        pennant.computeVertexNormals();
        return mergeParts([pole, normalizeForMerge(pennant, (x) => rgb(x > 0.2 ? C.gold : C.red))]);
    }

    function createRockGeo() {
        return normalizeForMerge(U.createRockBoulderGeometry(), (x, y) => rgb(y > 0.1 ? C.sandDark : C.mudDark, 0.9 + 0.2 * y));
    }

    // ---- terrain profile (cross-section) ------------------------------------------------------
    const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const SECTIONS = [
        { off: 59.0,  y: -4.5, col: rgb(0x5c4630), jitter: 0.04 },
        { off: 61.0,  y: 0.8,  col: rgb(0x6d5238), jitter: 0.05 },
        { off: 67.0,  y: 1.6,  col: rgb(0x7f6a3e), jitter: 0.08 },
        { off: 80.0,  y: 2.1,  col: rgb(0x58852f), jitter: 0.10 },
        { off: 130.0, y: 2.6,  col: rgb(0x6d9638), jitter: 0.14 },
        { off: 190.0, y: 3.4,  col: rgb(0x8aa046), jitter: 0.12 },
        { off: 240.0, y: 4.6,  col: rgb(0xdcae5c), jitter: 0.07 },
        { off: 380.0, y: 7.5,  col: rgb(0xe2b160), jitter: 0.06 },
        { off: 560.0, y: 12.0, col: rgb(0xd9a955), jitter: 0.07 },
        { off: 760.0, y: 20.0, col: rgb(0xcf9c4d), jitter: 0.08 },
        { off: 960.0, y: 46.0, col: rgb(0xb07a3a), jitter: 0.08 },
        { off: 1150.0, y: 96.0, col: rgb(0xc28a46), jitter: 0.10 },
        { off: 1320.0, y: 138.0, col: rgb(0xa06c34), jitter: 0.10 },
        { off: 1500.0, y: 150.0, col: rgb(0xb87b3c), jitter: 0.10 },
        { off: 1700.0, y: 60.0, col: rgb(0xdcaa5a), jitter: 0.05 }
    ];
    function relief(off, z, side) {
        const dune = 0.6 * Math.sin(z * 0.0091 + off * 0.013 + side) + 0.4 * Math.sin(z * 0.021 - off * 0.008 + 2.0 * side);
        const amp = smooth(250, 520, off) * (4 + 9 * smooth(420, 900, off));
        const rugged = smooth(900, 1250, off) * (9 * Math.sin(z * 0.031 + off * 0.02) + 6 * Math.sin(z * 0.067 - off * 0.011));
        return dune * amp + rugged;
    }
    function terrainY(off, z, side) {
        let i = 0;
        while (i < SECTIONS.length - 2 && off > SECTIONS[i + 1].off) i++;
        const a = SECTIONS[i], b = SECTIONS[i + 1];
        const t = Math.min(1, Math.max(0, (off - a.off) / (b.off - a.off)));
        return a.y + (b.y - a.y) * t + relief(off, z, side);
    }

    // ---- theme ----------------------------------------------------------------------------------
    class EgyptThemeImpl {
        constructor() {
            this.id = 'egypt';
            this.label = 'Ancient Egypt';
            this._reset();
        }

        _reset() {
            this.group = null; this.surfaceGroup = null; this.sceneryGroup = null; this.bridgesGroup = null;
            this.textureCache = null; this.geos = null; this.mats = null; this.acquired = [];
            this.glow = []; this._glowVersion = -1;
            this.wind = { uWindTime: { value: 0 }, uWind: { value: 0.35 } };
            this.terrainMesh = null; this.bridgeGeo = null;
        }

        init(root, textureCache) {
            this.textureCache = textureCache;
            this.group = new THREE.Group();
            this.group.name = 'theme-egypt';
            this.surfaceGroup = new THREE.Group();
            this.sceneryGroup = new THREE.Group();
            this.bridgesGroup = new THREE.Group();
            this.group.add(this.surfaceGroup, this.bridgesGroup, this.sceneryGroup);
            root.add(this.group);

            const stoneTex = textureCache.acquire('images/textures/cotswold-stone.jpg', { srgb: true });
            this.acquired.push('images/textures/cotswold-stone.jpg');

            const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.35 }, o));
            this.mats = {
                terrain: std({ roughness: 1.0, envMapIntensity: 0.25 }),
                stone: std({ map: stoneTex, roughness: 0.88 }),          // bridges only (tiled by UV)
                solid: std({}),                                            // vertex-coloured masonry / mud brick / props
                camel: std({ roughness: 0.95 }),
                leaf: applyWindSwayMat(std({ side: THREE.DoubleSide, roughness: 0.85 }), this.wind, 'clamp(length(position.xz) * 2.0 + max(0.0, position.y - 0.5) * 0.4, 0.0, 1.0) * clamp(position.y * 1.4, 0.0, 1.0)', 1.7, 'palm'),
                reed: applyWindSwayMat(std({ side: THREE.DoubleSide, roughness: 0.9 }), this.wind, 'clamp(position.y, 0.0, 1.0) * clamp(position.y, 0.0, 1.0)', 2.0, 'reed'),
                cloth: applyWindSwayMat(std({ side: THREE.DoubleSide, roughness: 0.8 }), this.wind, 'clamp(position.y * 0.16, 0.0, 1.0) * 0.8 + 0.1', 2.2, 'sail'),
                flag: applyWindSwayMat(std({ side: THREE.DoubleSide, roughness: 0.8 }), this.wind, 'clamp(position.x * 3.0, 0.0, 1.0)', 5.0, 'flag'),
                flame: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xff9a2a, emissiveIntensity: 0.35 }),
                door: std({})
            };
            this.glow.push({ mat: this.mats.flame, base: 0.35, glow: 2.2 });
            this.geos = {
                pyramid: createPyramid(), obelisk: createObelisk(), column: createColumn(false), columnBroken: createColumn(true),
                pylon: createPylon(), colossus: createColossus(), sphinx: createSphinx(), ruinWall: createRuinWall(),
                hutSquare: createSquareHut(), hutRound: createRoundHut(), granary: createGranary(), tent: createTent(),
                palm: createDatePalm(), papyrus: createPapyrus(), camel: createCamel(false), camelKneel: createCamel(true),
                felucca: createFelucca(), sail: createSail(), brazier: createBrazier(), flame: createFlame(), flag: createFlag(), rock: createRockGeo()
            };
            const bridge = U.createArchBridge({ bodyHex: C.stone, parapetHex: C.stoneDark, bankY: 2.4 });
            this.bridgeGeo = bridge;
            this.geoMat = { // which material draws which geometry
                pyramid: 'solid', obelisk: 'solid', column: 'solid', columnBroken: 'solid', pylon: 'solid', colossus: 'solid', sphinx: 'solid',
                ruinWall: 'solid', hutSquare: 'solid', hutRound: 'solid', granary: 'solid', tent: 'cloth', palm: 'leaf', papyrus: 'reed',
                camel: 'camel', camelKneel: 'camel', felucca: 'solid', sail: 'cloth', brazier: 'solid', flame: 'flame', flag: 'flag', rock: 'solid'
            };
            // Tiled sandstone UVs for the bridge (metres / 30)
            for (const g of [bridge.bodyGeo, bridge.parapetGeo]) {
                const p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal;
                for (let i = 0; i < p.count; i++) {
                    const ax = Math.abs(n.getX(i)), az = Math.abs(n.getZ(i));
                    if (az > 0.5) uv.setXY(i, p.getX(i) / 30, p.getY(i) / 30); else if (ax > 0.5) uv.setXY(i, p.getZ(i) / 30, p.getY(i) / 30); else uv.setXY(i, p.getX(i) / 30, p.getZ(i) / 30);
                }
            }
        }

        getBridgePositions() { return BRIDGES; }

        build(ctx) {
            this.disposeBuild();
            const { profile, channel, track } = ctx;
            const raceDistance = ctx.raceDistance;
            const trackIdx = Math.max(0, RIVER_TRACKS.indexOf(track));
            const rng = createSeededRandom((trackIdx + 1) * 7919 + 31);

            // ---- terrain ribbons -----------------------------------------------------------
            const geo = U.buildBankGeometry(profile, channel, SECTIONS, {
                uvTile: 40, seed: 99 + trackIdx,
                heightFn: (off, z, side, baseY) => baseY + relief(off, z, side)
            });
            this.terrainMesh = new THREE.Mesh(geo, this.mats.terrain);
            this.terrainMesh.receiveShadow = true;
            this.terrainMesh.frustumCulled = false;
            this.surfaceGroup.add(this.terrainMesh);

            // ---- props -----------------------------------------------------------------------
            const batch = new U.SceneryBatcher();
            const at = (z, off, side) => {
                const pt = profile.getPoint(z);
                return { x: pt.x + side * off * pt.right.x, z: pt.z + side * off * pt.right.z, y: terrainY(off, z, side), h: pt.heading, pt };
            };
            const nearBridge = (z, r) => BRIDGES.some(b => Math.abs(z - b) < r);
            const place = (geoKey, z, off, side, scale, yaw, tint, dy, matOverride) => {
                const p = at(z, off, side);
                batch.add(geoKey, matOverride || this.geoMat[geoKey], p.x, p.y + (dy || 0), p.z, scale, scale, scale, tint, 0, yaw === undefined ? p.h : yaw, 0);
                return p;
            };
            const faceRiver = (side, h) => (side === -1 ? h + Math.PI / 2 : h - Math.PI / 2);
            const tints = [0xffffff, 0xf3e6cc, 0xe4cfa6, 0xfff4dc];
            const pick = (arr) => arr[Math.floor(rng() * arr.length)];
            const zMin = -150, zMax = raceDistance + 520;

            // Papyrus + reeds hugging the bank foot
            for (let z = zMin; z <= zMax; z += 22) {
                for (const side of [-1, 1]) {
                    if (rng() > 0.62 || nearBridge(z, 70)) continue;
                    const s = 7 + rng() * 6;
                    place('papyrus', z + rng() * 18, 58.2 + rng() * 2.4, side, s, rng() * 6.28, pick(tints), -0.4);
                }
            }
            // Date palms on the fertile strip, in loose groves
            for (let z = zMin; z <= zMax; z += 26) {
                for (const side of [-1, 1]) {
                    if (rng() > 0.55 || nearBridge(z, 95)) continue;
                    const s = 26 + rng() * 16;
                    const n = 1 + Math.floor(rng() * 3);
                    for (let k = 0; k < n; k++) place('palm', z + rng() * 30, 78 + rng() * 150, side, s * (0.8 + rng() * 0.4), rng() * 6.28, pick(tints));
                }
            }
            // Boulders in the sand
            for (let z = zMin; z <= zMax; z += 60) {
                for (const side of [-1, 1]) {
                    if (rng() > 0.6) continue;
                    place('rock', z + rng() * 50, 260 + rng() * 560, side, 5 + rng() * 14, rng() * 6.28, pick(tints), 1.0);
                }
            }

            // Moored feluccas (clear of the duck lanes, like the village canoes): hull |x| 55.2-58.8, sails parallel to the bank
            let lastBoat = -999;
            for (let z = -380; z <= zMax - 160; z += 170) {
                for (const side of [-1, 1]) {
                    const bz = z + rng() * 80;
                    if (rng() < 0.45 || nearBridge(bz, 110) || Math.abs(bz - lastBoat) < 40) continue;
                    lastBoat = bz;
                    const p = at(bz, 57.0, side);
                    const yaw = p.h + (rng() > 0.5 ? 0 : Math.PI);
                    batch.add('felucca', 'solid', p.x, -0.05, p.z, 1, 1, 1, 0xffffff, 0, yaw, 0);
                    batch.add('sail', 'cloth', p.x, -0.05, p.z, 1, 1, 1, pick([0xffffff, 0xf6e7c4, 0xf2d6a0]), 0, yaw, 0);
                }
            }

            // Braziers along the quay (lit at night)
            for (let z = -200; z <= raceDistance + 300; z += 105) {
                for (const side of [-1, 1]) {
                    if (nearBridge(z, 60)) continue;
                    const p = at(z + (side > 0 ? 40 : 0), 70.5, side);
                    batch.add('brazier', 'solid', p.x, p.y, p.z, 14, 14, 14, 0xffffff, 0, 0, 0);
                    batch.add('flame', 'flame', p.x, p.y, p.z, 14, 14, 14, 0xffffff, 0, 0, 0);
                }
            }

            // Villages: mud-brick huts, round huts, granaries, market tents, resting camels
            const village = (zc, side, off, count) => {
                for (let i = 0; i < count; i++) {
                    const dz = (rng() - 0.5) * 150, doff = off + (rng() - 0.5) * 70;
                    const r = rng();
                    const yaw = faceRiver(side, profile.getPoint(zc + dz).heading) + (rng() - 0.5) * 0.7;
                    if (r < 0.42) place('hutSquare', zc + dz, doff, side, 24 + rng() * 10, yaw, pick(tints));
                    else if (r < 0.70) place('hutRound', zc + dz, doff, side, 20 + rng() * 8, yaw, pick(tints));
                    else if (r < 0.82) place('granary', zc + dz, doff, side, 12 + rng() * 5, yaw, pick(tints));
                    else place('tent', zc + dz, doff - 20, side, 24 + rng() * 6, yaw, pick([0xffffff, 0xffe9d0, 0xe8f0ff, 0xfff2c8]));
                }
                for (let k = 0; k < 3; k++) {
                    const camelKey = rng() > 0.5 ? 'camelKneel' : 'camel';
                    place(camelKey, zc + (rng() - 0.5) * 120, off - 36 + rng() * 20, side, 17 + rng() * 5, rng() * 6.28, pick([0xffffff, 0xe9d4b0, 0xd9b88c]));
                }
                place('palm', zc + 10, off - 50, side, 34, rng() * 6.28, 0xffffff);
                place('palm', zc - 30, off + 52, side, 30, rng() * 6.28, 0xffffff);
            };
            const villageSpecs = [[120, 1], [350, -1], [820, 1], [1020, -1], [1500, 1], [1800, -1], [2000, 1], [2380, -1]];
            for (const [zc, side] of villageSpecs) if (zc < raceDistance + 450 && !nearBridge(zc, 100)) village(zc, side, 150, 7 + Math.floor(rng() * 3));

            // Monuments --------------------------------------------------------------------------
            // Great Pyramids: three on the left dunes, two on the right
            const pyramid = (z, off, side, base, hMul) => {
                const p = at(z, off, side);
                batch.add('pyramid', 'solid', p.x, p.y - 4, p.z, base, base * hMul, base, 0xffffff, 0, p.h + (rng() - 0.5) * 0.12, 0);
            };
            pyramid(760, 640, -1, 330, 0.62);
            pyramid(1060, 760, -1, 250, 0.62);
            pyramid(1330, 700, -1, 160, 0.6);
            pyramid(1650, 760, 1, 290, 0.62);
            pyramid(2050, 700, 1, 200, 0.6);
            pyramid(240, 820, 1, 180, 0.6);
            pyramid(-300, 800, -1, 220, 0.62);
            pyramid(2500, 860, -1, 300, 0.62);
            // Sphinx guarding the river, facing it
            { const p = at(930, 300, -1); batch.add('sphinx', 'solid', p.x, p.y, p.z, 150, 150, 150, 0xffffff, 0, faceRiver(-1, p.h), 0); }
            // Temple of columns (ruined) with obelisk pair, left bank near the start
            const colRng = createSeededRandom(444);
            for (let row = 0; row < 3; row++) {
                for (let i = 0; i < 9; i++) {
                    const broken = colRng() > 0.55 + row * 0.05;
                    place(broken ? 'columnBroken' : 'column', 120 + i * 28, 190 + row * 34, -1, broken ? 56 : 70, colRng() * 6.28, pick(tints));
                }
            }
            place('ruinWall', 150, 270, -1, 170, undefined, 0xffffff);
            place('obelisk', 98, 160, -1, 95, 0, 0xffffff); place('obelisk', 98, 215, -1, 95, 0, 0xffffff);
            // Colossi pair + pylon gateway, right bank mid-course
            place('colossus', 1160, 215, 1, 88, faceRiver(1, profile.getPoint(1160).heading), 0xffffff);
            place('colossus', 1240, 215, 1, 88, faceRiver(1, profile.getPoint(1240).heading), 0xffffff);
            const pylonYaw = faceRiver(1, profile.getPoint(1700).heading);
            const pylonAt = place('pylon', 1700, 205, 1, 170, pylonYaw, 0xffffff);
            for (const sx of [-1, 1]) {   // flagpoles in front of the towers (local +x across the gateway, +z towards the river)
                const lx = sx * 46, lz = 30;
                batch.add('flag', 'flag', pylonAt.x + lx * Math.cos(pylonYaw) + lz * Math.sin(pylonYaw), pylonAt.y, pylonAt.z - lx * Math.sin(pylonYaw) + lz * Math.cos(pylonYaw), 90, 90, 90, 0xffffff, 0, pylonYaw, 0);
            }
            // Second ruin cluster (finish side, left): columns, walls, a lone obelisk
            for (let i = 0; i < 7; i++) place(colRng() > 0.5 ? 'column' : 'columnBroken', 1800 + i * 30, 230, -1, 62, colRng() * 6.28, pick(tints));
            place('ruinWall', 1900, 300, -1, 160, undefined, 0xffffff);
            place('obelisk', 2160, 140, -1, 100, 0, 0xffffff); place('obelisk', 2160, 140, 1, 100, 0, 0xffffff);
            place('ruinWall', 2260, 330, 1, 170, undefined, 0xffffff);
            // Pylon + obelisks guard the start approach on the right
            place('pylon', 380, 220, 1, 150, faceRiver(1, profile.getPoint(380).heading), 0xffffff);
            place('ruinWall', 520, 255, 1, 150, undefined, 0xffffff);

            // Camel caravans padding along the dune crest
            for (const [z0, side, off, n] of [[300, -1, 330, 6], [1400, 1, 360, 7], [650, 1, 380, 5], [1950, -1, 340, 6], [-150, 1, 330, 5]]) {
                for (let i = 0; i < n; i++) {
                    const z = z0 + i * 38 + (rng() - 0.5) * 8;
                    place('camel', z, off + (rng() - 0.5) * 10, side, 21 + rng() * 3, profile.getPoint(z).heading + (side > 0 ? 0 : Math.PI), pick([0xffffff, 0xeedcbc, 0xdcbd8d]));
                }
            }

            // Bridges (arches), obelisk and flag pairs at the ends
            for (const bz of BRIDGES) {
                const bPt = profile.getPoint(bz);
                for (const [geo, depthSign] of [[this.bridgeGeo.bodyGeo, 0], [this.bridgeGeo.parapetGeo, 1], [this.bridgeGeo.parapetGeo, -1]]) {
                    const m = new THREE.Mesh(geo, this.mats.stone);
                    m.position.set(bPt.x, 0, bPt.z + 0);
                    m.rotation.y = bPt.heading;
                    if (depthSign) m.translateZ(depthSign * this.bridgeGeo.depth / 2);
                    m.castShadow = false; m.receiveShadow = true;
                    this.bridgesGroup.add(m);
                }
                for (const side of [-1, 1]) {
                    const p = at(bz + 18, 112, side);
                    batch.add('obelisk', 'solid', p.x, p.y, p.z, 40, 40, 40, 0xffffff, 0, p.h, 0);
                    const q = at(bz - 18, 112, side);
                    batch.add('obelisk', 'solid', q.x, q.y, q.z, 40, 40, 40, 0xffffff, 0, q.h, 0);
                }
            }

            batch.build(this.geos, this.mats, this.sceneryGroup, CHUNK_LENGTH);
            this._glowVersion = -1;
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
        }

        disposeBuild() {
            if (this.terrainMesh) {
                this.surfaceGroup.remove(this.terrainMesh);
                this.terrainMesh.geometry.dispose();
                this.terrainMesh = null;
            }
            if (this.sceneryGroup) U.clearInstancedGroup(this.sceneryGroup, false);
            if (this.bridgesGroup) this.bridgesGroup.clear();   // bridge meshes share the theme-owned bridge geometry
        }

        dispose() {
            if (!this.group) { this._reset(); return; }
            this.disposeBuild();
            if (this.geos) Object.values(this.geos).forEach(g => g.dispose());
            if (this.bridgeGeo) { this.bridgeGeo.bodyGeo.dispose(); this.bridgeGeo.parapetGeo.dispose(); }
            if (this.mats) Object.values(this.mats).forEach(m => { if (global.ResourceTracker) global.ResourceTracker.disposeMaterial(m); else m.dispose(); });
            for (const url of this.acquired) this.textureCache.release(url);
            if (this.group.parent) this.group.parent.remove(this.group);
            this._reset();
        }
    }

    function applyWindSwayMat(mat, wind, weight, gain, key) { return U.applyWindSway(mat, wind, weight, gain, key); }

    const theme = new EgyptThemeImpl();
    global.EgyptTheme = theme;
    if (global.ThemeManager) global.ThemeManager.register(theme);
})(window);
