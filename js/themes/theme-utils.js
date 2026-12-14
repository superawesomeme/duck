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
        createRockBoulderGeometry
    };
})(window);
