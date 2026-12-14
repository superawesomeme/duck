/**
 * theme-utils.js — geometry/texture helpers shared by river core (river-world.js) and every theme.
 * Classic script; needs window.THREE (incl. THREE.mergeGeometries). Exposes window.ThemeUtils.
 * Moved verbatim from the original river-world.js so output geometry is unchanged.
 */
(function (global) {
    'use strict';

    const _tmpVertCol = new THREE.Color();
    function createSeededRandom(seedInit) {
        let seed = (seedInit >>> 0) || 1337;
        return function () {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
    }

    function makeCanvasTexture(width, height, drawFn, repeatX = 1, repeatY = 1, anisotropy = 8) {
        const cvs = document.createElement('canvas');
        cvs.width = width;
        cvs.height = height;
        const ctx = cvs.getContext('2d');
        drawFn(ctx, width, height);
        const tex = new THREE.CanvasTexture(cvs);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.colorSpace = THREE.SRGBColorSpace;
        if (anisotropy > 1) tex.anisotropy = anisotropy;
        return tex;
    }

    function makeScaledBoxGeo(refW, refH, refD, tileMeters) {
        const geo = new THREE.BoxGeometry(1, 1, 1);
        const norm = geo.attributes.normal;
        const uv = geo.attributes.uv;
        const uX = refW / tileMeters;
        const uY = refH / tileMeters;
        const uZ = refD / tileMeters;
        for (let i = 0; i < uv.count; i++) {
            const nx = Math.abs(norm.getX(i));
            const ny = Math.abs(norm.getY(i));
            let u = uv.getX(i);
            let v = uv.getY(i);
            if (ny > 0.5) {
                u *= uX; v *= uZ;
            } else if (nx > 0.5) {
                u *= uZ; v *= uY;
            } else {
                u *= uX; v *= uY;
            }
            uv.setXY(i, u, v);
        }
        uv.needsUpdate = true;
        return geo;
    }

    function normalizeForMerge(rawGeo, colorFn) {
        const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
        if (rawGeo !== g) rawGeo.dispose();
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
            const count = g.attributes.position.count;
            g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        }
        if (colorFn) {
            const pos = g.attributes.position;
            const cols = new Float32Array(pos.count * 3);
            for (let i = 0; i < pos.count; i++) {
                const c = colorFn(pos.getX(i), pos.getY(i), pos.getZ(i));
                cols[i * 3] = c[0];
                cols[i * 3 + 1] = c[1];
                cols[i * 3 + 2] = c[2];
            }
            g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        } else if (g.attributes.color) {
            g.deleteAttribute('color');
        }
        return g;
    }

    function mergeParts(parts) {
        if (typeof THREE.mergeGeometries === 'function') {
            const merged = THREE.mergeGeometries(parts, false);
            parts.forEach(p => p.dispose());
            return merged;
        }
        // Safe manual merge fallback if mergeGeometries unavailable
        let totalVerts = 0;
        const hasColor = parts.every(p => !!p.attributes.color);
        for (const p of parts) totalVerts += p.attributes.position.count;
        const posOut = new Float32Array(totalVerts * 3);
        const normOut = new Float32Array(totalVerts * 3);
        const uvOut = new Float32Array(totalVerts * 2);
        const colOut = hasColor ? new Float32Array(totalVerts * 3) : null;
        let vOff = 0;
        for (const p of parts) {
            const c = p.attributes.position.count;
            posOut.set(p.attributes.position.array, vOff * 3);
            normOut.set(p.attributes.normal.array, vOff * 3);
            uvOut.set(p.attributes.uv.array, vOff * 2);
            if (hasColor) colOut.set(p.attributes.color.array, vOff * 3);
            vOff += c;
            p.dispose();
        }
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
        out.setAttribute('normal', new THREE.BufferAttribute(normOut, 3));
        out.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
        if (hasColor) out.setAttribute('color', new THREE.BufferAttribute(colOut, 3));
        return out;
    }

    function mergePartsWithGroups(partGroups) {
        const flat = [];
        const ranges = [];
        let cursor = 0;
        for (let mIdx = 0; mIdx < partGroups.length; mIdx++) {
            const list = partGroups[mIdx];
            if (!list || list.length === 0) continue;
            const start = cursor;
            let count = 0;
            for (const g of list) {
                const vCount = g.attributes.position.count;
                count += vCount;
                flat.push(g);
            }
            ranges.push([start, count, mIdx]);
            cursor += count;
        }
        const merged = mergeParts(flat);
        merged.clearGroups();
        for (const [start, count, mIdx] of ranges) {
            merged.addGroup(start, count, mIdx);
        }
        return merged;
    }

    function hexToLinear(hex) {
        _tmpVertCol.setHex(hex);
        return [_tmpVertCol.r, _tmpVertCol.g, _tmpVertCol.b];
    }

    function makeColoredBox(w, h, d, hex, tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0) {
        const g = new THREE.BoxGeometry(w, h, d);
        if (rx) g.rotateX(rx);
        if (ry) g.rotateY(ry);
        if (rz) g.rotateZ(rz);
        g.translate(tx, ty, tz);
        const col = hexToLinear(hex);
        return normalizeForMerge(g, () => col);
    }

    function makeColoredCyl(rt, rb, h, radSeg, hex, tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0) {
        const g = new THREE.CylinderGeometry(rt, rb, h, radSeg);
        if (rx) g.rotateX(rx);
        if (ry) g.rotateY(ry);
        if (rz) g.rotateZ(rz);
        g.translate(tx, ty, tz);
        const col = hexToLinear(hex);
        return normalizeForMerge(g, () => col);
    }

    function makeColoredSphere(r, detail, hex, sx = 1, sy = 1, sz = 1, tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0) {
        const g = new THREE.IcosahedronGeometry(r, detail);
        g.scale(sx, sy, sz);
        if (rx) g.rotateX(rx);
        if (ry) g.rotateY(ry);
        if (rz) g.rotateZ(rz);
        g.translate(tx, ty, tz);
        const col = hexToLinear(hex);
        return normalizeForMerge(g, () => col);
    }

    function makeRoundedColoredBox(w, h, d, r, hex, tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0) {
        const bevel = Math.min(r * 0.72, w * 0.30, h * 0.30, d * 0.30);
        const bw = Math.max(0.08, w - bevel * 2);
        const bh = Math.max(0.08, h - bevel * 2);
        const bd = Math.max(0.08, d - bevel * 2);
        const cr = Math.min(r * 0.55, bw * 0.44, bh * 0.44);
        const hw = bw * 0.5, hh = bh * 0.5;
        const shape = new THREE.Shape();
        shape.moveTo(-hw + cr, -hh);
        shape.lineTo(hw - cr, -hh);
        shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
        shape.lineTo(hw, hh - cr);
        shape.quadraticCurveTo(hw, hh, hw - cr, hh);
        shape.lineTo(-hw + cr, hh);
        shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
        shape.lineTo(-hw, -hh + cr);
        shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
        const g = new THREE.ExtrudeGeometry(shape, {
            depth: bd,
            bevelEnabled: true,
            bevelThickness: bevel,
            bevelSize: bevel,
            bevelSegments: 3,
            curveSegments: 6
        });
        g.translate(0, 0, -bd * 0.5);
        if (rx) g.rotateX(rx);
        if (ry) g.rotateY(ry);
        if (rz) g.rotateZ(rz);
        g.translate(tx, ty, tz);
        const col = hexToLinear(hex);
        return normalizeForMerge(g, () => col);
    }

    function createRockBoulderGeometry() {
        const g = new THREE.IcosahedronGeometry(1.0, 1);
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
            const lump = 1.0 + Math.sin(x * 3.7 + y * 2.3) * 0.22 + Math.cos(z * 4.1 - x * 2.1) * 0.16;
            pos.setXYZ(i, x * lump, y * 0.72 * lump, z * lump);
        }
        g.computeVertexNormals();
        return g;
    }


    // ======================================================================================
    // Scenery kit (shared by the Egyptian and Tokyo themes; the village theme keeps its own earlier copies)
    //   SceneryBatcher     collect (geoKey, matKey, transform, tint) -> chunked InstancedMeshes with per-chunk bounding spheres
    //   applyWindSway      vertex-shader sway (strength = shared uWind uniform) with a caller-supplied weight expression
    //   buildBankGeometry  vertex-coloured terrain ribbons (both banks) from a cross-section along the river centre line
    //   createArchBridge   extruded arch bridge (body + parapets) in the same envelope as the village bridge
    // ======================================================================================
    const _kitDummy = new THREE.Object3D();
    const _kitColor = new THREE.Color();

    class SceneryBatcher {
        constructor() { this.buckets = new Map(); this.count = 0; }

        /** Rotation is Euler YXZ (yaw first). tint is a hex multiplied into the geometry's vertex colours. */
        add(geoKey, matKey, x, y, z, sx, sy, sz, tint, rx, ry, rz) {
            const key = matKey + '|' + geoKey;
            let b = this.buckets.get(key);
            if (!b) { b = { geoKey, matKey, items: [] }; this.buckets.set(key, b); }
            b.items.push({ x, y, z, sx, sy, sz, tint: tint === undefined ? 0xffffff : tint, rx: rx || 0, ry: ry || 0, rz: rz || 0 });
            this.count++;
        }

        /**
         * Materialise instanced meshes under `parent`, one per (material, geometry, chunk). Geometries and materials are
         * SHARED (owned by the theme) - only the InstancedMesh buffers are per build. Returns the meshes created.
         */
        build(geos, mats, parent, chunkLength, glowFlags) {
            const made = [];
            const chunk = chunkLength || 825;
            for (const b of this.buckets.values()) {
                const geo = geos[b.geoKey], mat = mats[b.matKey];
                if (!geo || !mat || b.items.length === 0) continue;
                if (!geo.boundingSphere) geo.computeBoundingSphere();
                const geoR = geo.boundingSphere.radius, geoC = geo.boundingSphere.center;
                const byChunk = new Map();
                for (const it of b.items) {
                    const c = Math.floor(it.z / chunk);
                    let arr = byChunk.get(c);
                    if (!arr) { arr = []; byChunk.set(c, arr); }
                    arr.push(it);
                }
                for (const items of byChunk.values()) {
                    let cx = 0, cy = 0, cz = 0;
                    for (const it of items) { cx += it.x; cy += it.y; cz += it.z; }
                    cx /= items.length; cy /= items.length; cz /= items.length;
                    let radius = 1;
                    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
                    mesh.position.set(cx, cy, cz);
                    for (let i = 0; i < items.length; i++) {
                        const it = items[i];
                        _kitDummy.position.set(it.x - cx, it.y - cy, it.z - cz);
                        _kitDummy.rotation.set(it.rx, it.ry, it.rz, 'YXZ');
                        _kitDummy.scale.set(it.sx, it.sy, it.sz);
                        _kitDummy.updateMatrix();
                        mesh.setMatrixAt(i, _kitDummy.matrix);
                        mesh.setColorAt(i, _kitColor.setHex(it.tint));
                        const reach = Math.hypot(it.x - cx, it.y - cy, it.z - cz) + (geoR + Math.hypot(geoC.x, geoC.y, geoC.z)) * Math.max(it.sx, it.sy, it.sz);
                        if (reach > radius) radius = reach;
                    }
                    mesh.instanceMatrix.needsUpdate = true;
                    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
                    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
                    mesh.frustumCulled = true;
                    mesh.castShadow = false;
                    mesh.receiveShadow = !(glowFlags && glowFlags.noReceive);
                    mesh.userData.batchKey = b.matKey + ':' + b.geoKey;
                    parent.add(mesh);
                    made.push(mesh);
                }
            }
            return made;
        }
    }

    /** Frees per-build InstancedMesh buffers / meshes under a group (shared geometry & materials are NOT touched). */
    function clearInstancedGroup(group, disposeGeometry) {
        if (!group) return;
        for (let i = group.children.length - 1; i >= 0; i--) {
            const m = group.children[i];
            if (m.isInstancedMesh) m.dispose();
            if (disposeGeometry && m.geometry) m.geometry.dispose();
            group.remove(m);
        }
    }

    /**
     * Patch a material with wind sway. `weightGLSL` is a float expression using `position` (object space, before the instance
     * matrix) giving 0..1 sway weight; `gain` scales amplitude. `wind` = { uWindTime:{value}, uWind:{value} } shared object.
     */
    function applyWindSway(mat, wind, weightGLSL, gain, cacheKey) {
        const key = 'windSway_' + cacheKey;
        mat.customProgramCacheKey = () => key;
        mat.onBeforeCompile = (shader) => {
            shader.uniforms.uWindTime = wind.uWindTime;
            shader.uniforms.uWind = wind.uWind;
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', `#include <common>
                    uniform float uWindTime;
                    uniform float uWind;`)
                .replace('#include <begin_vertex>', `#include <begin_vertex>
                    #ifdef USE_INSTANCING
                    vec4 vwO = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                    float vwSc = max(0.001, length(instanceMatrix[1].xyz));
                    #else
                    vec4 vwO = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                    float vwSc = 1.0;
                    #endif
                    float vwPh = vwO.x * 0.013 + vwO.z * 0.017;
                    float vwW = ${weightGLSL};
                    float vwGust = sin(uWindTime * (0.8 + uWind * 0.9) + vwPh) * 0.65
                                 + sin(uWindTime * (2.3 + uWind * 2.2) + vwPh * 1.7) * 0.35 * uWind;
                    float vwAmp = (0.010 + 0.040 * uWind) * vwW * ${gain.toFixed(2)};
                    vwAmp = min(vwAmp * vwSc, 1.2 + 2.6 * uWind) / vwSc;
                    transformed.x += vwGust * vwAmp;
                    transformed.z += vwGust * vwAmp * 0.55 + cos(uWindTime * 1.1 + vwPh) * vwAmp * 0.25;`);
        };
        return mat;
    }

    /**
     * Terrain ribbons for BOTH banks. `sections` = inner->outer cross-section points
     *   { off (m from river centre line), y, col: [r,g,b] (linear), jitter?: colour noise 0..1 }
     * `heightFn(off, z, side, baseY)` may add relief. Offsets beyond the first section are compressed behind the start
     * (z < -40, where the river sweeps away sharply) so the inside of that bend cannot fold over itself.
     * Returns one indexed, vertex-coloured BufferGeometry (position, normal, color, uv; uv = metres / uvTile).
     */
    function buildBankGeometry(profile, channel, sections, opts) {
        const o = opts || {};
        const uvTile = o.uvTile || 40;
        const heightFn = o.heightFn || null;
        const rng = createSeededRandom(o.seed || 4242);
        const minZ = channel.minZ, maxZ = channel.maxZ, stepZ = channel.stepZ;
        const rows = Math.ceil((maxZ - minZ) / stepZ) + 1;
        const cols = sections.length;
        const nVert = rows * cols * 2;
        const pos = new Float32Array(nVert * 3), col = new Float32Array(nVert * 3), uv = new Float32Array(nVert * 2);
        const idx = [];
        const innerOff = sections[0].off;
        let v = 0;
        for (let side = -1; side <= 1; side += 2) {
            for (let r = 0; r < rows; r++) {
                const z = Math.min(maxZ, minZ + r * stepZ);
                const pt = profile.getPoint(z);
                const rearBlend = z < -40 ? Math.min(1, (-40 - z) / 260) : 0;
                const squeeze = 1 - 0.88 * rearBlend;
                for (let c = 0; c < cols; c++) {
                    const sct = sections[c];
                    const off = innerOff + (sct.off - innerOff) * squeeze;
                    let y = sct.y;
                    if (heightFn) y = heightFn(sct.off, z, side, sct.y, c);
                    pos[v * 3] = pt.x + side * off * pt.right.x;
                    pos[v * 3 + 1] = y;
                    pos[v * 3 + 2] = pt.z + side * off * pt.right.z;
                    const j = 1 + (rng() - 0.5) * 2 * (sct.jitter === undefined ? 0.06 : sct.jitter);
                    col[v * 3] = sct.col[0] * j; col[v * 3 + 1] = sct.col[1] * j; col[v * 3 + 2] = sct.col[2] * j;
                    uv[v * 2] = (sct.off * side) / uvTile;
                    uv[v * 2 + 1] = z / uvTile;
                    v++;
                }
            }
        }
        const sideStride = rows * cols;
        for (let sd = 0; sd < 2; sd++) {
            const base = sd * sideStride;
            for (let r = 0; r < rows - 1; r++) {
                for (let c = 0; c < cols - 1; c++) {
                    const a = base + r * cols + c, b = a + 1, d = a + cols, e = d + 1;
                    if (sd === 1) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d);
                }
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        g.computeBoundingSphere();
        return g;
    }

    /**
     * Arch bridge across the river: X = across (river), Z = along it (deck width), Y up; deck-top ~41 m like the village
     * bridge so script.js' camera clearance guard (camera y 26 under / 50 over) keeps working.
     * opts: { archHalfW, archCrownY, deckTopY, rampEnd, bankY, depth, bodyHex, parapetHex, extraParts: () => geometry[] }
     * Returns { bodyGeo, parapetGeo } (both vertex coloured, merged, already normalised). Parapet is placed at z = +-depth/2.
     */
    function createArchBridge(opts) {
        const archHalfW = opts.archHalfW || 56, archCrownY = opts.archCrownY || 36, deckTopY = opts.deckTopY || 41.5;
        const rampEnd = opts.rampEnd || 104, bankY = opts.bankY === undefined ? 4 : opts.bankY, depth = opts.depth || 22;
        const shape = new THREE.Shape();
        shape.moveTo(-rampEnd, bankY);
        shape.lineTo(-archHalfW, 0);
        const segs = 28;
        for (let i = 0; i <= segs; i++) {
            const a = Math.PI * (1 - i / segs);
            shape.lineTo(Math.cos(a) * archHalfW, Math.sin(a) * archCrownY);
        }
        shape.lineTo(rampEnd, bankY);
        shape.lineTo(rampEnd, bankY + 3.2);
        shape.lineTo(archHalfW + 8, deckTopY - 1.0);
        shape.quadraticCurveTo(0, deckTopY + 3.2, -(archHalfW + 8), deckTopY - 1.0);
        shape.lineTo(-rampEnd, bankY + 3.2);
        shape.closePath();
        const raw = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.35, bevelSegments: 1 });
        raw.translate(0, 0, -depth / 2);
        const body = hexToLinear(opts.bodyHex || 0xd9c79a);
        const bodyGeo = normalizeForMerge(raw, (x, y) => {
            const k = 0.9 + 0.1 * Math.sin(x * 0.9 + y * 1.3);   // faint masonry banding
            return [body[0] * k, body[1] * k, body[2] * k];
        });
        // Parapet: low wall following the deck crown, one per side
        const parts = [];
        const par = hexToLinear(opts.parapetHex || opts.bodyHex || 0xcdb98a);
        const n = 22;
        for (let i = 0; i < n; i++) {
            const t0 = i / n, t1 = (i + 1) / n;
            const xa = THREE.MathUtils.lerp(-rampEnd, rampEnd, t0), xb = THREE.MathUtils.lerp(-rampEnd, rampEnd, t1);
            const deckY = (x) => {
                const ax = Math.abs(x), span = archHalfW + 8;
                if (ax >= span) return THREE.MathUtils.lerp(deckTopY - 1.0, bankY + 3.2, THREE.MathUtils.clamp((ax - span) / (rampEnd - span), 0, 1));
                const u = ax / span;
                return (deckTopY - 1.0) + 2.1 * (1 - u * u);   // same parabola as the deck's quadratic curve
            };
            const xm = (xa + xb) / 2, len = Math.abs(xb - xa) + 0.2;
            const ym = (deckY(xa) + deckY(xb)) / 2;
            const b = new THREE.BoxGeometry(len, 2.6, 1.6);
            b.rotateZ(Math.atan2(deckY(xb) - deckY(xa), xb - xa));
            b.translate(xm, ym + 1.3, 0);
            parts.push(normalizeForMerge(b, () => par));
        }
        const parapetGeo = mergeParts(parts);
        return { bodyGeo, parapetGeo, depth };
    }

    global.ThemeUtils = {
        createSeededRandom,
        makeCanvasTexture,
        makeScaledBoxGeo,
        normalizeForMerge,
        mergeParts,
        mergePartsWithGroups,
        hexToLinear,
        makeColoredBox,
        makeColoredCyl,
        makeColoredSphere,
        makeRoundedColoredBox,
        createRockBoulderGeometry,
        SceneryBatcher,
        clearInstancedGroup,
        applyWindSway,
        buildBankGeometry,
        createArchBridge
    };
})(window);
