// river-world.js - Quacky Races WebGL River World (Three.js r180, PBR Normal Maps, Stratified Cliffs, Waterfalls & Scaled British Village)

(function (global) {
    'use strict';

    // Deterministic PRNG for reproducible countryside & village placement per track
    function createSeededRandom(seedInit) {
        let seed = (seedInit >>> 0) || 1337;
        return function () {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
    }

    // --------------------------------------------------------
    // PROCEDURAL ARCHITECTURAL TEXTURES & NANO BANANA LOADERS
    // --------------------------------------------------------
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

    function createWindowSashTexture(anisotropy) {
        return makeCanvasTexture(256, 256, (ctx, w, h) => {
            // Crisp white painted timber outer frame
            ctx.fillStyle = '#f3f1ea';
            ctx.fillRect(0, 0, w, h);

            // Outer frame bevel shadow
            ctx.strokeStyle = '#d4d0c5';
            ctx.lineWidth = 6;
            ctx.strokeRect(4, 4, w - 8, h - 8);

            // Deep reflective British slate-blue window glass
            const pad = 20;
            const g = ctx.createLinearGradient(pad, pad, w - pad, h - pad);
            g.addColorStop(0, '#2c6894');
            g.addColorStop(0.45, '#1e4a6d');
            g.addColorStop(1, '#14334d');
            ctx.fillStyle = g;
            ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

            // Subtle diagonal sky reflection sheen across glass
            ctx.save();
            ctx.beginPath();
            ctx.rect(pad, pad, w - pad * 2, h - pad * 2);
            ctx.clip();
            ctx.fillStyle = 'rgba(185, 232, 255, 0.24)';
            ctx.beginPath();
            ctx.moveTo(pad, pad + 60);
            ctx.lineTo(pad + 95, pad);
            ctx.lineTo(pad + 145, pad);
            ctx.lineTo(pad, pad + 115);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(pad + 30, h - pad);
            ctx.lineTo(w - pad, pad + 40);
            ctx.lineTo(w - pad, pad + 72);
            ctx.lineTo(pad + 64, h - pad);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // Classic British 6-pane wooden sash glazing bars
            ctx.fillStyle = '#f6f4ee';
            ctx.fillRect(w / 2 - 6, pad, 12, h - pad * 2);
            ctx.fillRect(pad, Math.round(h * 0.36) - 5, w - pad * 2, 10);
            ctx.fillRect(pad, Math.round(h * 0.68) - 5, w - pad * 2, 10);

            // Inner shadow around sash bars
            ctx.strokeStyle = 'rgba(12, 28, 44, 0.35)';
            ctx.lineWidth = 2;
            ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
        }, 1, 1, anisotropy);
    }

    function createDoorPanelTexture(anisotropy) {
        return makeCanvasTexture(256, 256, (ctx, w, h) => {
            // Crisp neutral greyscale/white base so per-instance colour tints cleanly
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);

            // Outer frame bevel
            ctx.strokeStyle = '#c8cdd4';
            ctx.lineWidth = 8;
            ctx.strokeRect(6, 6, w - 12, h - 12);

            // Top glazed fanlight windows
            ctx.fillStyle = '#99bfd8';
            ctx.fillRect(36, 28, 76, 48);
            ctx.fillRect(w - 112, 28, 76, 48);
            ctx.strokeStyle = '#d8dde4';
            ctx.lineWidth = 4;
            ctx.strokeRect(36, 28, 76, 48);
            ctx.strokeRect(w - 112, 28, 76, 48);

            // Upper & lower raised mouldings
            ctx.strokeStyle = '#aeb5be';
            ctx.lineWidth = 4;
            ctx.strokeRect(36, 94, 76, 52);
            ctx.strokeRect(w - 112, 94, 76, 52);
            ctx.strokeRect(36, 162, 76, 66);
            ctx.strokeRect(w - 112, 162, 76, 66);

            // Brass letterbox & door knob
            ctx.fillStyle = '#e6c24a';
            ctx.fillRect(w / 2 - 26, 134, 52, 14);
            ctx.beginPath();
            ctx.arc(w - 30, 144, 9, 0, Math.PI * 2);
            ctx.fill();
        }, 1, 1, anisotropy);
    }

    function createGarageDoorTexture(anisotropy) {
        return makeCanvasTexture(256, 256, (ctx, w, h) => {
            ctx.fillStyle = '#edf0f4';
            ctx.fillRect(0, 0, w, h);
            for (let y = 16; y < h; y += 26) {
                ctx.fillStyle = '#d3d9e0';
                ctx.fillRect(10, y, w - 20, 4);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(10, y + 4, w - 20, 3);
            }
            ctx.strokeStyle = '#b9c2cc';
            ctx.lineWidth = 8;
            ctx.strokeRect(4, 4, w - 8, h - 8);
            ctx.fillStyle = '#48525e';
            ctx.fillRect(w / 2 - 16, h - 42, 32, 10);
        }, 1, 1, anisotropy);
    }

    function createRegattaBannerMaterials() {
        const presets = [
            { bg: '#1584d8', accent: '#ffd426', label: 'DUCK DERBY', sub: 'QUACKY RACES' },
            { bg: '#ff981a', accent: '#ffffff', label: 'QUACK!', sub: 'RIVER REGATTA' },
            { bg: '#21b8d8', accent: '#fff066', label: 'SPLASH!', sub: 'PICKET PIECE' },
            { bg: '#e5384f', accent: '#ffd426', label: 'RACE TIME', sub: 'TOTE LIVE' },
            { bg: '#ffffff', accent: '#1d2b3a', label: 'CHECKERED', type: 'checker' },
            { bg: '#1a273a', accent: '#ff4d94', label: 'STRIPES', type: 'stripes' }
        ];

        return presets.map((p) => {
            const cvs = document.createElement('canvas');
            cvs.width = 1024;
            cvs.height = 256;
            const ctx = cvs.getContext('2d');

            if (p.type === 'checker') {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, 1024, 256);
                ctx.fillStyle = '#1b2430';
                for (let row = 0; row < 4; row++) {
                    for (let col = 0; col < 16; col++) {
                        if ((row + col) % 2 === 0) {
                            ctx.fillRect(col * 64, row * 64, 64, 64);
                        }
                    }
                }
                ctx.save();
                ctx.translate(512, 128);
                ctx.fillStyle = '#ffd426';
                ctx.strokeStyle = '#141e28';
                ctx.lineWidth = 8;
                ctx.beginPath();
                for (let i = 0; i < 10; i++) {
                    const r = i % 2 === 0 ? 68 : 30;
                    const a = (i * Math.PI) / 5 - Math.PI / 2;
                    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
                    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
                }
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            } else if (p.type === 'stripes') {
                const stripeCols = ['#f42941', '#ff981a', '#ffd426', '#45c868', '#00a8ff', '#a239ea'];
                ctx.fillStyle = '#f2f5f8';
                ctx.fillRect(0, 0, 1024, 256);
                for (let i = 0; i < stripeCols.length; i++) {
                    ctx.fillStyle = stripeCols[i];
                    ctx.beginPath();
                    const x0 = 80 + i * 144;
                    ctx.moveTo(x0, 256);
                    ctx.lineTo(x0 + 84, 0);
                    ctx.lineTo(x0 + 164, 0);
                    ctx.lineTo(x0 + 80, 256);
                    ctx.closePath();
                    ctx.fill();
                }
            } else {
                ctx.fillStyle = p.bg;
                ctx.fillRect(0, 0, 1024, 256);
                ctx.fillStyle = 'rgba(255,255,255,0.16)';
                ctx.fillRect(0, 0, 1024, 44);
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 12;
                ctx.strokeRect(10, 10, 1004, 236);
                ctx.fillStyle = p.accent;
                ctx.fillRect(28, 28, 28, 200);
                ctx.fillRect(968, 28, 28, 200);

                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.shadowColor = 'rgba(0,0,0,0.45)';
                ctx.shadowBlur = 12;
                ctx.font = 'bold 108px sans-serif';
                ctx.fillText(p.label, 512, 112);
                ctx.font = 'bold 40px sans-serif';
                ctx.fillStyle = p.accent;
                ctx.fillText(p.sub, 512, 196);
            }

            const tex = new THREE.CanvasTexture(cvs);
            tex.colorSpace = THREE.SRGBColorSpace;
            return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.25 });
        });
    }

    function createLilyPadTexture() {
        const cvs = document.createElement('canvas');
        cvs.width = 256;
        cvs.height = 256;
        const ctx = cvs.getContext('2d');
        ctx.fillStyle = '#48a842';
        ctx.fillRect(0, 0, 256, 256);

        const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
        grad.addColorStop(0, '#6ed152');
        grad.addColorStop(0.65, '#47a640');
        grad.addColorStop(1, '#2b7028');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);

        ctx.strokeStyle = 'rgba(182, 240, 128, 0.45)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(128, 128);
            ctx.lineTo(128 + Math.cos(a) * 120, 128 + Math.sin(a) * 120);
            ctx.stroke();
        }
        const tex = new THREE.CanvasTexture(cvs);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    // --------------------------------------------------------
    // WORLD-UV BOXES, MULTI-LOBE MERGED TREES & STONE BRIDGE GEOS
    // --------------------------------------------------------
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

    function createMultiLobeCrownGeometry() {
        // 5 overlapping faceted icosahedron foliage lobes with baked vertical AO (origin near canopy base)
        const specs = [
            { x:  0.00, y: 0.34, z:  0.00, rx: 0.56, ry: 0.52, rz: 0.56 },
            { x: -0.32, y: 0.14, z:  0.22, rx: 0.42, ry: 0.38, rz: 0.42 },
            { x:  0.34, y: 0.16, z:  0.18, rx: 0.40, ry: 0.36, rz: 0.40 },
            { x: -0.18, y: 0.20, z: -0.32, rx: 0.40, ry: 0.37, rz: 0.40 },
            { x:  0.18, y: 0.48, z: -0.14, rx: 0.38, ry: 0.36, rz: 0.38 }
        ];
        const aoFn = (x, y) => {
            const t = THREE.MathUtils.clamp((y + 0.25) / 1.10, 0, 1);
            const shade = 0.68 + t * 0.38;
            return [shade * 0.96, shade * 1.02, shade * 0.92];
        };
        const parts = specs.map((s) => {
            const g = new THREE.IcosahedronGeometry(1.0, 1);
            g.scale(s.rx, s.ry, s.rz);
            g.translate(s.x, s.y, s.z);
            return normalizeForMerge(g, aoFn);
        });
        const merged = mergeParts(parts);
        merged.computeVertexNormals();
        return merged;
    }

    function createTeardropConiferGeometry() {
        // Faceted cypress / conifer crown sculpted to taper gracefully near crown tip
        const g = new THREE.IcosahedronGeometry(0.65, 1);
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            let x = pos.getX(i);
            let y = pos.getY(i);
            let z = pos.getZ(i);
            const t = THREE.MathUtils.clamp((y + 0.65) / 1.30, 0, 1);
            const taper = 1.25 - t * 0.78;
            x *= taper;
            z *= taper;
            y = (t * 1.55) - 0.15;
            pos.setXYZ(i, x, y, z);
        }
        g.computeVertexNormals();
        return normalizeForMerge(g, (_x, y) => {
            const t = THREE.MathUtils.clamp((y + 0.15) / 1.55, 0, 1);
            const shade = 0.72 + t * 0.34;
            return [shade, shade * 1.02, shade * 0.90];
        });
    }

    function createBushClusterGeometry() {
        const specs = [
            { x:  0.00, y: 0.35, z:  0.00, r: 0.56 },
            { x: -0.34, y: 0.25, z:  0.14, r: 0.42 },
            { x:  0.34, y: 0.26, z: -0.10, r: 0.44 }
        ];
        const parts = specs.map((s) => {
            const g = new THREE.IcosahedronGeometry(s.r, 1);
            g.scale(1.0, 0.85, 1.0);
            g.translate(s.x, s.y, s.z);
            return normalizeForMerge(g, (_x, y) => {
                const t = THREE.MathUtils.clamp(y / 0.85, 0, 1);
                const shade = 0.68 + t * 0.36;
                return [shade * 0.95, shade * 1.02, shade * 0.92];
            });
        });
        const merged = mergeParts(parts);
        merged.computeVertexNormals();
        return merged;
    }

    function createPaddockFenceGeometry() {
        // Horizontal 2-rail wooden post-and-rail section (width 1.0 in X, height 1.0 in Y)
        const parts = [];
        for (const px of [-0.45, 0.45]) {
            const post = new THREE.BoxGeometry(0.10, 1.0, 0.10);
            post.translate(px, 0.5, 0);
            parts.push(normalizeForMerge(post));
        }
        for (const py of [0.42, 0.78]) {
            const rail = new THREE.BoxGeometry(1.0, 0.12, 0.06);
            rail.translate(0, py, 0);
            parts.push(normalizeForMerge(rail));
        }
        return mergeParts(parts);
    }

    function createGableRoofGeometry(uScale = 3.5, vScale = 2.0) {
        const hw = 0.54, hl = 0.53, h = 1.0;
        const positions = new Float32Array([
            -hw, 0, -hl,   -hw, 0, hl,    0, h, hl,
            -hw, 0, -hl,    0, h, hl,     0, h, -hl,
             hw, 0,  hl,    hw, 0, -hl,   0, h, -hl,
             hw, 0,  hl,    0, h, -hl,    0, h, hl,
            -hw, 0,  hl,    hw, 0,  hl,   0, h, hl,
             hw, 0, -hl,   -hw, 0, -hl,   0, h, -hl,
            -hw, 0, -hl,    hw, 0, -hl,   hw, 0, hl,
            -hw, 0, -hl,    hw, 0, hl,   -hw, 0, hl
        ]);
        const uvs = new Float32Array([
            0, 0, uScale, 0, uScale, vScale,
            0, 0, uScale, vScale, 0, vScale,
            0, 0, uScale, 0, uScale, vScale,
            0, 0, uScale, vScale, 0, vScale,
            0, 0, 1, 0, 0.5, 0.8,
            0, 0, 1, 0, 0.5, 0.8,
            0, 0, 1, 0, 1, 1,
            0, 0, 1, 1, 0, 1
        ]);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geo.computeVertexNormals();
        return geo;
    }

    function createGableTriangleGeometry(uScale = 2.2, vScale = 1.4) {
        const hw = 0.5, hl = 0.5, h = 1.0;
        const positions = new Float32Array([
            -hw, 0, hl,  hw, 0, hl,  0, h, hl,
             hw, 0, -hl, -hw, 0, -hl, 0, h, -hl,
            -hw, 0, -hl, -hw, 0, hl, 0, h, hl,
            -hw, 0, -hl, 0, h, hl, 0, h, -hl,
             hw, 0, hl, hw, 0, -hl, 0, h, -hl,
             hw, 0, hl, 0, h, -hl, 0, h, hl
        ]);
        const uvs = new Float32Array([
            0, 0, uScale, 0, uScale * 0.5, vScale,
            0, 0, uScale, 0, uScale * 0.5, vScale,
            0, 0, uScale, 0, uScale, vScale,
            0, 0, uScale, vScale, 0, vScale,
            0, 0, uScale, 0, uScale, vScale,
            0, 0, uScale, vScale, 0, vScale
        ]);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geo.computeVertexNormals();
        return geo;
    }

    function createPennantGeometry() {
        const pos = new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0, -1, 0]);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.computeVertexNormals();
        return geo;
    }

    function createStoneBridgeGeometries() {
        // Span X: -104m to +104m meeting the 7.2m embankment/towpath cleanly; arch crown Y: 36m, deck Y: 41.5m
        const shape = new THREE.Shape();
        const archHalfW = 56;
        const archCrownY = 36;
        const deckTopY = 41.5;
        const rampEnd = 104;
        const bankY = 7.2;

        shape.moveTo(-rampEnd, bankY);
        shape.lineTo(-archHalfW, 0);

        const segs = 28;
        for (let i = 0; i <= segs; i++) {
            const t = i / segs;
            const angle = Math.PI * (1 - t);
            shape.lineTo(Math.cos(angle) * archHalfW, Math.sin(angle) * archCrownY);
        }

        shape.lineTo(rampEnd, bankY);
        shape.lineTo(rampEnd, bankY + 3.2);
        shape.lineTo(archHalfW + 8, deckTopY - 1.0);
        shape.quadraticCurveTo(0, deckTopY + 3.2, -(archHalfW + 8), deckTopY - 1.0);
        shape.lineTo(-rampEnd, bankY + 3.2);
        shape.closePath();

        const bodyGeo = new THREE.ExtrudeGeometry(shape, {
            depth: 22,
            bevelEnabled: true,
            bevelThickness: 0.45,
            bevelSize: 0.35,
            bevelSegments: 1
        });
        bodyGeo.translate(0, 0, -11);

        const pos = bodyGeo.attributes.position;
        const norm = bodyGeo.attributes.normal;
        const uv = bodyGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
            const nx = Math.abs(norm.getX(i));
            const ny = Math.abs(norm.getY(i));
            const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
            if (ny > 0.65) uv.setXY(i, px / 12, pz / 12);
            else if (nx > 0.65) uv.setXY(i, pz / 12, py / 12);
            else uv.setXY(i, px / 12, py / 12);
        }
        uv.needsUpdate = true;

        const wallShape = new THREE.Shape();
        wallShape.moveTo(-rampEnd, bankY + 2.6);
        wallShape.lineTo(-(archHalfW + 8), deckTopY - 1.2);
        wallShape.quadraticCurveTo(0, deckTopY + 3.0, (archHalfW + 8), deckTopY - 1.2);
        wallShape.lineTo(rampEnd, bankY + 2.6);
        wallShape.lineTo(rampEnd, bankY + 7.4);
        wallShape.lineTo((archHalfW + 8), deckTopY + 4.0);
        wallShape.quadraticCurveTo(0, deckTopY + 8.0, -(archHalfW + 8), deckTopY + 4.0);
        wallShape.lineTo(-rampEnd, bankY + 7.4);
        wallShape.closePath();

        const parapetGeo = new THREE.ExtrudeGeometry(wallShape, { depth: 2.6, bevelEnabled: false });
        parapetGeo.translate(0, 0, -1.3);
        const wPos = parapetGeo.attributes.position;
        const wUv = parapetGeo.attributes.uv;
        for (let i = 0; i < wPos.count; i++) {
            wUv.setXY(i, wPos.getX(i) / 10, wPos.getY(i) / 10);
        }
        wUv.needsUpdate = true;

        return { bodyGeo, parapetGeo };
    }

    // --------------------------------------------------------
    // MAIN RIVER WORLD CONTROLLER
    // --------------------------------------------------------
    class RiverWorldManager {
        constructor() {
            this.scene = null;
            this.renderer = null;
            this.landscapeGroup = null;

            this.skyDome = null;
            this.skyMat = null;
            this.sunLight = null;
            this.hemiLight = null;
            this.ambientLight = null;
            this.fillLight = null;

            this.waterMat = null;
            this.waterMesh = null;
            this.waterfallMat = null;
            this.surfaceGroup = new THREE.Group();
            this.waterfallsGroup = new THREE.Group();
            this.bridgesGroup = new THREE.Group();
            this.sidingsGroup = new THREE.Group();
            this.sceneryGroup = new THREE.Group();
            this.cloudsGroup = new THREE.Group();
            this.startGateGroup = new THREE.Group();
            this.finishGateGroup = new THREE.Group();

            this.textures = {};
            this.materials = {};
            this.bridgeGeos = null;
            this.sidingSharedGeos = null;
            this.bridgeZPositions = [1150, 2550, 4420];
            this.cloudItems = [];

            this.lilyPadTemplate = null;
            this.reedTemplate = null;
            this.pigeonTemplate = null;

            this.waterFX = null;
            this.sidingBannerMats = [];
            this.sidingBackingMat = null;
            this.sidingPostMat = null;

            this.sceneryBuckets = null;
            this.chunkGeos = [];
            this.surfaceGeos = [];
            this.activeTrack = null;
            this.envBuilt = false;
        }

        init(scene, renderer, landscapeGroup, lights) {
            this.scene = scene;
            this.renderer = renderer;
            this.landscapeGroup = landscapeGroup;

            this.ambientLight = lights.ambientLight;
            this.hemiLight = lights.hemiLight;
            this.sunLight = lights.sunLight;
            this.fillLight = lights.fillLight;

            landscapeGroup.add(
                this.surfaceGroup,
                this.waterfallsGroup,
                this.bridgesGroup,
                this.sidingsGroup,
                this.sceneryGroup,
                this.cloudsGroup,
                this.startGateGroup,
                this.finishGateGroup
            );

            this.loadTextures();
            this.createSkyDome();
            this.createProceduralIBL();
            this.createWaterMaterial();
            this.createWaterfallMaterial();
            this.createTemplates();
            this.waterFX = new WaterFXSystem(scene);
        }

        loadTextures() {
            const maxAniso = (this.renderer && this.renderer.capabilities)
                ? Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8)
                : 4;
            const loader = new THREE.TextureLoader();

            const loadTex = (url, rx = 1, ry = 1, isSRGB = true) => {
                const tex = loader.load(url);
                tex.wrapS = THREE.RepeatWrapping;
                tex.wrapT = THREE.RepeatWrapping;
                tex.repeat.set(rx, ry);
                if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
                tex.anisotropy = maxAniso;
                return tex;
            };

            // Diffuse textures (SRGBColorSpace)
            this.textures.brick = loadTex('images/textures/british-brick.jpg', 1, 1, true);
            this.textures.plaster = loadTex('images/textures/plaster-render.jpg', 1, 1, true);
            this.textures.roofTerracotta = loadTex('images/textures/roof-terracotta.jpg', 1, 1, true);
            this.textures.roofSlate = loadTex('images/textures/roof-slate.jpg', 1, 1, true);
            this.textures.stone = loadTex('images/textures/cotswold-stone.jpg', 1, 1, true);
            this.textures.timber = loadTex('images/textures/timber-bank.jpg', 1, 1, true);
            this.textures.meadow = loadTex('images/textures/meadow-checkered.jpg', 1, 1, true);
            this.textures.meadowPlain = loadTex('images/textures/meadow-grass.jpg', 1, 1, true);
            this.textures.towpath = loadTex('images/textures/cobble-towpath.jpg', 1, 1, true);
            this.textures.cliffStrata = loadTex('images/textures/cliff-strata.jpg', 1, 1, true);

            // Tangent-space normal maps (linear NoColorSpace)
            this.textures.brickNormal = loadTex('images/textures/british-brick-normal.jpg', 1, 1, false);
            this.textures.plasterNormal = loadTex('images/textures/plaster-render-normal.jpg', 1, 1, false);
            this.textures.roofTerracottaNormal = loadTex('images/textures/roof-terracotta-normal.jpg', 1, 1, false);
            this.textures.roofSlateNormal = loadTex('images/textures/roof-slate-normal.jpg', 1, 1, false);
            this.textures.stoneNormal = loadTex('images/textures/cotswold-stone-normal.jpg', 1, 1, false);
            this.textures.timberNormal = loadTex('images/textures/timber-bank-normal.jpg', 1, 1, false);
            this.textures.towpathNormal = loadTex('images/textures/cobble-towpath-normal.jpg', 1, 1, false);
            this.textures.cliffStrataNormal = loadTex('images/textures/cliff-strata-normal.jpg', 1, 1, false);

            // Crisp architectural & foliage canvas textures
            this.textures.windowSash = createWindowSashTexture(maxAniso);
            this.textures.doorPanel = createDoorPanelTexture(maxAniso);
            this.textures.garageDoor = createGarageDoorTexture(maxAniso);
            this.textures.lilyPad = createLilyPadTexture();

            // PBR Shared Materials with tactile Normal Maps under Three.js r180 AgX
            this.materials.brick = new THREE.MeshStandardMaterial({
                map: this.textures.brick,
                normalMap: this.textures.brickNormal,
                normalScale: new THREE.Vector2(0.85, 0.85),
                roughness: 0.84,
                metalness: 0.02,
                envMapIntensity: 0.25
            });
            this.materials.stucco = new THREE.MeshStandardMaterial({
                map: this.textures.plaster,
                normalMap: this.textures.plasterNormal,
                normalScale: new THREE.Vector2(0.65, 0.65),
                color: 0xffffff,
                roughness: 0.88,
                metalness: 0.02,
                envMapIntensity: 0.25
            });
            this.materials.roofTerracotta = new THREE.MeshStandardMaterial({
                map: this.textures.roofTerracotta,
                normalMap: this.textures.roofTerracottaNormal,
                normalScale: new THREE.Vector2(0.85, 0.85),
                roughness: 0.78,
                metalness: 0.03,
                envMapIntensity: 0.25
            });
            this.materials.roofSlate = new THREE.MeshStandardMaterial({
                map: this.textures.roofSlate,
                normalMap: this.textures.roofSlateNormal,
                normalScale: new THREE.Vector2(0.75, 0.75),
                roughness: 0.72,
                metalness: 0.08,
                envMapIntensity: 0.25
            });
            this.materials.stone = new THREE.MeshStandardMaterial({
                map: this.textures.stone,
                normalMap: this.textures.stoneNormal,
                normalScale: new THREE.Vector2(0.90, 0.90),
                roughness: 0.86,
                metalness: 0.02,
                envMapIntensity: 0.25
            });
            this.materials.timber = new THREE.MeshStandardMaterial({
                map: this.textures.timber,
                normalMap: this.textures.timberNormal,
                normalScale: new THREE.Vector2(0.85, 0.85),
                roughness: 0.84,
                metalness: 0.02,
                envMapIntensity: 0.25
            });
            this.materials.woodTrim = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.04, envMapIntensity: 0.25 });
            this.materials.windowSash = new THREE.MeshStandardMaterial({
                map: this.textures.windowSash,
                color: 0xffffff,
                roughness: 0.22,
                metalness: 0.28,
                envMapIntensity: 0.80
            });
            this.materials.doorPanel = new THREE.MeshStandardMaterial({
                map: this.textures.doorPanel,
                color: 0xffffff,
                roughness: 0.62,
                metalness: 0.08,
                envMapIntensity: 0.30
            });
            this.materials.garageDoor = new THREE.MeshStandardMaterial({
                map: this.textures.garageDoor,
                color: 0xffffff,
                roughness: 0.58,
                metalness: 0.10,
                envMapIntensity: 0.30
            });
            this.materials.foliage = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02, flatShading: true, envMapIntensity: 0.22 });
            this.materials.foliageLush = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.86, metalness: 0.02, flatShading: true, envMapIntensity: 0.22 });
            this.materials.cloud = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.0, flatShading: true, envMapIntensity: 0.22 });
            this.materials.bunting = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 0.22 });

            this.materials.towpath = new THREE.MeshStandardMaterial({
                map: this.textures.towpath,
                normalMap: this.textures.towpathNormal,
                normalScale: new THREE.Vector2(0.75, 0.75),
                roughness: 0.90,
                metalness: 0.02,
                envMapIntensity: 0.22
            });
            this.materials.meadow = new THREE.MeshStandardMaterial({
                map: this.textures.meadow,
                roughness: 0.90,
                metalness: 0.02,
                envMapIntensity: 0.22
            });
            this.materials.cliffStrata = new THREE.MeshStandardMaterial({
                map: this.textures.cliffStrata,
                normalMap: this.textures.cliffStrataNormal,
                normalScale: new THREE.Vector2(0.95, 0.95),
                roughness: 0.90,
                metalness: 0.02,
                envMapIntensity: 0.18
            });
            this.materials.grassLip = new THREE.MeshStandardMaterial({
                map: this.textures.meadowPlain,
                color: 0x8ae05a,
                roughness: 0.86,
                metalness: 0.02,
                envMapIntensity: 0.22
            });
            this.materials.hills = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.92,
                metalness: 0.01,
                flatShading: true,
                envMapIntensity: 0.18
            });

            // Sponsor + Regatta Banners
            const sponsorFiles = [
                'images/sidings/1.jpg', 'images/sidings/2.jpg', 'images/sidings/3.jpg',
                'images/sidings/4.jpg', 'images/sidings/5.jpg', 'images/sidings/6.jpg',
                'images/sidings/7.jpg', 'images/sidings/8.jpg', 'images/sidings/9.jpg',
                'images/sidings/10.jpg', 'images/sidings/bingo.jpg', 'images/sidings/URL.jpg'
            ];
            const sponsorMats = sponsorFiles.map(url => {
                const tex = loader.load(url);
                tex.colorSpace = THREE.SRGBColorSpace;
                return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.25 });
            });
            const regattaMats = createRegattaBannerMaterials();
            this.sidingBannerMats = [];
            const maxLen = Math.max(sponsorMats.length, regattaMats.length);
            for (let i = 0; i < maxLen; i++) {
                this.sidingBannerMats.push(regattaMats[i % regattaMats.length]);
                this.sidingBannerMats.push(sponsorMats[i % sponsorMats.length]);
            }
            this.sidingBackingMat = new THREE.MeshStandardMaterial({ color: 0x7c5434, roughness: 0.85, envMapIntensity: 0.22 });
            this.sidingPostMat = new THREE.MeshStandardMaterial({ color: 0x5d3d24, roughness: 0.86, envMapIntensity: 0.22 });

            this.bridgeGeos = createStoneBridgeGeometries();
        }

        createSkyDome() {
            const skyGeo = new THREE.SphereGeometry(3200, 32, 20);
            this.skyMat = new THREE.ShaderMaterial({
                side: THREE.BackSide,
                depthWrite: false,
                fog: false,
                uniforms: {
                    uTopColor: { value: new THREE.Color(0x1b7be0) },
                    uMidColor: { value: new THREE.Color(0x5ab8ff) },
                    uHorizonColor: { value: new THREE.Color(0xaedfff) },
                    uSunDir: { value: new THREE.Vector3(0.42, 0.58, 0.68).normalize() },
                    uSunColor: { value: new THREE.Color(0xfff5dc) }
                },
                vertexShader: `
                    varying vec3 vWorldDir;
                    void main() {
                        vec4 wp = modelMatrix * vec4(position, 1.0);
                        vWorldDir = position;
                        gl_Position = projectionMatrix * viewMatrix * wp;
                    }
                `,
                fragmentShader: `
                    uniform vec3 uTopColor;
                    uniform vec3 uMidColor;
                    uniform vec3 uHorizonColor;
                    uniform vec3 uSunDir;
                    uniform vec3 uSunColor;
                    varying vec3 vWorldDir;

                    void main() {
                        vec3 dir = normalize(vWorldDir);
                        float h = clamp(dir.y, 0.0, 1.0);
                        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
                        col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));

                        float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
                        float halo = pow(sunCos, 10.0) * 0.28;
                        float disc = smoothstep(0.9965, 0.9992, sunCos) * 0.95;
                        col = clamp(col + uSunColor * (halo + disc), 0.0, 1.0);

                        gl_FragColor = vec4(col, 1.0);
                        #include <colorspace_fragment>
                    }
                `
            });
            this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
            this.skyDome.frustumCulled = false;
            this.skyDome.renderOrder = -10;
            this.scene.add(this.skyDome);
        }

        createProceduralIBL() {
            if (!this.renderer || typeof THREE.PMREMGenerator === 'undefined' || this.envBuilt) return;
            try {
                const pmrem = new THREE.PMREMGenerator(this.renderer);
                pmrem.compileEquirectangularShader();
                const envScene = new THREE.Scene();

                const dome = new THREE.Mesh(
                    new THREE.SphereGeometry(20, 16, 12),
                    new THREE.MeshBasicMaterial({ color: 0x6ec3ff, side: THREE.BackSide })
                );
                const meadowBounce = new THREE.Mesh(
                    new THREE.CircleGeometry(18, 16),
                    new THREE.MeshBasicMaterial({ color: 0x5aa144 })
                );
                meadowBounce.rotation.x = -Math.PI / 2;
                meadowBounce.position.y = -4;

                const sunCard = new THREE.Mesh(
                    new THREE.SphereGeometry(2.5, 12, 10),
                    new THREE.MeshBasicMaterial({ color: 0xffffff })
                );
                sunCard.position.set(8, 11, 10);

                envScene.add(dome, meadowBounce, sunCard);
                const rt = pmrem.fromScene(envScene, 0.04);
                this.scene.environment = rt.texture;

                dome.geometry.dispose();
                dome.material.dispose();
                meadowBounce.geometry.dispose();
                meadowBounce.material.dispose();
                sunCard.geometry.dispose();
                sunCard.material.dispose();
                pmrem.dispose();
                this.envBuilt = true;
            } catch (e) {
                console.warn('[RiverWorld] PMREM env map skipped:', e);
            }
        }

        createWaterMaterial() {
            this.waterMat = new THREE.ShaderMaterial({
                fog: false,
                uniforms: {
                    uTime: { value: 0 },
                    uShallowColor: { value: new THREE.Color(0x3bd8d8) },
                    uDeepColor: { value: new THREE.Color(0x1384b6) },
                    uSkyColor: { value: new THREE.Color(0x7fd2ff) },
                    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
                    uSunColor: { value: new THREE.Color(0xfff8e2) },
                    uFogColor: { value: new THREE.Color(0xaedfff) },
                    uFogNear: { value: 680.0 },
                    uFogFar: { value: 3100.0 }
                },
                vertexShader: `
                    uniform float uTime;
                    varying vec2 vUv;
                    varying vec3 vWorldPos;
                    varying float vViewDist;
                    varying float vWaveHeight;

                    void main() {
                        vUv = uv;
                        vec3 pos = position;
                        float bankTaper = smoothstep(0.0, 0.09, uv.x) * smoothstep(1.0, 0.91, uv.x);
                        float w1 = sin(pos.z * 0.085 - uTime * 2.45 + pos.x * 0.04) * 0.25;
                        float w2 = cos(pos.x * 0.135 + pos.z * 0.055 - uTime * 1.90) * 0.16;
                        float w3 = sin((pos.x - pos.z) * 0.115 + uTime * 1.60) * 0.09;
                        float disp = (w1 + w2 + w3) * bankTaper;
                        pos.y += disp;
                        vWaveHeight = disp;

                        vec4 wp = modelMatrix * vec4(pos, 1.0);
                        vWorldPos = wp.xyz;
                        vec4 mvPos = viewMatrix * wp;
                        vViewDist = -mvPos.z;
                        gl_Position = projectionMatrix * mvPos;
                    }
                `,
                fragmentShader: `
                    uniform float uTime;
                    uniform vec3 uShallowColor;
                    uniform vec3 uDeepColor;
                    uniform vec3 uSkyColor;
                    uniform vec3 uSunDir;
                    uniform vec3 uSunColor;
                    uniform vec3 uFogColor;
                    uniform float uFogNear;
                    uniform float uFogFar;

                    varying vec2 vUv;
                    varying vec3 vWorldPos;
                    varying float vViewDist;
                    varying float vWaveHeight;

                    void main() {
                        // Crisp low-poly triangle facet normal
                        vec3 dpdx = dFdx(vWorldPos);
                        vec3 dpdy = dFdy(vWorldPos);
                        vec3 N = normalize(cross(dpdx, dpdy));
                        if (N.y < 0.0) N = -N;

                        float edgeDist = min(vUv.x, 1.0 - vUv.x);
                        float depthT = smoothstep(0.02, 0.28, edgeDist);
                        vec3 baseCol = mix(uShallowColor, uDeepColor, depthT);

                        // Crisp faceted lighting + subtle longitudinal current streak sheen
                        float diff = dot(N, normalize(uSunDir));
                        float streak = sin(vWorldPos.x * 0.24 + sin(vWorldPos.z * 0.04 - uTime * 1.5) * 1.5) * 0.5 + 0.5;
                        float microRibbon = smoothstep(0.84, 0.98, sin(vWorldPos.x * 0.48 + sin(vWorldPos.z * 0.05 - uTime * 2.1) * 1.8));
                        baseCol *= (0.85 + diff * 0.30 + vWaveHeight * 0.22 + streak * 0.07);
                        baseCol += vec3(0.42, 0.85, 0.96) * microRibbon * 0.14;

                        // Fresnel sky reflection
                        vec3 V = normalize(cameraPosition - vWorldPos);
                        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
                        baseCol = mix(baseCol, uSkyColor, clamp(fresnel * 0.44, 0.0, 0.48));

                        // Crisp sun glints on facet peaks
                        vec3 H = normalize(normalize(uSunDir) + V);
                        float spec = pow(max(dot(N, H), 0.0), 68.0) * 0.72;
                        baseCol += uSunColor * spec;

                        // Animated white shoreline foam hugging both timber banks
                        float foamWave = sin(vWorldPos.z * 0.22 - uTime * 2.8) * 0.012 + cos(vWorldPos.z * 0.41 + uTime * 1.9) * 0.008;
                        float foam = 1.0 - smoothstep(0.016, 0.056 + foamWave, edgeDist);
                        baseCol = mix(baseCol, vec3(0.95, 0.99, 1.0), foam * 0.82);

                        gl_FragColor = vec4(baseCol, 1.0);
                        #include <tonemapping_fragment>
                        #include <colorspace_fragment>

                        // Blend distance fog in output color space to match skyDome/scene.fog seamlessly
                        float fogFactor = smoothstep(uFogNear, uFogFar, vViewDist);
                        vec3 fogOut = linearToOutputTexel(vec4(uFogColor, 1.0)).rgb;
                        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogOut, clamp(fogFactor, 0.0, 1.0));
                    }
                `
            });
        }

        createWaterfallMaterial() {
            this.waterfallMat = new THREE.ShaderMaterial({
                fog: false,
                side: THREE.DoubleSide,
                uniforms: {
                    uTime: { value: 0 },
                    uWaterColor: { value: new THREE.Color(0x45e5f0) },
                    uDeepColor: { value: new THREE.Color(0x169bd8) },
                    uFogColor: { value: new THREE.Color(0xaedfff) },
                    uFogNear: { value: 680.0 },
                    uFogFar: { value: 3100.0 }
                },
                vertexShader: `
                    varying vec2 vUv;
                    varying float vViewDist;
                    void main() {
                        vUv = uv;
                        vec4 wp = modelMatrix * vec4(position, 1.0);
                        vec4 mvPos = viewMatrix * wp;
                        vViewDist = -mvPos.z;
                        gl_Position = projectionMatrix * mvPos;
                    }
                `,
                fragmentShader: `
                    uniform float uTime;
                    uniform vec3 uWaterColor;
                    uniform vec3 uDeepColor;
                    uniform vec3 uFogColor;
                    uniform float uFogNear;
                    uniform float uFogFar;
                    varying vec2 vUv;
                    varying float vViewDist;

                    void main() {
                        float flow = vUv.y + uTime * 1.45;
                        float streak1 = sin(vUv.x * 26.0 + sin(flow * 4.0) * 0.7) * 0.5 + 0.5;
                        float streak2 = cos(vUv.x * 42.0 - sin(flow * 6.5) * 0.5) * 0.5 + 0.5;
                        float foamStreaks = smoothstep(0.55, 0.92, streak1 * 0.65 + streak2 * 0.35);

                        vec3 col = mix(uDeepColor, uWaterColor, 0.55 + streak1 * 0.35);
                        col = mix(col, vec3(0.94, 0.99, 1.0), foamStreaks * 0.65);

                        // Bright churning crest at top & splash foam at base
                        float topFoam = smoothstep(0.84, 0.99, vUv.y);
                        float botFoam = 1.0 - smoothstep(0.02, 0.24 + sin(vUv.x * 20.0 + uTime * 5.0) * 0.04, vUv.y);
                        col = mix(col, vec3(0.96, 1.0, 1.0), max(topFoam * 0.6, botFoam * 0.92));

                        gl_FragColor = vec4(col, 1.0);
                        #include <tonemapping_fragment>
                        #include <colorspace_fragment>

                        float fogFactor = smoothstep(uFogNear, uFogFar, vViewDist);
                        vec3 fogOut = linearToOutputTexel(vec4(uFogColor, 1.0)).rgb;
                        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogOut, clamp(fogFactor, 0.0, 1.0));
                    }
                `
            });
        }

        applyTrackTheme(track) {
            this.activeTrack = track;
            if (!track) return;

            if (this.scene) {
                this.scene.background = new THREE.Color(track.fogColor);
                if (this.scene.fog) {
                    this.scene.fog.color.setHex(track.fogColor);
                    this.scene.fog.near = 680;
                    this.scene.fog.far = 3100;
                }
            }
            if (this.renderer) {
                this.renderer.setClearColor(track.fogColor, 1);
            }
            if (this.skyMat) {
                this.skyMat.uniforms.uTopColor.value.setHex(track.skyTop);
                this.skyMat.uniforms.uMidColor.value.setHex(track.skyMid);
                this.skyMat.uniforms.uHorizonColor.value.setHex(track.fogColor);
                this.skyMat.uniforms.uSunColor.value.setHex(track.sunColor);
            }
            if (this.waterMat) {
                this.waterMat.uniforms.uShallowColor.value.setHex(track.waterShallow);
                this.waterMat.uniforms.uDeepColor.value.setHex(track.waterDeep);
                this.waterMat.uniforms.uSkyColor.value.setHex(track.skyMid);
                this.waterMat.uniforms.uSunColor.value.setHex(track.sunColor);
                this.waterMat.uniforms.uFogColor.value.setHex(track.fogColor);
            }
            if (this.waterfallMat) {
                this.waterfallMat.uniforms.uWaterColor.value.setHex(track.waterShallow);
                this.waterfallMat.uniforms.uDeepColor.value.setHex(track.waterDeep);
                this.waterfallMat.uniforms.uFogColor.value.setHex(track.fogColor);
            }
            if (this.sunLight) {
                this.sunLight.color.setHex(track.sunColor);
                this.sunLight.intensity = track.sunIntensity || 2.95;
            }
        }

        // --------------------------------------------------------
        // BUILD RIVER SURFACE, TIMBER BANKS, TOWPATHS, STRATA CLIFFS & HILLS
        // --------------------------------------------------------
        disposeSurfaceGroup() {
            this.surfaceGroup.clear();
            this.waterfallsGroup.clear();
            for (const g of this.surfaceGeos) {
                g.dispose();
            }
            this.surfaceGeos = [];
        }

        buildRiverAndTerrain(profile, raceDistance, track) {
            this.disposeSurfaceGroup();

            const minZ = -1800;
            const maxZ = raceDistance + 2200;
            const stepZ = 18;
            const count = Math.ceil((maxZ - minZ) / stepZ) + 1;
            const halfW = 60.0; // CONFIG.roadWidth / 2

            // 1. Subdivided Water Surface Ribbon
            const wCols = 14;
            const wVertsPerRow = wCols + 1;
            const wPos = new Float32Array(count * wVertsPerRow * 3);
            const wUv = new Float32Array(count * wVertsPerRow * 2);
            const wIdx = [];

            // 2. Taller Timber Retaining Banks (y = -1.6 .. 7.2m, thickness 4.2m)
            const bankH = 7.2;
            const bankBot = -1.6;
            const wallThick = 4.2;
            const pathInner = halfW + wallThick; // 64.2m
            const lBankPos = new Float32Array(count * 4 * 3), lBankUv = new Float32Array(count * 4 * 2), lBankIdx = [];
            const rBankPos = new Float32Array(count * 4 * 3), rBankUv = new Float32Array(count * 4 * 2), rBankIdx = [];

            // 3. Cobble & Gravel Towpaths (offset 64.2 .. 94.0m, y = 7.2m)
            const pathOuter = 94.0;
            const lPathPos = new Float32Array(count * 2 * 3), lPathUv = new Float32Array(count * 2 * 2), lPathIdx = [];
            const rPathPos = new Float32Array(count * 2 * 3), rPathUv = new Float32Array(count * 2 * 2), rPathIdx = [];

            // 4. Tier-1 Checkered Village Lawn Shelf (offset 94 .. 205m + wave, y = 7.2 .. 9.6m)
            const t1BaseOuter = 205.0;
            const lM1Pos = new Float32Array(count * 2 * 3), lM1Uv = new Float32Array(count * 2 * 2), lM1Idx = [];
            const rM1Pos = new Float32Array(count * 2 * 3), rM1Uv = new Float32Array(count * 2 * 2), rM1Idx = [];

            // 5. Cliff 1: Golden Stratified Sandstone Wall (rising y = 9.6 -> 44.0m) + Overhanging Grass Lip 1
            const t2BaseInner = 226.0;
            const t2InnerY = 44.0;
            const lC1Pos = new Float32Array(count * 2 * 3), lC1Uv = new Float32Array(count * 2 * 2), lC1Idx = [];
            const rC1Pos = new Float32Array(count * 2 * 3), rC1Uv = new Float32Array(count * 2 * 2), rC1Idx = [];
            const lLip1Pos = new Float32Array(count * 3 * 3), lLip1Uv = new Float32Array(count * 3 * 2), lLip1Idx = [];
            const rLip1Pos = new Float32Array(count * 3 * 3), rLip1Uv = new Float32Array(count * 3 * 2), rLip1Idx = [];

            // 6. Tier-2 Checkered Upper Meadow Shelf (offset 226 .. 405m, y = 44.0 .. 50.0m)
            const t2BaseOuter = 405.0;
            const t2OuterY = 50.0;
            const lM2Pos = new Float32Array(count * 2 * 3), lM2Uv = new Float32Array(count * 2 * 2), lM2Idx = [];
            const rM2Pos = new Float32Array(count * 2 * 3), rM2Uv = new Float32Array(count * 2 * 2), rM2Idx = [];

            // 7. Cliff 2: Upper Golden Stratified Bluff (rising y = 50.0 -> 98.0m) + Overhanging Grass Lip 2
            const upperHillStart = 448.0;
            const upperHillY = 98.0;
            const lC2Pos = new Float32Array(count * 2 * 3), lC2Uv = new Float32Array(count * 2 * 2), lC2Idx = [];
            const rC2Pos = new Float32Array(count * 2 * 3), rC2Uv = new Float32Array(count * 2 * 2), rC2Idx = [];
            const lLip2Pos = new Float32Array(count * 3 * 3), lLip2Uv = new Float32Array(count * 3 * 2), lLip2Idx = [];
            const rLip2Pos = new Float32Array(count * 3 * 3), rLip2Uv = new Float32Array(count * 3 * 2), rLip2Idx = [];

            // 8. Layered Low-Poly Distant Countryside Hills (offset 448 .. 1950m)
            const hillBands = [
                [448,  98.0,   4.0,  2.0],
                [660, 128.0,  22.0,  9.0],
                [980, 178.0,  36.0, 14.0],
                [1420, 232.0, 44.0, 18.0],
                [1950, 125.0, 24.0, 10.0]
            ];
            const hCols = hillBands.length;
            const lHillPos = new Float32Array(count * hCols * 3);
            const rHillPos = new Float32Array(count * hCols * 3);

            const trackSeed = (RIVER_TRACKS.indexOf(track) + 1) * 1.37;

            for (let i = 0; i < count; i++) {
                const z = Math.min(maxZ, minZ + i * stepZ);
                const pt = profile.getPoint(z);
                const rx = pt.right.x;
                const rz = pt.right.z;

                // Subtle organic meander for Cliff 1 and Cliff 2 faces (Image 1 & 2 natural cliffs)
                const cliffWaveL = Math.sin(z * 0.0045 + trackSeed) * 10.0 + Math.cos(z * 0.011) * 4.5;
                const cliffWaveR = Math.sin(z * 0.0042 + trackSeed + 2.1) * 10.0 + Math.cos(z * 0.010 + 1.1) * 4.5;

                // Water ribbon
                for (let c = 0; c <= wCols; c++) {
                    const u = c / wCols;
                    const lat = (u - 0.5) * 2.0 * halfW;
                    const idx = (i * wVertsPerRow + c);
                    wPos[idx * 3] = pt.x + lat * rx;
                    wPos[idx * 3 + 1] = 0.0;
                    wPos[idx * 3 + 2] = pt.z + lat * rz;
                    wUv[idx * 2] = u;
                    wUv[idx * 2 + 1] = z / 60.0;
                }

                // Timber Retaining Banks (upright plank UVs along vertical wall)
                const vB = i * 4;
                const bankU = z / 14.0;
                const liX = pt.x - halfW * rx, liZ = pt.z - halfW * rz;
                const loX = pt.x - pathInner * rx, loZ = pt.z - pathInner * rz;
                lBankPos[vB*3]=liX; lBankPos[vB*3+1]=bankBot; lBankPos[vB*3+2]=liZ; lBankUv[vB*2]=bankU; lBankUv[vB*2+1]=0.0;
                lBankPos[(vB+1)*3]=liX; lBankPos[(vB+1)*3+1]=bankH; lBankPos[(vB+1)*3+2]=liZ; lBankUv[(vB+1)*2]=bankU; lBankUv[(vB+1)*2+1]=0.78;
                lBankPos[(vB+2)*3]=loX; lBankPos[(vB+2)*3+1]=bankH; lBankPos[(vB+2)*3+2]=loZ; lBankUv[(vB+2)*2]=bankU; lBankUv[(vB+2)*2+1]=0.94;
                lBankPos[(vB+3)*3]=loX; lBankPos[(vB+3)*3+1]=bankH-0.25; lBankPos[(vB+3)*3+2]=loZ; lBankUv[(vB+3)*2]=bankU; lBankUv[(vB+3)*2+1]=1.0;

                const riX = pt.x + halfW * rx, riZ = pt.z + halfW * rz;
                const roX = pt.x + pathInner * rx, roZ = pt.z + pathInner * rz;
                rBankPos[vB*3]=riX; rBankPos[vB*3+1]=bankBot; rBankPos[vB*3+2]=riZ; rBankUv[vB*2]=bankU; rBankUv[vB*2+1]=0.0;
                rBankPos[(vB+1)*3]=riX; rBankPos[(vB+1)*3+1]=bankH; rBankPos[(vB+1)*3+2]=riZ; rBankUv[(vB+1)*2]=bankU; rBankUv[(vB+1)*2+1]=0.78;
                rBankPos[(vB+2)*3]=roX; rBankPos[(vB+2)*3+1]=bankH; rBankPos[(vB+2)*3+2]=roZ; rBankUv[(vB+2)*2]=bankU; rBankUv[(vB+2)*2+1]=0.94;
                rBankPos[(vB+3)*3]=roX; rBankPos[(vB+3)*3+1]=bankH-0.25; rBankPos[(vB+3)*3+2]=roZ; rBankUv[(vB+3)*2]=bankU; rBankUv[(vB+3)*2+1]=1.0;

                // Cobble Towpaths
                const v2 = i * 2;
                const pathV = z / 28.0;
                const pathU = (pathOuter - pathInner) / 28.0;
                const lpOX = pt.x - pathOuter * rx, lpOZ = pt.z - pathOuter * rz;
                const rpOX = pt.x + pathOuter * rx, rpOZ = pt.z + pathOuter * rz;
                lPathPos[v2*3]=loX; lPathPos[v2*3+1]=bankH; lPathPos[v2*3+2]=loZ; lPathUv[v2*2]=0; lPathUv[v2*2+1]=pathV;
                lPathPos[(v2+1)*3]=lpOX; lPathPos[(v2+1)*3+1]=bankH; lPathPos[(v2+1)*3+2]=lpOZ; lPathUv[(v2+1)*2]=-pathU; lPathUv[(v2+1)*2+1]=pathV;
                rPathPos[v2*3]=roX; rPathPos[v2*3+1]=bankH; rPathPos[v2*3+2]=roZ; rPathUv[v2*2]=0; rPathUv[v2*2+1]=pathV;
                rPathPos[(v2+1)*3]=rpOX; rPathPos[(v2+1)*3+1]=bankH; rPathPos[(v2+1)*3+2]=rpOZ; rPathUv[(v2+1)*2]=pathU; rPathUv[(v2+1)*2+1]=pathV;

                // Tier-1 Checkered Meadow (offset 94 .. 205 + cliffWave)
                const t1OutL = t1BaseOuter + cliffWaveL;
                const t1OutR = t1BaseOuter + cliffWaveR;
                const m1V = z / 38.0;
                const lm1X = pt.x - t1OutL * rx, lm1Z = pt.z - t1OutL * rz;
                const rm1X = pt.x + t1OutR * rx, rm1Z = pt.z + t1OutR * rz;
                lM1Pos[v2*3]=lpOX; lM1Pos[v2*3+1]=bankH; lM1Pos[v2*3+2]=lpOZ; lM1Uv[v2*2]=0; lM1Uv[v2*2+1]=m1V;
                lM1Pos[(v2+1)*3]=lm1X; lM1Pos[(v2+1)*3+1]=9.6; lM1Pos[(v2+1)*3+2]=lm1Z; lM1Uv[(v2+1)*2]=-(t1OutL-pathOuter)/38.0; lM1Uv[(v2+1)*2+1]=m1V;
                rM1Pos[v2*3]=rpOX; rM1Pos[v2*3+1]=bankH; rM1Pos[v2*3+2]=rpOZ; rM1Uv[v2*2]=0; rM1Uv[v2*2+1]=m1V;
                rM1Pos[(v2+1)*3]=rm1X; rM1Pos[(v2+1)*3+1]=9.6; rM1Pos[(v2+1)*3+2]=rm1Z; rM1Uv[(v2+1)*2]=(t1OutR-pathOuter)/38.0; rM1Uv[(v2+1)*2+1]=m1V;

                // Cliff 1 Strata Wall (offset t1Out -> t2In, rising y = 9.6 -> 44.0)
                const t2InL = t2BaseInner + cliffWaveL;
                const t2InR = t2BaseInner + cliffWaveR;
                const lc1X = pt.x - t2InL * rx, lc1Z = pt.z - t2InL * rz;
                const rc1X = pt.x + t2InR * rx, rc1Z = pt.z + t2InR * rz;
                const c1U = z / 42.0;
                lC1Pos[v2*3]=lm1X; lC1Pos[v2*3+1]=9.4; lC1Pos[v2*3+2]=lm1Z; lC1Uv[v2*2]=c1U; lC1Uv[v2*2+1]=0.0;
                lC1Pos[(v2+1)*3]=lc1X; lC1Pos[(v2+1)*3+1]=t2InnerY; lC1Pos[(v2+1)*3+2]=lc1Z; lC1Uv[(v2+1)*2]=c1U; lC1Uv[(v2+1)*2+1]=1.2;
                rC1Pos[v2*3]=rm1X; rC1Pos[v2*3+1]=9.4; rC1Pos[v2*3+2]=rm1Z; rC1Uv[v2*2]=c1U; rC1Uv[v2*2+1]=0.0;
                rC1Pos[(v2+1)*3]=rc1X; rC1Pos[(v2+1)*3+1]=t2InnerY; rC1Pos[(v2+1)*3+2]=rc1Z; rC1Uv[(v2+1)*2]=c1U; rC1Uv[(v2+1)*2+1]=1.2;

                // Grass Lip 1 overhanging top of Cliff 1 (3 verts per step: inner shelf, outer curl crest, lower overhang edge)
                const v3 = i * 3;
                const lip1EdgeL = t2InL - 4.2, lip1EdgeR = t2InR - 4.2;
                lLip1Pos[v3*3]=lc1X; lLip1Pos[v3*3+1]=t2InnerY+0.25; lLip1Pos[v3*3+2]=lc1Z; lLip1Uv[v3*2]=c1U; lLip1Uv[v3*2+1]=1;
                lLip1Pos[(v3+1)*3]=pt.x-lip1EdgeL*rx; lLip1Pos[(v3+1)*3+1]=t2InnerY+0.45; lLip1Pos[(v3+1)*3+2]=pt.z-lip1EdgeL*rz; lLip1Uv[(v3+1)*2]=c1U; lLip1Uv[(v3+1)*2+1]=0.5;
                lLip1Pos[(v3+2)*3]=pt.x-(lip1EdgeL+0.8)*rx; lLip1Pos[(v3+2)*3+1]=t2InnerY-3.6; lLip1Pos[(v3+2)*3+2]=pt.z-(lip1EdgeL+0.8)*rz; lLip1Uv[(v3+2)*2]=c1U; lLip1Uv[(v3+2)*2+1]=0;

                rLip1Pos[v3*3]=rc1X; rLip1Pos[v3*3+1]=t2InnerY+0.25; rLip1Pos[v3*3+2]=rc1Z; rLip1Uv[v3*2]=c1U; rLip1Uv[v3*2+1]=1;
                rLip1Pos[(v3+1)*3]=pt.x+lip1EdgeR*rx; rLip1Pos[(v3+1)*3+1]=t2InnerY+0.45; rLip1Pos[(v3+1)*3+2]=pt.z+lip1EdgeR*rz; rLip1Uv[(v3+1)*2]=c1U; rLip1Uv[(v3+1)*2+1]=0.5;
                rLip1Pos[(v3+2)*3]=pt.x+(lip1EdgeR+0.8)*rx; rLip1Pos[(v3+2)*3+1]=t2InnerY-3.6; rLip1Pos[(v3+2)*3+2]=pt.z+(lip1EdgeR+0.8)*rz; rLip1Uv[(v3+2)*2]=c1U; rLip1Uv[(v3+2)*2+1]=0;

                // Tier-2 Checkered Meadow Shelf (offset t2In .. t2Out + cliffWave2)
                const t2OutL = t2BaseOuter + cliffWaveL * 0.7;
                const t2OutR = t2BaseOuter + cliffWaveR * 0.7;
                const m2V = z / 44.0;
                const lm2X = pt.x - t2OutL * rx, lm2Z = pt.z - t2OutL * rz;
                const rm2X = pt.x + t2OutR * rx, rm2Z = pt.z + t2OutR * rz;
                lM2Pos[v2*3]=lc1X; lM2Pos[v2*3+1]=t2InnerY; lM2Pos[v2*3+2]=lc1Z; lM2Uv[v2*2]=0; lM2Uv[v2*2+1]=m2V;
                lM2Pos[(v2+1)*3]=lm2X; lM2Pos[(v2+1)*3+1]=t2OuterY; lM2Pos[(v2+1)*3+2]=lm2Z; lM2Uv[(v2+1)*2]=-(t2OutL-t2InL)/44.0; lM2Uv[(v2+1)*2+1]=m2V;
                rM2Pos[v2*3]=rc1X; rM2Pos[v2*3+1]=t2InnerY; rM2Pos[v2*3+2]=rc1Z; rM2Uv[v2*2]=0; rM2Uv[v2*2+1]=m2V;
                rM2Pos[(v2+1)*3]=rm2X; rM2Pos[(v2+1)*3+1]=t2OuterY; rM2Pos[(v2+1)*3+2]=rm2Z; rM2Uv[(v2+1)*2]=(t2OutR-t2InR)/44.0; rM2Uv[(v2+1)*2+1]=m2V;

                // Cliff 2 Upper Strata Wall (rising y = 50 -> 98) + Overhanging Grass Lip 2
                const uInL = upperHillStart + cliffWaveL * 0.6;
                const uInR = upperHillStart + cliffWaveR * 0.6;
                const lc2X = pt.x - uInL * rx, lc2Z = pt.z - uInL * rz;
                const rc2X = pt.x + uInR * rx, rc2Z = pt.z + uInR * rz;
                const c2U = z / 52.0;
                lC2Pos[v2*3]=lm2X; lC2Pos[v2*3+1]=t2OuterY-0.2; lC2Pos[v2*3+2]=lm2Z; lC2Uv[v2*2]=c2U; lC2Uv[v2*2+1]=0.0;
                lC2Pos[(v2+1)*3]=lc2X; lC2Pos[(v2+1)*3+1]=upperHillY; lC2Pos[(v2+1)*3+2]=lc2Z; lC2Uv[(v2+1)*2]=c2U; lC2Uv[(v2+1)*2+1]=1.5;
                rC2Pos[v2*3]=rm2X; rC2Pos[v2*3+1]=t2OuterY-0.2; rC2Pos[v2*3+2]=rm2Z; rC2Uv[v2*2]=c2U; rC2Uv[v2*2+1]=0.0;
                rC2Pos[(v2+1)*3]=rc2X; rC2Pos[(v2+1)*3+1]=upperHillY; rC2Pos[(v2+1)*3+2]=rc2Z; rC2Uv[(v2+1)*2]=c2U; rC2Uv[(v2+1)*2+1]=1.5;

                const lip2EdgeL = uInL - 5.2, lip2EdgeR = uInR - 5.2;
                lLip2Pos[v3*3]=lc2X; lLip2Pos[v3*3+1]=upperHillY+0.3; lLip2Pos[v3*3+2]=lc2Z; lLip2Uv[v3*2]=c2U; lLip2Uv[v3*2+1]=1;
                lLip2Pos[(v3+1)*3]=pt.x-lip2EdgeL*rx; lLip2Pos[(v3+1)*3+1]=upperHillY+0.6; lLip2Pos[(v3+1)*3+2]=pt.z-lip2EdgeL*rz; lLip2Uv[(v3+1)*2]=c2U; lLip2Uv[(v3+1)*2+1]=0.5;
                lLip2Pos[(v3+2)*3]=pt.x-(lip2EdgeL+1.0)*rx; lLip2Pos[(v3+2)*3+1]=upperHillY-4.8; lLip2Pos[(v3+2)*3+2]=pt.z-(lip2EdgeL+1.0)*rz; lLip2Uv[(v3+2)*2]=c2U; lLip2Uv[(v3+2)*2+1]=0;

                rLip2Pos[v3*3]=rc2X; rLip2Pos[v3*3+1]=upperHillY+0.3; rLip2Pos[v3*3+2]=rc2Z; rLip2Uv[v3*2]=c2U; rLip2Uv[v3*2+1]=1;
                rLip2Pos[(v3+1)*3]=pt.x+lip2EdgeR*rx; rLip2Pos[(v3+1)*3+1]=upperHillY+0.6; rLip2Pos[(v3+1)*3+2]=pt.z+lip2EdgeR*rz; rLip2Uv[(v3+1)*2]=c2U; rLip2Uv[(v3+1)*2+1]=0.5;
                rLip2Pos[(v3+2)*3]=pt.x+(lip2EdgeR+1.0)*rx; rLip2Pos[(v3+2)*3+1]=upperHillY-4.8; rLip2Pos[(v3+2)*3+2]=pt.z+(lip2EdgeR+1.0)*rz; rLip2Uv[(v3+2)*2]=c2U; rLip2Uv[(v3+2)*2+1]=0;

                // Layered Rolling Distant Hills
                for (let b = 0; b < hCols; b++) {
                    const [off, baseY, amp1, amp2] = hillBands[b];
                    const hIdx = i * hCols + b;
                    const offUseL = (b === 0) ? uInL : off;
                    const offUseR = (b === 0) ? uInR : off;
                    const lH = (b === 0) ? upperHillY : (baseY + Math.sin(z * 0.0026 + trackSeed + b * 0.7) * amp1 + Math.cos(z * 0.0058 - b) * amp2);
                    const rH = (b === 0) ? upperHillY : (baseY + Math.sin(z * 0.0024 + trackSeed + 2.4 + b * 0.9) * amp1 + Math.cos(z * 0.0054 + 1.3 + b) * amp2);

                    lHillPos[hIdx * 3]     = pt.x - offUseL * rx;
                    lHillPos[hIdx * 3 + 1] = lH;
                    lHillPos[hIdx * 3 + 2] = pt.z - offUseL * rz;

                    rHillPos[hIdx * 3]     = pt.x + offUseR * rx;
                    rHillPos[hIdx * 3 + 1] = rH;
                    rHillPos[hIdx * 3 + 2] = pt.z + offUseR * rz;
                }

                if (i < count - 1) {
                    for (let c = 0; c < wCols; c++) {
                        const a = i * wVertsPerRow + c;
                        const b = (i + 1) * wVertsPerRow + c;
                        wIdx.push(a, b, a + 1, a + 1, b, b + 1);
                    }
                    const la0 = vB, la1 = vB+1, la2 = vB+2, la3 = vB+3;
                    const lb0 = vB+4, lb1 = vB+5, lb2 = vB+6, lb3 = vB+7;
                    lBankIdx.push(la0, la1, lb0, la1, lb1, lb0, la1, la2, lb1, la2, lb2, lb1, la2, la3, lb2, la3, lb3, lb2);
                    rBankIdx.push(la0, lb0, la1, la1, lb0, lb1, la1, lb1, la2, la2, lb1, lb2, la2, lb2, la3, la3, lb2, lb3);

                    const pA = v2, pB = v2 + 2;
                    lPathIdx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rPathIdx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

                    lM1Idx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rM1Idx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

                    lC1Idx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rC1Idx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

                    lM2Idx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rM2Idx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

                    lC2Idx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rC2Idx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

                    const gA = v3, gB = v3 + 3;
                    lLip1Idx.push(gA + 1, gB + 1, gA, gA, gB + 1, gB, gA + 2, gB + 2, gA + 1, gA + 1, gB + 2, gB + 1);
                    rLip1Idx.push(gA, gB, gA + 1, gA + 1, gB, gB + 1, gA + 1, gB + 1, gA + 2, gA + 2, gB + 1, gB + 2);

                    lLip2Idx.push(gA + 1, gB + 1, gA, gA, gB + 1, gB, gA + 2, gB + 2, gA + 1, gA + 1, gB + 2, gB + 1);
                    rLip2Idx.push(gA, gB, gA + 1, gA + 1, gB, gB + 1, gA + 1, gB + 1, gA + 2, gA + 2, gB + 1, gB + 2);
                }
            }

            // Assemble Water Mesh
            const wGeo = new THREE.BufferGeometry();
            wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
            wGeo.setAttribute('uv', new THREE.BufferAttribute(wUv, 2));
            wGeo.setIndex(wIdx);
            wGeo.computeVertexNormals();
            this.surfaceGeos.push(wGeo);
            this.waterMesh = new THREE.Mesh(wGeo, this.waterMat);
            this.waterMesh.receiveShadow = false;
            this.surfaceGroup.add(this.waterMesh);

            const addRibbon = (pos, uv, idx, mat, receiveShadow = true, castShadow = false, doubleSided = false) => {
                const geo = new THREE.BufferGeometry();
                geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
                geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
                geo.setIndex(idx);
                geo.computeVertexNormals();
                this.surfaceGeos.push(geo);
                const m = new THREE.Mesh(geo, mat);
                m.receiveShadow = receiveShadow;
                m.castShadow = castShadow;
                if (doubleSided) mat.side = THREE.DoubleSide;
                this.surfaceGroup.add(m);
            };

            addRibbon(lBankPos, lBankUv, lBankIdx, this.materials.timber, true, true);
            addRibbon(rBankPos, rBankUv, rBankIdx, this.materials.timber, true, true);
            addRibbon(lPathPos, lPathUv, lPathIdx, this.materials.towpath, true, false);
            addRibbon(rPathPos, rPathUv, rPathIdx, this.materials.towpath, true, false);
            addRibbon(lM1Pos, lM1Uv, lM1Idx, this.materials.meadow, true, false);
            addRibbon(rM1Pos, rM1Uv, rM1Idx, this.materials.meadow, true, false);
            addRibbon(lC1Pos, lC1Uv, lC1Idx, this.materials.cliffStrata, true, false);
            addRibbon(rC1Pos, rC1Uv, rC1Idx, this.materials.cliffStrata, true, false);
            addRibbon(lLip1Pos, lLip1Uv, lLip1Idx, this.materials.grassLip, true, true, true);
            addRibbon(rLip1Pos, rLip1Uv, rLip1Idx, this.materials.grassLip, true, true, true);
            addRibbon(lM2Pos, lM2Uv, lM2Idx, this.materials.meadow, true, false);
            addRibbon(rM2Pos, rM2Uv, rM2Idx, this.materials.meadow, true, false);
            addRibbon(lC2Pos, lC2Uv, lC2Idx, this.materials.cliffStrata, true, false);
            addRibbon(rC2Pos, rC2Uv, rC2Idx, this.materials.cliffStrata, true, false);
            addRibbon(lLip2Pos, lLip2Uv, lLip2Idx, this.materials.grassLip, true, true, true);
            addRibbon(rLip2Pos, rLip2Uv, rLip2Idx, this.materials.grassLip, true, true, true);

            // Flat-Shaded Vertex-Colored Distant Countryside Hills (r180 ColorManagement auto-linearizes hex!)
            const nearCol = new THREE.Color(track ? track.hillNear : 0x56a82e);
            const farCol = new THREE.Color(track ? track.hillFar : 0x62ab5b);

            const buildHillSide = (posArr, flipWinding) => {
                const idx = [];
                for (let i = 0; i < count - 1; i++) {
                    for (let b = 0; b < hCols - 1; b++) {
                        const ha = i * hCols + b;
                        const hb = (i + 1) * hCols + b;
                        if (flipWinding) idx.push(ha + 1, hb + 1, ha, ha, hb + 1, hb);
                        else idx.push(ha, hb, ha + 1, ha + 1, hb, hb + 1);
                    }
                }
                const indexedGeo = new THREE.BufferGeometry();
                indexedGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
                indexedGeo.setIndex(idx);
                const flatGeo = indexedGeo.toNonIndexed();
                indexedGeo.dispose();
                flatGeo.computeVertexNormals();

                const fPos = flatGeo.attributes.position;
                const colors = new Float32Array(fPos.count * 3);
                const tmpCol = new THREE.Color();

                for (let t = 0; t < fPos.count; t += 3) {
                    const avgY = (fPos.getY(t) + fPos.getY(t + 1) + fPos.getY(t + 2)) / 3;
                    const blend = THREE.MathUtils.clamp((avgY - 96) / 140, 0, 1);
                    tmpCol.copy(nearCol).lerp(farCol, blend);
                    const jitter = (((t * 17) % 11) - 5) * 0.007;
                    tmpCol.offsetHSL(jitter * 0.5, 0, jitter);
                    for (let k = 0; k < 3; k++) {
                        colors[(t + k) * 3] = tmpCol.r;
                        colors[(t + k) * 3 + 1] = tmpCol.g;
                        colors[(t + k) * 3 + 2] = tmpCol.b;
                    }
                }
                flatGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
                this.surfaceGeos.push(flatGeo);
                const hillMesh = new THREE.Mesh(flatGeo, this.materials.hills);
                hillMesh.receiveShadow = true;
                this.surfaceGroup.add(hillMesh);
            };

            buildHillSide(lHillPos, true);
            buildHillSide(rHillPos, false);
        }

        // --------------------------------------------------------
        // BUILD BRITISH VILLAGE HOUSES, MULTI-LOBE TREES, SIDINGS, WATERFALLS & LANDMARKS
        // --------------------------------------------------------
        disposeSceneryGroup() {
            this.sceneryGroup.children.forEach(mesh => {
                if (typeof mesh.dispose === 'function') mesh.dispose();
            });
            this.sceneryGroup.clear();
            for (const g of this.chunkGeos) {
                g.dispose();
            }
            this.chunkGeos = [];
        }

        buildVillageAndProps(track, profile, raceDistance) {
            this.disposeSceneryGroup();
            this.waterfallsGroup.clear();
            this.bridgesGroup.clear();
            this.sidingsGroup.clear();
            this.cloudsGroup.clear();
            this.startGateGroup.clear();
            this.finishGateGroup.clear();
            this.cloudItems = [];

            if (!this.sceneryBuckets) {
                const cloudPuffRng = createSeededRandom(7331);
                this.cloudVariants = [0, 1, 2].map((vIdx) => {
                    const puffCount = 3 + (vIdx % 3);
                    const puffParts = [];
                    for (let p = 0; p < puffCount; p++) {
                        const g = new THREE.IcosahedronGeometry(1.0, 1);
                        g.scale(0.75 + cloudPuffRng() * 0.45, 0.55 + cloudPuffRng() * 0.25, 0.65 + cloudPuffRng() * 0.35);
                        g.translate((p - puffCount / 2) * 0.72, (cloudPuffRng() - 0.3) * 0.28, (cloudPuffRng() - 0.5) * 0.45);
                        puffParts.push(normalizeForMerge(g));
                    }
                    const mCloud = mergeParts(puffParts);
                    mCloud.computeVertexNormals();
                    mCloud.computeBoundingSphere();
                    return mCloud;
                });

                this.sceneryBuckets = {
                    geos: {
                        box: new THREE.BoxGeometry(1, 1, 1),
                        wallBox: makeScaledBoxGeo(50, 31, 30, 11.5),
                        terraceBox: makeScaledBoxGeo(72, 31, 30, 12.0),
                        garageBox: makeScaledBoxGeo(22, 17, 24, 10.5),
                        lowWallBox: makeScaledBoxGeo(26, 6.2, 2.2, 9.5),
                        sidingBackBox: new THREE.BoxGeometry(1, 1, 1),
                        gableRoof: createGableRoofGeometry(3.8, 2.2),
                        terraceRoof: createGableRoofGeometry(5.5, 2.2),
                        dormerRoof: createGableRoofGeometry(1.8, 1.4),
                        gableWall: createGableTriangleGeometry(2.6, 1.6),
                        windowPane: new THREE.BoxGeometry(1, 1, 1),
                        doorPane: new THREE.BoxGeometry(1, 1, 1),
                        garagePane: new THREE.BoxGeometry(1, 1, 1),
                        cyl: new THREE.CylinderGeometry(0.45, 0.55, 1, 8),
                        trunkFlared: new THREE.CylinderGeometry(0.28, 0.56, 1, 7),
                        cone: new THREE.ConeGeometry(0.65, 1, 8),
                        crown: new THREE.IcosahedronGeometry(0.64, 1),
                        multiCrown: createMultiLobeCrownGeometry(),
                        teardropConifer: createTeardropConiferGeometry(),
                        bushCluster: createBushClusterGeometry(),
                        paddockFence: createPaddockFenceGeometry(),
                        pennant: createPennantGeometry(),
                        cloud: new THREE.IcosahedronGeometry(1.0, 1)
                    },
                    mats: {
                        brick: this.materials.brick,
                        stucco: this.materials.stucco,
                        roofTerracotta: this.materials.roofTerracotta,
                        roofSlate: this.materials.roofSlate,
                        stone: this.materials.stone,
                        timber: this.materials.timber,
                        woodTrim: this.materials.woodTrim,
                        windowSash: this.materials.windowSash,
                        doorPanel: this.materials.doorPanel,
                        garageDoor: this.materials.garageDoor,
                        foliage: this.materials.foliage,
                        foliageLush: this.materials.foliageLush,
                        bunting: this.materials.bunting,
                        cloud: this.materials.cloud
                    }
                };
                for (const g of Object.values(this.sceneryBuckets.geos)) {
                    g.computeBoundingSphere();
                }
            }

            const buckets = new Map();
            const dummy = new THREE.Object3D();
            const color = new THREE.Color();

            const addInst = (matKey, geoKey, x, y, z, sx, sy, sz, hexColor, rx = 0, ry = 0, rz = 0, castShadow = true) => {
                const chunk = Math.floor(z / 550);
                const key = `${chunk}:${matKey}:${geoKey}:${castShadow ? 1 : 0}`;
                if (!buckets.has(key)) {
                    buckets.set(key, { matKey, geoKey, castShadow, items: [] });
                }
                buckets.get(key).items.push({ x, y, z, sx, sy, sz, hexColor, rx, ry, rz });
            };

            const rng = createSeededRandom((RIVER_TRACKS.indexOf(track) + 1) * 8191);
            const trackSeed = (RIVER_TRACKS.indexOf(track) + 1) * 1.37;
            const isNearBridge = (z) => this.bridgeZPositions.some(bz => Math.abs(z - bz) < 58);
            const waterfallSites = [[560, -1], [1780, -1], [2320, 1], [3150, -1], [3860, 1]];
            const isInWaterfallVista = (z, side) => waterfallSites.some(([wz, wSide]) => wSide === side && Math.abs(z - wz) < 88);

            // 1. Heavy Timber Embankment Pilings (every 10m along bank edges, reaching y = 8.4m)
            for (let z = -560; z <= raceDistance + 420; z += 10) {
                const pt = profile.getPoint(z);
                for (const side of [-1, 1]) {
                    const px = pt.x + side * 60.5 * pt.right.x;
                    const pz = pt.z + side * 60.5 * pt.right.z;
                    addInst('woodTrim', 'box', px, 3.6, pz, 1.4, 9.4, 1.4, 0x6b472b, 0, pt.heading, 0, false);
                }
            }

            // 2. Monumental 5-Archetype British Houses (48m–56m tall, matched to the 48.5m bridge!)
            const spawnBritishHouse = (cx, cy, cz, yaw, archetype) => {
                const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
                const place = (matKey, geoKey, lx, ly, lz, sx, sy, sz, col, lry = 0, lrx = 0, castShadow = true) => {
                    const wx = cx + lx * cosY + lz * sinY;
                    const wz = cz - lx * sinY + lz * cosY;
                    addInst(matKey, geoKey, wx, cy + ly, wz, sx, sy, sz, col, lrx, yaw + lry, 0, castShadow);
                };

                const arch = archetype % 5;

                if (arch === 0) {
                    // ARCHETYPE 0: Grand Red-Brick British Terrace Row (Reference Image 3)
                    const W = 72, H = 31, D = 30, roofH = 17;
                    place('brick', 'terraceBox', 0, H / 2, 0, W, H, D, 0xd8a894);
                    place('brick', 'gableWall', 0, H, 0, D, roofH, W, 0xd8a894, Math.PI / 2);
                    place('roofSlate', 'terraceRoof', 0, H - 0.1, 0, D + 1.0, roofH + 0.5, W + 1.2, 0xbec9d6, Math.PI / 2);
                    // Eaves dark gutter fascia
                    place('woodTrim', 'box', 0, H - 0.3, D / 2 + 0.5, W + 1.4, 0.9, 1.0, 0x2a313a, 0, 0, false);
                    // Twin chimneys + pots
                    for (const chx of [-W * 0.42, W * 0.42]) {
                        place('brick', 'lowWallBox', chx, H + roofH * 0.65, -2, 4.6, 12.0, 4.6, 0xd4a490);
                        place('woodTrim', 'cyl', chx, H + roofH * 0.65 + 7.2, -2, 1.8, 2.6, 1.8, 0xb04d2a, 0, 0, false);
                    }
                    // 6 upper multi-pane sash windows with stone lintels & sills
                    const winZ = D / 2 + 0.25;
                    for (const wx of [-28, -17, -6, 6, 17, 28]) {
                        place('windowSash', 'windowPane', wx, 22.5, winZ, 6.2, 7.2, 0.6, 0xffffff, 0, 0, false);
                        place('stone', 'box', wx, 26.6, winZ + 0.15, 7.0, 1.0, 0.9, 0xd8ccb4, 0, 0, false);
                        place('stone', 'box', wx, 18.5, winZ + 0.2, 7.0, 0.9, 1.1, 0xd8ccb4, 0, 0, false);
                    }
                    // 3 front doors + tiled canopy hoods + 3 wide triple ground-floor windows + stone steps + flower pots
                    const doorXs = [-16, 0, 16];
                    const doorCols = [0x1c3148, 0xf2ede0, 0x526474];
                    doorXs.forEach((dx, di) => {
                        place('doorPanel', 'doorPane', dx, 6.2, winZ + 0.1, 5.4, 12.2, 0.6, doorCols[di], 0, 0, false);
                        place('roofSlate', 'dormerRoof', dx, 13.0, winZ + 1.6, 8.2, 3.6, 4.2, 0xbec9d6, 0, 0, false);
                        place('woodTrim', 'box', dx, 12.6, winZ + 1.6, 8.4, 0.7, 4.0, 0xf2f0e8, 0, 0, false);
                        place('stone', 'box', dx, 0.5, winZ + 7.5, 6.8, 0.8, 14.0, 0xd4c9b2, 0, 0, false);
                    });
                    for (const wx of [-27, -7.5, 27]) {
                        place('windowSash', 'windowPane', wx, 8.6, winZ, 8.8, 7.6, 0.6, 0xffffff, 0, 0, false);
                        place('stone', 'box', wx, 12.9, winZ + 0.15, 9.6, 1.0, 0.9, 0xd8ccb4, 0, 0, false);
                        place('stone', 'box', wx, 4.4, winZ + 0.2, 9.6, 0.9, 1.1, 0xd8ccb4, 0, 0, false);
                    }
                    // Potted floral planters along front paving
                    for (const px of [-22, -10, 6, 22]) {
                        place('woodTrim', 'cyl', px, 1.2, winZ + 4.0, 2.4, 2.2, 2.4, 0xb55d3a, 0, 0, false);
                        place('foliageLush', 'bushCluster', px, 2.4, winZ + 4.0, 2.8, 2.4, 2.8, (px % 4 === 0) ? 0xf25c84 : 0xffcc29, 0, 0, false);
                    }
                } else if (arch === 1) {
                    // ARCHETYPE 1: Cream-over-Brick Cross-Gable House + Iron Front Railings & Hedges (Reference Image 4)
                    const W = 54, H = 32, D = 32, roofH = 19;
                    place('brick', 'wallBox', 0, 7.8, 0, W, 15.6, D, 0xd8a894);
                    place('stucco', 'wallBox', 0, 23.8, 0, W + 0.2, 16.4, D + 0.2, 0xf2e4bc);
                    place('stucco', 'gableWall', 0, H, 0, D, roofH, W, 0xf2e4bc, Math.PI / 2);
                    place('roofTerracotta', 'gableRoof', 0, H - 0.1, 0, D + 1.0, roofH + 0.5, W + 1.2, 0xd89d7c, Math.PI / 2);

                    // Projecting left cross-gable front wing
                    place('brick', 'wallBox', -12.5, 7.8, 9.5, 25, 15.6, 19, 0xd8a894);
                    place('stucco', 'wallBox', -12.5, 23.8, 9.5, 25.2, 16.4, 19.2, 0xf2e4bc);
                    place('stucco', 'gableWall', -12.5, H, 9.5, 25.2, roofH * 0.92, 19.2, 0xf2e4bc);
                    place('roofTerracotta', 'dormerRoof', -12.5, H - 0.1, 9.5, 26.4, roofH * 0.96, 20.4, 0xd89d7c);

                    // Brick chimney + terracotta pots
                    place('brick', 'lowWallBox', -12.5, H + roofH * 0.86, 4.0, 4.4, 10.5, 4.4, 0xd4a490);
                    place('woodTrim', 'cyl', -12.5, H + roofH * 0.86 + 6.2, 4.0, 1.7, 2.4, 1.7, 0xb04d2a, 0, 0, false);

                    // Windows & flat-roofed porch hood
                    place('windowSash', 'windowPane', -12.5, 23.8, 19.3, 6.8, 7.8, 0.6, 0xffffff, 0, 0, false);
                    place('windowSash', 'windowPane', -12.5, 8.2, 19.3, 6.8, 7.8, 0.6, 0xffffff, 0, 0, false);
                    place('windowSash', 'windowPane', 12.5, 23.8, D / 2 + 0.25, 6.8, 7.8, 0.6, 0xffffff, 0, 0, false);
                    place('windowSash', 'windowPane', 16.5, 8.2, D / 2 + 0.25, 6.8, 7.8, 0.6, 0xffffff, 0, 0, false);

                    const doorZ = D / 2 + 0.25;
                    place('doorPanel', 'doorPane', 4.5, 6.2, doorZ, 5.4, 12.2, 0.6, 0xadb8c4, 0, 0, false);
                    place('stone', 'box', 4.5, 13.4, doorZ + 1.8, 10.5, 1.5, 4.8, 0xd6ccb6, 0, 0, false);
                    // Green clipped boxwood topiary pots + black iron fence + clipped hedges
                    for (const tx of [0.2, 8.8]) {
                        place('woodTrim', 'cyl', tx, 1.3, doorZ + 2.4, 2.2, 2.4, 2.2, 0xc0683c, 0, 0, false);
                        place('foliageLush', 'teardropConifer', tx, 3.0, doorZ + 2.4, 2.8, 3.6, 2.8, 0x459436, 0, 0, false);
                    }
                    const fenceZ = 24.8;
                    place('woodTrim', 'box', -14.0, 2.6, fenceZ, 22.0, 4.4, 0.7, 0x22272e, 0, 0, false);
                    place('woodTrim', 'box',  16.0, 2.6, fenceZ, 22.0, 4.4, 0.7, 0x22272e, 0, 0, false);
                    place('foliageLush', 'bushCluster', -14.0, 0.4, fenceZ - 2.2, 16.0, 4.2, 4.2, 0x5c964d, 0, 0, false);
                    place('foliageLush', 'bushCluster',  16.0, 0.4, fenceZ - 2.2, 16.0, 4.2, 4.2, 0x5c964d, 0, 0, false);
                } else if (arch === 2) {
                    // ARCHETYPE 2: Red-Brick Dormer House + Attached Garage & Brick Garden Wall (Reference Image 5)
                    const W = 44, H = 32, D = 30, roofH = 18;
                    place('brick', 'wallBox', 4.0, H / 2, 0, W, H, D, 0xd69b84);
                    place('brick', 'gableWall', 4.0, H, 0, D, roofH, W, 0xd69b84, Math.PI / 2);
                    place('roofTerracotta', 'gableRoof', 4.0, H - 0.1, 0, D + 1.0, roofH + 0.5, W + 1.2, 0xe89c72, Math.PI / 2);

                    // Pitched terracotta roof dormer on right upper slope
                    place('stucco', 'box', 14.5, H + 5.8, D * 0.27, 8.6, 7.6, 8.2, 0xf2eee6);
                    place('roofTerracotta', 'dormerRoof', 14.5, H + 9.4, D * 0.27, 9.4, 4.6, 8.8, 0xe89c72);
                    place('windowSash', 'windowPane', 14.5, H + 5.8, D * 0.27 + 4.2, 5.6, 5.2, 0.6, 0xffffff, 0, 0, false);

                    // Chimney
                    place('brick', 'lowWallBox', -12.0, H + roofH * 0.72, -1.0, 4.4, 11.5, 4.4, 0xd0927c);
                    place('woodTrim', 'cyl', -12.0, H + roofH * 0.72 + 6.8, -1.0, 1.7, 2.4, 1.7, 0xb04d2a, 0, 0, false);

                    // Attached single garage on left (-27m) + driveway paving + white ribbed door
                    place('brick', 'garageBox', -27.5, 8.5, 2.0, 22, 17, 24, 0xd69b84);
                    place('brick', 'gableWall', -27.5, 17.0, 2.0, 22, 7.8, 24, 0xd69b84);
                    place('roofTerracotta', 'dormerRoof', -27.5, 16.9, 2.0, 23.2, 8.2, 25.2, 0xe89c72);
                    place('garageDoor', 'garagePane', -27.5, 7.2, 14.2, 14.5, 12.8, 0.6, 0xffffff, 0, 0, false);
                    place('brick', 'lowWallBox', -27.5, 0.25, 22.0, 18.0, 0.5, 14.0, 0xdcb498, 0, 0, false);

                    // Upper & lower sash windows + front door + porch
                    const winZ = D / 2 + 0.25;
                    for (const wx of [-4.0, 13.5]) {
                        place('windowSash', 'windowPane', wx, 22.5, winZ, 7.6, 7.0, 0.6, 0xffffff, 0, 0, false);
                        place('stone', 'box', wx, 18.6, winZ + 0.2, 8.2, 0.9, 1.0, 0xd8ccb4, 0, 0, false);
                    }
                    place('doorPanel', 'doorPane', -2.5, 6.2, winZ, 5.4, 12.2, 0.6, 0xf6f6f4, 0, 0, false);
                    place('roofTerracotta', 'dormerRoof', -2.5, 12.6, winZ + 2.4, 11.5, 4.6, 5.4, 0xe89c72, 0, 0, false);
                    place('windowSash', 'windowPane', 13.5, 8.6, winZ, 8.2, 7.4, 0.6, 0xffffff, 0, 0, false);

                    // Low brick garden wall with stone coping in front of driveway/garden
                    place('brick', 'lowWallBox', -36.5, 3.0, 18.0, 2.0, 6.0, 16.0, 0xd4967e, 0, 0, false);
                    place('brick', 'lowWallBox', 14.0, 3.0, 22.0, 24.0, 6.0, 2.0, 0xd4967e, 0, 0, false);
                    place('stone', 'box', 14.0, 6.3, 22.0, 24.8, 0.9, 2.6, 0xd8ccb4, 0, 0, false);
                } else if (arch === 3) {
                    // ARCHETYPE 3: Buttercup Yellow Twin-Dormer Cottage + Crimson Door & Picket Fence
                    const W = 48, H = 30, D = 30, roofH = 18;
                    place('stucco', 'wallBox', 0, H / 2, 0, W, H, D, 0xe2bc48);
                    place('stucco', 'gableWall', 0, H, 0, D, roofH, W, 0xe2bc48, Math.PI / 2);
                    place('roofTerracotta', 'gableRoof', 0, H - 0.1, 0, D + 1.0, roofH + 0.5, W + 1.2, 0xeba97e, Math.PI / 2);

                    for (const dx of [-12.0, 12.0]) {
                        place('stucco', 'box', dx, H + 5.6, D * 0.27, 8.4, 7.4, 8.0, 0xe2bc48);
                        place('roofTerracotta', 'dormerRoof', dx, H + 9.1, D * 0.27, 9.0, 4.5, 8.6, 0xeba97e);
                        place('windowSash', 'windowPane', dx, H + 5.6, D * 0.27 + 4.1, 5.2, 4.8, 0.6, 0xffffff, 0, 0, false);
                    }
                    place('brick', 'lowWallBox', W * 0.34, H + roofH * 0.65, -1.0, 4.4, 12.0, 4.4, 0xd4a490);
                    place('woodTrim', 'cyl', W * 0.34, H + roofH * 0.65 + 7.2, -1.0, 1.7, 2.4, 1.7, 0xb04d2a, 0, 0, false);

                    const winZ = D / 2 + 0.25;
                    for (const wx of [-14.0, 0, 14.0]) {
                        place('windowSash', 'windowPane', wx, 21.8, winZ, 6.2, 6.8, 0.6, 0xffffff, 0, 0, false);
                    }
                    for (const wx of [-14.0, 14.0]) {
                        place('windowSash', 'windowPane', wx, 8.6, winZ, 6.6, 7.2, 0.6, 0xffffff, 0, 0, false);
                    }
                    place('doorPanel', 'doorPane', 0, 6.2, winZ, 5.4, 12.2, 0.6, 0xb8242c, 0, 0, false);
                    place('roofTerracotta', 'dormerRoof', 0, 12.8, winZ + 2.0, 9.2, 4.2, 4.8, 0xeba97e, 0, 0, false);
                    // Wooden picket fence + garden shrubs
                    place('woodTrim', 'paddockFence', -13.0, 0.2, winZ + 8.5, 17.0, 4.4, 1.0, 0x9b7048, 0, 0, false);
                    place('woodTrim', 'paddockFence',  13.0, 0.2, winZ + 8.5, 17.0, 4.4, 1.0, 0x9b7048, 0, 0, false);
                    place('foliageLush', 'bushCluster', -16.0, 0.2, winZ + 4.0, 5.5, 4.8, 5.5, 0x4ba03c, 0, 0, false);
                    place('foliageLush', 'bushCluster',  16.0, 0.2, winZ + 4.0, 5.5, 4.8, 5.5, 0x4ba03c, 0, 0, false);
                } else {
                    // ARCHETYPE 4: Sage / Duck-Egg Teal Slate-Roof House + Projecting Bay Window & Cotswold Stone Wall
                    const wallCol = (archetype % 2 === 0) ? 0x6ea06a : 0x3b8aa4;
                    const doorCol = (archetype % 2 === 0) ? 0xc84e38 : 0xf2f2ec;
                    const W = 50, H = 31, D = 31, roofH = 18;
                    place('stucco', 'wallBox', 0, H / 2, 0, W, H, D, wallCol);
                    place('stucco', 'gableWall', 0, H, 0, D, roofH, W, wallCol, Math.PI / 2);
                    place('roofSlate', 'gableRoof', 0, H - 0.1, 0, D + 1.0, roofH + 0.5, W + 1.2, 0xb6c4d4, Math.PI / 2);

                    place('brick', 'lowWallBox', -W * 0.34, H + roofH * 0.65, -1.0, 4.4, 12.0, 4.4, 0xd0947e);
                    place('woodTrim', 'cyl', -W * 0.34, H + roofH * 0.65 + 7.2, -1.0, 1.7, 2.4, 1.7, 0xa84b28, 0, 0, false);

                    const winZ = D / 2 + 0.25;
                    for (const wx of [-14.5, 0, 14.5]) {
                        place('windowSash', 'windowPane', wx, 22.0, winZ, 6.2, 6.8, 0.6, 0xffffff, 0, 0, false);
                        place('stone', 'box', wx, 18.2, winZ + 0.2, 7.0, 0.9, 1.0, 0xd8ccb4, 0, 0, false);
                    }
                    // Projecting left bay window
                    place('stucco', 'box', -14.5, 7.2, winZ + 2.0, 10.6, 11.4, 4.2, 0xf0ede6);
                    place('windowSash', 'windowPane', -14.5, 7.6, winZ + 4.15, 8.4, 7.4, 0.6, 0xffffff, 0, 0, false);
                    place('roofSlate', 'dormerRoof', -14.5, 13.0, winZ + 2.0, 11.4, 3.8, 5.2, 0xb6c4d4, 0, 0, false);

                    place('doorPanel', 'doorPane', 0, 6.2, winZ, 5.4, 12.2, 0.6, doorCol, 0, 0, false);
                    place('roofSlate', 'dormerRoof', 0, 12.8, winZ + 2.0, 9.2, 4.2, 4.8, 0xb6c4d4, 0, 0, false);
                    place('windowSash', 'windowPane', 14.5, 8.6, winZ, 6.4, 7.2, 0.6, 0xffffff, 0, 0, false);

                    // Cotswold stone garden wall + bushes
                    place('stone', 'lowWallBox', -14.5, 2.4, winZ + 8.5, 18.0, 4.8, 2.2, 0xdcd2b8, 0, 0, false);
                    place('stone', 'lowWallBox',  14.5, 2.4, winZ + 8.5, 18.0, 4.8, 2.2, 0xdcd2b8, 0, 0, false);
                    place('foliageLush', 'bushCluster', -15.0, 0.2, winZ + 5.2, 5.8, 4.8, 5.8, 0x459436, 0, 0, false);
                }
            };

            // 3. Sculpted Multi-Lobe Trees & Shrubs (52m–92m tall!)
            const spawnLowPolyTree = (x, y, z, scale, variant) => {
                if (variant === 0) {
                    // Multi-Lobe British Oak (height ~2.05 * scale -> 55..90m!)
                    addInst('woodTrim', 'trunkFlared', x, y + scale * 0.45, z, scale * 0.28, scale * 0.95, scale * 0.28, 0x6f4b2f);
                    addInst('foliageLush', 'multiCrown', x, y + scale * 1.15, z, scale * 1.45, scale * 1.38, scale * 1.45, 0x56b242, 0, rng() * 6.28, 0);
                } else if (variant === 1) {
                    // Sculpted Golden-Olive Conifer (Image 4 right-side conifer!)
                    addInst('woodTrim', 'trunkFlared', x, y + scale * 0.35, z, scale * 0.24, scale * 0.72, scale * 0.24, 0x6b472b);
                    addInst('foliageLush', 'teardropConifer', x, y + scale * 0.70, z, scale * 1.18, scale * 1.28, scale * 1.18, 0xa8cf38, 0, rng() * 6.28, 0);
                } else if (variant === 2) {
                    // 4-Tier British Pine/Spruce
                    addInst('woodTrim', 'trunkFlared', x, y + scale * 0.32, z, scale * 0.25, scale * 0.70, scale * 0.25, 0x694529);
                    addInst('foliage', 'cone', x, y + scale * 0.85, z, scale * 1.24, scale * 0.92, scale * 1.24, 0x3b8434);
                    addInst('foliage', 'cone', x, y + scale * 1.30, z, scale * 0.98, scale * 0.84, scale * 0.98, 0x45943c);
                    addInst('foliage', 'cone', x, y + scale * 1.72, z, scale * 0.72, scale * 0.74, scale * 0.72, 0x52a648);
                    addInst('foliage', 'cone', x, y + scale * 2.10, z, scale * 0.46, scale * 0.62, scale * 0.46, 0x5fb854);
                } else {
                    // Autumn Gold / Emerald Oak Accent
                    const crownCol = (rng() > 0.35) ? 0x62bd46 : 0xe4b534;
                    addInst('woodTrim', 'trunkFlared', x, y + scale * 0.45, z, scale * 0.28, scale * 0.95, scale * 0.28, 0x765032);
                    addInst('foliageLush', 'multiCrown', x, y + scale * 1.15, z, scale * 1.38, scale * 1.34, scale * 1.38, crownCol, 0, rng() * 6.28, 0);
                }
            };

            // 4. Populate Lower Village Terrace (Tier 1: offset 128..164m), Upper Terrace (Tier 2: 265..345m) & Distant Ridge Groves
            for (let z = -680; z <= raceDistance + 520; z += 108) {
                if (isNearBridge(z) || Math.abs(z + 460) < 58) continue;
                const pt = profile.getPoint(z);

                for (const side of [-1, 1]) {
                    const riverFaceYaw = (side === -1) ? (pt.heading + Math.PI / 2) : (pt.heading - Math.PI / 2);

                    // Tier 1 Grand British Houses (~85% density along meadows; keep clear in front of cliff waterfalls)
                    if (!isInWaterfallVista(z, side) && rng() > 0.14) {
                        const off1 = 132 + rng() * 26;
                        const hx = pt.x + side * off1 * pt.right.x;
                        const hz = pt.z + side * off1 * pt.right.z;
                        const hy = 7.2 + ((off1 - 94) / (205 - 94)) * (9.6 - 7.2) - 0.15;
                        const arch = Math.floor(rng() * 5);
                        spawnBritishHouse(hx, hy, hz, riverFaceYaw + (rng() - 0.5) * 0.10, arch);
                    }

                    // Towering Multi-Lobe Trees beside Tier 1 Houses (52m–80m tall!)
                    for (let ti = 0; ti < 2; ti++) {
                        if (rng() > 0.18) {
                            const txOff = 104 + rng() * 78;
                            const tz = z + 42 + ti * 24 + (rng() - 0.5) * 16;
                            if (!isNearBridge(tz) && Math.abs(tz + 460) >= 58 && !isInWaterfallVista(tz, side)) {
                                const tPt = profile.getPoint(tz);
                                const ty = 7.2 + ((txOff - 94) / (205 - 94)) * (9.6 - 7.2) - 0.1;
                                spawnLowPolyTree(
                                    tPt.x + side * txOff * tPt.right.x,
                                    ty,
                                    tPt.z + side * txOff * tPt.right.z,
                                    26.0 + rng() * 14.0,
                                    Math.floor(rng() * 4)
                                );
                            }
                        }
                    }

                    // Lush Towpath Bushes, Wildflowers, Tall Heritage Green Streetlamps (18m) & Park Benches (10m)
                    const bOff = 89.0;
                    const lampPt = profile.getPoint(z);
                    const lx = lampPt.x + side * 88.0 * lampPt.right.x;
                    const lz = lampPt.z + side * 88.0 * lampPt.right.z;
                    addInst('woodTrim', 'cyl', lx, 7.2 + 9.0, lz, 0.95, 18.0, 0.95, 0x1b5c3e, 0, 0, 0, false);
                    addInst('woodTrim', 'box', lx, 7.2 + 18.5, lz, 2.3, 2.6, 2.3, 0xfff3a8, 0, 0, 0, false);

                    const benchPt = profile.getPoint(z + 28);
                    const bx = benchPt.x + side * 83.5 * benchPt.right.x;
                    const bz = benchPt.z + side * 83.5 * benchPt.right.z;
                    addInst('woodTrim', 'box', bx, 7.2 + 1.8, bz, 9.5, 1.8, 3.4, 0x936640, 0, riverFaceYaw, 0, false);
                    addInst('woodTrim', 'box', bx, 7.2 + 3.6, bz, 9.5, 2.0, 0.7, 0x7b5332, 0, riverFaceYaw, 0, false);

                    // Roadside garden bushes & flower patches near promenade edge
                    for (let fb = 0; fb < 2; fb++) {
                        const fz = z + 16 + fb * 46;
                        const fPt = profile.getPoint(fz);
                        const fx = fPt.x + side * (bOff + 4 + rng() * 5) * fPt.right.x;
                        const fzW = fPt.z + side * (bOff + 4 + rng() * 5) * fPt.right.z;
                        addInst('foliageLush', 'bushCluster', fx, 7.0, fzW, 4.6 + rng() * 2.5, 4.2 + rng() * 2.0, 4.6 + rng() * 2.5, 0x4ca23c, 0, rng() * 6, 0, false);
                        if (rng() > 0.35) {
                            const fCol = (rng() > 0.5) ? 0xffd026 : 0xf45d88;
                            addInst('woodTrim', 'crown', fx + side * 2.5, 7.8, fzW + 2.5, 1.4, 1.2, 1.4, fCol, 0, 0, 0, false);
                        }
                    }

                    // Tier 2 Upper Meadow Cottages (offset 270..340m, y ~ 45.5..48m)
                    if (rng() > 0.30) {
                        const off2 = 278 + rng() * 56;
                        const tz2 = z + 38 + (rng() - 0.5) * 26;
                        const pt2 = profile.getPoint(tz2);
                        const hy2 = 44.0 + ((off2 - 226) / (405 - 226)) * (50.0 - 44.0) - 0.15;
                        const yaw2 = (side === -1) ? (pt2.heading + Math.PI / 2) : (pt2.heading - Math.PI / 2);
                        spawnBritishHouse(
                            pt2.x + side * off2 * pt2.right.x,
                            hy2,
                            pt2.z + side * off2 * pt2.right.z,
                            yaw2 + (rng() - 0.5) * 0.22,
                            Math.floor(rng() * 5)
                        );
                    }

                    // Tier 2 Trees + Paddock Fence Segments (Reference Image 3 cliffside fences!)
                    for (let t2i = 0; t2i < 2; t2i++) {
                        if (rng() > 0.22) {
                            const t2Off = 242 + rng() * 145;
                            const t2Z = z - 24 + t2i * 52 + (rng() - 0.5) * 20;
                            const t2Pt = profile.getPoint(t2Z);
                            const ty2 = 44.0 + ((t2Off - 226) / (405 - 226)) * (50.0 - 44.0) - 0.15;
                            spawnLowPolyTree(
                                t2Pt.x + side * t2Off * t2Pt.right.x,
                                ty2,
                                t2Pt.z + side * t2Off * t2Pt.right.z,
                                31.0 + rng() * 16.0,
                                Math.floor(rng() * 4)
                            );
                        }
                    }

                    // Paddock Fence along Cliff 1 rim edge (offset ~232m, y = 44.1m)
                    if (rng() > 0.35) {
                        const fzRim = z + 18;
                        const rimPt = profile.getPoint(fzRim);
                        const cliffWave = (side === -1)
                            ? (Math.sin(fzRim * 0.0045 + trackSeed) * 10.0 + Math.cos(fzRim * 0.011) * 4.5)
                            : (Math.sin(fzRim * 0.0042 + trackSeed + 2.1) * 10.0 + Math.cos(fzRim * 0.010 + 1.1) * 4.5);
                        const rimOff = 228.0 + cliffWave;
                        addInst(
                            'woodTrim', 'paddockFence',
                            rimPt.x + side * rimOff * rimPt.right.x,
                            44.1,
                            rimPt.z + side * rimOff * rimPt.right.z,
                            24.0, 5.2, 2.2,
                            0xc69866,
                            0, rimPt.heading + Math.PI / 2, 0, false
                        );
                    }

                    // Distant Hilltop Trees on Upper Bluff / Horizon Hills (offset 465..740m, height ~102..160m)
                    if (rng() > 0.40) {
                        const t3Off = 470 + rng() * 240;
                        const t3Z = z + (rng() - 0.5) * 40;
                        const t3Pt = profile.getPoint(t3Z);
                        const ty3 = 99.0 + ((t3Off - 448) / 300) * 32.0;
                        spawnLowPolyTree(
                            t3Pt.x + side * t3Off * t3Pt.right.x,
                            ty3,
                            t3Pt.z + side * t3Off * t3Pt.right.z,
                            34.0 + rng() * 18.0,
                            Math.floor(rng() * 4)
                        );
                    }
                }
            }

            // 5. Iconic Rounded Mario-Kart-Style Distant Green Hill Domes & Cotswold Stone Watchtowers
            for (const [hz, side, hOff, rad, height] of [
                [780, -1, 650, 235, 165],
                [1520, 1, 720, 255, 180],
                [2350, -1, 700, 245, 170],
                [3150, 1, 750, 265, 185],
                [3980, -1, 690, 240, 165]
            ]) {
                const hp = profile.getPoint(hz);
                const hx = hp.x + side * hOff * hp.right.x;
                const hzW = hp.z + side * hOff * hp.right.z;
                addInst('foliage', 'crown', hx, 92 + height * 0.28, hzW, rad, height, rad, 0x4ca23f, 0, 0, 0, false);
                addInst('foliage', 'crown', hx + side * 65 * hp.right.x + 85 * hp.tangent.x, 86 + height * 0.20, hzW + side * 65 * hp.right.z + 85 * hp.tangent.z, rad * 0.72, height * 0.74, rad * 0.72, 0x57b547, 0, 0, 0, false);
            }

            // Two Cotswold White-Stone Village Watchtowers with Flags on Tier-2 Bluffs
            for (const [twZ, side, twOff] of [[1880, -1, 285], [3360, 1, 290]]) {
                const twPt = profile.getPoint(twZ);
                const tx = twPt.x + side * twOff * twPt.right.x;
                const tz = twPt.z + side * twOff * twPt.right.z;
                const ty = 48.0;
                addInst('stone', 'cyl', tx, ty + 32, tz, 24, 64, 24, 0xf2ece0, 0, 0, 0, true);
                addInst('stone', 'cyl', tx, ty + 66, tz, 29, 10, 29, 0xe8e0cf, 0, 0, 0, true);
                addInst('woodTrim', 'cyl', tx, ty + 84, tz, 1.2, 26, 1.2, 0xf5f5f5, 0, 0, 0, false);
                addInst('bunting', 'pennant', tx + 4.5, ty + 96, tz, 11.0, 7.5, 1.0, 0xf42941, 0, Math.PI / 2, 0, false);
            }

            // 6. Red & White Racing Barriers near Start, Bridges & Finish (scaled up 3.2x4.0x14m)
            const barrierZones = [[-60, 160], [1040, 1260], [2440, 2660], [4040, 4280]];
            for (const [z0, z1] of barrierZones) {
                for (let z = z0; z <= z1; z += 22) {
                    if (this.bridgeZPositions.some(bz => Math.abs(z - bz) < 34)) continue;
                    const pt = profile.getPoint(z);
                    for (const side of [-1, 1]) {
                        const bx = pt.x + side * 67.2 * pt.right.x;
                        const bz = pt.z + side * 67.2 * pt.right.z;
                        const isRed = (Math.floor(z / 22) % 2 === 0);
                        addInst('woodTrim', 'box', bx, 9.2, bz, 3.2, 4.0, 14.0, isRed ? 0xe53845 : 0xf4f6f8, 0, pt.heading, 0, false);
                    }
                }
            }

            // 7. Considerably Bigger Riverside Sponsor & Regatta Hoardings (10.2m tall, 46m wide -> top at y = 17.4m!) + 21m Bunting Poles
            const bannerLen = 46.0;
            const bannerH = 10.2;
            if (!this.sidingSharedGeos) {
                this.sidingSharedGeos = {
                    bannerGeo: new THREE.PlaneGeometry(bannerLen - 2.0, bannerH - 1.2)
                };
            }
            const pennantPalette = [0xf42941, 0xffd426, 0x00b4d8, 0x45c868, 0xff70a6];
            for (let z = -50; z <= raceDistance + 180; z += 56) {
                if (isNearBridge(z)) continue;
                const pt = profile.getPoint(z);

                for (const side of [-1, 1]) {
                    const off = 63.8;
                    const bx = pt.x + side * off * pt.right.x;
                    const bz = pt.z + side * off * pt.right.z;
                    const cosH = Math.cos(pt.heading), sinH = Math.sin(pt.heading);

                    // Instanced wooden backing board & heavy posts (low draw calls!)
                    addInst('woodTrim', 'sidingBackBox', bx, 7.2 + bannerH / 2, bz, 1.6, bannerH, bannerLen, 0x7c5434, 0, pt.heading, 0, true);
                    for (const pzOff of [-bannerLen * 0.44, 0, bannerLen * 0.44]) {
                        addInst('woodTrim', 'box', bx + pzOff * sinH, 7.2 + bannerH * 0.48, bz + pzOff * cosH, 2.1, bannerH + 1.4, 1.8, 0x5d3d24, 0, pt.heading, 0, false);
                    }

                    // Front crisp textured Picket Piece / Regatta hoarding face
                    const matIdx = Math.abs(Math.floor((z + 120) / 56) + (side > 0 ? 3 : 0)) % this.sidingBannerMats.length;
                    const face = new THREE.Mesh(this.sidingSharedGeos.bannerGeo, this.sidingBannerMats[matIdx]);
                    const faceXOff = (side === -1) ? 0.90 : -0.90;
                    face.position.set(bx + faceXOff * cosH, 7.2 + bannerH / 2, bz - faceXOff * sinH);
                    face.rotation.y = pt.heading + ((side === -1) ? (Math.PI / 2) : (-Math.PI / 2));
                    this.sidingsGroup.add(face);

                    // 21m Wooden bunting pole + oversized fluttering pennants draping overhead (up to y = 28.2m!)
                    const poleZ = z - 28;
                    const pPt = profile.getPoint(poleZ);
                    const px = pPt.x + side * off * pPt.right.x;
                    const pz = pPt.z + side * off * pPt.right.z;
                    addInst('woodTrim', 'cyl', px, 7.2 + 10.5, pz, 0.95, 21.0, 0.95, 0x7c5434, 0, 0, 0, false);

                    const nextPt = profile.getPoint(poleZ + 56);
                    const nx = nextPt.x + side * off * nextPt.right.x;
                    const nz = nextPt.z + side * off * nextPt.right.z;
                    for (let f = 1; f <= 7; f++) {
                        const u = f / 8;
                        const fx = THREE.MathUtils.lerp(px, nx, u);
                        const fz = THREE.MathUtils.lerp(pz, nz, u);
                        const sag = 4 * u * (1 - u) * 3.8;
                        const fy = 7.2 + 20.4 - sag;
                        const pCol = pennantPalette[(f + (side > 0 ? 2 : 0)) % pennantPalette.length];
                        addInst('bunting', 'pennant', fx, fy, fz, 4.4, 3.8, 1.2, pCol, 0, pt.heading + Math.PI / 2, 0, false);
                    }
                }
            }

            // 8. Animated Terraced Cliff Waterfalls pouring down Cliff 1 into foaming splash pools
            for (const [wz, wSide] of waterfallSites) {
                if (isNearBridge(wz)) continue;
                const wPt = profile.getPoint(wz);
                const cWave = (wSide === -1)
                    ? (Math.sin(wz * 0.0045 + trackSeed) * 10.0 + Math.cos(wz * 0.011) * 4.5)
                    : (Math.sin(wz * 0.0042 + trackSeed + 2.1) * 10.0 + Math.cos(wz * 0.010 + 1.1) * 4.5);
                const offMid = 211.0 + cWave;
                const wxMid = wPt.x + wSide * offMid * wPt.right.x;
                const wzMid = wPt.z + wSide * offMid * wPt.right.z;

                // Flanking dark sandstone cove crags & lush base shrubs around cascade
                for (const tSign of [-1, 1]) {
                    const rockOff = 216.0 + cWave;
                    const rxC = wPt.x + wSide * rockOff * wPt.right.x + tSign * 25.0 * wPt.tangent.x;
                    const rzC = wPt.z + wSide * rockOff * wPt.right.z + tSign * 25.0 * wPt.tangent.z;
                    addInst('cliffStrata', 'box', rxC, 24.0, rzC, 18.0, 34.0, 18.0, 0xb8764c, 0, wPt.heading, 0, false);

                    const shrubOff = 196.0 + cWave;
                    const sxC = wPt.x + wSide * shrubOff * wPt.right.x + tSign * 26.0 * wPt.tangent.x;
                    const szC = wPt.z + wSide * shrubOff * wPt.right.z + tSign * 26.0 * wPt.tangent.z;
                    addInst('foliageLush', 'bushCluster', sxC, 9.5, szC, 8.5, 6.5, 8.5, 0x459436, 0, 0, 0, false);
                }

                // Angled waterfall cascade ribbon pouring down Cliff 1 face proud of strata slope
                const wfGeo = new THREE.PlaneGeometry(44, 36, 8, 10);
                const wfPos = wfGeo.attributes.position;
                for (let k = 0; k < wfPos.count; k++) {
                    const py = wfPos.getY(k);
                    const tTop = THREE.MathUtils.clamp((py + 18.0) / 36.0, 0, 1);
                    const curveZ = (211.0 - (205.0 + 21.0 * tTop)) + 4.5 + Math.sin(tTop * Math.PI) * 3.5;
                    wfPos.setZ(k, curveZ);
                }
                wfGeo.computeVertexNormals();
                this.surfaceGeos.push(wfGeo);

                const wfMesh = new THREE.Mesh(wfGeo, this.waterfallMat);
                wfMesh.position.set(wxMid, 27.0, wzMid);
                wfMesh.rotation.order = 'YXZ';
                wfMesh.rotation.y = wPt.heading + ((wSide === -1) ? (Math.PI / 2) : (-Math.PI / 2));
                wfMesh.rotation.x = 0;
                this.waterfallsGroup.add(wfMesh);

                // Splash pool disc at base of waterfall
                const poolGeo = new THREE.CircleGeometry(28, 16);
                poolGeo.rotateX(-Math.PI / 2);
                this.surfaceGeos.push(poolGeo);
                const poolOff = 194.0 + cWave;
                const poolMesh = new THREE.Mesh(poolGeo, this.waterfallMat);
                poolMesh.position.set(
                    wPt.x + wSide * poolOff * wPt.right.x,
                    9.95,
                    wPt.z + wSide * poolOff * wPt.right.z
                );
                this.waterfallsGroup.add(poolMesh);
            }

            // 9. Three Cotswold Stone Arch Bridges Spanning the River + Heritage Bridge Lamps
            for (const bz of this.bridgeZPositions) {
                const bPt = profile.getPoint(bz);
                const bridge = new THREE.Group();
                bridge.position.set(bPt.x, 0, bPt.z);
                bridge.rotation.y = bPt.heading;

                const archMesh = new THREE.Mesh(this.bridgeGeos.bodyGeo, this.materials.stone);
                archMesh.castShadow = true;
                archMesh.receiveShadow = true;
                bridge.add(archMesh);

                const pFront = new THREE.Mesh(this.bridgeGeos.parapetGeo, this.materials.stone);
                pFront.position.z = 10.0;
                pFront.castShadow = true;
                const pBack = new THREE.Mesh(this.bridgeGeos.parapetGeo, this.materials.stone);
                pBack.position.z = -10.0;
                pBack.castShadow = true;
                bridge.add(pFront, pBack);

                this.bridgesGroup.add(bridge);

                const cosH = Math.cos(bPt.heading), sinH = Math.sin(bPt.heading);
                for (const sx of [-100, -58, 58, 100]) {
                    const py = (Math.abs(sx) > 70) ? 14.2 : 47.6;
                    for (const sz of [-10.0, 10.0]) {
                        const lx = bPt.x + sx * cosH + sz * sinH;
                        const lz = bPt.z - sx * sinH + sz * cosH;
                        addInst('stone', 'box', lx, py, lz, 4.0, 3.2, 4.0, 0xede2c8, 0, bPt.heading, 0, false);
                        if (Math.abs(sx) < 70) {
                            addInst('woodTrim', 'cyl', lx, py + 4.4, lz, 0.7, 6.2, 0.7, 0x1b5c3e, 0, 0, 0, false);
                            addInst('woodTrim', 'box', lx, py + 7.8, lz, 1.8, 2.0, 1.8, 0xfff3a8, 0, 0, 0, false);
                        }
                    }
                }
            }

            // Scenic Rear Cotswold Viaduct Arch at z = -460 (closes reverse camera vista; kept in sidingsGroup to keep bridgesGroup count = 3)
            {
                const rPt = profile.getPoint(-460);
                const rearBridge = new THREE.Group();
                rearBridge.position.set(rPt.x, 0, rPt.z);
                rearBridge.rotation.y = rPt.heading;
                const rArch = new THREE.Mesh(this.bridgeGeos.bodyGeo, this.materials.stone);
                const rFront = new THREE.Mesh(this.bridgeGeos.parapetGeo, this.materials.stone);
                rFront.position.z = 10.0;
                const rBack = new THREE.Mesh(this.bridgeGeos.parapetGeo, this.materials.stone);
                rBack.position.z = -10.0;
                rearBridge.add(rArch, rFront, rBack);
                this.sidingsGroup.add(rearBridge);
            }

            // 10. Grand Horizon Landmark: British Village Church Spire beyond Finish Bridge (height ~122m)
            const churchZ = raceDistance + 540;
            const cPt = profile.getPoint(churchZ);
            const cx = cPt.x + 150;
            const cy = 9.0;
            const cz = cPt.z;
            addInst('stone', 'wallBox', cx, cy + 20, cz, 44, 40, 68, 0xe2d6b6, 0, 0.25, 0, false);
            addInst('roofSlate', 'gableRoof', cx, cy + 40, cz, 46, 20, 70, 0xb8c5d6, 0, 0.25, 0, false);
            addInst('stone', 'wallBox', cx, cy + 44, cz - 26, 28, 88, 28, 0xe8ddc0, 0, 0.25, 0, false);
            addInst('roofSlate', 'cone', cx, cy + 110, cz - 26, 28, 46, 28, 0xb8c5d6, 0, 0.25, 0, false);

            // 11. Expanded Multi-Layer Low-Poly Clouds across Sunny Sky (single merged mesh per cloud)
            for (let c = 0; c < 64; c++) {
                const cz = -700 + rng() * (raceDistance + 2700);
                const cBasePt = profile.getPoint(Math.max(0, Math.min(raceDistance, cz)));
                const cxCloud = cBasePt.x + (rng() - 0.5) * 2300;
                const cyCloud = (c % 3 === 0) ? (155 + rng() * 65) : (235 + rng() * 145);
                const cloudScale = 34 + rng() * 44;

                const cg = new THREE.Mesh(this.cloudVariants[c % 3], this.materials.cloud);
                cg.position.set(cxCloud, cyCloud, cz);
                cg.scale.set(cloudScale, cloudScale, cloudScale);
                cg.rotation.y = (rng() - 0.5) * 0.6;
                this.cloudsGroup.add(cg);
                this.cloudItems.push({ group: cg, speed: 2.2 + rng() * 2.8, baseX: cxCloud });
            }

            // 12. Start & Finish Regatta Gates
            this.buildRegattaGates(profile, raceDistance);

            // 13. Materialize Chunked InstancedMeshes (reuse shared geometries + per-chunk instMesh.boundingSphere for r180)
            for (const bucket of buckets.values()) {
                const { matKey, geoKey, castShadow, items } = bucket;
                const baseGeo = this.sceneryBuckets.geos[geoKey];
                const mat = this.sceneryBuckets.mats[matKey];
                if (!baseGeo || !mat || items.length === 0) continue;

                const bounds = new THREE.Box3();
                for (let i = 0; i < items.length; i++) {
                    bounds.expandByPoint(new THREE.Vector3(items[i].x, items[i].y, items[i].z));
                }
                const center = bounds.getCenter(new THREE.Vector3());
                const radius = bounds.getSize(new THREE.Vector3()).length() / 2 + 120;

                const instMesh = new THREE.InstancedMesh(baseGeo, mat, items.length);
                instMesh.position.copy(center);
                instMesh.castShadow = castShadow;
                instMesh.receiveShadow = true;
                instMesh.frustumCulled = true;
                instMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);

                for (let i = 0; i < items.length; i++) {
                    const it = items[i];
                    dummy.position.set(it.x - center.x, it.y - center.y, it.z - center.z);
                    dummy.rotation.set(it.rx, it.ry, it.rz);
                    dummy.scale.set(it.sx, it.sy, it.sz);
                    dummy.updateMatrix();
                    instMesh.setMatrixAt(i, dummy.matrix);
                    instMesh.setColorAt(i, color.setHex(it.hexColor));
                }
                instMesh.instanceMatrix.needsUpdate = true;
                if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
                this.sceneryGroup.add(instMesh);
            }
        }

        buildRegattaGates(profile, raceDistance) {
            if (!this.gateAssets) {
                const checkCvs = document.createElement('canvas');
                checkCvs.width = 576;
                checkCvs.height = 64;
                const ctx = checkCvs.getContext('2d');
                ctx.fillStyle = '#0c233c';
                ctx.fillRect(0, 0, 576, 64);
                ctx.fillStyle = '#ffd426';
                for (let y = 0; y < 2; y++) {
                    for (let x = 0; x < 18; x++) {
                        if ((x + y) % 2 === 0) ctx.fillRect(x * 32, y * 32, 32, 32);
                    }
                }
                const checkTex = new THREE.CanvasTexture(checkCvs);
                checkTex.magFilter = THREE.NearestFilter;
                checkTex.colorSpace = THREE.SRGBColorSpace;

                this.gateAssets = {
                    buoyMatRed: new THREE.MeshStandardMaterial({ color: 0xf42941, roughness: 0.35 }),
                    buoyMatWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
                    buoyGeo: new THREE.SphereGeometry(1.3, 10, 8),
                    postMat: new THREE.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.5 }),
                    archBannerMat: new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.45 }),
                    finishStripGeo: new THREE.PlaneGeometry(120, 3.6),
                    stripMat: new THREE.MeshBasicMaterial({ map: checkTex, transparent: true, opacity: 0.85, toneMapped: false }),
                    pillarGeo: new THREE.CylinderGeometry(2.0, 2.5, 38, 10),
                    bannerGeo: new THREE.BoxGeometry(128, 9.5, 2.8)
                };
            }

            const ga = this.gateAssets;

            // Start Gate at z = 0
            const sPt = profile.getPoint(0);
            this.startGateGroup.position.set(sPt.x, 0, sPt.z);
            this.startGateGroup.rotation.y = sPt.heading;
            const sStrip = new THREE.Mesh(ga.finishStripGeo, ga.stripMat);
            sStrip.rotation.x = -Math.PI / 2;
            sStrip.position.y = 0.08;
            this.startGateGroup.add(sStrip);

            for (let x = -56; x <= 56; x += 14) {
                const b = new THREE.Mesh(ga.buoyGeo, (Math.abs(x) % 28 === 0) ? ga.buoyMatRed : ga.buoyMatWhite);
                b.position.set(x, 0.42, 0);
                this.startGateGroup.add(b);
            }

            // Finish Archway at z = raceDistance (scaled up 38m pillars!)
            const fPt = profile.getPoint(raceDistance);
            this.finishGateGroup.position.set(fPt.x, 0, fPt.z);
            this.finishGateGroup.rotation.y = fPt.heading;

            const p1 = new THREE.Mesh(ga.pillarGeo, ga.postMat);
            p1.position.set(-62.5, 19.0, 0);
            p1.castShadow = true;
            const p2 = new THREE.Mesh(ga.pillarGeo, ga.postMat);
            p2.position.set(62.5, 19.0, 0);
            p2.castShadow = true;

            const banner = new THREE.Mesh(ga.bannerGeo, ga.archBannerMat);
            banner.position.set(0, 33.5, 0);
            banner.castShadow = true;

            const fStrip = new THREE.Mesh(ga.finishStripGeo, ga.stripMat);
            fStrip.rotation.x = -Math.PI / 2;
            fStrip.position.y = 0.08;

            this.finishGateGroup.add(p1, p2, banner, fStrip);
        }

        // --------------------------------------------------------
        // 3D HAZARD & WILDLIFE TEMPLATES (LILY PADS, REEDS, PIGEONS)
        // --------------------------------------------------------
        createTemplates() {
            this.lilyPadTemplate = this.createLilyPadClusterTemplate();
            this.reedTemplate = this.createReedClusterTemplate();
            this.pigeonTemplate = this.createPigeonTemplate();
        }

        createLilyPadClusterTemplate() {
            const root = new THREE.Group();
            const padMat = new THREE.MeshStandardMaterial({
                map: this.textures.lilyPad,
                roughness: 0.42,
                metalness: 0.04,
                envMapIntensity: 0.25
            });
            const flowerPinkMat = new THREE.MeshStandardMaterial({ color: 0xff8ab8, roughness: 0.45, envMapIntensity: 0.25 });
            const flowerCreamMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.45, envMapIntensity: 0.25 });
            const stamenMat = new THREE.MeshStandardMaterial({ color: 0xffd028, roughness: 0.4, envMapIntensity: 0.25 });

            const makeNotchedPad = (radius) => {
                const shape = new THREE.Shape();
                shape.moveTo(0, 0);
                shape.absarc(0, 0, radius, 0.28, Math.PI * 2 - 0.28, false);
                shape.lineTo(0, 0);
                const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false, curveSegments: 14 });
                geo.rotateX(-Math.PI / 2);
                const pos = geo.attributes.position;
                const uv = geo.attributes.uv;
                for (let i = 0; i < pos.count; i++) {
                    uv.setXY(i, (pos.getX(i) / (radius * 2)) + 0.5, (pos.getZ(i) / (radius * 2)) + 0.5);
                }
                uv.needsUpdate = true;
                return geo;
            };

            const padsConfig = [
                { x: 0, z: 0, r: 2.8, rot: 0.3 },
                { x: -2.4, z: 1.5, r: 2.1, rot: 2.1 },
                { x: 2.3, z: -1.4, r: 2.0, rot: -1.2 },
                { x: 1.8, z: 2.2, r: 1.55, rot: 0.9 }
            ];

            padsConfig.forEach((p, idx) => {
                const m = new THREE.Mesh(makeNotchedPad(p.r), padMat);
                m.position.set(p.x, idx * 0.02, p.z);
                m.rotation.y = p.rot;
                m.receiveShadow = true;
                root.add(m);
            });

            const addBlossom = (bx, bz, scale, mat) => {
                const fGroup = new THREE.Group();
                fGroup.position.set(bx, 0.24, bz);
                const petalGeo = new THREE.ConeGeometry(0.42 * scale, 1.05 * scale, 5);
                for (let i = 0; i < 7; i++) {
                    const a = (i / 7) * Math.PI * 2;
                    const petal = new THREE.Mesh(petalGeo, mat);
                    petal.position.set(Math.cos(a) * 0.55 * scale, 0.28 * scale, Math.sin(a) * 0.55 * scale);
                    petal.rotation.z = -Math.cos(a) * 0.72;
                    petal.rotation.x = Math.sin(a) * 0.72;
                    fGroup.add(petal);
                }
                const center = new THREE.Mesh(new THREE.SphereGeometry(0.35 * scale, 8, 6), stamenMat);
                center.position.y = 0.26 * scale;
                fGroup.add(center);
                root.add(fGroup);
            };
            addBlossom(0.15, -0.1, 1.15, flowerPinkMat);
            addBlossom(-2.2, 1.4, 0.85, flowerCreamMat);

            return root;
        }

        createReedClusterTemplate() {
            const root = new THREE.Group();
            const stalkMat = new THREE.MeshStandardMaterial({ color: 0x2d7a31, roughness: 0.78, envMapIntensity: 0.25 });
            const stalkAltMat = new THREE.MeshStandardMaterial({ color: 0x3f9642, roughness: 0.78, envMapIntensity: 0.25 });
            const cattailMat = new THREE.MeshStandardMaterial({ color: 0x4e2710, roughness: 0.92, envMapIntensity: 0.25 });

            const rng = createSeededRandom(4422);
            const stalkPivots = [];

            for (let i = 0; i < 18; i++) {
                const isCattail = i < 5;
                const dist = Math.pow(rng(), 0.65) * 3.8;
                const ang = rng() * Math.PI * 2;
                const h = isCattail ? (6.4 + rng() * 2.4) : (4.8 + rng() * 3.0);

                const pivot = new THREE.Group();
                pivot.position.set(Math.cos(ang) * dist, -0.3, Math.sin(ang) * dist);
                const baseLeanX = (rng() - 0.5) * 0.26;
                const baseLeanZ = (rng() - 0.5) * 0.26;
                pivot.rotation.set(baseLeanX, 0, baseLeanZ);

                const stalkGeo = new THREE.CylinderGeometry(0.09, 0.24, h, 5);
                stalkGeo.translate(0, h / 2, 0);
                const stalk = new THREE.Mesh(stalkGeo, (i % 2 === 0) ? stalkMat : stalkAltMat);
                stalk.castShadow = false;
                pivot.add(stalk);

                if (isCattail) {
                    const headGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.8, 7);
                    const head = new THREE.Mesh(headGeo, cattailMat);
                    head.position.y = h - 1.15;
                    pivot.add(head);

                    const tipGeo = new THREE.ConeGeometry(0.08, 0.75, 5);
                    const tip = new THREE.Mesh(tipGeo, stalkMat);
                    tip.position.y = h + 0.32;
                    pivot.add(tip);
                }

                root.add(pivot);
                stalkPivots.push({
                    pivot,
                    baseLeanX,
                    baseLeanZ,
                    bendX: 0,
                    bendZ: 0,
                    phase: rng() * Math.PI * 2
                });
            }
            root.userData.stalks = stalkPivots;
            return root;
        }

        createPigeonTemplate() {
            const root = new THREE.Group();
            const bodyMat = new THREE.MeshStandardMaterial({ color: 0x5c6d7e, roughness: 0.68, envMapIntensity: 0.25 });
            const neckMat = new THREE.MeshStandardMaterial({ color: 0x247857, roughness: 0.48, metalness: 0.18, envMapIntensity: 0.25 });
            const purpleNeckMat = new THREE.MeshStandardMaterial({ color: 0x663b73, roughness: 0.48, metalness: 0.15, envMapIntensity: 0.25 });
            const darkBandMat = new THREE.MeshStandardMaterial({ color: 0x1b212a, roughness: 0.75, envMapIntensity: 0.25 });
            const beakMat = new THREE.MeshStandardMaterial({ color: 0x2c2e36, roughness: 0.55, envMapIntensity: 0.25 });
            const cereMat = new THREE.MeshStandardMaterial({ color: 0xdadbd8, roughness: 0.6, envMapIntensity: 0.25 });
            const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff8f1f, roughness: 0.3, envMapIntensity: 0.25 });

            const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), bodyMat);
            torso.scale.set(0.88, 0.85, 1.55);
            root.add(torso);

            const neck1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.32, 8), neckMat);
            neck1.position.set(0, 0.22, 0.42);
            neck1.rotation.x = 0.35;
            root.add(neck1);

            const neck2 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.14, 8), purpleNeckMat);
            neck2.position.set(0, 0.13, 0.38);
            neck2.rotation.x = 0.35;
            root.add(neck2);

            const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bodyMat);
            head.position.set(0, 0.38, 0.56);
            root.add(head);

            const beak = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.26, 6), beakMat);
            beak.rotation.x = Math.PI / 2;
            beak.position.set(0, 0.34, 0.84);
            root.add(beak);

            const cere = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), cereMat);
            cere.position.set(0, 0.38, 0.76);
            root.add(cere);

            for (const sx of [-1, 1]) {
                const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
                eye.position.set(sx * 0.19, 0.41, 0.65);
                root.add(eye);
            }

            const tail = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.72), bodyMat);
            tail.position.set(0, 0.02, -0.82);
            tail.rotation.x = 0.08;
            root.add(tail);

            const tailBand = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.07, 0.18), darkBandMat);
            tailBand.position.set(0, 0.0, -1.10);
            tailBand.rotation.x = 0.08;
            root.add(tailBand);

            const buildWing = (side) => {
                const pivot = new THREE.Group();
                pivot.name = (side < 0) ? 'leftWing' : 'rightWing';
                pivot.position.set(side * 0.28, 0.16, 0.08);

                const innerWing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 0.62), bodyMat);
                innerWing.position.set(side * 0.38, 0, -0.06);
                pivot.add(innerWing);

                const outerWing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.48), darkBandMat);
                outerWing.position.set(side * 0.98, -0.01, -0.14);
                outerWing.rotation.y = -side * 0.18;
                pivot.add(outerWing);

                const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.07), darkBandMat);
                bar1.position.set(side * 0.42, 0.01, -0.18);
                const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.07), darkBandMat);
                bar2.position.set(side * 0.42, 0.01, -0.30);
                pivot.add(bar1, bar2);

                return pivot;
            };

            root.add(buildWing(-1));
            root.add(buildWing(1));
            return root;
        }

        cloneReedCluster() {
            const clone = this.reedTemplate.clone(true);
            const stalks = [];
            clone.children.forEach((child, idx) => {
                stalks.push({
                    pivot: child,
                    baseLeanX: child.rotation.x,
                    baseLeanZ: child.rotation.z,
                    bendX: 0,
                    bendZ: 0,
                    phase: idx * 0.55
                });
            });
            clone.userData.stalks = stalks;
            return clone;
        }

        clonePigeon() {
            const clone = this.pigeonTemplate.clone(true);
            let leftWing = null, rightWing = null;
            clone.traverse(c => {
                if (c.name === 'leftWing') leftWing = c;
                else if (c.name === 'rightWing') rightWing = c;
            });
            return { group: clone, leftWing, rightWing };
        }

        getBridgePositions() {
            return this.bridgeZPositions;
        }

        update(deltaReal, deltaSim, time, camera) {
            if (this.skyDome && camera) {
                this.skyDome.position.set(camera.position.x, 0, camera.position.z);
            }
            if (this.waterMat) {
                this.waterMat.uniforms.uTime.value = time;
            }
            if (this.waterfallMat) {
                this.waterfallMat.uniforms.uTime.value = time;
            }
            // Gentle drifting low-poly clouds
            for (let i = 0; i < this.cloudItems.length; i++) {
                const c = this.cloudItems[i];
                c.group.position.x += c.speed * deltaReal;
                if (c.group.position.x > c.baseX + 260) {
                    c.group.position.x = c.baseX - 260;
                }
            }
            if (this.waterFX) {
                this.waterFX.update(deltaSim);
            }
        }
    }

    // --------------------------------------------------------
    // POOLED WATER WAKE, RIPPLE & SPLASH DROPLET SYSTEM
    // --------------------------------------------------------
    class WaterFXSystem {
        constructor(scene) {
            this.group = new THREE.Group();
            scene.add(this.group);

            const wakeCvs = document.createElement('canvas');
            wakeCvs.width = 64;
            wakeCvs.height = 64;
            const wCtx = wakeCvs.getContext('2d');
            const wg = wCtx.createRadialGradient(32, 32, 4, 32, 32, 32);
            wg.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
            wg.addColorStop(0.5, 'rgba(215, 248, 255, 0.45)');
            wg.addColorStop(1, 'rgba(255, 255, 255, 0)');
            wCtx.fillStyle = wg;
            wCtx.fillRect(0, 0, 64, 64);
            const wakeTex = new THREE.CanvasTexture(wakeCvs);
            wakeTex.colorSpace = THREE.SRGBColorSpace;

            const ringCvs = document.createElement('canvas');
            ringCvs.width = 64;
            ringCvs.height = 64;
            const rCtx = ringCvs.getContext('2d');
            rCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            rCtx.lineWidth = 4;
            rCtx.beginPath();
            rCtx.arc(32, 32, 24, 0, Math.PI * 2);
            rCtx.stroke();
            const ringTex = new THREE.CanvasTexture(ringCvs);
            ringTex.colorSpace = THREE.SRGBColorSpace;

            this.WAKE_COUNT = 220;
            this.wakes = [];
            this.wakeIdx = 0;
            const wakeGeo = new THREE.PlaneGeometry(3.0, 4.2);
            for (let i = 0; i < this.WAKE_COUNT; i++) {
                const mat = new THREE.MeshBasicMaterial({
                    map: wakeTex,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false
                });
                const mesh = new THREE.Mesh(wakeGeo, mat);
                mesh.rotation.x = -Math.PI / 2;
                mesh.visible = false;
                this.group.add(mesh);
                this.wakes.push({ mesh, active: false, age: 0, maxAge: 0.7, baseScale: 1 });
            }

            this.RING_COUNT = 64;
            this.rings = [];
            this.ringIdx = 0;
            const ringGeo = new THREE.PlaneGeometry(3.8, 3.8);
            for (let i = 0; i < this.RING_COUNT; i++) {
                const mat = new THREE.MeshBasicMaterial({
                    map: ringTex,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false
                });
                const mesh = new THREE.Mesh(ringGeo, mat);
                mesh.rotation.x = -Math.PI / 2;
                mesh.visible = false;
                this.group.add(mesh);
                this.rings.push({ mesh, active: false, age: 0, maxAge: 1.0, baseScale: 1 });
            }

            this.DROP_COUNT = 140;
            this.drops = [];
            this.dropIdx = 0;
            const dropGeo = new THREE.SphereGeometry(0.32, 5, 4);
            const dropMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.9 });
            for (let i = 0; i < this.DROP_COUNT; i++) {
                const mesh = new THREE.Mesh(dropGeo, dropMat);
                mesh.visible = false;
                this.group.add(mesh);
                this.drops.push({ mesh, active: false, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 0.7 });
            }
        }

        spawnWake(x, z, heading, scale = 1.8) {
            const w = this.wakes[this.wakeIdx];
            this.wakeIdx = (this.wakeIdx + 1) % this.WAKE_COUNT;
            w.active = true;
            w.age = 0;
            w.maxAge = 0.75;
            w.baseScale = scale;
            w.mesh.position.set(x, 0.18, z);
            w.mesh.rotation.set(-Math.PI / 2, 0, heading);
            w.mesh.scale.set(scale, scale, 1);
            w.mesh.material.opacity = 0.55;
            w.mesh.visible = true;
        }

        spawnRipple(x, z, scale = 2.0) {
            const r = this.rings[this.ringIdx];
            this.ringIdx = (this.ringIdx + 1) % this.RING_COUNT;
            r.active = true;
            r.age = 0;
            r.maxAge = 0.95;
            r.baseScale = scale;
            r.mesh.position.set(x, 0.16, z);
            r.mesh.scale.set(scale, scale, 1);
            r.mesh.material.opacity = 0.40;
            r.mesh.visible = true;
        }

        spawnSplashBurst(x, z, count = 12, intensity = 1.0) {
            this.spawnRipple(x, z, 2.2 * intensity);
            for (let i = 0; i < count; i++) {
                const d = this.drops[this.dropIdx];
                this.dropIdx = (this.dropIdx + 1) % this.DROP_COUNT;
                d.active = true;
                d.age = 0;
                d.maxAge = 0.55 + Math.random() * 0.35;
                const ang = Math.random() * Math.PI * 2;
                const spd = (5 + Math.random() * 9) * intensity;
                d.vx = Math.cos(ang) * spd;
                d.vy = (9 + Math.random() * 11) * intensity;
                d.vz = Math.sin(ang) * spd;
                d.mesh.position.set(x, 0.5, z);
                const s = (0.7 + Math.random() * 0.8) * intensity;
                d.mesh.scale.setScalar(s);
                d.mesh.visible = true;
            }
        }

        update(delta) {
            for (let i = 0; i < this.WAKE_COUNT; i++) {
                const w = this.wakes[i];
                if (!w.active) continue;
                w.age += delta;
                if (w.age >= w.maxAge) {
                    w.active = false;
                    w.mesh.visible = false;
                } else {
                    const p = w.age / w.maxAge;
                    const s = w.baseScale + p * 3.6;
                    w.mesh.scale.set(s, s * 1.15, 1);
                    w.mesh.material.opacity = 0.52 * (1 - p);
                }
            }
            for (let i = 0; i < this.RING_COUNT; i++) {
                const r = this.rings[i];
                if (!r.active) continue;
                r.age += delta;
                if (r.age >= r.maxAge) {
                    r.active = false;
                    r.mesh.visible = false;
                } else {
                    const p = r.age / r.maxAge;
                    const s = r.baseScale + p * 6.5;
                    r.mesh.scale.set(s, s, 1);
                    r.mesh.material.opacity = 0.40 * (1 - p);
                }
            }
            for (let i = 0; i < this.DROP_COUNT; i++) {
                const d = this.drops[i];
                if (!d.active) continue;
                d.age += delta;
                if (d.age >= d.maxAge || d.mesh.position.y < -0.2) {
                    d.active = false;
                    d.mesh.visible = false;
                } else {
                    d.mesh.position.x += d.vx * delta;
                    d.mesh.position.y += d.vy * delta;
                    d.mesh.position.z += d.vz * delta;
                    d.vy -= 30 * delta;
                }
            }
        }

        reset() {
            for (const w of this.wakes) { w.active = false; w.mesh.visible = false; }
            for (const r of this.rings) { r.active = false; r.mesh.visible = false; }
            for (const d of this.drops) { d.active = false; d.mesh.visible = false; }
        }
    }

    global.RiverWorld = new RiverWorldManager();
})(window);
