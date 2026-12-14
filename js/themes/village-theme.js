/**
 * village-theme.js — "British Village" scenery theme (registered with ThemeManager).
 *
 * Everything around the river: timber banks, towpaths, roads, meadows, cliffs, hills, houses,
 * bridges, trees/bushes, street furniture, playgrounds, football pitch, industrial park,
 * benches and the moving traffic. Code is moved verbatim from the original river-world.js
 * (same seeded random streams, same placements); only the clouds and the water ribbon moved out
 * (AtmosphereEngine / RiverWorld core own those).
 *
 * Implements the theme interface documented in js/themes/theme-manager.js.
 * Night glow: windows, street lamp lenses, Belisha globes, floodlight faces and vehicle lamps
 * scale their emissiveIntensity with weatherState.emissiveMultiplier (registerGlow()).
 */
(function (global) {
    'use strict';

    const {
        createSeededRandom, makeCanvasTexture, makeScaledBoxGeo, normalizeForMerge, mergeParts,
        mergePartsWithGroups, hexToLinear, makeColoredBox, makeColoredCyl, makeColoredSphere,
        makeRoundedColoredBox, createRockBoulderGeometry
    } = global.ThemeUtils;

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

    function createRiverWeedGeometry() {
        const parts = [];
        const blades = 6;
        for (let b = 0; b < blades; b++) {
            const ang = (b / blades) * Math.PI * 2 + (b % 2) * 0.25;
            const lean = 0.20 + (b % 3) * 0.08;
            const h = 0.80 + (b % 3) * 0.14;
            const g = new THREE.ConeGeometry(0.11, h, 4);
            g.scale(0.85, 1.0, 0.35);
            g.translate(0, h * 0.5, 0);
            g.rotateX(lean);
            g.rotateY(ang);
            g.translate(Math.sin(ang) * 0.10, 0, Math.cos(ang) * 0.10);
            parts.push(normalizeForMerge(g, (_x, y) => {
                const t = THREE.MathUtils.clamp(y / h, 0, 1);
                return [0.48 + t * 0.44, 0.72 + t * 0.36, 0.56 + t * 0.34];
            }));
        }
        const merged = mergeParts(parts);
        merged.computeVertexNormals();
        return merged;
    }

    function createVehicleGeometries() {
        const S = 2.0; // 200% vehicle scale with smooth rounded edges & metallic multi-material groups
        const makeLampDome = (rx, ry, rz, hex, tx, ty, tz) => {
            const g = new THREE.SphereGeometry(1.0, 12, 8);
            g.scale(rx, ry, rz);
            g.translate(tx, ty, tz);
            const col = hexToLinear(hex);
            return normalizeForMerge(g, () => col);
        };
        const addWheel = (tires, chromes, paints, x, y, z, r, bodyCol) => {
            // Rounded wheel-arch eyebrowflare + smooth 16-segment tyre + gleaming chrome hubcap
            tires.push(makeColoredCyl(r, r, 1.55 * S, 16, 0x191d23, x, y, z, 0, 0, Math.PI / 2));
            chromes.push(makeColoredCyl(r * 0.56, r * 0.56, 1.66 * S, 14, 0xeef4fa, x, y, z, 0, 0, Math.PI / 2));
            paints.push(makeColoredCyl(r * 1.16, r * 1.16, 0.65 * S, 14, bodyCol, x * 0.92, y + 0.15 * S, z, 0, 0, Math.PI / 2));
        };

        const buildCar = (bodyCol, roofCol, style) => {
            // Groups: 0=metallic clearcoat paint, 1=gloss tinted glass, 2=chrome trim/bumpers/rims, 3=rubber tires, 4=lamps
            const paint = [], glass = [], chrome = [], tire = [], lamp = [];
            if (style === 'van') {
                // Rounded two-tone British delivery van (~45.6m L x 20.8m W x 23.6m H)
                paint.push(makeRoundedColoredBox(10.4 * S, 4.9 * S, 22.8 * S, 1.45 * S, bodyCol, 0, 3.8 * S, 0));
                paint.push(makeRoundedColoredBox(9.8 * S, 4.8 * S, 17.6 * S, 1.55 * S, roofCol, 0, 8.2 * S, -2.0 * S));
                paint.push(makeRoundedColoredBox(9.4 * S, 1.2 * S, 22.9 * S, 0.45 * S, roofCol, 0, 5.2 * S, 0));
                glass.push(makeRoundedColoredBox(9.0 * S, 3.3 * S, 4.6 * S, 0.85 * S, 0x1d3448, 0, 7.6 * S, 6.2 * S, -0.26, 0, 0));
                glass.push(makeRoundedColoredBox(9.9 * S, 2.5 * S, 4.8 * S, 0.65 * S, 0x1d3448, 0, 7.8 * S, 5.6 * S));
                chrome.push(makeRoundedColoredBox(5.6 * S, 2.0 * S, 0.7 * S, 0.55 * S, 0xe8eff6, 0, 3.4 * S, 11.4 * S));
                chrome.push(makeRoundedColoredBox(10.6 * S, 1.15 * S, 1.15 * S, 0.48 * S, 0xdce4ee, 0, 1.85 * S, 11.45 * S));
                chrome.push(makeRoundedColoredBox(10.6 * S, 1.15 * S, 1.15 * S, 0.48 * S, 0xdce4ee, 0, 1.85 * S, -11.45 * S));
                chrome.push(makeRoundedColoredBox(0.7 * S, 0.9 * S, 0.5 * S, 0.25 * S, 0xe8eff6, -5.55 * S, 6.3 * S, 6.2 * S));
                chrome.push(makeRoundedColoredBox(0.7 * S, 0.9 * S, 0.5 * S, 0.25 * S, 0xe8eff6,  5.55 * S, 6.3 * S, 6.2 * S));
                lamp.push(makeLampDome(0.95 * S, 0.95 * S, 0.45 * S, 0xfff8cf, -3.5 * S, 3.9 * S, 11.42 * S));
                lamp.push(makeLampDome(0.95 * S, 0.95 * S, 0.45 * S, 0xfff8cf,  3.5 * S, 3.9 * S, 11.42 * S));
                lamp.push(makeLampDome(0.85 * S, 0.85 * S, 0.40 * S, 0xf62030, -3.7 * S, 3.9 * S, -11.42 * S));
                lamp.push(makeLampDome(0.85 * S, 0.85 * S, 0.40 * S, 0xf62030,  3.7 * S, 3.9 * S, -11.42 * S));
                for (const [wx, wz] of [[-5.0 * S, 7.2 * S], [5.0 * S, 7.2 * S], [-5.0 * S, -6.8 * S], [5.0 * S, -6.8 * S]]) {
                    addWheel(tire, chrome, paint, wx, 1.9 * S, wz, 1.9 * S, bodyCol);
                }
            } else if (style === 'estate') {
                // Rounded British Estate Wagon with metallic stripe (~42.8m L x 18.8m W x 17.6m H)
                paint.push(makeRoundedColoredBox(9.4 * S, 3.8 * S, 21.4 * S, 1.40 * S, bodyCol, 0, 3.2 * S, 0));
                paint.push(makeRoundedColoredBox(9.6 * S, 1.35 * S, 21.0 * S, 0.55 * S, roofCol, 0, 2.35 * S, -0.1 * S));
                paint.push(makeRoundedColoredBox(8.2 * S, 1.15 * S, 11.4 * S, 0.85 * S, bodyCol, 0, 8.05 * S, -1.9 * S));
                glass.push(makeRoundedColoredBox(8.5 * S, 3.1 * S, 11.8 * S, 1.10 * S, 0x1d3448, 0, 6.25 * S, -1.8 * S));
                glass.push(makeRoundedColoredBox(8.3 * S, 3.0 * S, 4.2 * S, 0.85 * S, 0x1d3448, 0, 6.0 * S, 3.4 * S, -0.34, 0, 0));
                chrome.push(makeRoundedColoredBox(9.6 * S, 1.05 * S, 1.05 * S, 0.44 * S, 0xdde5ee, 0, 1.85 * S, 10.75 * S));
                chrome.push(makeRoundedColoredBox(9.6 * S, 1.05 * S, 1.05 * S, 0.44 * S, 0xdde5ee, 0, 1.85 * S, -10.75 * S));
                chrome.push(makeRoundedColoredBox(4.4 * S, 1.1 * S, 0.55 * S, 0.35 * S, 0xe8eff6, 0, 3.4 * S, 10.72 * S));
                chrome.push(makeRoundedColoredBox(0.6 * S, 0.8 * S, 0.45 * S, 0.20 * S, 0xe8eff6, -4.9 * S, 5.2 * S, 3.2 * S));
                chrome.push(makeRoundedColoredBox(0.6 * S, 0.8 * S, 0.45 * S, 0.20 * S, 0xe8eff6,  4.9 * S, 5.2 * S, 3.2 * S));
                lamp.push(makeLampDome(0.88 * S, 0.80 * S, 0.42 * S, 0xfff8cf, -3.2 * S, 3.55 * S, 10.72 * S));
                lamp.push(makeLampDome(0.88 * S, 0.80 * S, 0.42 * S, 0xfff8cf,  3.2 * S, 3.55 * S, 10.72 * S));
                lamp.push(makeLampDome(0.80 * S, 0.72 * S, 0.38 * S, 0xf62030, -3.3 * S, 3.55 * S, -10.72 * S));
                lamp.push(makeLampDome(0.80 * S, 0.72 * S, 0.38 * S, 0xf62030,  3.3 * S, 3.55 * S, -10.72 * S));
                for (const [wx, wz] of [[-4.6 * S, 6.8 * S], [4.6 * S, 6.8 * S], [-4.6 * S, -6.8 * S], [4.6 * S, -6.8 * S]]) {
                    addWheel(tire, chrome, paint, wx, 1.75 * S, wz, 1.75 * S, bodyCol);
                }
            } else if (style === 'bubble') {
                // Curvy Retro Bubble City Car (~28.0m L x 16.4m W x 16.8m H)
                paint.push(makeRoundedColoredBox(8.2 * S, 3.8 * S, 14.0 * S, 1.75 * S, bodyCol, 0, 3.1 * S, 0));
                paint.push(makeRoundedColoredBox(7.2 * S, 1.15 * S, 8.2 * S, 0.95 * S, roofCol, 0, 7.95 * S, -0.5 * S));
                glass.push(makeRoundedColoredBox(7.3 * S, 3.2 * S, 8.8 * S, 1.35 * S, 0x1d3448, 0, 6.1 * S, -0.4 * S));
                chrome.push(makeRoundedColoredBox(8.2 * S, 0.95 * S, 0.95 * S, 0.42 * S, 0xe2eaf2, 0, 1.75 * S, 7.02 * S));
                chrome.push(makeRoundedColoredBox(8.2 * S, 0.95 * S, 0.95 * S, 0.42 * S, 0xe2eaf2, 0, 1.75 * S, -7.02 * S));
                chrome.push(makeRoundedColoredBox(0.55 * S, 0.75 * S, 0.4 * S, 0.2 * S, 0xe8eff6, -4.3 * S, 5.1 * S, 2.2 * S));
                chrome.push(makeRoundedColoredBox(0.55 * S, 0.75 * S, 0.4 * S, 0.2 * S, 0xe8eff6,  4.3 * S, 5.1 * S, 2.2 * S));
                lamp.push(makeLampDome(0.85 * S, 0.85 * S, 0.45 * S, 0xfff8cf, -2.75 * S, 3.45 * S, 7.05 * S));
                lamp.push(makeLampDome(0.85 * S, 0.85 * S, 0.45 * S, 0xfff8cf,  2.75 * S, 3.45 * S, 7.05 * S));
                lamp.push(makeLampDome(0.75 * S, 0.72 * S, 0.40 * S, 0xf62030, -2.75 * S, 3.45 * S, -7.05 * S));
                lamp.push(makeLampDome(0.75 * S, 0.72 * S, 0.40 * S, 0xf62030,  2.75 * S, 3.45 * S, -7.05 * S));
                for (const [wx, wz] of [[-4.0 * S, 4.2 * S], [4.0 * S, 4.2 * S], [-4.0 * S, -4.2 * S], [4.0 * S, -4.2 * S]]) {
                    addWheel(tire, chrome, paint, wx, 1.6 * S, wz, 1.6 * S, bodyCol);
                }
            } else {
                // Classic Rounded British Mini Cooper (~35.2m L x 18.0m W x 17.2m H)
                paint.push(makeRoundedColoredBox(9.0 * S, 3.8 * S, 17.6 * S, 1.55 * S, bodyCol, 0, 3.15 * S, 0));
                paint.push(makeRoundedColoredBox(7.8 * S, 1.10 * S, 9.2 * S, 0.88 * S, roofCol, 0, 7.85 * S, -1.1 * S));
                glass.push(makeRoundedColoredBox(7.9 * S, 3.0 * S, 9.8 * S, 1.10 * S, 0x1d3448, 0, 6.1 * S, -1.0 * S));
                glass.push(makeRoundedColoredBox(7.7 * S, 2.8 * S, 3.6 * S, 0.80 * S, 0x1d3448, 0, 5.9 * S, 3.1 * S, -0.30, 0, 0));
                chrome.push(makeRoundedColoredBox(9.2 * S, 1.0 * S, 0.95 * S, 0.42 * S, 0xe0e8f0, 0, 1.8 * S, 8.85 * S));
                chrome.push(makeRoundedColoredBox(9.2 * S, 1.0 * S, 0.95 * S, 0.42 * S, 0xe0e8f0, 0, 1.8 * S, -8.85 * S));
                chrome.push(makeRoundedColoredBox(3.8 * S, 1.2 * S, 0.55 * S, 0.40 * S, 0xe8eff6, 0, 3.4 * S, 8.82 * S));
                chrome.push(makeRoundedColoredBox(0.6 * S, 0.78 * S, 0.42 * S, 0.2 * S, 0xe8eff6, -4.65 * S, 5.15 * S, 2.8 * S));
                chrome.push(makeRoundedColoredBox(0.6 * S, 0.78 * S, 0.42 * S, 0.2 * S, 0xe8eff6,  4.65 * S, 5.15 * S, 2.8 * S));
                lamp.push(makeLampDome(0.86 * S, 0.86 * S, 0.45 * S, 0xfff8cf, -3.1 * S, 3.65 * S, 8.82 * S));
                lamp.push(makeLampDome(0.86 * S, 0.86 * S, 0.45 * S, 0xfff8cf,  3.1 * S, 3.65 * S, 8.82 * S));
                lamp.push(makeLampDome(0.76 * S, 0.72 * S, 0.40 * S, 0xf62030, -3.1 * S, 3.65 * S, -8.82 * S));
                lamp.push(makeLampDome(0.76 * S, 0.72 * S, 0.40 * S, 0xf62030,  3.1 * S, 3.65 * S, -8.82 * S));
                for (const [wx, wz] of [[-4.4 * S, 5.2 * S], [4.4 * S, 5.2 * S], [-4.4 * S, -5.2 * S], [4.4 * S, -5.2 * S]]) {
                    addWheel(tire, chrome, paint, wx, 1.7 * S, wz, 1.7 * S, bodyCol);
                }
            }
            const merged = mergePartsWithGroups([paint, glass, chrome, tire, lamp]);
            merged.computeBoundingSphere();
            return merged;
        };

        // Industrial yellow/orange Forklift (rounded 200% scale, metallic clearcoat)
        const fPaint = [], fGlass = [], fChrome = [], fTire = [], fLamp = [];
        fPaint.push(makeRoundedColoredBox(6.8 * S, 4.4 * S, 9.6 * S, 1.15 * S, 0xf4ae18, 0, 3.4 * S, -1.2 * S));
        fGlass.push(makeRoundedColoredBox(6.2 * S, 4.6 * S, 4.2 * S, 0.85 * S, 0x1d3448, 0, 7.6 * S, -1.8 * S));
        fPaint.push(makeRoundedColoredBox(6.8 * S, 0.9 * S, 6.2 * S, 0.40 * S, 0x262c34, 0, 10.2 * S, -1.0 * S));
        fTire.push(makeRoundedColoredBox(0.85 * S, 9.2 * S, 0.95 * S, 0.25 * S, 0x282e36, -2.0 * S, 5.6 * S, 4.2 * S));
        fTire.push(makeRoundedColoredBox(0.85 * S, 9.2 * S, 0.95 * S, 0.25 * S, 0x282e36,  2.0 * S, 5.6 * S, 4.2 * S));
        fChrome.push(makeRoundedColoredBox(0.9 * S, 0.45 * S, 6.2 * S, 0.15 * S, 0xcad4de, -1.6 * S, 1.0 * S, 7.4 * S));
        fChrome.push(makeRoundedColoredBox(0.9 * S, 0.45 * S, 6.2 * S, 0.15 * S, 0xcad4de,  1.6 * S, 1.0 * S, 7.4 * S));
        fLamp.push(makeLampDome(0.45 * S, 0.45 * S, 0.30 * S, 0xffaa18, 0, 10.9 * S, -1.5 * S));
        for (const [wx, wz] of [[-3.5 * S, 2.4 * S], [3.5 * S, 2.4 * S], [-3.5 * S, -4.4 * S], [3.5 * S, -4.4 * S]]) {
            addWheel(fTire, fChrome, fPaint, wx, 1.5 * S, wz, 1.5 * S, 0xf4ae18);
        }
        const forklift = mergePartsWithGroups([fPaint, fGlass, fChrome, fTire, fLamp]);
        forklift.computeBoundingSphere();

        return {
            miniCooper: buildCar(0xdc1e2e, 0xf5f7fa, 'mini'),
            bubbleCar: buildCar(0x1eb8b4, 0xdce4ec, 'bubble'),
            estateCar: buildCar(0xebb422, 0xf6f3ea, 'estate'),
            deliveryVan: buildCar(0xec6b18, 0xf7f2e4, 'van'),
            forklift
        };
    }

    function createStreetPropGeometries() {
        // 1. Arching British Street Light (pole at 0, cantilever over +X = 5.5m, total H = 22m)
        // Victorian cast-iron lamp standard (lens split out for the emissive `lampGlow` material)
        const { streetLight, streetLightLens } = createVictorianLampGeometries();

        // 2. Cantilever Traffic Light Mast + Dark Signal Head Housing (arm overhangs +X = 7.5m, head centered at X=6.2, Y=15.5)
        const tlParts = [];
        tlParts.push(makeColoredCyl(0.85, 1.15, 18.0, 8, 0x353c44, 0, 9.0, 0));
        tlParts.push(makeColoredBox(8.2, 0.75, 0.75, 0x353c44, 4.0, 17.6, 0));
        tlParts.push(makeColoredBox(2.2, 6.4, 2.0, 0x1c2026, 6.4, 15.2, 0));
        tlParts.push(makeColoredBox(2.5, 0.35, 2.4, 0x14171c, 6.4, 18.4, 0));
        const trafficLight = mergeParts(tlParts);

        // 3. Striped Belisha Crossing Beacon
        const bbParts = [];
        for (let s = 0; s < 6; s++) {
            bbParts.push(makeColoredCyl(0.42, 0.42, 1.6, 8, (s % 2 === 0) ? 0x1e2228 : 0xf4f6f8, 0, 0.8 + s * 1.6, 0));
        }
        const belishaBeacon = mergeParts(bbParts);
        const belishaGlobe = mergeParts([makeColoredSphere(1.15, 1, 0xffaa18, 1, 1, 1, 0, 10.6, 0)]);

        // 4. Striped Orange/White Traffic Cone
        const tcParts = [];
        tcParts.push(makeColoredBox(2.4, 0.45, 2.4, 0x22262e, 0, 0.22, 0));
        tcParts.push(makeColoredCyl(0.65, 1.05, 1.6, 8, 0xff5a18, 0, 1.1, 0));
        tcParts.push(makeColoredCyl(0.44, 0.65, 1.1, 8, 0xf6f8fa, 0, 2.45, 0));
        tcParts.push(makeColoredCyl(0.18, 0.44, 1.2, 8, 0xff5a18, 0, 3.6, 0));
        const trafficCone = mergeParts(tcParts);

        // 5. Red K6 British Telephone Box (13.6 x 31.2 x 13.6m, 200% scale)
        const kbParts = [];
        kbParts.push(makeColoredBox(6.8, 0.8, 6.8, 0x22262c, 0, 0.4, 0));
        kbParts.push(makeColoredBox(6.2, 12.6, 6.2, 0xd41c24, 0, 7.1, 0));
        kbParts.push(makeColoredSphere(3.1, 1, 0xd41c24, 1.0, 0.65, 1.0, 0, 13.6, 0));
        kbParts.push(makeColoredBox(4.2, 9.2, 6.35, 0x243b4d, 0, 7.4, 0));
        kbParts.push(makeColoredBox(6.35, 9.2, 4.2, 0x243b4d, 0, 7.4, 0));
        kbParts.push(makeColoredBox(4.6, 0.5, 6.45, 0xd41c24, 0, 7.4, 0));
        kbParts.push(makeColoredBox(4.6, 0.5, 6.45, 0xd41c24, 0, 10.2, 0));
        const phoneBox = mergeParts(kbParts);
        phoneBox.scale(2.0, 2.0, 2.0);

        // 6. Crimson Royal Mail Pillar Postbox (9.6 x 19.5 x 9.6m, 200% scale)
        const pbParts = [];
        pbParts.push(makeColoredCyl(2.2, 2.4, 1.4, 10, 0x20242a, 0, 0.7, 0));
        pbParts.push(makeColoredCyl(1.9, 1.9, 6.8, 10, 0xc91a22, 0, 4.8, 0));
        pbParts.push(makeColoredSphere(2.05, 1, 0xc91a22, 1.0, 0.65, 1.0, 0, 8.4, 0));
        pbParts.push(makeColoredBox(1.8, 0.5, 0.6, 0x1a1d22, 0, 6.9, 1.85));
        const postBox = mergeParts(pbParts);
        postBox.scale(2.0, 2.0, 2.0);

        // 7. Wooden Picnic Table & Village Noticeboard & Green Litter Bin
        const ptParts = [];
        ptParts.push(makeColoredBox(10.0, 0.8, 5.2, 0xa8764c, 0, 4.2, 0));
        ptParts.push(makeColoredBox(10.0, 0.7, 2.0, 0x9c6c44, 0, 2.4, -3.6));
        ptParts.push(makeColoredBox(10.0, 0.7, 2.0, 0x9c6c44, 0, 2.4,  3.6));
        ptParts.push(makeColoredBox(1.0, 4.4, 6.8, 0x724e30, -3.4, 2.2, 0));
        ptParts.push(makeColoredBox(1.0, 4.4, 6.8, 0x724e30,  3.4, 2.2, 0));
        const picnicTable = mergeParts(ptParts);

        const nbParts = [];
        nbParts.push(makeColoredBox(0.9, 9.0, 0.9, 0x6f4a2e, -3.8, 4.5, 0));
        nbParts.push(makeColoredBox(0.9, 9.0, 0.9, 0x6f4a2e,  3.8, 4.5, 0));
        nbParts.push(makeColoredBox(9.2, 5.2, 0.8, 0x91643c, 0, 6.6, 0));
        nbParts.push(makeColoredBox(7.8, 3.8, 0.95, 0xe8d9b4, 0, 6.6, 0));
        nbParts.push(makeColoredBox(10.2, 1.6, 2.8, 0x7b5332, 0, 9.8, 0));
        const noticeBoard = mergeParts(nbParts);

        const lbParts = [];
        lbParts.push(makeColoredBox(3.4, 5.0, 3.4, 0x26593a, 0, 2.5, 0));
        lbParts.push(makeColoredBox(3.8, 1.4, 3.8, 0x1e472e, 0, 5.6, 0));
        const litterBin = mergeParts(lbParts);

        const all = { streetLight, streetLightLens, trafficLight, belishaBeacon, belishaGlobe, trafficCone, phoneBox, postBox, picnicTable, noticeBoard, litterBin };
        for (const g of Object.values(all)) {
            g.computeVertexNormals();
            g.computeBoundingSphere();
        }
        return all;
    }

    function createDormouseStatueGeometry() {
        // Faceted metallic silver Dormouse sculpture (scaled cleanly ~1.0 units along Z)
        const parts = [];
        const addPart = (geo, sx, sy, sz, tx, ty, tz, rx = 0, ry = 0, rz = 0) => {
            const g = geo.index ? geo.toNonIndexed() : geo.clone();
            if (geo !== g) geo.dispose();
            g.scale(sx, sy, sz);
            if (rx) g.rotateX(rx);
            if (ry) g.rotateY(ry);
            if (rz) g.rotateZ(rz);
            g.translate(tx, ty, tz);
            if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
            g.computeVertexNormals();
            parts.push(g);
        };

        // Plump arched body
        addPart(new THREE.IcosahedronGeometry(0.46, 1), 0.82, 0.72, 1.15, 0, 0.34, -0.04, 0.14, 0, 0);
        // Sculpted head + tapered nose
        addPart(new THREE.IcosahedronGeometry(0.32, 1), 0.78, 0.74, 1.05, 0, 0.35, 0.44, 0.18, 0, 0);
        addPart(new THREE.ConeGeometry(0.18, 0.36, 6), 1.0, 1.0, 0.9, 0, 0.25, 0.70, Math.PI * 0.56, 0, 0);
        // Large rounded dormer ears
        addPart(new THREE.IcosahedronGeometry(0.17, 1), 0.92, 0.98, 0.45, -0.22, 0.54, 0.36, -0.22, 0.35, 0.32);
        addPart(new THREE.IcosahedronGeometry(0.17, 1), 0.92, 0.98, 0.45,  0.22, 0.54, 0.36, -0.22, -0.35, -0.32);
        // Tucked feet & forepaws
        for (const [fx, fz] of [[-0.24, 0.36], [0.24, 0.36], [-0.28, -0.28], [0.28, -0.28]]) {
            addPart(new THREE.IcosahedronGeometry(0.11, 0), 0.8, 0.55, 1.4, fx, 0.06, fz);
        }
        // Long faceted curved tail wrapping smoothly beside left flank
        const tailPts = [
            [0.00, 0.12, -0.52], [-0.14, 0.09, -0.74], [-0.38, 0.08, -0.82],
            [-0.58, 0.09, -0.70], [-0.66, 0.10, -0.45], [-0.60, 0.12, -0.18]
        ];
        for (let i = 0; i < tailPts.length - 1; i++) {
            const p0 = tailPts[i], p1 = tailPts[i + 1];
            const mx = (p0[0] + p1[0]) * 0.5, my = (p0[1] + p1[1]) * 0.5, mz = (p0[2] + p1[2]) * 0.5;
            const len = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
            const ang = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]);
            const r = 0.065 - i * 0.007;
            addPart(new THREE.CylinderGeometry(r * 0.85, r, len * 1.15, 6), 1, 1, 1, mx, my, mz, Math.PI / 2, ang, 0);
        }

        const bodyGeo = mergeParts(parts);
        bodyGeo.computeVertexNormals();
        bodyGeo.computeBoundingSphere();

        // Dark obsidian eyes sitting proud of cheekbones
        const eyeParts = [
            makeColoredSphere(0.055, 0, 0x161a22, 1, 1, 1, -0.20, 0.38, 0.58),
            makeColoredSphere(0.055, 0, 0x161a22, 1, 1, 1,  0.20, 0.38, 0.58)
        ];
        const eyeGeo = mergeParts(eyeParts);
        eyeGeo.computeBoundingSphere();

        return { bodyGeo, eyeGeo };
    }

    function createPlaygroundGeometries() {
        // 1. Double A-Frame Swing Set (24m wide x 17m tall)
        const sw = [];
        sw.push(makeColoredCyl(0.5, 0.7, 17.5, 6, 0x848c94, -10.0, 8.2, -3.5, 0.22, 0, 0));
        sw.push(makeColoredCyl(0.5, 0.7, 17.5, 6, 0x848c94, -10.0, 8.2,  3.5, -0.22, 0, 0));
        sw.push(makeColoredCyl(0.5, 0.7, 17.5, 6, 0x848c94,  10.0, 8.2, -3.5, 0.22, 0, 0));
        sw.push(makeColoredCyl(0.5, 0.7, 17.5, 6, 0x848c94,  10.0, 8.2,  3.5, -0.22, 0, 0));
        sw.push(makeColoredCyl(0.6, 0.6, 22.0, 8, 0xe8323c, 0, 16.5, 0, 0, 0, Math.PI / 2));
        for (const sx of [-4.5, 4.5]) {
            sw.push(makeColoredBox(0.3, 12.2, 0.3, 0xcad2da, sx - 1.5, 10.2, 0));
            sw.push(makeColoredBox(0.3, 12.2, 0.3, 0xcad2da, sx + 1.5, 10.2, 0));
            sw.push(makeColoredBox(3.6, 0.7, 1.8, 0xa86c3c, sx, 3.8, 0));
        }

        // 2. Slide Tower with Striped Canopy & Yellow Chute
        const sl = [];
        for (const [px, pz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
            sl.push(makeColoredBox(1.1, 17.5, 1.1, 0x2674cc, px, 8.75, pz));
        }
        sl.push(makeColoredBox(9.2, 1.2, 9.2, 0xb8804c, 0, 9.5, 0));
        // Colorful striped pyramid tower roof
        sl.push(makeColoredBox(10.2, 2.2, 10.2, 0xf23842, 0, 17.6, 0));
        sl.push(makeColoredBox(6.8, 2.0, 6.8, 0xf4c824, 0, 19.4, 0));
        sl.push(makeColoredBox(3.2, 1.8, 3.2, 0x2688e4, 0, 21.0, 0));
        // Blue stairs (-X) & bright yellow slide chute (+X)
        for (let st = 0; st < 5; st++) {
            sl.push(makeColoredBox(1.8, 0.7, 5.2, 0x3888d8, -4.6 - (4 - st) * 1.4, 1.6 + st * 1.8, 0));
        }
        sl.push(makeColoredBox(15.5, 1.2, 4.8, 0xf4c822, 10.5, 5.2, 0, 0, 0, -0.56));
        sl.push(makeColoredBox(3.2, 1.0, 4.8, 0xf4c822, 17.8, 0.9, 0));

        // 3. Colorful Spinning Roundabout
        const rb = [];
        rb.push(makeColoredCyl(7.2, 7.2, 1.2, 12, 0x287cd8, 0, 0.8, 0));
        rb.push(makeColoredBox(13.8, 0.4, 3.2, 0xf4c824, 0, 1.5, 0));
        rb.push(makeColoredBox(3.2, 0.4, 13.8, 0xf23842, 0, 1.55, 0));
        rb.push(makeColoredCyl(0.55, 0.55, 5.2, 8, 0x808c96, 0, 3.4, 0));
        rb.push(makeColoredCyl(3.8, 3.8, 0.5, 10, 0xe8323c, 0, 5.6, 0));

        // 4. Climbing Monkey Bars
        const mb = [];
        for (const [px, pz] of [[-8.5, -3.5], [8.5, -3.5], [-8.5, 3.5], [8.5, 3.5]]) {
            mb.push(makeColoredCyl(0.55, 0.65, 12.0, 6, 0x7c8690, px, 6.0, pz));
        }
        mb.push(makeColoredBox(17.5, 0.8, 0.8, 0x7c8690, 0, 11.8, -3.5));
        mb.push(makeColoredBox(17.5, 0.8, 0.8, 0x7c8690, 0, 11.8,  3.5));
        const rCols = [0xf23842, 0xf48c22, 0xf4c824, 0x45b858, 0x2688e4];
        for (let b = 0; b < 7; b++) {
            mb.push(makeColoredBox(0.7, 0.6, 7.2, rCols[b % rCols.length], -6.6 + b * 2.2, 11.8, 0));
        }

        // 5. Playground Seesaw + Duck Spring Rider
        const ss = [];
        ss.push(makeColoredBox(2.4, 3.2, 3.2, 0xf4c824, 0, 1.6, 0));
        ss.push(makeColoredBox(15.0, 0.9, 2.2, 0x2890e8, 0, 3.6, 0, 0, 0, 0.16));
        ss.push(makeColoredBox(0.6, 1.8, 2.2, 0xe8323c, -5.8, 3.5, 0));
        ss.push(makeColoredBox(0.6, 1.8, 2.2, 0xe8323c,  5.8, 5.4, 0));

        const dr = [];
        dr.push(makeColoredCyl(0.8, 1.0, 2.4, 8, 0x9aa4ae, 0, 1.2, 0));
        dr.push(makeColoredSphere(2.0, 0, 0xf4c424, 1.0, 0.85, 1.35, 0, 3.4, 0));
        dr.push(makeColoredSphere(1.2, 0, 0xf4c424, 1.0, 1.0, 1.0, 0, 5.2, 1.6));
        dr.push(makeColoredBox(1.2, 0.6, 1.4, 0xf07822, 0, 4.9, 2.8));

        // 6. Rainbow Playground Picket Fence (10m span along X)
        const cf = [];
        cf.push(makeColoredBox(10.0, 0.5, 0.4, 0xa8764c, 0, 1.8, 0));
        cf.push(makeColoredBox(10.0, 0.5, 0.4, 0xa8764c, 0, 4.0, 0));
        const fenceCols = [0xf23842, 0xf4c824, 0x2688e4, 0x45b858, 0xf48c22];
        for (let k = 0; k < 8; k++) {
            cf.push(makeColoredBox(0.9, 5.2, 0.5, fenceCols[k % fenceCols.length], -4.375 + k * 1.25, 2.6, 0));
        }

        const out = {
            swingSet: mergeParts(sw),
            slideTower: mergeParts(sl),
            roundabout: mergeParts(rb),
            monkeyBars: mergeParts(mb),
            seesaw: mergeParts(ss),
            duckRider: mergeParts(dr),
            colorFence: mergeParts(cf)
        };
        for (const g of Object.values(out)) {
            g.computeVertexNormals();
            g.computeBoundingSphere();
        }
        return out;
    }

    function createFootballAndIndustrialGeometries() {
        // 1. White Football Goalpost (22m wide along X, 8.4m tall, 6m deep -Z)
        const gp = [];
        gp.push(makeColoredCyl(0.45, 0.45, 8.4, 8, 0xf8f9fa, -11.0, 4.2, 0));
        gp.push(makeColoredCyl(0.45, 0.45, 8.4, 8, 0xf8f9fa,  11.0, 4.2, 0));
        gp.push(makeColoredCyl(0.45, 0.45, 22.8, 8, 0xf8f9fa, 0, 8.4, 0, 0, 0, Math.PI / 2));
        // Rear net support frame
        gp.push(makeColoredCyl(0.28, 0.28, 6.0, 6, 0xd4dbe2, -11.0, 0.3, -3.0, Math.PI / 2, 0, 0));
        gp.push(makeColoredCyl(0.28, 0.28, 6.0, 6, 0xd4dbe2,  11.0, 0.3, -3.0, Math.PI / 2, 0, 0));
        gp.push(makeColoredCyl(0.28, 0.28, 22.4, 6, 0xd4dbe2, 0, 0.3, -6.0, 0, 0, Math.PI / 2));
        gp.push(makeColoredBox(0.3, 10.2, 0.3, 0xd4dbe2, -11.0, 4.2, -3.0, 0.64, 0, 0));
        gp.push(makeColoredBox(0.3, 10.2, 0.3, 0xd4dbe2,  11.0, 4.2, -3.0, 0.64, 0, 0));

        // 2. Tall Stadium Floodlight Pylon (54m tall!)
        const fl = [];
        fl.push(makeColoredCyl(0.9, 1.8, 52.0, 8, 0x76808a, 0, 26.0, 0));
        fl.push(makeColoredBox(16.0, 1.4, 1.6, 0x5c6670, 0, 52.2, 0));
        fl.push(makeColoredBox(14.6, 6.2, 2.2, 0x384048, 0, 55.2, 0));

        // 3. Chain-Link Industrial Fence Section (20m wide along X, 9m tall)
        const cf = [];
        for (const px of [-9.8, 0, 9.8]) {
            cf.push(makeColoredCyl(0.45, 0.55, 9.4, 6, 0x78828c, px, 4.7, 0));
        }
        cf.push(makeColoredBox(20.0, 0.45, 0.45, 0x86909a, 0, 8.8, 0));
        cf.push(makeColoredBox(20.0, 0.45, 0.45, 0x86909a, 0, 4.5, 0));
        cf.push(makeColoredBox(20.0, 0.45, 0.45, 0x86909a, 0, 0.4, 0));
        for (let d = -8.5; d <= 8.5; d += 2.8) {
            cf.push(makeColoredBox(0.3, 8.6, 0.25, 0x9aa4ae, d, 4.6, 0));
        }

        // 4. Industrial Silver Water Tower (74m tall!)
        const wt = [];
        for (const [lx, lz, rz, rx] of [[-9, -9, -0.14, 0.14], [9, -9, 0.14, 0.14], [-9, 9, -0.14, -0.14], [9, 9, 0.14, -0.14]]) {
            wt.push(makeColoredCyl(1.1, 1.4, 52.0, 6, 0x7a848e, lx * 0.78, 26.0, lz * 0.78, rx, 0, rz));
        }
        wt.push(makeColoredCyl(14.5, 13.8, 20.0, 12, 0xc2cad2, 0, 58.0, 0));
        wt.push(makeColoredCyl(15.2, 15.2, 1.4, 12, 0x9aa4ae, 0, 49.0, 0));
        wt.push(makeColoredCyl(0.8, 15.4, 9.0, 12, 0xa8b2bc, 0, 72.5, 0));

        // 5. Football Pitch Lines Overlay Canvas Texture
        const pCvs = document.createElement('canvas');
        pCvs.width = 1024;
        pCvs.height = 512;
        const ctx = pCvs.getContext('2d');
        ctx.clearRect(0, 0, 1024, 512);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.lineWidth = 7;
        // Outer pitch boundary (padding 36px X, 28px Y)
        ctx.strokeRect(36, 28, 952, 456);
        // Halfway line + center circle
        ctx.beginPath(); ctx.moveTo(512, 28); ctx.lineTo(512, 484); ctx.stroke();
        ctx.beginPath(); ctx.arc(512, 256, 72, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(512, 256, 7, 0, Math.PI * 2); ctx.fill();
        // Left & Right 18-yard + 6-yard penalty areas
        ctx.strokeRect(36, 124, 148, 264);
        ctx.strokeRect(840, 124, 148, 264);
        ctx.strokeRect(36, 186, 56, 140);
        ctx.strokeRect(932, 186, 56, 140);
        ctx.beginPath(); ctx.arc(146, 256, 54, -0.78, 0.78); ctx.stroke();
        ctx.beginPath(); ctx.arc(878, 256, 54, Math.PI - 0.78, Math.PI + 0.78); ctx.stroke();
        const pitchTex = new THREE.CanvasTexture(pCvs);
        pitchTex.colorSpace = THREE.SRGBColorSpace;
        const pitchLinesMat = new THREE.MeshBasicMaterial({
            map: pitchTex,
            transparent: true,
            alphaTest: 0.15,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2
        });

        const makeSignMat = (label, bg, fg, w = 512, h = 128) => {
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            const g = c.getContext('2d');
            g.fillStyle = bg;
            g.fillRect(0, 0, w, h);
            g.strokeStyle = '#ffffff';
            g.lineWidth = 8;
            g.strokeRect(4, 4, w - 8, h - 8);
            g.fillStyle = fg;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.font = 'bold 64px sans-serif';
            g.fillText(label, w / 2, h / 2);
            const t = new THREE.CanvasTexture(c);
            t.colorSpace = THREE.SRGBColorSpace;
            return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.08 });
        };

        const out = {
            goalPost: mergeParts(gp),
            floodlight: mergeParts(fl),
            floodlightLamp: mergeParts([makeColoredBox(13.2, 4.8, 2.6, 0xfffce6, 0, 55.2, 0.4)]),
            chainFence: mergeParts(cf),
            waterTower: mergeParts(wt),
            pitchOverlayGeo: new THREE.PlaneGeometry(188, 114),
            pitchLinesMat,
            signDepotMat: makeSignMat('DEPOT', '#e5a824', '#1b2028'),
            signMfgMat: makeSignMat('QUACK MFG', '#285680', '#ffffff'),
            signUnitMat: makeSignMat('UNIT 1  /  UNIT 2', '#f0f2f5', '#1d242e'),
            signPitchGeo: new THREE.PlaneGeometry(34, 9.5)
        };
        out.goalPost.computeVertexNormals(); out.goalPost.computeBoundingSphere();
        out.floodlight.computeVertexNormals(); out.floodlight.computeBoundingSphere();
        out.floodlightLamp.computeVertexNormals(); out.floodlightLamp.computeBoundingSphere();
        out.chainFence.computeVertexNormals(); out.chainFence.computeBoundingSphere();
        out.waterTower.computeVertexNormals(); out.waterTower.computeBoundingSphere();
        out.pitchOverlayGeo.rotateX(-Math.PI / 2);
        return out;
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
            if (ny > 0.65) uv.setXY(i, px / 44, pz / 44);
            else if (nx > 0.65) uv.setXY(i, pz / 44, py / 44);
            else uv.setXY(i, px / 44, py / 44);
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
            wUv.setXY(i, wPos.getX(i) / 38, wPos.getY(i) / 38);
        }
        wUv.needsUpdate = true;

        // Arch-ring voussoirs + keystone on both faces, merged into the body (no extra draw calls).
        // ExtrudeGeometry is already non-indexed (toNonIndexed() would warn); only convert when an index exists.
        const flat = bodyGeo.index ? bodyGeo.toNonIndexed() : bodyGeo.clone();
        bodyGeo.dispose();
        for (const k of Object.keys(flat.attributes)) {
            if (k !== 'position' && k !== 'normal' && k !== 'uv') flat.deleteAttribute(k);
        }
        flat.clearGroups();
        const stones = [flat];
        const N = 21;
        for (const zFace of [11.8, -11.8]) {
            for (let i = 0; i <= N; i++) {
                const th = (i / N) * Math.PI;
                const px = Math.cos(th) * archHalfW, py = Math.sin(th) * archCrownY;
                const tx = -Math.sin(th) * archHalfW, ty = Math.cos(th) * archCrownY;
                const tl = Math.hypot(tx, ty) || 1;
                const nx = (Math.cos(th) * archCrownY) / Math.hypot(Math.cos(th) * archCrownY, Math.sin(th) * archHalfW);
                const ny = (Math.sin(th) * archHalfW) / Math.hypot(Math.cos(th) * archCrownY, Math.sin(th) * archHalfW);
                const key = i === Math.round(N / 2);
                const blockW = key ? 5.2 : (Math.PI * (archHalfW + archCrownY) / 2 / N) * 0.82;
                const thick = key ? 5.6 : 3.4;
                const box = new THREE.BoxGeometry(blockW, thick, key ? 1.5 : 0.9).toNonIndexed();
                box.rotateZ(Math.atan2(ty / tl, tx / tl));
                box.translate(px + nx * thick * 0.5, py + ny * thick * 0.5, zFace);
                stones.push(box);
            }
        }
        const detailedBody = THREE.mergeGeometries(stones, false);
        stones.forEach(g => g.dispose());
        detailedBody.computeBoundingSphere();

        return { bodyGeo: detailedBody, parapetGeo };
    }

    // ======================================================================================
    // Shared shading patch: world-space colour variation + wind sway / boat bob (vertex shader)
    //   variation : 0 = off, else amplitude of the luminance/hue patchwork (0.2 ≈ ±10 %)
    //   sway      : 0 none | 1 tree crown | 2 reeds (tips) | 3 boat bob/roll | 4 willow fronds
    // `wind` = { uWindTime:{value}, uWind:{value} } shared by every patched material (written once per frame).
    // Costs: 2 value-noise octaves per fragment (variation) and a handful of sin() per vertex (sway).
    // ======================================================================================
    function applyVillageShading(mat, wind, variation, sway) {
        const varAmt = variation || 0;
        const swayMode = sway || 0;
        if (varAmt <= 0 && swayMode === 0) return mat;
        // Strength is a per-material uniform, so materials with different strengths still share one GPU program
        const key = `villageShade_${varAmt > 0 ? 1 : 0}_${swayMode}`;
        mat.customProgramCacheKey = () => key;
        mat.onBeforeCompile = (shader) => {
            shader.uniforms.uWindTime = wind.uWindTime;
            shader.uniforms.uWind = wind.uWind;
            shader.uniforms.uVarAmt = { value: varAmt };

            let swayCode = '';
            if (swayMode === 3) {
                swayCode = `
                    float vvBob = sin(uWindTime * 1.15 + vvPh) * 0.22 + sin(uWindTime * 1.9 + vvPh * 2.0) * 0.08 * uWind;
                    float vvRoll = sin(uWindTime * 0.8 + vvPh * 1.3) * (0.018 + 0.03 * uWind);
                    transformed.y += vvBob + transformed.x * vvRoll;`;
            } else if (swayMode > 0) {
                const weight = swayMode === 1 ? 'clamp(0.1 + position.y * 0.7, 0.0, 1.0)'
                    : swayMode === 2 ? 'clamp(position.y, 0.0, 1.0) * clamp(position.y, 0.0, 1.0)'
                        : 'clamp(length(position.xz) * 1.8, 0.0, 1.0) * (0.55 + 0.45 * clamp((0.8 - position.y) / 0.7, 0.0, 1.0))'; // willow: trunk stays put, hanging fronds swing most
                const gain = swayMode === 1 ? '1.0' : swayMode === 2 ? '2.0' : '1.6';
                swayCode = `
                    #ifdef USE_INSTANCING
                    float vvSc = max(0.001, length(instanceMatrix[1].xyz));
                    #else
                    float vvSc = 1.0;
                    #endif
                    float vvW = ${weight};
                    float vvGust = sin(uWindTime * (0.8 + uWind * 0.9) + vvPh + vvO.x * 0.008 + vvO.z * 0.006) * 0.65
                                 + sin(uWindTime * (2.3 + uWind * 2.2) + vvPh * 1.7) * 0.35 * uWind;
                    float vvAmp = (0.010 + 0.040 * uWind) * vvW * ${gain};
                    // cap the world-space excursion so huge instances (tall trees) never wobble absurdly
                    vvAmp = min(vvAmp * vvSc, 1.2 + 2.6 * uWind) / vvSc;
                    transformed.x += vvGust * vvAmp;
                    transformed.z += vvGust * vvAmp * 0.55 + cos(uWindTime * 1.1 + vvPh) * vvAmp * 0.25;`;
            }

            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', `#include <common>
                    uniform float uWindTime;
                    uniform float uWind;
                    varying vec3 vVarWorld;
                    varying float vVarHash;`)
                .replace('#include <begin_vertex>', `#include <begin_vertex>
                    #ifdef USE_INSTANCING
                    vec4 vvO = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                    #else
                    vec4 vvO = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                    #endif
                    vVarHash = fract(sin(dot(vvO.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
                    float vvPh = vVarHash * 6.2831853;
                    ${swayCode}
                    #ifdef USE_INSTANCING
                    vVarWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
                    #else
                    vVarWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
                    #endif`);

            if (varAmt > 0) {
                shader.fragmentShader = shader.fragmentShader
                    .replace('#include <common>', `#include <common>
                        uniform float uVarAmt;
                        varying vec3 vVarWorld;
                        varying float vVarHash;
                        float vvHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
                        float vvNoise(vec2 p) {
                            vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
                            return mix(mix(vvHash(i), vvHash(i + vec2(1.0, 0.0)), f.x),
                                       mix(vvHash(i + vec2(0.0, 1.0)), vvHash(i + vec2(1.0, 1.0)), f.x), f.y);
                        }`)
                    .replace('#include <color_fragment>', `#include <color_fragment>
                        {
                            vec2 vvP = vVarWorld.xz + vVarWorld.y * 0.35;
                            float vvN = vvNoise(vvP * 0.011) * 0.65 + vvNoise(vvP * 0.047 + 7.3) * 0.35 - 0.5;
                            float vvK = (vvN + (vVarHash - 0.5) * 0.35) * uVarAmt;
                            diffuseColor.rgb *= vec3(1.0 + vvK * 1.10, 1.0 + vvK * 0.85, 1.0 - vvK * 0.65);
                        }`);
            }
        };
        return mat;
    }

    // ======================================================================================
    // New village landmark geometries (all merged; local units = metres, same scale as the scene)
    // ======================================================================================

    // Victorian cast-iron street lamp: fluted base, fluted shaft, ladder bar, hexagonal lantern cage.
    // The glass is a separate geometry (streetLightLens) rendered with the emissive `lampGlow` material.
    function createVictorianLampGeometries() {
        const IRON = 0x25332d, IRON_HI = 0x34493f, GILT = 0xb8923a;
        const parts = [];
        parts.push(makeColoredCyl(2.3, 2.7, 1.6, 8, IRON, 0, 0.8, 0));
        parts.push(makeColoredCyl(1.45, 2.05, 5.0, 8, IRON_HI, 0, 4.1, 0));
        parts.push(makeColoredCyl(1.75, 1.75, 0.55, 8, IRON, 0, 6.85, 0));
        parts.push(makeColoredCyl(0.62, 0.95, 9.5, 10, IRON, 0, 11.95, 0));
        parts.push(makeColoredCyl(1.25, 1.25, 0.5, 10, IRON, 0, 16.9, 0));
        parts.push(makeColoredBox(3.6, 0.32, 0.32, IRON, 0, 15.6, 0));
        parts.push(makeColoredSphere(0.34, 1, GILT, 1, 1, 1, -1.8, 15.6, 0));
        parts.push(makeColoredSphere(0.34, 1, GILT, 1, 1, 1, 1.8, 15.6, 0));
        parts.push(makeColoredCyl(1.05, 1.55, 0.9, 6, IRON_HI, 0, 17.65, 0));
        for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            parts.push(makeColoredBox(0.22, 3.4, 0.22, IRON, Math.cos(a) * 1.42, 19.75, Math.sin(a) * 1.42));
        }
        parts.push(makeColoredCyl(1.75, 1.75, 0.3, 6, IRON, 0, 21.55, 0));
        parts.push(makeColoredCyl(0.22, 1.85, 1.5, 6, IRON_HI, 0, 22.35, 0));
        parts.push(makeColoredSphere(0.5, 1, GILT, 1, 1, 1, 0, 23.3, 0));
        const streetLight = mergeParts(parts);
        const streetLightLens = mergeParts([makeColoredCyl(1.3, 1.3, 3.4, 6, 0xfff4b8, 0, 19.75, 0)]);
        return { streetLight, streetLightLens };
    }

    // Dry-stone wall, 1 unit long on X, 1 unit tall, 1 unit thick (instances scale it to metres).
    function createDryStoneWallGeometry() {
        const rng = createSeededRandom(4242);
        const parts = [];
        const courses = [[0.0, 0.34], [0.34, 0.66]];
        for (const [y0, y1] of courses) {
            let x = -0.5;
            while (x < 0.49) {
                const w = Math.min(0.5 - x, 0.085 + rng() * 0.07);
                const h = (y1 - y0) * (0.9 + rng() * 0.12);
                const t = 0.78 + rng() * 0.22;
                const b = new THREE.BoxGeometry(w * 0.96, h, t);
                b.rotateY((rng() - 0.5) * 0.12);
                b.translate(x + w / 2, y0 + h / 2, (rng() - 0.5) * 0.08);
                const shade = 0.82 + rng() * 0.3;
                parts.push(normalizeForMerge(b, () => [shade, shade * 0.99, shade * 0.95]));
                x += w;
            }
        }
        // Upright coping stones along the top
        for (let i = 0; i < 9; i++) {
            const w = 0.07 + rng() * 0.03;
            const h = 0.26 + rng() * 0.12;
            const b = new THREE.BoxGeometry(w, h, 0.62 + rng() * 0.16);
            b.rotateZ((rng() - 0.5) * 0.12);
            b.translate(-0.46 + i * 0.115, 0.66 + h / 2 - 0.02, (rng() - 0.5) * 0.06);
            const shade = 0.9 + rng() * 0.2;
            parts.push(normalizeForMerge(b, () => [shade, shade, shade * 0.96]));
        }
        return mergeParts(parts);
    }

    // Clinker rowing boat. Length on Z (bow +Z), beam on X, water line at y = 0.
    function createRowingBoatGeometry() {
        const L = 16, B = 5.0, steps = 12;
        const ring = [];
        const idx = [];
        const pos = [];
        // 5 points per section: gunwale L, chine L, keel, chine R, gunwale R
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const z = (t - 0.5) * L;
            const e = Math.abs(t * 2 - 1);
            const half = (B / 2) * Math.pow(Math.max(0, 1 - Math.pow(e, 2.4)), 0.65);
            const lift = Math.pow(e, 3.0) * 1.3; // bow/stern rise
            const keel = -0.85 + lift * 0.4;
            const gun = 1.35 + lift;
            pos.push(-half, gun, z, -half * 0.78, 0.15, z, 0, keel, z, half * 0.78, 0.15, z, half, gun, z);
        }
        for (let i = 0; i < steps; i++) {
            for (let k = 0; k < 4; k++) {
                const a = i * 5 + k, b = (i + 1) * 5 + k;
                idx.push(a, b, a + 1, a + 1, b, b + 1);
            }
        }
        const hullRaw = new THREE.BufferGeometry();
        hullRaw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        hullRaw.setIndex(idx);
        hullRaw.computeVertexNormals();
        const hull = normalizeForMerge(hullRaw, (_x, y) => {
            if (y > 0.75) return [0.86, 0.80, 0.66];   // cream upper strake
            if (y > 0.05) return [0.14, 0.34, 0.45];   // painted blue
            return [0.08, 0.17, 0.22];                   // tarred keel
        });
        const parts = [hull];
        const wood = 0x9a7048, darkWood = 0x6d4a2c;
        parts.push(makeColoredBox(B * 0.62, 0.18, L * 0.62, darkWood, 0, -0.45, 0));
        for (const tz of [-3.6, 0.2, 3.8]) parts.push(makeColoredBox(B * 0.9, 0.34, 1.2, wood, 0, 0.55, tz));
        parts.push(makeColoredBox(B * 0.7, 0.3, 1.5, wood, 0, 0.7, -6.3));
        // Oars shipped fore-and-aft along the thwarts, blades at the stern
        for (const s of [-1, 1]) {
            parts.push(makeColoredCyl(0.09, 0.09, 9.0, 6, 0xb0884e, s * 1.0, 0.95, 0.4, Math.PI / 2, 0, 0));
            parts.push(makeColoredBox(0.5, 0.08, 1.6, 0xc9a56a, s * 1.0, 0.95, -4.4));
        }
        return mergeParts(parts);
    }

    // Moored canoe: the clinker rowing boat stretched into a long, slender hull (32 m x 5.6 m, ~2x the old length) so it reads
    // against 7 m ducks. It stays decorative (instanced scenery, not in activeHazards) and is moored clear of the duck lanes.
    const CANOE_LENGTH = 32, CANOE_BEAM = 5.6;
    function createCanoeGeometry() {
        const g = createRowingBoatGeometry();
        g.scale(CANOE_BEAM / 5.0, 1.6, CANOE_LENGTH / 16);
        g.computeBoundingSphere();
        return g;
    }

    // Fan of reed blades with cattail heads. 1 unit tall (blade tips) — instance scale sets metres.
    function createReedClumpGeometry() {
        const rng = createSeededRandom(777);
        const parts = [];
        const blades = 11;
        for (let b = 0; b < blades; b++) {
            const ang = (b / blades) * Math.PI * 2 + rng() * 0.5;
            const h = 0.78 + rng() * 0.3;
            const lean = 0.05 + rng() * 0.22;
            const g = new THREE.ConeGeometry(0.035, h, 3, 3);
            g.translate(0, h / 2, 0);
            g.rotateZ(lean);
            g.rotateY(ang);
            g.translate(Math.sin(ang) * 0.05, 0, Math.cos(ang) * 0.05);
            const top = h;
            parts.push(normalizeForMerge(g, (_x, y) => {
                const t = THREE.MathUtils.clamp(y / top, 0, 1);
                return [0.22 + t * 0.34, 0.42 + t * 0.30, 0.16 + t * 0.12];
            }));
            if (b % 3 === 0) {
                const head = new THREE.CylinderGeometry(0.045, 0.045, 0.2, 5);
                head.translate(0, h * 0.82, 0);
                head.rotateZ(lean * 0.9);
                head.rotateY(ang);
                head.translate(Math.sin(ang) * 0.05, 0, Math.cos(ang) * 0.05);
                parts.push(normalizeForMerge(head, () => [0.30, 0.17, 0.08]));
            }
        }
        return mergeParts(parts);
    }

    // Weeping willow (Salix x sepulcralis). Unit height ~0.95; instance scale sets metres.
    //  - leaning, tapered, fluted trunk that forks into 3 arching limbs (bark: ridged, dark furrows / lighter ridges)
    //  - broad overarching crown of overlapping, flattened leaf lobes (organic multi-lobe dome, not one blob)
    //  - ~64 hanging curtain fronds: tapered ribbons that leave the crown rim, arc outwards then fall almost to the
    //    ground, each with its own length / sway-phase-friendly offset. Tips are pointed and lighter.
    // Vertex colours only (shared 'willow' material); sway mode 4 weights by distance from the trunk axis and drop.
    function createWeepingWillowGeometry() {
        const rng = createSeededRandom(31337);
        const parts = [];
        const LEAN = 0.05;   // trunk top leans towards +x

        // ---- bark helpers -------------------------------------------------------------
        const barkColour = (a, y) => {
            // a: angle round the trunk; ridges (cos) lighter, furrows darker; slightly paler towards the top
            const ridge = 0.5 + 0.5 * Math.cos(a * 7.0 + y * 6.0);
            const k = 0.55 + 0.45 * ridge;
            const lift = 0.9 + 0.2 * THREE.MathUtils.clamp(y / 0.5, 0, 1);
            return [0.30 * k * lift, 0.20 * k * lift, 0.11 * k * lift];
        };

        // Lathe-style fluted trunk: radius tapers 0.060 -> 0.030, root flare at the base, fluted by angle noise.
        const trunkSegs = 7, trunkSides = 9;
        const tPos = [], tIdx = [];
        const trunkTop = 0.56;
        for (let s = 0; s <= trunkSegs; s++) {
            const t = s / trunkSegs;
            const y = t * trunkTop;
            const flare = 1.0 + 0.6 * Math.pow(1 - t, 4);
            const r0 = (0.072 - 0.034 * t) * flare;
            const cx = LEAN * t * t;
            for (let k = 0; k < trunkSides; k++) {
                const a = (k / trunkSides) * Math.PI * 2;
                const fl = 1.0 + 0.16 * Math.cos(a * 3 + t * 5.0) + 0.08 * Math.cos(a * 5 + 1.7);
                tPos.push(cx + Math.cos(a) * r0 * fl, y, Math.sin(a) * r0 * fl);
            }
        }
        for (let s = 0; s < trunkSegs; s++) {
            for (let k = 0; k < trunkSides; k++) {
                const a = s * trunkSides + k, b = s * trunkSides + (k + 1) % trunkSides;
                const c = a + trunkSides, d = b + trunkSides;
                tIdx.push(a, c, b, b, c, d);
            }
        }
        const trunk = new THREE.BufferGeometry();
        trunk.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
        trunk.setIndex(tIdx);
        trunk.computeVertexNormals();
        parts.push(normalizeForMerge(trunk, (x, y, z) => barkColour(Math.atan2(z, x - LEAN * Math.pow(y / trunkTop, 2)), y)));

        // Three limbs arching out from the fork into the crown (tapered, bent cylinders)
        const limbAngles = [0.4, 2.55, 4.5];
        for (let i = 0; i < limbAngles.length; i++) {
            const a = limbAngles[i] + (rng() - 0.5) * 0.4;
            const limb = new THREE.CylinderGeometry(0.014, 0.030, 0.32, 6, 3);
            limb.translate(0, 0.16, 0);
            // bend outwards: rotate about z so the limb leans, then spin round the trunk
            limb.rotateZ(-0.62);
            limb.rotateY(a);
            limb.translate(LEAN, trunkTop - 0.04, 0);
            parts.push(normalizeForMerge(limb, (x, y, z) => barkColour(Math.atan2(z, x), y * 0.8)));
        }

        // ---- crown: broad domed mass of overlapping leaf lobes (centre, inner ring, drooping outer ring) -----
        const lobeCols = [[0.17, 0.38, 0.12], [0.21, 0.43, 0.14], [0.15, 0.34, 0.12], [0.24, 0.46, 0.15]];
        const lobes = [[0.0, 0.0, 0.86, 0.30], [0.9, 0.12, 0.93, 0.20], [3.9, 0.14, 0.92, 0.20]];
        for (let i = 0; i < 8; i++) lobes.push([i * Math.PI / 4 + 0.2 + (rng() - 0.5) * 0.3, 0.27 + rng() * 0.04, 0.76 + rng() * 0.05, 0.22 + rng() * 0.03]);
        for (let i = 0; i < 9; i++) lobes.push([i * Math.PI * 2 / 9 + 0.5 + (rng() - 0.5) * 0.3, 0.43 + rng() * 0.05, 0.63 + rng() * 0.05, 0.15 + rng() * 0.03]);
        for (let i = 0; i < lobes.length; i++) {
            const [ang, rad, ly, size] = lobes[i];
            const g = new THREE.IcosahedronGeometry(size, 1);
            // organic irregularity: jitter vertices radially (shared verts by position hash so no cracks)
            const pa = g.attributes.position;
            const seen = new Map();
            for (let v = 0; v < pa.count; v++) {
                const key = pa.getX(v).toFixed(4) + '|' + pa.getY(v).toFixed(4) + '|' + pa.getZ(v).toFixed(4);
                let j = seen.get(key);
                if (j === undefined) { j = 0.84 + rng() * 0.30; seen.set(key, j); }
                pa.setXYZ(v, pa.getX(v) * j, pa.getY(v) * j, pa.getZ(v) * j);
            }
            g.scale(1.0, 0.78, 1.0);
            g.translate(Math.cos(ang) * rad + LEAN, ly, Math.sin(ang) * rad);
            const base = lobeCols[i % lobeCols.length];
            const ly0 = ly;
            parts.push(normalizeForMerge(g, (_x, y) => {
                const t = THREE.MathUtils.clamp((y - (ly0 - size * 0.7)) / (size * 1.4), 0, 1);
                const sh = 0.62 + 0.55 * t;     // shaded under each lobe, sunlit on top
                return [base[0] * sh, base[1] * sh, base[2] * sh];
            }));
        }

        // ---- hanging fronds: thin tapered ribbons from under the crown rim, falling in staggered curtains ----
        // They start OUTSIDE the trunk (r >= ~0.3) so a clear "room" with the trunk visible is left beneath the tree.
        const fronds = 88, segs = 7;
        for (let f = 0; f < fronds; f++) {
            const a = (f / fronds) * Math.PI * 2 + (rng() - 0.5) * 0.10;
            const layer = f % 3;                                      // 0 outer, 1 middle, 2 inner curtain
            const startR = 0.46 - layer * 0.07 + (rng() - 0.5) * 0.04;
            const startY = 0.68 - layer * 0.04 + rng() * 0.04;
            const bottom = 0.07 + rng() * 0.20 + layer * 0.05;       // ragged hem, 0.07..0.32
            const len = startY - bottom;
            const reach = 0.04 + rng() * 0.06;                        // slight outward flare as it falls
            const wob = (rng() - 0.5) * 0.045;
            const w0 = 0.020 + rng() * 0.010;                         // half-width at the top (thin)
            const ca = Math.cos(a), sa = Math.sin(a);
            const tx = -sa, tz = ca;
            const pp = [], idx = [];
            for (let s = 0; s <= segs; s++) {
                const t = s / segs;
                const r = startR + reach * Math.sin(t * Math.PI * 0.6);
                const y = startY - len * (1.0 - Math.pow(1.0 - t, 1.5));
                const hw = Math.max(0.003, w0 * (1.0 - 0.85 * Math.pow(t, 1.3)));
                const sway = Math.sin(t * 5.0 + f * 1.3) * wob * t;
                const cx = ca * r + tx * sway + LEAN, cz = sa * r + tz * sway;
                pp.push(cx - tx * hw, y, cz - tz * hw, cx + tx * hw, y, cz + tz * hw);
            }
            for (let s = 0; s < segs; s++) {
                const i0 = s * 2;
                idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
            g.setIndex(idx);
            g.computeVertexNormals();
            // deep green at the crown, fresh spring green towards the tips; inner curtains are darker
            const yTop = startY, yDrop = len, shade = 1.0 - layer * 0.14;
            parts.push(normalizeForMerge(g, (_x, y) => {
                const m = Math.pow(THREE.MathUtils.clamp((yTop - y) / yDrop, 0, 1), 1.2);
                return [(0.17 + m * 0.20) * shade, (0.38 + m * 0.20) * shade, (0.12 + m * 0.07) * shade];
            }));
        }
        return mergeParts(parts);
    }

    // Emissive mask for the sash window texture: white = glass (glows at night), black = frame/glazing bars.
    function createWindowGlowMaskTexture(anisotropy) {
        return makeCanvasTexture(256, 256, (ctx, w, h) => {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, w, h);
            const pad = 20;
            const g = ctx.createLinearGradient(pad, pad, w - pad, h - pad);
            g.addColorStop(0, '#ffe2a8');
            g.addColorStop(1, '#ffb866');
            ctx.fillStyle = g;
            ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);
            ctx.fillStyle = '#000000';
            ctx.fillRect(w / 2 - 6, pad, 12, h - pad * 2);
            ctx.fillRect(pad, Math.round(h * 0.36) - 5, w - pad * 2, 10);
            ctx.fillRect(pad, Math.round(h * 0.68) - 5, w - pad * 2, 10);
        }, 1, 1, anisotropy);
    }

    // Instanced-batch chunk length along the river (m). Longer chunks = fewer draw calls (main + shadow pass) but coarser culling.
    // 825 m measured ~6% fewer calls than 550 m; >= 900 m trips tools/test-tracks.mjs' rebuild-memory invariant
    // (rarely-seen geometries such as the phone box are uploaded from a different camera view), so keep it at 825.
    const CHUNK_LENGTH = 825;

    // Fixed landmark layout along the course (z, metres). The course is 2100 m (half the original 4200 m), so the
    // bridges sit at half their old z and the five rigid landmark zones (their footprints do not shrink) are re-packed so
    // each one still clears every bridge. `half` is the zone half-length used to keep ordinary houses out of it.
    const COURSE_LAYOUT = {
        bridges: [575, 1275, 2210],           // 3rd is the finish bridge beyond the line
        plaza:      { z: 340,  side: -1, half: 150 },  // Silver Dormouse statue plaza
        playground1:{ z: 380,  side:  1, half: 150 },
        playground2:{ z: 900,  side: -1, half: 150 },
        pitch:      { z: 1700, side: -1, half: 220 },  // football pitch (180 m long)
        industrial: { z: 1740, side:  1, half: 310 }   // Quack Industrial Park (470 m yard)
    };
    const COURSE_DEFAULT_LENGTH = (typeof COURSE_LENGTH_M !== 'undefined') ? COURSE_LENGTH_M : 2100;

    class VillageThemeImpl {
        constructor() {
            this.id = 'village';
            this.label = 'British Village';
            this._token = 0;
            this._resetState();
        }

        _resetState() {
            this.group = null;
            this.textureCache = null;
            this.coreMaterials = null;
            this.acquiredTextureUrls = [];
            this.glowEntries = [];
            this._glowVersion = -1;

            this.surfaceGroup = null;
            this.bridgesGroup = null;
            this.sidingsGroup = null;
            this.sceneryGroup = null;
            this.benchGroup = null;
            this.trafficGroup = null;

            this.textures = {};
            this.materials = {};
            this.wind = { uWindTime: { value: 0 }, uWind: { value: 0.35 } };
            this.bridgeGeos = null;
            this.sidingSharedGeos = null;
            this.vehicleAssets = null;
            this.streetAssets = null;
            this.dormouseAssets = null;
            this.playgroundAssets = null;
            this.zoneAssets = null;
            this.bulbAssets = null;
            this.bridgeZPositions = COURSE_LAYOUT.bridges.slice();
            this.trafficItems = [];
            this.trafficLights = [];
            this.benchParts = null;
            this.benchTransforms = [];
            this.pubSites = [];
            this.sidingBannerMats = [];
            this.sidingBackingMat = null;
            this.sidingPostMat = null;
            this.sceneryBuckets = null;
            this.chunkGeos = [];
            this.surfaceGeos = [];
            this.vehicleInstMeshes = null;
            this.trafficLightBulbMeshes = null;
            this.activeProfile = null;
            this.activeRaceDistance = COURSE_DEFAULT_LENGTH;
            this._tlColors = null;
            this._trafficDummy = null;
        }

        // ---------------- Theme interface ----------------
        init(root, textureCache, coreMaterials) {
            this._token++;
            this.textureCache = textureCache;
            this.coreMaterials = coreMaterials;
            this.group = new THREE.Group();
            this.group.name = 'theme-village';
            this.surfaceGroup = new THREE.Group();
            this.bridgesGroup = new THREE.Group();
            this.sidingsGroup = new THREE.Group();
            this.sceneryGroup = new THREE.Group();
            this.benchGroup = new THREE.Group();
            this.trafficGroup = new THREE.Group();
            this.group.add(this.surfaceGroup, this.bridgesGroup, this.sidingsGroup,
                this.sceneryGroup, this.benchGroup, this.trafficGroup);
            root.add(this.group);
            this.loadTextures();
            return this.loadBench();
        }

        build(ctx) {
            this.buildTerrain(ctx.profile, ctx.raceDistance, ctx.track, ctx.channel);
            this.buildVillageAndProps(ctx.track, ctx.profile, ctx.raceDistance);
        }

        update(dt, elapsed, weatherState) {
            if (!this.group) return;
            this.wind.uWindTime.value = elapsed || 0;
            if (weatherState && weatherState.wind !== undefined) this.wind.uWind.value = weatherState.wind;
            if (weatherState && weatherState.version !== this._glowVersion) {
                this._glowVersion = weatherState.version;
                const m = weatherState.emissiveMultiplier;
                for (let i = 0; i < this.glowEntries.length; i++) {
                    const g = this.glowEntries[i];
                    g.mat.emissiveIntensity = g.base + g.glow * m;
                }
            }
            this.updateTraffic(dt || 0.016, elapsed);
        }

        getBridgePositions() {
            return this.bridgeZPositions;
        }

        /** Register a material for night glow: emissiveIntensity = base + glow * emissiveMultiplier. */
        registerGlow(mat, base, glow) {
            this.glowEntries.push({ mat, base, glow });
            this._glowVersion = -1;
        }

        /**
         * Frees everything this theme owns (per-build geometry + instanced meshes, template geometry,
         * every material and texture slot, bench model, released TextureCache refs) and detaches it
         * from the scene. Shared core resources (water, riverbed, sky, hazards...) are never touched.
         */
        dispose() {
            this._token++; // invalidates any in-flight bench.glb load
            if (!this.group) { this._resetState(); return; }

            // 1. Per-build resources
            this.disposeSurfaceGroup();
            this.disposeSceneryGroup();
            this.benchGroup.children.forEach(m => { if (typeof m.dispose === 'function') m.dispose(); });
            this.trafficGroup.children.forEach(m => { if (typeof m.dispose === 'function') m.dispose(); });
            this.benchGroup.clear();
            this.trafficGroup.clear();
            this.bridgesGroup.clear();
            this.sidingsGroup.clear();

            // 2. Template-level resources (collected in Sets so shared objects are freed once)
            const geos = new Set();
            const mats = new Set();
            const addMat = (m) => {
                if (!m) return;
                if (Array.isArray(m)) m.forEach(addMat);
                else if (m.isMaterial) mats.add(m);
            };
            const addBag = (bag) => {
                if (!bag) return;
                for (const v of Object.values(bag)) {
                    if (v && v.isBufferGeometry) geos.add(v);
                    else addMat(v);
                }
            };
            if (this.sceneryBuckets) { addBag(this.sceneryBuckets.geos); addBag(this.sceneryBuckets.mats); }
            addBag(this.bridgeGeos);
            addBag(this.sidingSharedGeos);
            addBag(this.vehicleAssets);
            addBag(this.streetAssets);
            addBag(this.dormouseAssets);
            addBag(this.playgroundAssets);
            addBag(this.zoneAssets);
            addBag(this.bulbAssets);
            addBag(this.materials);
            addMat(this.sidingBannerMats);
            addMat(this.sidingBackingMat);
            addMat(this.sidingPostMat);
            if (this.benchParts) {
                this.benchParts.forEach(p => { if (p.geo) geos.add(p.geo); addMat(p.mat); });
            }
            geos.forEach(g => g.dispose());
            mats.forEach(m => ResourceTracker.disposeMaterial(m)); // disposes non-cached texture slots too
            for (const t of Object.values(this.textures)) {
                if (t && t.isTexture && !(t.userData && t.userData.__cached)) t.dispose();
            }
            this.acquiredTextureUrls.forEach(url => this.textureCache.release(url));

            // 3. Detach + drop references
            this.group.removeFromParent();
            this._resetState();
        }

        // ---------------- Textures / materials ----------------
        loadTextures() {
            // Textures come from the shared ref-counted TextureCache (released again in dispose()).
            const cache = this.textureCache;
            const maxAniso = cache.maxAnisotropy;
            const loadTex = (url, rx = 1, ry = 1, isSRGB = true, clampX = false) => {
                this.acquiredTextureUrls.push(url);
                return cache.acquire(url, { srgb: isSRGB, clampX, repeat: [rx, ry] });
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
            this.textures.asphaltRoad = loadTex('images/textures/asphalt-road.jpg', 1, 1, true, true);

            // Tangent-space normal maps (linear NoColorSpace)
            this.textures.brickNormal = loadTex('images/textures/british-brick-normal.jpg', 1, 1, false);
            this.textures.plasterNormal = loadTex('images/textures/plaster-render-normal.jpg', 1, 1, false);
            this.textures.roofTerracottaNormal = loadTex('images/textures/roof-terracotta-normal.jpg', 1, 1, false);
            this.textures.roofSlateNormal = loadTex('images/textures/roof-slate-normal.jpg', 1, 1, false);
            this.textures.stoneNormal = loadTex('images/textures/cotswold-stone-normal.jpg', 1, 1, false);
            this.textures.timberNormal = loadTex('images/textures/timber-bank-normal.jpg', 1, 1, false);
            this.textures.towpathNormal = loadTex('images/textures/cobble-towpath-normal.jpg', 1, 1, false);
            this.textures.cliffStrataNormal = loadTex('images/textures/cliff-strata-normal.jpg', 1, 1, false);
            this.textures.meadowGrassNormal = loadTex('images/textures/meadow-grass-normal.jpg', 1, 1, false);
            this.textures.asphaltRoadNormal = loadTex('images/textures/asphalt-road-normal.jpg', 1, 1, false, true);

            // Crisp architectural & foliage canvas textures
            this.textures.windowSash = createWindowSashTexture(maxAniso);
            this.textures.windowGlowMask = createWindowGlowMaskTexture(maxAniso);
            this.textures.doorPanel = createDoorPanelTexture(maxAniso);
            this.textures.garageDoor = createGarageDoorTexture(maxAniso);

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
                normalScale: new THREE.Vector2(0.95, 0.95),
                roughness: 0.86,
                metalness: 0.02,
                envMapIntensity: 0.25
            });
            this.materials.bridgeStone = new THREE.MeshStandardMaterial({
                map: this.textures.stone,
                normalMap: this.textures.stoneNormal,
                normalScale: new THREE.Vector2(1.45, 1.45),
                roughness: 0.84,
                metalness: 0.02,
                envMapIntensity: 0.28
            });
            this.materials.timber = new THREE.MeshStandardMaterial({
                map: this.textures.timber,
                normalMap: this.textures.timberNormal,
                normalScale: new THREE.Vector2(0.85, 0.85),
                roughness: 0.84,
                metalness: 0.02,
                envMapIntensity: 0.25
            });
            this.materials.woodTrim = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, metalness: 0.04, envMapIntensity: 0.25 });
            this.materials.windowSash = new THREE.MeshStandardMaterial({
                map: this.textures.windowSash,
                color: 0xffffff,
                roughness: 0.22,
                metalness: 0.28,
                envMapIntensity: 0.80,
                emissive: 0xffc46e,
                emissiveMap: this.textures.windowGlowMask,
                emissiveIntensity: 0
            });
            // ~70% of window instances are lit at night: hash of the instance position (no per-frame cost)
            this.materials.windowSash.customProgramCacheKey = () => 'villageWindowGlow';
            this.materials.windowSash.onBeforeCompile = (shader) => {
                shader.vertexShader = shader.vertexShader
                    .replace('#include <common>', '#include <common>\nvarying float vWinLit;')
                    .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n  vWinLit = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);\n#else\n  vWinLit = 1.0;\n#endif');
                shader.fragmentShader = shader.fragmentShader
                    .replace('#include <common>', '#include <common>\nvarying float vWinLit;')
                    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= step(0.28, vWinLit) * (0.7 + 0.3 * vWinLit);');
            };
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
            this.materials.bunting = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 0.22 });

            this.materials.towpath = new THREE.MeshStandardMaterial({
                map: this.textures.towpath,
                normalMap: this.textures.towpathNormal,
                normalScale: new THREE.Vector2(0.80, 0.80),
                roughness: 0.88,
                metalness: 0.02,
                envMapIntensity: 0.22
            });
            this.materials.meadow = new THREE.MeshStandardMaterial({
                map: this.textures.meadowPlain,
                normalMap: this.textures.meadowGrassNormal,
                normalScale: new THREE.Vector2(0.65, 0.65),
                roughness: 0.92,
                metalness: 0.02,
                envMapIntensity: 0.20
            });
            this.materials.pitchTurf = new THREE.MeshStandardMaterial({
                map: this.textures.meadow,
                normalMap: this.textures.meadowGrassNormal,
                normalScale: new THREE.Vector2(0.45, 0.45),
                roughness: 0.90,
                metalness: 0.02,
                envMapIntensity: 0.22
            });
            this.materials.cliffStrata = new THREE.MeshStandardMaterial({
                map: this.textures.cliffStrata,
                normalMap: this.textures.cliffStrataNormal,
                normalScale: new THREE.Vector2(1.35, 1.35),
                roughness: 0.92,
                metalness: 0.02,
                envMapIntensity: 0.18
            });
            this.materials.grassLip = new THREE.MeshStandardMaterial({
                map: this.textures.meadowPlain,
                normalMap: this.textures.meadowGrassNormal,
                normalScale: new THREE.Vector2(0.65, 0.65),
                color: 0x9ce868,
                roughness: 0.86,
                metalness: 0.02,
                envMapIntensity: 0.22
            });
            this.materials.asphalt = new THREE.MeshStandardMaterial({
                map: this.textures.asphaltRoad,
                normalMap: this.textures.asphaltRoadNormal,
                normalScale: new THREE.Vector2(0.75, 0.75),
                roughness: 0.82,
                metalness: 0.04,
                envMapIntensity: 0.25
            });
            this.materials.plainTarmac = new THREE.MeshStandardMaterial({
                color: 0x3b4048,
                normalMap: this.textures.asphaltRoadNormal,
                normalScale: new THREE.Vector2(0.45, 0.45),
                roughness: 0.86,
                metalness: 0.04,
                envMapIntensity: 0.24
            });
            this.materials.chromeSculpture = new THREE.MeshStandardMaterial({
                color: 0xdce4ee,
                metalness: 0.88,
                roughness: 0.16,
                flatShading: true,
                envMapIntensity: 1.45
            });
            this.materials.vertexColorPbr = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                vertexColors: true,
                roughness: 0.50,
                metalness: 0.14,
                envMapIntensity: 0.65
            });
            this.materials.vehiclePaint = new THREE.MeshPhysicalMaterial({
                color: 0xffffff,
                vertexColors: true,
                metalness: 0.62,
                roughness: 0.16,
                clearcoat: 1.0,
                clearcoatRoughness: 0.08,
                envMapIntensity: 1.65
            });
            this.materials.vehicleGlass = new THREE.MeshPhysicalMaterial({
                color: 0x1b3348,
                metalness: 0.35,
                roughness: 0.07,
                clearcoat: 1.0,
                clearcoatRoughness: 0.05,
                envMapIntensity: 1.85
            });
            this.materials.vehicleChrome = new THREE.MeshPhysicalMaterial({
                color: 0xeaf0f6,
                metalness: 0.92,
                roughness: 0.11,
                clearcoat: 0.65,
                clearcoatRoughness: 0.10,
                envMapIntensity: 1.70
            });
            this.materials.vehicleTire = new THREE.MeshStandardMaterial({
                color: 0x191d23,
                metalness: 0.05,
                roughness: 0.85,
                envMapIntensity: 0.25
            });
            this.materials.vehicleLamp = new THREE.MeshPhysicalMaterial({
                color: 0xffffff,
                vertexColors: true,
                roughness: 0.10,
                metalness: 0.12,
                clearcoat: 1.0,
                emissive: 0x262216,
                envMapIntensity: 1.45
            });
            this.materials.lampGlow = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                vertexColors: true,
                roughness: 0.5,
                metalness: 0.14,
                envMapIntensity: 0.65,
                emissive: 0xfff0b0,
                emissiveIntensity: 0
            });
            this.materials.vehicleMulti = [
                this.materials.vehiclePaint,
                this.materials.vehicleGlass,
                this.materials.vehicleChrome,
                this.materials.vehicleTire,
                this.materials.vehicleLamp
            ];
            this.materials.corrugatedMetal = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                normalMap: this.textures.timberNormal,
                normalScale: new THREE.Vector2(0.65, 0.65),
                roughness: 0.58,
                metalness: 0.25,
                envMapIntensity: 0.55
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
                const tex = loadTex(url, 1, 1, true, true);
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

            // PBR tuning: slightly wetter slate, tactile meadow/towpath, less plastic foliage
            const M = this.materials;
            M.roofSlate.roughness = 0.60; M.roofSlate.metalness = 0.10;
            M.stone.roughness = 0.82; M.bridgeStone.roughness = 0.80;
            M.brick.roughness = 0.80; M.timber.roughness = 0.80;
            M.towpath.roughness = 0.80; M.towpath.normalScale.set(0.95, 0.95);
            M.meadow.normalScale.set(0.85, 0.85);
            M.foliage.roughness = 0.78; M.foliageLush.roughness = 0.78;

            // Distant hills: same look as foliage but never sways (huge instances)
            M.hillFoliage = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.01, flatShading: true, envMapIntensity: 0.2 });
            M.reeds = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.78, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.2 });
            M.willow = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.22 });
            M.rowboat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62, metalness: 0.04, side: THREE.DoubleSide, envMapIntensity: 0.45 });
            M.castIron = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.42, metalness: 0.55, envMapIntensity: 0.95 });

            // World-space colour variation + wind sway (shared uniforms in this.wind)
            const W = this.wind;
            applyVillageShading(M.brick, W, 0.22, 0);
            applyVillageShading(M.stucco, W, 0.14, 0);
            applyVillageShading(M.roofTerracotta, W, 0.24, 0);
            applyVillageShading(M.roofSlate, W, 0.20, 0);
            applyVillageShading(M.stone, W, 0.24, 0);
            applyVillageShading(M.bridgeStone, W, 0.20, 0);
            applyVillageShading(M.timber, W, 0.14, 0);
            applyVillageShading(M.towpath, W, 0.18, 0);
            applyVillageShading(M.meadow, W, 0.34, 0);
            applyVillageShading(M.grassLip, W, 0.22, 0);
            applyVillageShading(M.cliffStrata, W, 0.18, 0);
            applyVillageShading(M.asphalt, W, 0.08, 0);
            applyVillageShading(M.foliage, W, 0.24, 1);
            applyVillageShading(M.foliageLush, W, 0.26, 1);
            applyVillageShading(M.hillFoliage, W, 0.14, 0);
            applyVillageShading(M.reeds, W, 0.20, 2);
            applyVillageShading(M.willow, W, 0.22, 4);
            applyVillageShading(M.rowboat, W, 0, 3);

            // Night glow registry: emissiveIntensity = base + glow * weatherState.emissiveMultiplier
            this.registerGlow(this.materials.windowSash, 0.0, 1.6);
            this.registerGlow(this.materials.lampGlow, 0.0, 2.4);
            this.registerGlow(this.materials.vehicleLamp, 1.0, 6.0);
        }

        loadBench() {
            if (!THREE.GLTFLoader) return Promise.resolve();
            const token = this._token;
            const gltfLoader = new THREE.GLTFLoader();
            let dracoLoader = null;
            if (THREE.DRACOLoader) {
                dracoLoader = new THREE.DRACOLoader();
                dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/draco/gltf/');
                gltfLoader.setDRACOLoader(dracoLoader);
            }
            return new Promise((resolve) => {
                gltfLoader.load(
                    'models/bench.glb',
                    (gltf) => {
                        gltf.scene.updateMatrixWorld(true);
                        const box = new THREE.Box3().setFromObject(gltf.scene);
                        const center = new THREE.Vector3();
                        box.getCenter(center);
                        const parts = [];
                        gltf.scene.traverse((child) => {
                            if (child.isMesh && child.geometry) {
                                const g = child.geometry.clone();
                                g.applyMatrix4(child.matrixWorld);
                                g.translate(-center.x, -box.min.y, -center.z);
                                g.computeBoundingSphere();
                                const mat = child.material
                                    ? child.material.clone()
                                    : new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.72 });
                                mat.roughness = Math.min(0.82, mat.roughness !== undefined ? mat.roughness : 0.72);
                                mat.envMapIntensity = 0.55;
                                parts.push({ geo: g, mat });
                            }
                        });
                        // Free the loader's originals (we kept clones)
                        gltf.scene.traverse((child) => {
                            if (child.isMesh) {
                                if (child.geometry) child.geometry.dispose();
                                ResourceTracker.disposeMaterial(child.material);
                            }
                        });
                        if (dracoLoader) dracoLoader.dispose();
                        if (token !== this._token) {
                            // Theme was disposed while the model was loading: free the clones immediately
                            parts.forEach(p => { p.geo.dispose(); ResourceTracker.disposeMaterial(p.mat); });
                            resolve();
                            return;
                        }
                        if (parts.length > 0) this.benchParts = parts;
                        this.rebuildBenchInstances();
                        resolve();
                    },
                    undefined,
                    (err) => {
                        console.warn('[VillageTheme] Failed to load models/bench.glb:', err);
                        if (dracoLoader) dracoLoader.dispose();
                        resolve();
                    }
                );
            });
        }

        // ---------------- Terrain, village, benches, traffic ----------------
        disposeSurfaceGroup() {
            this.surfaceGroup.clear();
            for (const g of this.surfaceGeos) {
                g.dispose();
            }
            this.surfaceGeos = [];
        }

        buildTerrain(profile, raceDistance, track, channel) {
            this.disposeSurfaceGroup();

            // Water ribbon geometry (the river core) is built by RiverWorld; the theme shares its grid.
            const minZ = channel.minZ;
            const maxZ = channel.maxZ;
            const stepZ = channel.stepZ;
            const count = Math.ceil((maxZ - minZ) / stepZ) + 1;
            const halfW = channel.halfWidth; // 60 m half-width of the water channel


            // 2. Heavy Timber Retaining Banks (y = -3.2 .. 7.2m, thickness 4.2m -> offset 60 .. 64.2m)
            const bankH = 7.2;
            const bankBot = -3.2;
            const wallThick = 4.2;
            const pathInner = halfW + wallThick; // 64.2m
            const lBankPos = new Float32Array(count * 4 * 3), lBankUv = new Float32Array(count * 4 * 2), lBankIdx = [];
            const rBankPos = new Float32Array(count * 4 * 3), rBankUv = new Float32Array(count * 4 * 2), rBankIdx = [];

            // 3. Cobble Riverside Towpaths (offset 64.2 .. 84.0m, y = 7.2m)
            const pathOuter = 84.0;
            const lPathPos = new Float32Array(count * 2 * 3), lPathUv = new Float32Array(count * 2 * 2), lPathIdx = [];
            const rPathPos = new Float32Array(count * 2 * 3), rPathUv = new Float32Array(count * 2 * 2), rPathIdx = [];

            // 4. Grass Verge & Bridge Landing Strip (offset 84.0 .. 104.0m, y = 7.2m)
            const roadInner = 104.0;
            const lVergePos = new Float32Array(count * 2 * 3), lVergeUv = new Float32Array(count * 2 * 2), lVergeIdx = [];
            const rVergePos = new Float32Array(count * 2 * 3), rVergeUv = new Float32Array(count * 2 * 2), rVergeIdx = [];

            // 5. Two-Lane British Asphalt Road (offset 104.0 .. 152.0m, 48m wide for 200% vehicles, y = 7.26m)
            const roadOuter = 152.0;
            const lRoadPos = new Float32Array(count * 2 * 3), lRoadUv = new Float32Array(count * 2 * 2), lRoadIdx = [];
            const rRoadPos = new Float32Array(count * 2 * 3), rRoadUv = new Float32Array(count * 2 * 2), rRoadIdx = [];

            // 6. Front Cobble Sidewalk (offset 152.0 .. 164.0m, y = 7.25m)
            const walkOuter = 164.0;
            const lWalkPos = new Float32Array(count * 2 * 3), lWalkUv = new Float32Array(count * 2 * 2), lWalkIdx = [];
            const rWalkPos = new Float32Array(count * 2 * 3), rWalkUv = new Float32Array(count * 2 * 2), rWalkIdx = [];

            // 7. Tier-1 Lush British Meadow Shelf (offset 164.0 .. 335.0m + cliffWave, y = 7.25 -> 11.5m)
            const t1BaseOuter = 335.0;
            const t1OuterY = 11.5;
            const lM1Pos = new Float32Array(count * 2 * 3), lM1Uv = new Float32Array(count * 2 * 2), lM1Idx = [];
            const rM1Pos = new Float32Array(count * 2 * 3), rM1Uv = new Float32Array(count * 2 * 2), rM1Idx = [];

            // 8. Cliff 1: Craggy Cotswold Limestone/Sandstone Cliff (offset 335 -> 372m + wave, y = 11.5 -> 66.0m) + Grass Lip 1
            const t2BaseInner = 372.0;
            const t2InnerY = 66.0;
            const lC1Pos = new Float32Array(count * 2 * 3), lC1Uv = new Float32Array(count * 2 * 2), lC1Idx = [];
            const rC1Pos = new Float32Array(count * 2 * 3), rC1Uv = new Float32Array(count * 2 * 2), rC1Idx = [];
            const lLip1Pos = new Float32Array(count * 3 * 3), lLip1Uv = new Float32Array(count * 3 * 2), lLip1Idx = [];
            const rLip1Pos = new Float32Array(count * 3 * 3), rLip1Uv = new Float32Array(count * 3 * 2), rLip1Idx = [];

            // 9. Tier-2 Upper Meadow Terrace (offset 372 .. 580m, y = 66.0 -> 76.0m)
            const t2BaseOuter = 580.0;
            const t2OuterY = 76.0;
            const lM2Pos = new Float32Array(count * 2 * 3), lM2Uv = new Float32Array(count * 2 * 2), lM2Idx = [];
            const rM2Pos = new Float32Array(count * 2 * 3), rM2Uv = new Float32Array(count * 2 * 2), rM2Idx = [];

            // 10. Cliff 2: Upper Craggy Bluff (offset 580 -> 645m, y = 76.0 -> 142.0m) + Overhanging Grass Lip 2
            const upperHillStart = 645.0;
            const upperHillY = 142.0;
            const lC2Pos = new Float32Array(count * 2 * 3), lC2Uv = new Float32Array(count * 2 * 2), lC2Idx = [];
            const rC2Pos = new Float32Array(count * 2 * 3), rC2Uv = new Float32Array(count * 2 * 2), rC2Idx = [];
            const lLip2Pos = new Float32Array(count * 3 * 3), lLip2Uv = new Float32Array(count * 3 * 2), lLip2Idx = [];
            const rLip2Pos = new Float32Array(count * 3 * 3), rLip2Uv = new Float32Array(count * 3 * 2), rLip2Idx = [];

            // 11. Layered Rolling Distant Countryside Hills (offset 645 .. 2220m)
            const hillBands = [
                [645,  142.0,  4.0,  2.0],
                [920,  175.0, 24.0, 10.0],
                [1280, 225.0, 38.0, 15.0],
                [1720, 275.0, 48.0, 20.0],
                [2220, 165.0, 26.0, 12.0]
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

                const rearBlend = (z < -40) ? Math.min(1.0, (-40 - z) / 260.0) : 0.0;
                const innerBendL = (-pt.d2x > 0.0004 || (rearBlend > 0 && pt.x < -1.0)) ? rearBlend : 0.0;
                const innerBendR = ( pt.d2x > 0.0004 || (rearBlend > 0 && pt.x >  1.0)) ? rearBlend : 0.0;
                const blendRight = (blendAmt, k) => {
                    if (blendAmt <= 0) return [rx, rz];
                    const b = Math.min(1.0, blendAmt * k);
                    const bx = THREE.MathUtils.lerp(rx, 1.0, b);
                    const bz = THREE.MathUtils.lerp(rz, 0.0, b);
                    const bn = Math.hypot(bx, bz) || 1.0;
                    return [bx / bn, bz / bn];
                };
                const [m2RxL, m2RzL] = blendRight(innerBendL, 0.65);
                const [m2RxR, m2RzR] = blendRight(innerBendR, 0.65);
                const [c2RxL, c2RzL] = blendRight(innerBendL, 0.85);
                const [c2RxR, c2RzR] = blendRight(innerBendR, 0.85);
                const [hRxL, hRzL] = blendRight(innerBendL, 1.0);
                const [hRxR, hRzR] = blendRight(innerBendR, 1.0);

                // Craggy organic cliff meander + rocky buttress variation
                const cliffWaveL = Math.sin(z * 0.0045 + trackSeed) * 12.0 + Math.cos(z * 0.013) * 5.5 + Math.sin(z * 0.037 + 0.7) * 3.2;
                const cliffWaveR = Math.sin(z * 0.0042 + trackSeed + 2.1) * 12.0 + Math.cos(z * 0.012 + 1.1) * 5.5 + Math.cos(z * 0.035 + 1.9) * 3.2;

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

                // Cobble Towpaths (64.2 .. 84.0m)
                const v2 = i * 2;
                const pathV = z / 28.0;
                const pathU = (pathOuter - pathInner) / 28.0;
                const lpOX = pt.x - pathOuter * rx, lpOZ = pt.z - pathOuter * rz;
                const rpOX = pt.x + pathOuter * rx, rpOZ = pt.z + pathOuter * rz;
                lPathPos[v2*3]=loX; lPathPos[v2*3+1]=bankH; lPathPos[v2*3+2]=loZ; lPathUv[v2*2]=0; lPathUv[v2*2+1]=pathV;
                lPathPos[(v2+1)*3]=lpOX; lPathPos[(v2+1)*3+1]=bankH; lPathPos[(v2+1)*3+2]=lpOZ; lPathUv[(v2+1)*2]=-pathU; lPathUv[(v2+1)*2+1]=pathV;
                rPathPos[v2*3]=roX; rPathPos[v2*3+1]=bankH; rPathPos[v2*3+2]=roZ; rPathUv[v2*2]=0; rPathUv[v2*2+1]=pathV;
                rPathPos[(v2+1)*3]=rpOX; rPathPos[(v2+1)*3+1]=bankH; rPathPos[(v2+1)*3+2]=rpOZ; rPathUv[(v2+1)*2]=pathU; rPathUv[(v2+1)*2+1]=pathV;

                // Grass Verge & Bridge Landing Strip (84.0 .. 104.0m)
                const vV = z / 64.0;
                const vU = (roadInner - pathOuter) / 64.0;
                const lvOX = pt.x - roadInner * rx, lvOZ = pt.z - roadInner * rz;
                const rvOX = pt.x + roadInner * rx, rvOZ = pt.z + roadInner * rz;
                lVergePos[v2*3]=lpOX; lVergePos[v2*3+1]=bankH; lVergePos[v2*3+2]=lpOZ; lVergeUv[v2*2]=0; lVergeUv[v2*2+1]=vV;
                lVergePos[(v2+1)*3]=lvOX; lVergePos[(v2+1)*3+1]=bankH; lVergePos[(v2+1)*3+2]=lvOZ; lVergeUv[(v2+1)*2]=-vU; lVergeUv[(v2+1)*2+1]=vV;
                rVergePos[v2*3]=rpOX; rVergePos[v2*3+1]=bankH; rVergePos[v2*3+2]=rpOZ; rVergeUv[v2*2]=0; rVergeUv[v2*2+1]=vV;
                rVergePos[(v2+1)*3]=rvOX; rVergePos[(v2+1)*3+1]=bankH; rVergePos[(v2+1)*3+2]=rvOZ; rVergeUv[(v2+1)*2]=vU; rVergeUv[(v2+1)*2+1]=vV;

                // 2-Lane British Asphalt Road (104.0 .. 152.0m, y = 7.26m, UV.x = 0..1 across kerbs)
                const rV = z / 46.0;
                const lrOX = pt.x - roadOuter * rx, lrOZ = pt.z - roadOuter * rz;
                const rrOX = pt.x + roadOuter * rx, rrOZ = pt.z + roadOuter * rz;
                lRoadPos[v2*3]=lvOX; lRoadPos[v2*3+1]=7.26; lRoadPos[v2*3+2]=lvOZ; lRoadUv[v2*2]=0.0; lRoadUv[v2*2+1]=rV;
                lRoadPos[(v2+1)*3]=lrOX; lRoadPos[(v2+1)*3+1]=7.26; lRoadPos[(v2+1)*3+2]=lrOZ; lRoadUv[(v2+1)*2]=1.0; lRoadUv[(v2+1)*2+1]=rV;
                rRoadPos[v2*3]=rvOX; rRoadPos[v2*3+1]=7.26; rRoadPos[v2*3+2]=rvOZ; rRoadUv[v2*2]=0.0; rRoadUv[v2*2+1]=rV;
                rRoadPos[(v2+1)*3]=rrOX; rRoadPos[(v2+1)*3+1]=7.26; rRoadPos[(v2+1)*3+2]=rrOZ; rRoadUv[(v2+1)*2]=1.0; rRoadUv[(v2+1)*2+1]=rV;

                // Front Cobble Footpath / Sidewalk (152.0 .. 164.0m)
                const wkU = (walkOuter - roadOuter) / 28.0;
                const lwOX = pt.x - walkOuter * rx, lwOZ = pt.z - walkOuter * rz;
                const rwOX = pt.x + walkOuter * rx, rwOZ = pt.z + walkOuter * rz;
                lWalkPos[v2*3]=lrOX; lWalkPos[v2*3+1]=7.25; lWalkPos[v2*3+2]=lrOZ; lWalkUv[v2*2]=0; lWalkUv[v2*2+1]=pathV;
                lWalkPos[(v2+1)*3]=lwOX; lWalkPos[(v2+1)*3+1]=7.25; lWalkPos[(v2+1)*3+2]=lwOZ; lWalkUv[(v2+1)*2]=-wkU; lWalkUv[(v2+1)*2+1]=pathV;
                rWalkPos[v2*3]=rrOX; rWalkPos[v2*3+1]=7.25; rWalkPos[v2*3+2]=rrOZ; rWalkUv[v2*2]=0; rWalkUv[v2*2+1]=pathV;
                rWalkPos[(v2+1)*3]=rwOX; rWalkPos[(v2+1)*3+1]=7.25; rWalkPos[(v2+1)*3+2]=rwOZ; rWalkUv[(v2+1)*2]=wkU; rWalkUv[(v2+1)*2+1]=pathV;

                // Tier-1 Lush Meadow Shelf (164.0 .. 335.0m + cliffWave)
                const t1OutL = t1BaseOuter + cliffWaveL;
                const t1OutR = t1BaseOuter + cliffWaveR;
                const m1V = z / 68.0;
                const lm1X = pt.x - t1OutL * rx, lm1Z = pt.z - t1OutL * rz;
                const rm1X = pt.x + t1OutR * rx, rm1Z = pt.z + t1OutR * rz;
                lM1Pos[v2*3]=lwOX; lM1Pos[v2*3+1]=7.25; lM1Pos[v2*3+2]=lwOZ; lM1Uv[v2*2]=0; lM1Uv[v2*2+1]=m1V;
                lM1Pos[(v2+1)*3]=lm1X; lM1Pos[(v2+1)*3+1]=t1OuterY; lM1Pos[(v2+1)*3+2]=lm1Z; lM1Uv[(v2+1)*2]=-(t1OutL-walkOuter)/68.0; lM1Uv[(v2+1)*2+1]=m1V;
                rM1Pos[v2*3]=rwOX; rM1Pos[v2*3+1]=7.25; rM1Pos[v2*3+2]=rwOZ; rM1Uv[v2*2]=0; rM1Uv[v2*2+1]=m1V;
                rM1Pos[(v2+1)*3]=rm1X; rM1Pos[(v2+1)*3+1]=t1OuterY; rM1Pos[(v2+1)*3+2]=rm1Z; rM1Uv[(v2+1)*2]=(t1OutR-walkOuter)/68.0; rM1Uv[(v2+1)*2+1]=m1V;

                // Cliff 1 Craggy Rock Wall (335 -> 372m + wave, y = 11.2 -> 66.0m)
                const cragOffsetL = Math.sin(z * 0.052 + 1.1) * 3.4 + Math.cos(z * 0.089) * 1.8;
                const cragOffsetR = Math.sin(z * 0.049 + 2.5) * 3.4 + Math.cos(z * 0.094) * 1.8;
                const t2InL = t2BaseInner + cliffWaveL + cragOffsetL;
                const t2InR = t2BaseInner + cliffWaveR + cragOffsetR;
                const lc1X = pt.x - t2InL * rx, lc1Z = pt.z - t2InL * rz;
                const rc1X = pt.x + t2InR * rx, rc1Z = pt.z + t2InR * rz;
                const c1U = z / 56.0;
                lC1Pos[v2*3]=lm1X; lC1Pos[v2*3+1]=t1OuterY-0.3; lC1Pos[v2*3+2]=lm1Z; lC1Uv[v2*2]=c1U; lC1Uv[v2*2+1]=0.0;
                lC1Pos[(v2+1)*3]=lc1X; lC1Pos[(v2+1)*3+1]=t2InnerY; lC1Pos[(v2+1)*3+2]=lc1Z; lC1Uv[(v2+1)*2]=c1U; lC1Uv[(v2+1)*2+1]=1.5;
                rC1Pos[v2*3]=rm1X; rC1Pos[v2*3+1]=t1OuterY-0.3; rC1Pos[v2*3+2]=rm1Z; rC1Uv[v2*2]=c1U; rC1Uv[v2*2+1]=0.0;
                rC1Pos[(v2+1)*3]=rc1X; rC1Pos[(v2+1)*3+1]=t2InnerY; rC1Pos[(v2+1)*3+2]=rc1Z; rC1Uv[(v2+1)*2]=c1U; rC1Uv[(v2+1)*2+1]=1.5;

                // Grass Lip 1 overhanging top of Cliff 1
                const v3 = i * 3;
                const lip1EdgeL = t2InL - 5.2, lip1EdgeR = t2InR - 5.2;
                lLip1Pos[v3*3]=lc1X; lLip1Pos[v3*3+1]=t2InnerY+0.30; lLip1Pos[v3*3+2]=lc1Z; lLip1Uv[v3*2]=c1U; lLip1Uv[v3*2+1]=1;
                lLip1Pos[(v3+1)*3]=pt.x-lip1EdgeL*rx; lLip1Pos[(v3+1)*3+1]=t2InnerY+0.55; lLip1Pos[(v3+1)*3+2]=pt.z-lip1EdgeL*rz; lLip1Uv[(v3+1)*2]=c1U; lLip1Uv[(v3+1)*2+1]=0.5;
                lLip1Pos[(v3+2)*3]=pt.x-(lip1EdgeL+1.0)*rx; lLip1Pos[(v3+2)*3+1]=t2InnerY-4.4; lLip1Pos[(v3+2)*3+2]=pt.z-(lip1EdgeL+1.0)*rz; lLip1Uv[(v3+2)*2]=c1U; lLip1Uv[(v3+2)*2+1]=0;

                rLip1Pos[v3*3]=rc1X; rLip1Pos[v3*3+1]=t2InnerY+0.30; rLip1Pos[v3*3+2]=rc1Z; rLip1Uv[v3*2]=c1U; rLip1Uv[v3*2+1]=1;
                rLip1Pos[(v3+1)*3]=pt.x+lip1EdgeR*rx; rLip1Pos[(v3+1)*3+1]=t2InnerY+0.55; rLip1Pos[(v3+1)*3+2]=pt.z+lip1EdgeR*rz; rLip1Uv[(v3+1)*2]=c1U; rLip1Uv[(v3+1)*2+1]=0.5;
                rLip1Pos[(v3+2)*3]=pt.x+(lip1EdgeR+1.0)*rx; rLip1Pos[(v3+2)*3+1]=t2InnerY-4.4; rLip1Pos[(v3+2)*3+2]=pt.z+(lip1EdgeR+1.0)*rz; rLip1Uv[(v3+2)*2]=c1U; rLip1Uv[(v3+2)*2+1]=0;

                // Tier-2 Upper Meadow Terrace (offset 372 .. 580m + wave, y = 66 .. 76m)
                const t2OutL = t2BaseOuter + cliffWaveL * 0.7;
                const t2OutR = t2BaseOuter + cliffWaveR * 0.7;
                const m2V = z / 76.0;
                const lm2X = pt.x - t2OutL * m2RxL, lm2Z = pt.z - t2OutL * m2RzL;
                const rm2X = pt.x + t2OutR * m2RxR, rm2Z = pt.z + t2OutR * m2RzR;
                lM2Pos[v2*3]=lc1X; lM2Pos[v2*3+1]=t2InnerY; lM2Pos[v2*3+2]=lc1Z; lM2Uv[v2*2]=0; lM2Uv[v2*2+1]=m2V;
                lM2Pos[(v2+1)*3]=lm2X; lM2Pos[(v2+1)*3+1]=t2OuterY; lM2Pos[(v2+1)*3+2]=lm2Z; lM2Uv[(v2+1)*2]=-(t2OutL-t2InL)/76.0; lM2Uv[(v2+1)*2+1]=m2V;
                rM2Pos[v2*3]=rc1X; rM2Pos[v2*3+1]=t2InnerY; rM2Pos[v2*3+2]=rc1Z; rM2Uv[v2*2]=0; rM2Uv[v2*2+1]=m2V;
                rM2Pos[(v2+1)*3]=rm2X; rM2Pos[(v2+1)*3+1]=t2OuterY; rM2Pos[(v2+1)*3+2]=rm2Z; rM2Uv[(v2+1)*2]=(t2OutR-t2InR)/76.0; rM2Uv[(v2+1)*2+1]=m2V;

                // Cliff 2 Upper Craggy Bluff (rising y = 76 -> 142) + Overhanging Grass Lip 2
                const uInL = upperHillStart + cliffWaveL * 0.6;
                const uInR = upperHillStart + cliffWaveR * 0.6;
                const lc2X = pt.x - uInL * c2RxL, lc2Z = pt.z - uInL * c2RzL;
                const rc2X = pt.x + uInR * c2RxR, rc2Z = pt.z + uInR * c2RzR;
                const c2U = z / 68.0;
                lC2Pos[v2*3]=lm2X; lC2Pos[v2*3+1]=t2OuterY-0.3; lC2Pos[v2*3+2]=lm2Z; lC2Uv[v2*2]=c2U; lC2Uv[v2*2+1]=0.0;
                lC2Pos[(v2+1)*3]=lc2X; lC2Pos[(v2+1)*3+1]=upperHillY; lC2Pos[(v2+1)*3+2]=lc2Z; lC2Uv[(v2+1)*2]=c2U; lC2Uv[(v2+1)*2+1]=1.8;
                rC2Pos[v2*3]=rm2X; rC2Pos[v2*3+1]=t2OuterY-0.3; rC2Pos[v2*3+2]=rm2Z; rC2Uv[v2*2]=c2U; rC2Uv[v2*2+1]=0.0;
                rC2Pos[(v2+1)*3]=rc2X; rC2Pos[(v2+1)*3+1]=upperHillY; rC2Pos[(v2+1)*3+2]=rc2Z; rC2Uv[(v2+1)*2]=c2U; rC2Uv[(v2+1)*2+1]=1.8;

                const lip2EdgeL = uInL - 6.0, lip2EdgeR = uInR - 6.0;
                lLip2Pos[v3*3]=lc2X; lLip2Pos[v3*3+1]=upperHillY+0.35; lLip2Pos[v3*3+2]=lc2Z; lLip2Uv[v3*2]=c2U; lLip2Uv[v3*2+1]=1;
                lLip2Pos[(v3+1)*3]=pt.x-lip2EdgeL*c2RxL; lLip2Pos[(v3+1)*3+1]=upperHillY+0.65; lLip2Pos[(v3+1)*3+2]=pt.z-lip2EdgeL*c2RzL; lLip2Uv[(v3+1)*2]=c2U; lLip2Uv[(v3+1)*2+1]=0.5;
                lLip2Pos[(v3+2)*3]=pt.x-(lip2EdgeL+1.2)*c2RxL; lLip2Pos[(v3+2)*3+1]=upperHillY-5.4; lLip2Pos[(v3+2)*3+2]=pt.z-(lip2EdgeL+1.2)*c2RzL; lLip2Uv[(v3+2)*2]=c2U; lLip2Uv[(v3+2)*2+1]=0;

                rLip2Pos[v3*3]=rc2X; rLip2Pos[v3*3+1]=upperHillY+0.35; rLip2Pos[v3*3+2]=rc2Z; rLip2Uv[v3*2]=c2U; rLip2Uv[v3*2+1]=1;
                rLip2Pos[(v3+1)*3]=pt.x+lip2EdgeR*c2RxR; rLip2Pos[(v3+1)*3+1]=upperHillY+0.65; rLip2Pos[(v3+1)*3+2]=pt.z+lip2EdgeR*c2RzR; rLip2Uv[(v3+1)*2]=c2U; rLip2Uv[(v3+1)*2+1]=0.5;
                rLip2Pos[(v3+2)*3]=pt.x+(lip2EdgeR+1.2)*c2RxR; rLip2Pos[(v3+2)*3+1]=upperHillY-5.4; rLip2Pos[(v3+2)*3+2]=pt.z+(lip2EdgeR+1.2)*c2RzR; rLip2Uv[(v3+2)*2]=c2U; rLip2Uv[(v3+2)*2+1]=0;

                // Layered Rolling Distant Hills
                for (let b = 0; b < hCols; b++) {
                    const [off, baseY, amp1, amp2] = hillBands[b];
                    const hIdx = i * hCols + b;
                    const offUseL = (b === 0) ? uInL : off;
                    const offUseR = (b === 0) ? uInR : off;
                    const hxL = (b === 0) ? c2RxL : hRxL;
                    const hzL = (b === 0) ? c2RzL : hRzL;
                    const hxR = (b === 0) ? c2RxR : hRxR;
                    const hzR = (b === 0) ? c2RzR : hRzR;
                    const lH = (b === 0) ? upperHillY : (baseY + Math.sin(z * 0.0026 + trackSeed + b * 0.7) * amp1 + Math.cos(z * 0.0058 - b) * amp2);
                    const rH = (b === 0) ? upperHillY : (baseY + Math.sin(z * 0.0024 + trackSeed + 2.4 + b * 0.9) * amp1 + Math.cos(z * 0.0054 + 1.3 + b) * amp2);

                    lHillPos[hIdx * 3]     = pt.x - offUseL * hxL;
                    lHillPos[hIdx * 3 + 1] = lH;
                    lHillPos[hIdx * 3 + 2] = pt.z - offUseL * hzL;

                    rHillPos[hIdx * 3]     = pt.x + offUseR * hxR;
                    rHillPos[hIdx * 3 + 1] = rH;
                    rHillPos[hIdx * 3 + 2] = pt.z + offUseR * hzR;
                }

                if (i < count - 1) {
                    const la0 = vB, la1 = vB+1, la2 = vB+2, la3 = vB+3;
                    const lb0 = vB+4, lb1 = vB+5, lb2 = vB+6, lb3 = vB+7;
                    lBankIdx.push(la0, la1, lb0, la1, lb1, lb0, la1, la2, lb1, la2, lb2, lb1, la2, la3, lb2, la3, lb3, lb2);
                    rBankIdx.push(la0, lb0, la1, la1, lb0, lb1, la1, lb1, la2, la2, lb1, lb2, la2, lb2, la3, la3, lb2, lb3);

                    const pA = v2, pB = v2 + 2;
                    lPathIdx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rPathIdx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

                    lVergeIdx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rVergeIdx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

                    lRoadIdx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rRoadIdx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

                    lWalkIdx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rWalkIdx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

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

            // Ribbons sharing material + shadow flags are merged into one mesh (24 draw calls -> 6).
            const ribbonGroups = new Map();
            const addRibbon = (pos, uv, idx, mat, receiveShadow = true, castShadow = false, doubleSided = false) => {
                const geo = new THREE.BufferGeometry();
                geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
                geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
                geo.setIndex(idx);
                geo.computeVertexNormals();
                if (doubleSided) mat.side = THREE.DoubleSide;
                const key = mat.uuid + ':' + (castShadow ? 1 : 0) + (receiveShadow ? 1 : 0);
                let grp = ribbonGroups.get(key);
                if (!grp) {
                    grp = { mat, receiveShadow, castShadow, geos: [] };
                    ribbonGroups.set(key, grp);
                }
                grp.geos.push(geo);
            };

            addRibbon(lBankPos, lBankUv, lBankIdx, this.materials.timber, true, true);
            addRibbon(rBankPos, rBankUv, rBankIdx, this.materials.timber, true, true);
            addRibbon(lPathPos, lPathUv, lPathIdx, this.materials.towpath, true, false);
            addRibbon(rPathPos, rPathUv, rPathIdx, this.materials.towpath, true, false);
            addRibbon(lVergePos, lVergeUv, lVergeIdx, this.materials.meadow, true, false);
            addRibbon(rVergePos, rVergeUv, rVergeIdx, this.materials.meadow, true, false);
            addRibbon(lRoadPos, lRoadUv, lRoadIdx, this.materials.asphalt, true, false);
            addRibbon(rRoadPos, rRoadUv, rRoadIdx, this.materials.asphalt, true, false);
            addRibbon(lWalkPos, lWalkUv, lWalkIdx, this.materials.towpath, true, false);
            addRibbon(rWalkPos, rWalkUv, rWalkIdx, this.materials.towpath, true, false);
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

            for (const grp of ribbonGroups.values()) {
                const merged = grp.geos.length === 1 ? grp.geos[0] : mergeParts(grp.geos);
                merged.computeBoundingSphere();
                this.surfaceGeos.push(merged);
                const m = new THREE.Mesh(merged, grp.mat);
                m.receiveShadow = grp.receiveShadow;
                m.castShadow = grp.castShadow;
                this.surfaceGroup.add(m);
            }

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
                    const blend = THREE.MathUtils.clamp((avgY - 140) / 145, 0, 1);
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
            this.benchGroup.children.forEach(m => { if (typeof m.dispose === 'function') m.dispose(); });
            this.benchGroup.clear();
            this.benchTransforms = [];
            this.pubSites = [];
            this.bridgesGroup.clear();
            this.sidingsGroup.clear();
            this.trafficGroup.children.forEach(m => { if (typeof m.dispose === 'function') m.dispose(); });
            this.trafficGroup.clear();
            this.trafficItems = [];
            this.trafficLights = [];
            this.vehicleInstMeshes = null;
            this.trafficLightBulbMeshes = null;
            this.activeProfile = profile;
            this.activeRaceDistance = raceDistance;

            if (!this.vehicleAssets) this.vehicleAssets = createVehicleGeometries();
            if (!this.streetAssets) this.streetAssets = createStreetPropGeometries();
            if (!this.dormouseAssets) this.dormouseAssets = createDormouseStatueGeometry();
            if (!this.playgroundAssets) this.playgroundAssets = createPlaygroundGeometries();
            if (!this.zoneAssets) this.zoneAssets = createFootballAndIndustrialGeometries();

            if (!this.sceneryBuckets) {
                this.sceneryBuckets = {
                    geos: {
                        box: new THREE.BoxGeometry(1, 1, 1),
                        wallBox: makeScaledBoxGeo(80, 50, 48, 13.5),
                        terraceBox: makeScaledBoxGeo(116, 50, 48, 14.0),
                        garageBox: makeScaledBoxGeo(36, 28, 38, 12.0),
                        lowWallBox: makeScaledBoxGeo(36, 8.2, 3.0, 11.0),
                        containerBox: makeScaledBoxGeo(34, 14, 14, 10.0),
                        sidingBackBox: new THREE.BoxGeometry(1, 1, 1),
                        gableRoof: createGableRoofGeometry(4.8, 2.8),
                        terraceRoof: createGableRoofGeometry(6.8, 2.8),
                        dormerRoof: createGableRoofGeometry(2.2, 1.6),
                        gableWall: createGableTriangleGeometry(3.2, 1.9),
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
                        riverWeed: createRiverWeedGeometry(),
                        paddockFence: createPaddockFenceGeometry(),
                        pennant: createPennantGeometry(),
                        rockBoulder: createRockBoulderGeometry(),
                        dryStoneWall: createDryStoneWallGeometry(),
                        rowingBoat: createCanoeGeometry(),
                        reedClump: createReedClumpGeometry(),
                        weepingWillow: createWeepingWillowGeometry(),
                        streetLight: this.streetAssets.streetLight,
                        streetLightLens: this.streetAssets.streetLightLens,
                        trafficLight: this.streetAssets.trafficLight,
                        belishaBeacon: this.streetAssets.belishaBeacon,
                        belishaGlobe: this.streetAssets.belishaGlobe,
                        trafficCone: this.streetAssets.trafficCone,
                        phoneBox: this.streetAssets.phoneBox,
                        postBox: this.streetAssets.postBox,
                        picnicTable: this.streetAssets.picnicTable,
                        noticeBoard: this.streetAssets.noticeBoard,
                        litterBin: this.streetAssets.litterBin,
                        dormouseBody: this.dormouseAssets.bodyGeo,
                        dormouseEyes: this.dormouseAssets.eyeGeo,
                        swingSet: this.playgroundAssets.swingSet,
                        slideTower: this.playgroundAssets.slideTower,
                        roundabout: this.playgroundAssets.roundabout,
                        monkeyBars: this.playgroundAssets.monkeyBars,
                        seesaw: this.playgroundAssets.seesaw,
                        duckRider: this.playgroundAssets.duckRider,
                        colorFence: this.playgroundAssets.colorFence,
                        goalPost: this.zoneAssets.goalPost,
                        floodlight: this.zoneAssets.floodlight,
                        floodlightLamp: this.zoneAssets.floodlightLamp,
                        chainFence: this.zoneAssets.chainFence,
                        waterTower: this.zoneAssets.waterTower,
                        forklift: this.vehicleAssets.forklift,
                        vanStatic: this.vehicleAssets.deliveryVan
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
                        cliffStrata: this.materials.cliffStrata,
                        plainTarmac: this.materials.plainTarmac,
                        chromeSculpture: this.materials.chromeSculpture,
                        vertexColorPbr: this.materials.vertexColorPbr,
                        vehicleMulti: this.materials.vehicleMulti,
                        corrugatedMetal: this.materials.corrugatedMetal,
                        lampGlow: this.materials.lampGlow,
                        hillFoliage: this.materials.hillFoliage,
                        reeds: this.materials.reeds,
                        willow: this.materials.willow,
                        rowboat: this.materials.rowboat,
                        castIron: this.materials.castIron
                    }
                };
                for (const g of Object.values(this.sceneryBuckets.geos)) {
                    g.computeBoundingSphere();
                }
            }

            const buckets = new Map();
            const dummy = new THREE.Object3D();
            const color = new THREE.Color();

            const addInstRaw = (matKey, geoKey, x, y, z, sx, sy, sz, hexColor, rx = 0, ry = 0, rz = 0, castShadow = true) => {
                const chunk = Math.floor(z / CHUNK_LENGTH);
                const key = `${chunk}:${matKey}:${geoKey}:${castShadow ? 1 : 0}`;
                if (!buckets.has(key)) {
                    buckets.set(key, { matKey, geoKey, castShadow, items: [] });
                }
                buckets.get(key).items.push({ x, y, z, sx, sy, sz, hexColor, rx, ry, rz });
            };
            // Lamp lenses / beacon globes / floodlight faces are separate emissive instances at the same transform
            const GLOW_COMPANIONS = { streetLight: 'streetLightLens', belishaBeacon: 'belishaGlobe', floodlight: 'floodlightLamp' };
            const addInst = (matKey, geoKey, x, y, z, sx, sy, sz, hexColor, rx = 0, ry = 0, rz = 0, castShadow = true) => {
                addInstRaw(matKey, geoKey, x, y, z, sx, sy, sz, hexColor, rx, ry, rz, castShadow);
                const companion = GLOW_COMPANIONS[geoKey];
                if (companion) addInstRaw('lampGlow', companion, x, y, z, sx, sy, sz, 0xffffff, rx, ry, rz, false);
            };

            const rng = createSeededRandom((RIVER_TRACKS.indexOf(track) + 1) * 8191);
            const trackSeed = (RIVER_TRACKS.indexOf(track) + 1) * 1.37;
            const isNearBridge = (z) => this.bridgeZPositions.some(bz => Math.abs(z - bz) < 62);
            const tier1Y = (off) => 7.25 + THREE.MathUtils.clamp((off - 164.0) / (335.0 - 164.0), 0, 1) * (11.5 - 7.25);
            const tier2Y = (off) => 66.0 + THREE.MathUtils.clamp((off - 372.0) / (580.0 - 372.0), 0, 1) * (76.0 - 66.0);

            // Special residential-punctuating zones (~17% coverage, preserving ~83% British village & countryside)
            const isInSpecialZone = (z, side) => {
                const L = COURSE_LAYOUT;
                const inZ = (zone) => zone.side === side && Math.abs(z - zone.z) < zone.half;
                return inZ(L.plaza) || inZ(L.playground1) || inZ(L.playground2) || inZ(L.pitch) || inZ(L.industrial);
            };

            // 1. Heavy Timber Embankment Pilings (every 10m along bank edges, y = 8.4m) + Deep Underwater Pebbles & River Weeds
            for (let z = -1260; z <= raceDistance + 420; z += 10) {
                const pt = profile.getPoint(z);
                for (const side of [-1, 1]) {
                    const px = pt.x + side * 60.5 * pt.right.x;
                    const pz = pt.z + side * 60.5 * pt.right.z;
                    addInst('woodTrim', 'box', px, 2.8, pz, 1.4, 11.0, 1.4, 0x6b472b, 0, pt.heading, 0, false);

                    // Deep underwater riverbed pebbles & aquatic grass strictly beneath the translucent surface (never non-colliding hazards)
                    if (z >= -480 && z <= raceDistance + 280 && (Math.abs(z) % 30 === 0)) {
                        if (rng() > 0.25) {
                            const pLat = 6 + rng() * 46;
                            const pDepthU = 0.5 + (side * pLat) / 120.0;
                            const pBedDepth = -1.40 - Math.pow(Math.sin(pDepthU * Math.PI), 0.68) * 12.60;
                            const pScale = 1.35 + rng() * 0.90;
                            const pCol = (rng() > 0.5) ? 0x5d827a : 0x6b8878;
                            addInst(
                                'cliffStrata', 'rockBoulder',
                                pt.x + side * pLat * pt.right.x,
                                pBedDepth + pScale * 0.14,
                                pt.z + side * pLat * pt.right.z,
                                pScale * 1.25, pScale * 0.58, pScale,
                                pCol, 0, rng() * 6.28, 0, false
                            );
                        }
                        if (rng() > 0.22) {
                            const wLat = 8 + rng() * 44;
                            const wDepthU = 0.5 + (side * wLat) / 120.0;
                            const wBedDepth = -1.40 - Math.pow(Math.sin(wDepthU * Math.PI), 0.68) * 12.60;
                            const maxWeedH = Math.max(1.2, -wBedDepth - 1.2);
                            const weedH = Math.min(maxWeedH, 3.0 + rng() * 2.2);
                            const weedW = 2.0 + rng() * 1.4;
                            const weedCol = (rng() > 0.45) ? 0x2d8a5e : 0x389c68;
                            addInst(
                                'foliageLush', 'riverWeed',
                                pt.x + side * wLat * pt.right.x,
                                wBedDepth - 0.10,
                                pt.z + side * wLat * pt.right.z,
                                weedW, weedH, weedW,
                                weedCol, 0, rng() * 6.28, 0, false
                            );
                        }
                    }
                }
            }

            // 2. Monumental 5-Archetype British Houses (scaled up ~78–92m tall, dwarfing the 48.5m bridge!)
            const spawnBritishHouse = (cx, cy, cz, yaw, archetype, scale = 1.62) => {
                const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
                const s = scale;
                const place = (matKey, geoKey, lx, ly, lz, sx, sy, sz, col, lry = 0, lrx = 0, castShadow = true) => {
                    const wx = cx + (lx * s) * cosY + (lz * s) * sinY;
                    const wz = cz - (lx * s) * sinY + (lz * s) * cosY;
                    addInst(matKey, geoKey, wx, cy + ly * s, wz, sx * s, sy * s, sz * s, col, lrx, yaw + lry, 0, castShadow);
                };

                const arch = (archetype === 5) ? 5 : archetype % 5;
                if (arch === 5) this.pubSites.push({ x: cx, y: cy, z: cz, yaw });

                if (arch === 0) {
                    const W = 72, H = 31, D = 30, roofH = 17;
                    place('brick', 'terraceBox', 0, H / 2, 0, W, H, D, 0xd8a894);
                    place('brick', 'gableWall', 0, H, 0, D, roofH, W, 0xd8a894, Math.PI / 2);
                    place('roofSlate', 'terraceRoof', 0, H - 0.1, 0, D + 1.0, roofH + 0.5, W + 1.2, 0xbec9d6, Math.PI / 2);
                    place('woodTrim', 'box', 0, H - 0.3, D / 2 + 0.5, W + 1.4, 0.9, 1.0, 0x2a313a, 0, 0, false);
                    for (const chx of [-W * 0.42, W * 0.42]) {
                        place('brick', 'lowWallBox', chx, H + roofH * 0.65, -2, 4.6, 12.0, 4.6, 0xd4a490);
                        place('woodTrim', 'cyl', chx, H + roofH * 0.65 + 7.2, -2, 1.8, 2.6, 1.8, 0xb04d2a, 0, 0, false);
                    }
                    const winZ = D / 2 + 0.25;
                    for (const wx of [-28, -17, -6, 6, 17, 28]) {
                        place('windowSash', 'windowPane', wx, 22.5, winZ, 6.2, 7.2, 0.6, 0xffffff, 0, 0, false);
                        place('stone', 'box', wx, 26.6, winZ + 0.15, 7.0, 1.0, 0.9, 0xd8ccb4, 0, 0, false);
                        place('stone', 'box', wx, 18.5, winZ + 0.2, 7.0, 0.9, 1.1, 0xd8ccb4, 0, 0, false);
                    }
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
                    for (const px of [-22, -10, 6, 22]) {
                        place('woodTrim', 'cyl', px, 1.2, winZ + 4.0, 2.4, 2.2, 2.4, 0xb55d3a, 0, 0, false);
                        place('foliageLush', 'bushCluster', px, 2.4, winZ + 4.0, 2.8, 2.4, 2.8, (px % 4 === 0) ? 0xf25c84 : 0xffcc29, 0, 0, false);
                    }
                } else if (arch === 1) {
                    const W = 54, H = 32, D = 32, roofH = 19;
                    place('brick', 'wallBox', 0, 7.8, 0, W, 15.6, D, 0xd8a894);
                    place('stucco', 'wallBox', 0, 23.8, 0, W + 0.2, 16.4, D + 0.2, 0xf2e4bc);
                    place('stucco', 'gableWall', 0, H, 0, D, roofH, W, 0xf2e4bc, Math.PI / 2);
                    place('roofTerracotta', 'gableRoof', 0, H - 0.1, 0, D + 1.0, roofH + 0.5, W + 1.2, 0xd89d7c, Math.PI / 2);

                    place('brick', 'wallBox', -12.5, 7.8, 9.5, 25, 15.6, 19, 0xd8a894);
                    place('stucco', 'wallBox', -12.5, 23.8, 9.5, 25.2, 16.4, 19.2, 0xf2e4bc);
                    place('stucco', 'gableWall', -12.5, H, 9.5, 25.2, roofH * 0.92, 19.2, 0xf2e4bc);
                    place('roofTerracotta', 'dormerRoof', -12.5, H - 0.1, 9.5, 26.4, roofH * 0.96, 20.4, 0xd89d7c);

                    place('brick', 'lowWallBox', -12.5, H + roofH * 0.86, 4.0, 4.4, 10.5, 4.4, 0xd4a490);
                    place('woodTrim', 'cyl', -12.5, H + roofH * 0.86 + 6.2, 4.0, 1.7, 2.4, 1.7, 0xb04d2a, 0, 0, false);

                    place('windowSash', 'windowPane', -12.5, 23.8, 19.3, 6.8, 7.8, 0.6, 0xffffff, 0, 0, false);
                    place('windowSash', 'windowPane', -12.5, 8.2, 19.3, 6.8, 7.8, 0.6, 0xffffff, 0, 0, false);
                    place('windowSash', 'windowPane', 12.5, 23.8, D / 2 + 0.25, 6.8, 7.8, 0.6, 0xffffff, 0, 0, false);
                    place('windowSash', 'windowPane', 16.5, 8.2, D / 2 + 0.25, 6.8, 7.8, 0.6, 0xffffff, 0, 0, false);

                    const doorZ = D / 2 + 0.25;
                    place('doorPanel', 'doorPane', 4.5, 6.2, doorZ, 5.4, 12.2, 0.6, 0xadb8c4, 0, 0, false);
                    place('stone', 'box', 4.5, 13.4, doorZ + 1.8, 10.5, 1.5, 4.8, 0xd6ccb6, 0, 0, false);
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
                    const W = 44, H = 32, D = 30, roofH = 18;
                    place('brick', 'wallBox', 4.0, H / 2, 0, W, H, D, 0xd69b84);
                    place('brick', 'gableWall', 4.0, H, 0, D, roofH, W, 0xd69b84, Math.PI / 2);
                    place('roofTerracotta', 'gableRoof', 4.0, H - 0.1, 0, D + 1.0, roofH + 0.5, W + 1.2, 0xe89c72, Math.PI / 2);

                    place('stucco', 'box', 14.5, H + 5.8, D * 0.27, 8.6, 7.6, 8.2, 0xf2eee6);
                    place('roofTerracotta', 'dormerRoof', 14.5, H + 9.4, D * 0.27, 9.4, 4.6, 8.8, 0xe89c72);
                    place('windowSash', 'windowPane', 14.5, H + 5.8, D * 0.27 + 4.2, 5.6, 5.2, 0.6, 0xffffff, 0, 0, false);

                    place('brick', 'lowWallBox', -12.0, H + roofH * 0.72, -1.0, 4.4, 11.5, 4.4, 0xd0927c);
                    place('woodTrim', 'cyl', -12.0, H + roofH * 0.72 + 6.8, -1.0, 1.7, 2.4, 1.7, 0xb04d2a, 0, 0, false);

                    place('brick', 'garageBox', -27.5, 8.5, 2.0, 22, 17, 24, 0xd69b84);
                    place('brick', 'gableWall', -27.5, 17.0, 2.0, 22, 7.8, 24, 0xd69b84);
                    place('roofTerracotta', 'dormerRoof', -27.5, 16.9, 2.0, 23.2, 8.2, 25.2, 0xe89c72);
                    place('garageDoor', 'garagePane', -27.5, 7.2, 14.2, 14.5, 12.8, 0.6, 0xffffff, 0, 0, false);
                    place('plainTarmac', 'box', -27.5, 0.25, 22.0, 18.0, 0.5, 16.0, 0xffffff, 0, 0, false);

                    const winZ = D / 2 + 0.25;
                    for (const wx of [-4.0, 13.5]) {
                        place('windowSash', 'windowPane', wx, 22.5, winZ, 7.6, 7.0, 0.6, 0xffffff, 0, 0, false);
                        place('stone', 'box', wx, 18.6, winZ + 0.2, 8.2, 0.9, 1.0, 0xd8ccb4, 0, 0, false);
                    }
                    place('doorPanel', 'doorPane', -2.5, 6.2, winZ, 5.4, 12.2, 0.6, 0xf6f6f4, 0, 0, false);
                    place('roofTerracotta', 'dormerRoof', -2.5, 12.6, winZ + 2.4, 11.5, 4.6, 5.4, 0xe89c72, 0, 0, false);
                    place('windowSash', 'windowPane', 13.5, 8.6, winZ, 8.2, 7.4, 0.6, 0xffffff, 0, 0, false);

                    place('brick', 'lowWallBox', -36.5, 3.0, 18.0, 2.0, 6.0, 16.0, 0xd4967e, 0, 0, false);
                    place('brick', 'lowWallBox', 14.0, 3.0, 22.0, 24.0, 6.0, 2.0, 0xd4967e, 0, 0, false);
                    place('stone', 'box', 14.0, 6.3, 22.0, 24.8, 0.9, 2.6, 0xd8ccb4, 0, 0, false);
                } else if (arch === 3) {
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
                    place('woodTrim', 'paddockFence', -13.0, 0.2, winZ + 8.5, 17.0, 4.4, 1.0, 0x9b7048, 0, 0, false);
                    place('woodTrim', 'paddockFence',  13.0, 0.2, winZ + 8.5, 17.0, 4.4, 1.0, 0x9b7048, 0, 0, false);
                    place('foliageLush', 'bushCluster', -16.0, 0.2, winZ + 4.0, 5.5, 4.8, 5.5, 0x4ba03c, 0, 0, false);
                    place('foliageLush', 'bushCluster',  16.0, 0.2, winZ + 4.0, 5.5, 4.8, 5.5, 0x4ba03c, 0, 0, false);
                } else if (arch === 5) {
                    // The village pub: whitewashed, slate roof, black timber framing, bay windows, hanging sign, glowing lanterns
                    const W = 62, H = 31, D = 32, roofH = 17;
                    const winZ = D / 2 + 0.25;
                    place('stucco', 'wallBox', 0, H / 2, 0, W, H, D, 0xf3ede0);
                    place('stucco', 'gableWall', 0, H, 0, D, roofH, W, 0xf3ede0, Math.PI / 2);
                    place('roofSlate', 'gableRoof', 0, H - 0.1, 0, D + 1.0, roofH + 0.5, W + 1.2, 0xaebbc9, Math.PI / 2);
                    for (const bx of [-27, -18, -9, 0, 9, 18, 27]) {
                        place('woodTrim', 'box', bx, 23.6, winZ + 0.05, 1.0, 14.4, 0.5, 0x2a2118, 0, 0, false);
                    }
                    place('woodTrim', 'box', 0, 16.4, winZ + 0.05, W + 0.6, 1.0, 0.5, 0x2a2118, 0, 0, false);
                    place('woodTrim', 'box', 0, 30.3, winZ + 0.05, W + 0.6, 1.0, 0.5, 0x2a2118, 0, 0, false);
                    for (const wx of [-22.5, -4.5, 4.5, 22.5]) {
                        place('windowSash', 'windowPane', wx, 23.5, winZ + 0.1, 6.4, 7.4, 0.6, 0xffffff, 0, 0, false);
                    }
                    place('doorPanel', 'doorPane', 0, 6.2, winZ, 5.8, 12.2, 0.6, 0x1f4a35, 0, 0, false);
                    place('roofSlate', 'dormerRoof', 0, 12.8, winZ + 2.0, 9.6, 4.2, 4.8, 0xaebbc9, 0, 0, false);
                    for (const bx of [-17, 17]) {
                        place('stucco', 'box', bx, 6.4, winZ + 2.0, 18, 12.2, 4.2, 0xf3ede0, 0, 0, false);
                        place('windowSash', 'windowPane', bx - 4.2, 7.0, winZ + 4.15, 7.4, 7.6, 0.6, 0xffffff, 0, 0, false);
                        place('windowSash', 'windowPane', bx + 4.2, 7.0, winZ + 4.15, 7.4, 7.6, 0.6, 0xffffff, 0, 0, false);
                        place('roofSlate', 'dormerRoof', bx, 12.6, winZ + 2.0, 19.0, 3.4, 5.6, 0xaebbc9, 0, 0, false);
                    }
                    // Hanging baskets either side of the door
                    place('foliageLush', 'bushCluster', -7.2, 9.6, winZ + 1.4, 2.6, 2.0, 2.6, 0xf25c84, 0, 0, false);
                    place('foliageLush', 'bushCluster', 7.2, 9.6, winZ + 1.4, 2.6, 2.0, 2.6, 0xffcc29, 0, 0, false);
                    for (const cx of [-W * 0.38, W * 0.38]) {
                        place('brick', 'lowWallBox', cx, H + roofH * 0.68, -1, 4.6, 12.0, 4.6, 0xd0947e);
                        place('woodTrim', 'cyl', cx, H + roofH * 0.68 + 7.2, -1, 1.8, 2.6, 1.8, 0xb04d2a, 0, 0, false);
                    }
                    // Hanging pub sign on a wrought bracket
                    place('woodTrim', 'box', 24, 21.4, winZ + 3.6, 0.6, 0.6, 7.2, 0x1c1c1c, 0, 0, false);
                    place('woodTrim', 'box', 24, 17.9, winZ + 5.6, 0.5, 5.8, 6.0, 0x1f4a35, 0, 0, false);
                    place('woodTrim', 'box', 24.32, 17.9, winZ + 5.6, 0.2, 3.2, 3.6, 0xe6c24a, 0, 0, false);
                    place('woodTrim', 'box', 23.68, 17.9, winZ + 5.6, 0.2, 3.2, 3.6, 0xe6c24a, 0, 0, false);
                    // Warm wall lanterns either side of the door (emissive: follow the atmosphere engine)
                    for (const lx of [-4.4, 4.4]) {
                        place('lampGlow', 'streetLightLens', lx, 12.4 - 19.75 * 0.45, winZ + 1.2, 0.45, 0.45, 0.45, 0xffffff, 0, 0, false);
                    }
                    // Forecourt: low stone walls (gap for the drive) and picnic tables
                    place('stone', 'lowWallBox', -17, 2.2, winZ + 13, 20, 4.4, 2.0, 0xdcd2b8, 0, 0, false);
                    place('stone', 'lowWallBox', 17, 2.2, winZ + 13, 20, 4.4, 2.0, 0xdcd2b8, 0, 0, false);
                    for (const tx of [-14, 14]) {
                        place('woodTrim', 'box', tx, 3.5, winZ + 8, 8.4, 0.6, 4.2, 0x8a6240, 0, 0, false);
                        place('woodTrim', 'box', tx, 2.0, winZ + 5.2, 8.4, 0.5, 1.4, 0x7a5535, 0, 0, false);
                        place('woodTrim', 'box', tx, 2.0, winZ + 10.8, 8.4, 0.5, 1.4, 0x7a5535, 0, 0, false);
                        place('woodTrim', 'box', tx - 2.8, 1.75, winZ + 8, 0.8, 3.5, 4.8, 0x5d3d24, 0, 0, false);
                        place('woodTrim', 'box', tx + 2.8, 1.75, winZ + 8, 0.8, 3.5, 4.8, 0x5d3d24, 0, 0, false);
                    }
                } else {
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
                    place('stucco', 'box', -14.5, 7.2, winZ + 2.0, 10.6, 11.4, 4.2, 0xf0ede6);
                    place('windowSash', 'windowPane', -14.5, 7.6, winZ + 4.15, 8.4, 7.4, 0.6, 0xffffff, 0, 0, false);
                    place('roofSlate', 'dormerRoof', -14.5, 13.0, winZ + 2.0, 11.4, 3.8, 5.2, 0xb6c4d4, 0, 0, false);

                    place('doorPanel', 'doorPane', 0, 6.2, winZ, 5.4, 12.2, 0.6, doorCol, 0, 0, false);
                    place('roofSlate', 'dormerRoof', 0, 12.8, winZ + 2.0, 9.2, 4.2, 4.8, 0xb6c4d4, 0, 0, false);
                    place('windowSash', 'windowPane', 14.5, 8.6, winZ, 6.4, 7.2, 0.6, 0xffffff, 0, 0, false);

                    place('stone', 'lowWallBox', -14.5, 2.4, winZ + 8.5, 18.0, 4.8, 2.2, 0xdcd2b8, 0, 0, false);
                    place('stone', 'lowWallBox',  14.5, 2.4, winZ + 8.5, 18.0, 4.8, 2.2, 0xdcd2b8, 0, 0, false);
                    place('foliageLush', 'bushCluster', -15.0, 0.2, winZ + 5.2, 5.8, 4.8, 5.8, 0x459436, 0, 0, false);
                }
            };

            // 3. Towering Sculpted Low-Poly Trees (90m–160m tall!)
            const spawnLowPolyTree = (x, y, z, scale, variant) => {
                if (variant === 0) {
                    addInst('woodTrim', 'trunkFlared', x, y + scale * 0.45, z, scale * 0.28, scale * 0.95, scale * 0.28, 0x6f4b2f);
                    addInst('foliageLush', 'multiCrown', x, y + scale * 1.15, z, scale * 1.45, scale * 1.38, scale * 1.45, 0x56b242, 0, rng() * 6.28, 0);
                } else if (variant === 1) {
                    addInst('woodTrim', 'trunkFlared', x, y + scale * 0.35, z, scale * 0.24, scale * 0.72, scale * 0.24, 0x6b472b);
                    addInst('foliageLush', 'teardropConifer', x, y + scale * 0.70, z, scale * 1.18, scale * 1.28, scale * 1.18, 0xa8cf38, 0, rng() * 6.28, 0);
                } else if (variant === 2) {
                    addInst('woodTrim', 'trunkFlared', x, y + scale * 0.32, z, scale * 0.25, scale * 0.70, scale * 0.25, 0x694529);
                    addInst('foliage', 'cone', x, y + scale * 0.85, z, scale * 1.24, scale * 0.92, scale * 1.24, 0x3b8434);
                    addInst('foliage', 'cone', x, y + scale * 1.30, z, scale * 0.98, scale * 0.84, scale * 0.98, 0x45943c);
                    addInst('foliage', 'cone', x, y + scale * 1.72, z, scale * 0.72, scale * 0.74, scale * 0.72, 0x52a648);
                    addInst('foliage', 'cone', x, y + scale * 2.10, z, scale * 0.46, scale * 0.62, scale * 0.46, 0x5fb854);
                } else {
                    const crownCol = (rng() > 0.35) ? 0x62bd46 : 0xe4b534;
                    addInst('woodTrim', 'trunkFlared', x, y + scale * 0.45, z, scale * 0.28, scale * 0.95, scale * 0.28, 0x765032);
                    addInst('foliageLush', 'multiCrown', x, y + scale * 1.15, z, scale * 1.38, scale * 1.34, scale * 1.38, crownCol, 0, rng() * 6.28, 0);
                }
            };

            let tier1HouseCount = 0;
            // 4. Populate Residential Countryside + Connected Driveways, Street Lights, Towpath Furniture & Cliff Boulders
            for (let z = -1260; z <= raceDistance + 520; z += 156) {
                if (isNearBridge(z) || Math.abs(z + 460) < 62) continue;
                const pt = profile.getPoint(z);

                for (const side of [-1, 1]) {
                    const riverFaceYaw = (side === -1) ? (pt.heading + Math.PI / 2) : (pt.heading - Math.PI / 2);
                    const inZone = isInSpecialZone(z, side);

                    // Tier 1 Grand British Houses (~1.62x bigger, offset 216..244m, connected to front sidewalk by driveway)
                    if (!inZone && rng() > 0.14) {
                        const off1 = 216 + rng() * 28;
                        const hx = pt.x + side * off1 * pt.right.x;
                        const hz = pt.z + side * off1 * pt.right.z;
                        const hy = tier1Y(off1) - 0.15;
                        let arch = Math.floor(rng() * 5);
                        if ((tier1HouseCount++ % 11) === 5) arch = 5; // the village pub (no extra rng() draws)
                        spawnBritishHouse(hx, hy, hz, riverFaceYaw + (rng() - 0.5) * 0.08, arch, 1.62);

                        // Driveway / garden path connecting front gate (164m) straight to house
                        const pathMid = (164 + off1 - 24) * 0.5;
                        const pathLen = Math.max(12, off1 - 24 - 162);
                        addInst(
                            'plainTarmac', 'box',
                            pt.x + side * pathMid * pt.right.x, tier1Y(pathMid) + 0.06, pt.z + side * pathMid * pt.right.z,
                            14.0, 0.35, pathLen, 0xffffff, 0, riverFaceYaw, 0, false
                        );
                    }

                    // Towering Multi-Lobe Trees beside Tier 1 Houses (90m–140m tall!)
                    for (let ti = 0; ti < 2; ti++) {
                        if (rng() > 0.14) {
                            const txOff = 182 + rng() * 140;
                            const tz = z + 56 + ti * 38 + (rng() - 0.5) * 18;
                            if (!isNearBridge(tz) && Math.abs(tz + 460) >= 62 && !isInSpecialZone(tz, side)) {
                                const tPt = profile.getPoint(tz);
                                spawnLowPolyTree(
                                    tPt.x + side * txOff * tPt.right.x,
                                    tier1Y(txOff) - 0.15,
                                    tPt.z + side * txOff * tPt.right.z,
                                    44.0 + rng() * 24.0,
                                    Math.floor(rng() * 4)
                                );
                            }
                        }
                    }

                    // Craggy Limestone Boulders at Cliff 1 base
                    if (rng() > 0.35) {
                        const brZ = z + (rng() - 0.5) * 70;
                        const brPt = profile.getPoint(brZ);
                        const brOff = 328 + rng() * 16;
                        const bScale = 12.0 + rng() * 11.0;
                        addInst(
                            'cliffStrata', 'rockBoulder',
                            brPt.x + side * brOff * brPt.right.x, tier1Y(brOff) + bScale * 0.32, brPt.z + side * brOff * brPt.right.z,
                            bScale * 1.25, bScale * 0.85, bScale, 0xd8c6aa, 0, rng() * 6.28, 0, false
                        );
                    }

                    // Tall Arching British Street Lights flanking BOTH kerbs of the Asphalt Road
                    for (const lOff of [0, 78]) {
                        const slZ = z + lOff;
                        if (isNearBridge(slZ) || Math.abs(slZ + 460) < 55) continue;
                        const slPt = profile.getPoint(slZ);
                        addInst(
                            'castIron', 'streetLight',
                            slPt.x + side * 154.5 * slPt.right.x, 7.25, slPt.z + side * 154.5 * slPt.right.z,
                            1.0, 1.0, 1.0, 0xffffff, 0, (side === -1) ? slPt.heading : (slPt.heading + Math.PI), 0, false
                        );
                        if (lOff === 0) {
                            addInst(
                                'castIron', 'streetLight',
                                slPt.x + side * 101.8 * slPt.right.x, 7.22, slPt.z + side * 101.8 * slPt.right.z,
                                1.0, 1.0, 1.0, 0xffffff, 0, (side === -1) ? (slPt.heading + Math.PI) : slPt.heading, 0, false
                            );
                        }
                    }

                    // Riverside Wooden Park Benches (models/bench.glb at 200% increased scale = 10.0 on grass verge facing river)
                    const benchZ = z + 32;
                    if (!isNearBridge(benchZ) && Math.abs(benchZ + 460) >= 62) {
                        const benchPt = profile.getPoint(benchZ);
                        const benchYaw = (side === -1) ? (benchPt.heading + Math.PI / 2) : (benchPt.heading - Math.PI / 2);
                        this.benchTransforms.push({
                            x: benchPt.x + side * 91.5 * benchPt.right.x,
                            y: 7.22,
                            z: benchPt.z + side * 91.5 * benchPt.right.z,
                            yaw: benchYaw,
                            scale: 10.0
                        });
                    }

                    for (let fb = 0; fb < 2; fb++) {
                        const fz = z + 72 + fb * 54;
                        if (isNearBridge(fz) || Math.abs(fz - 96) < 22) continue;
                        const fPt = profile.getPoint(fz);
                        const fOff = 94.0 + rng() * 4.5;
                        const fx = fPt.x + side * fOff * fPt.right.x;
                        const fzW = fPt.z + side * fOff * fPt.right.z;
                        addInst('foliageLush', 'bushCluster', fx, 7.0, fzW, 5.2 + rng() * 2.5, 4.6 + rng() * 2.0, 5.2 + rng() * 2.5, 0x4ca23c, 0, rng() * 6, 0, false);
                        if (rng() > 0.35) {
                            const fCol = (rng() > 0.5) ? 0xffd026 : 0xf45d88;
                            addInst('woodTrim', 'crown', fx + side * 2.6, 7.9, fzW + 2.5, 1.5, 1.3, 1.5, fCol, 0, 0, 0, false);
                        }
                    }

                    // Tier 2 Upper Meadow Cottages (offset 435..525m, y = 66..76m, scaled 1.48x!)
                    if (rng() > 0.28) {
                        const off2 = 435 + rng() * 88;
                        const tz2 = z + 42 + (rng() - 0.5) * 32;
                        const pt2 = profile.getPoint(tz2);
                        const yaw2 = (side === -1) ? (pt2.heading + Math.PI / 2) : (pt2.heading - Math.PI / 2);
                        spawnBritishHouse(
                            pt2.x + side * off2 * pt2.right.x,
                            tier2Y(off2) - 0.15,
                            pt2.z + side * off2 * pt2.right.z,
                            yaw2 + (rng() - 0.5) * 0.22,
                            Math.floor(rng() * 5),
                            1.48
                        );
                    }

                    // Tier 2 Giant Trees + Paddock Fence Segments (105..160m tall!)
                    for (let t2i = 0; t2i < 2; t2i++) {
                        if (rng() > 0.18) {
                            const t2Off = 392 + rng() * 175;
                            const t2Z = z - 32 + t2i * 68 + (rng() - 0.5) * 24;
                            const t2Pt = profile.getPoint(t2Z);
                            spawnLowPolyTree(
                                t2Pt.x + side * t2Off * t2Pt.right.x,
                                tier2Y(t2Off) - 0.15,
                                t2Pt.z + side * t2Off * t2Pt.right.z,
                                52.0 + rng() * 26.0,
                                Math.floor(rng() * 4)
                            );
                        }
                    }

                    if (rng() > 0.35) {
                        const fzRim = z + 24;
                        const rimPt = profile.getPoint(fzRim);
                        const cliffWave = (side === -1)
                            ? (Math.sin(fzRim * 0.0045 + trackSeed) * 12.0 + Math.cos(fzRim * 0.013) * 5.5)
                            : (Math.sin(fzRim * 0.0042 + trackSeed + 2.1) * 12.0 + Math.cos(fzRim * 0.012 + 1.1) * 5.5);
                        const rimOff = 378.0 + cliffWave;
                        addInst(
                            'woodTrim', 'paddockFence',
                            rimPt.x + side * rimOff * rimPt.right.x,
                            66.15,
                            rimPt.z + side * rimOff * rimPt.right.z,
                            28.0, 6.2, 2.5,
                            0xc69866,
                            0, rimPt.heading + Math.PI / 2, 0, false
                        );
                    }

                    // Distant Hilltop Trees on Upper Bluff / Horizon Hills (offset 675..960m, y ~ 144..185m)
                    if (rng() > 0.35) {
                        const t3Off = 675 + rng() * 280;
                        const t3Z = z + (rng() - 0.5) * 45;
                        const t3Pt = profile.getPoint(t3Z);
                        const ty3 = 143.0 + ((t3Off - 645) / 360) * 38.0;
                        spawnLowPolyTree(
                            t3Pt.x + side * t3Off * t3Pt.right.x,
                            ty3,
                            t3Pt.z + side * t3Off * t3Pt.right.z,
                            56.0 + rng() * 28.0,
                            Math.floor(rng() * 4)
                        );
                    }
                }
            }

            // 5. Iconic Rounded Distant Green Hill Domes & Cotswold Stone Watchtowers on Tier-2 Bluffs
            for (const [hz, side, hOff, rad, height] of [
                [780, -1, 880, 265, 195],
                [1520, 1, 950, 285, 210],
                [2350, -1, 920, 275, 200],
                [3150, 1, 980, 295, 215],
                [3980, -1, 900, 270, 195]
            ]) {
                const hp = profile.getPoint(hz);
                const hx = hp.x + side * hOff * hp.right.x;
                const hzW = hp.z + side * hOff * hp.right.z;
                addInst('hillFoliage', 'crown', hx, 138 + height * 0.28, hzW, rad, height, rad, 0x4ca23f, 0, 0, 0, false);
                addInst('hillFoliage', 'crown', hx + side * 75 * hp.right.x + 95 * hp.tangent.x, 130 + height * 0.20, hzW + side * 75 * hp.right.z + 95 * hp.tangent.z, rad * 0.72, height * 0.74, rad * 0.72, 0x57b547, 0, 0, 0, false);
            }

            for (const [twZ, side, twOff] of [[1650, -1, 445], [3360, 1, 455]]) {
                const twPt = profile.getPoint(twZ);
                const tx = twPt.x + side * twOff * twPt.right.x;
                const tz = twPt.z + side * twOff * twPt.right.z;
                const ty = tier2Y(twOff) - 0.5;
                addInst('stone', 'cyl', tx, ty + 38, tz, 28, 76, 28, 0xf2ece0, 0, 0, 0, true);
                addInst('stone', 'cyl', tx, ty + 78, tz, 34, 12, 34, 0xe8e0cf, 0, 0, 0, true);
                addInst('woodTrim', 'cyl', tx, ty + 98, tz, 1.4, 30, 1.4, 0xf5f5f5, 0, 0, 0, false);
                addInst('bunting', 'pennant', tx + 5.5, ty + 112, tz, 13.0, 9.0, 1.0, 0xf42941, 0, Math.PI / 2, 0, false);
            }

            // 5b. Showcase Wooden Benches near Start Grid + Lush Rear-Bend Woodland Screen (concealing distant river end behind curves & hills)
            for (const sz of [96]) {
                const sPt = profile.getPoint(sz);
                for (const side of [-1, 1]) {
                    const sYaw = (side === -1) ? (sPt.heading + Math.PI / 2) : (sPt.heading - Math.PI / 2);
                    this.benchTransforms.push({
                        x: sPt.x + side * 91.5 * sPt.right.x,
                        y: 7.22,
                        z: sPt.z + side * 91.5 * sPt.right.z,
                        yaw: sYaw,
                        scale: 10.0
                    });
                }
            }
            const rearTrackIdx = Math.max(0, RIVER_TRACKS.indexOf(track));
            const outerRearSide = (rearTrackIdx % 2 === 0) ? -1 : 1;
            for (const hz of [-620, -900]) {
                const rHp = profile.getPoint(hz);
                const rHx = rHp.x + outerRearSide * 740 * rHp.right.x;
                const rHz = rHp.z + outerRearSide * 740 * rHp.right.z;
                addInst('hillFoliage', 'crown', rHx, 142 + 210 * 0.28, rHz, 285, 210, 285, 0x4ca23f, 0, 0, 0, false);
            }
            for (let rz = -560; rz >= -1120; rz -= 72) {
                const rPt = profile.getPoint(rz);
                for (let k = 0; k < 2; k++) {
                    const tOff = 185 + rng() * 140;
                    spawnLowPolyTree(
                        rPt.x + outerRearSide * tOff * rPt.right.x,
                        tier1Y(tOff) - 0.15,
                        rPt.z + outerRearSide * tOff * rPt.right.z,
                        48.0 + rng() * 26.0,
                        Math.floor(rng() * 4)
                    );
                }
            }

            // 6. Red & White Racing Barriers near Start, Bridges & Finish (clear of bridge ramps)
            const barrierZones = [[-60, 160], [COURSE_LAYOUT.bridges[0] - 110, COURSE_LAYOUT.bridges[0] + 110], [COURSE_LAYOUT.bridges[1] - 110, COURSE_LAYOUT.bridges[1] + 110], [raceDistance - 160, raceDistance + 80]];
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

            // 7. Fixed Riverside Sponsor & Regatta Hoardings (ALL support posts & bunting poles behind backing board -> zero banner clipping!)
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

                    // Backing board at 63.8m (x-thickness 1.4 -> 63.1..64.5m); support posts behind at 65.05m!
                    addInst('woodTrim', 'sidingBackBox', bx, 7.2 + bannerH / 2, bz, 1.4, bannerH, bannerLen, 0x7c5434, 0, pt.heading, 0, true);
                    const postOff = off + 1.25;
                    for (const pzOff of [-bannerLen * 0.45, 0, bannerLen * 0.45]) {
                        const pxS = pt.x + side * postOff * pt.right.x + pzOff * pt.tangent.x;
                        const pzS = pt.z + side * postOff * pt.right.z + pzOff * pt.tangent.z;
                        addInst('woodTrim', 'box', pxS, 7.2 + bannerH * 0.48, pzS, 1.2, bannerH + 1.4, 1.4, 0x5d3d24, 0, pt.heading, 0, false);
                    }

                    // Crisp textured banner strictly in front at 62.95m (unobstructed!)
                    const faceOff = off - 0.85;
                    const matIdx = Math.abs(Math.floor((z + 120) / 56) + (side > 0 ? 3 : 0)) % this.sidingBannerMats.length;
                    const face = new THREE.Mesh(this.sidingSharedGeos.bannerGeo, this.sidingBannerMats[matIdx]);
                    face.position.set(pt.x + side * faceOff * pt.right.x, 7.2 + bannerH / 2, pt.z + side * faceOff * pt.right.z);
                    face.rotation.y = pt.heading + ((side === -1) ? (Math.PI / 2) : (-Math.PI / 2));
                    this.sidingsGroup.add(face);

                    // 21m Wooden bunting pole cleanly behind banners at 64.95m + overhead pennants
                    const poleZ = z - 28;
                    const poleOff = off + 1.15;
                    const pPt = profile.getPoint(poleZ);
                    const px = pPt.x + side * poleOff * pPt.right.x;
                    const pz = pPt.z + side * poleOff * pPt.right.z;
                    addInst('woodTrim', 'cyl', px, 7.2 + 10.5, pz, 0.95, 21.0, 0.95, 0x7c5434, 0, 0, 0, false);

                    const nextPt = profile.getPoint(poleZ + 56);
                    const nx = nextPt.x + side * poleOff * nextPt.right.x;
                    const nz = nextPt.z + side * poleOff * nextPt.right.z;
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

            // 8. Roadside Zebra Crossings, Traffic Lights, Belisha Beacons, Traffic Cones, K6 Phone Boxes & Moving Vehicles
            const L = COURSE_LAYOUT;
            const crossingSpecs = [
                [L.plaza.z, L.plaza.side], [L.playground1.z, L.playground1.side], [L.playground2.z, L.playground2.side],
                [L.pitch.z, L.pitch.side], [L.industrial.z, L.industrial.side],
                [L.bridges[0] - 65, -1], [L.bridges[0] + 65, 1],
                [L.bridges[1] - 65, -1], [L.bridges[1] + 65, 1]
            ];
            crossingSpecs.forEach(([cz, side], cIdx) => {
                const cPt = profile.getPoint(cz);
                const kerbSideRot = (side === -1) ? cPt.heading : (cPt.heading + Math.PI);

                // Painted white zebra crossing bars across 107..149m
                for (let s = -3; s <= 3; s++) {
                    const sx = cPt.x + side * 128.0 * cPt.right.x + s * 4.2 * cPt.tangent.x;
                    const sz = cPt.z + side * 128.0 * cPt.right.z + s * 4.2 * cPt.tangent.z;
                    addInst('woodTrim', 'box', sx, 7.31, sz, 42.0, 0.12, 2.0, 0xf6f8fa, 0, cPt.heading, 0, false);
                }

                // Pair of striped Belisha Beacons + Cantilever Traffic Light Signal
                for (const bOff of [102.2, 153.8]) {
                    addInst(
                        'vertexColorPbr', 'belishaBeacon',
                        cPt.x + side * bOff * cPt.right.x + 12 * cPt.tangent.x,
                        7.25,
                        cPt.z + side * bOff * cPt.right.z + 12 * cPt.tangent.z,
                        1.0, 1.0, 1.0, 0xffffff, 0, 0, 0, false
                    );
                }
                const tlOff = 154.6;
                const tlZ = cz - 14.0;
                const tlPt = profile.getPoint(tlZ);
                const tlX = tlPt.x + side * tlOff * tlPt.right.x;
                const tlW = tlPt.z + side * tlOff * tlPt.right.z;
                addInst('vertexColorPbr', 'trafficLight', tlX, 7.25, tlW, 1.0, 1.0, 1.0, 0xffffff, 0, kerbSideRot, 0, false);
                // Signal arm extends 6.4m into road toward center
                const headOff = 154.6 - 6.4;
                this.trafficLights.push({
                    z: cz,
                    side,
                    phase: cIdx * 3.1,
                    isGreen: true,
                    hx: tlPt.x + side * headOff * tlPt.right.x,
                    hz: tlPt.z + side * headOff * tlPt.right.z,
                    heading: tlPt.heading
                });
            });

            // Build animated Red / Amber / Green Traffic Light Lens Spheres in trafficGroup
            if (this.trafficLights.length > 0) {
                if (!this.bulbAssets) {
                    this.bulbAssets = {
                        geo: new THREE.SphereGeometry(0.68, 8, 6),
                        mat: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
                    };
                }
                const makeBulbInst = (yOff) => {
                    const im = new THREE.InstancedMesh(this.bulbAssets.geo, this.bulbAssets.mat, this.trafficLights.length);
                    im.frustumCulled = false;
                    for (let i = 0; i < this.trafficLights.length; i++) {
                        const tl = this.trafficLights[i];
                        dummy.position.set(tl.hx, yOff, tl.hz);
                        dummy.rotation.set(0, tl.heading, 0);
                        dummy.scale.set(1, 1, 2.9);
                        dummy.updateMatrix();
                        im.setMatrixAt(i, dummy.matrix);
                    }
                    im.instanceMatrix.needsUpdate = true;
                    this.trafficGroup.add(im);
                    return im;
                };
                this.trafficLightBulbMeshes = {
                    redMesh: makeBulbInst(7.25 + 16.9),
                    amberMesh: makeBulbInst(7.25 + 15.2),
                    greenMesh: makeBulbInst(7.25 + 13.5)
                };
            }

            // Roadwork Cones & British K6 Telephone / Royal Mail Post Boxes at Key Corners
            for (const [cz, side] of [[820, 1], [1410, -1], [2240, -1], [2760, 1], [3380, -1]]) {
                const pt = profile.getPoint(cz);
                for (let k = 0; k < 5; k++) {
                    const cxC = pt.x + side * 106.2 * pt.right.x + (k * 6.5 - 12) * pt.tangent.x;
                    const czC = pt.z + side * 106.2 * pt.right.z + (k * 6.5 - 12) * pt.tangent.z;
                    addInst('vertexColorPbr', 'trafficCone', cxC, 7.26, czC, 1.1, 1.1, 1.1, 0xffffff, 0, 0, 0, false);
                }
                const gapZ = Math.round((cz + 1260 - 78) / 156) * 156 - 1260 + 78;
                const boxPt = profile.getPoint(gapZ);
                const boxFaceYaw = (side === -1) ? (boxPt.heading + Math.PI / 2) : (boxPt.heading - Math.PI / 2);
                const kbX = boxPt.x + side * 164.5 * boxPt.right.x - boxPt.tangent.x * 12;
                const kbZ = boxPt.z + side * 164.5 * boxPt.right.z - boxPt.tangent.z * 12;
                const pbX = boxPt.x + side * 164.5 * boxPt.right.x + boxPt.tangent.x * 8;
                const pbZ = boxPt.z + side * 164.5 * boxPt.right.z + boxPt.tangent.z * 8;
                addInst('vertexColorPbr', 'phoneBox', kbX, 7.25, kbZ, 1.0, 1.0, 1.0, 0xffffff, 0, boxFaceYaw, 0, true);
                addInst('vertexColorPbr', 'postBox', pbX, 7.25, pbZ, 1.0, 1.0, 1.0, 0xffffff, 0, boxFaceYaw, 0, false);
            }

            // Moving British Cars & Delivery Vans (36 rounded metallic 200%-scale vehicles obeying UK keep-left lanes & traffic signals!)
            const vTypes = ['miniCooper', 'bubbleCar', 'estateCar', 'deliveryVan'];
            const carBuckets = [[], [], [], []];
            for (const side of [-1, 1]) {
                for (const dir of [-1, 1]) {
                    // UK left-hand lane assignment:
                    // Side -1 (-right): +dir travels outer (140m), -dir travels inner (116m)
                    // Side +1 (+right): +dir travels inner (116m), -dir travels outer (140m)
                    const laneOff = ((side === -1 && dir > 0) || (side === 1 && dir < 0)) ? 140.0 : 116.0;
                    for (let k = 0; k < 9; k++) {
                        const typeIdx = (k + (side > 0 ? 1 : 0) + (dir > 0 ? 2 : 0)) % 4;
                        const zPos = -820 + k * 595 + (dir > 0 ? 0 : 250) + (side > 0 ? 110 : 0);
                        carBuckets[typeIdx].push({
                            typeIdx,
                            side,
                            dir,
                            laneOff,
                            z: zPos,
                            baseSpeed: 28 + ((k * 7) % 14),
                            speed: 28 + ((k * 7) % 14),
                            scale: (typeIdx === 3) ? 1.02 : 1.0
                        });
                    }
                }
            }
            this.vehicleInstMeshes = vTypes.map((key, tIdx) => {
                const list = carBuckets[tIdx];
                const im = new THREE.InstancedMesh(this.vehicleAssets[key], this.materials.vehicleMulti, list.length);
                im.castShadow = true;
                im.receiveShadow = true;
                im.frustumCulled = false;
                list.forEach((car, idx) => {
                    car.instMesh = im;
                    car.instIdx = idx;
                    this.trafficItems.push(car);
                });
                this.trafficGroup.add(im);
                return im;
            });
            this.updateTraffic(0.016, 0);

            // 9. SPECIAL ZONE 1: Silver Low-Poly Dormouse Statue Plaza (side = -1, COURSE_LAYOUT.plaza.z)
            {
                const dZ = COURSE_LAYOUT.plaza.z;
                const dPt = profile.getPoint(dZ);
                const pYaw = dPt.heading + Math.PI / 2;
                const cX = dPt.x - 228.0 * dPt.right.x;
                const cZ = dPt.z - 228.0 * dPt.right.z;
                const pY = tier1Y(228.0);

                // Stepped Cotswold stone plaza floor & connector path from front sidewalk (164m -> 228m)
                addInst('stone', 'lowWallBox', dPt.x - 194 * dPt.right.x, tier1Y(194), dPt.z - 194 * dPt.right.z, 34, 0.7, 70, 0xd8ceb6, 0, pYaw, 0, false);
                addInst('stone', 'lowWallBox', cX, pY + 0.5, cZ, 118, 1.4, 136, 0xdcd2bc, 0, pYaw, 0, false);

                // Stepped monumental pedestal + gleaming Silver Metallic Low-Poly Dormouse Sculpture!
                addInst('stone', 'cyl', cX, pY + 2.8, cZ, 52, 4.0, 52, 0xe8dfc8, 0, pYaw, 0, true);
                addInst('stone', 'cyl', cX, pY + 7.2, cZ, 40, 5.2, 40, 0xf2ead6, 0, pYaw, 0, true);
                addInst('chromeSculpture', 'dormouseBody', cX, pY + 9.6, cZ, 46, 46, 46, 0xffffff, 0, pYaw, 0, true);
                addInst('vertexColorPbr', 'dormouseEyes', cX, pY + 9.6, cZ, 46, 46, 46, 0xffffff, 0, pYaw, 0, false);

                // Surrounding garden beds, village noticeboard, picnic benches & red K6 phone/post boxes
                for (const dzOff of [-52, 52]) {
                    const bx = cX + dzOff * dPt.tangent.x, bz = cZ + dzOff * dPt.tangent.z;
                    addInst('foliageLush', 'bushCluster', bx + 28 * dPt.right.x, pY + 0.5, bz + 28 * dPt.right.z, 9.0, 7.5, 9.0, 0x4ca23c, 0, 0, 0, false);
                    addInst('vertexColorPbr', 'picnicTable', bx - 26 * dPt.right.x, pY + 1.0, bz - 26 * dPt.right.z, 1.4, 1.4, 1.4, 0xffffff, 0, pYaw, 0, true);
                }
                addInst('vertexColorPbr', 'noticeBoard', dPt.x - 170 * dPt.right.x + 28 * dPt.tangent.x, tier1Y(170), dPt.z - 170 * dPt.right.z + 28 * dPt.tangent.z, 1.4, 1.4, 1.4, 0xffffff, 0, pYaw, 0, true);
                addInst('vertexColorPbr', 'phoneBox', dPt.x - 170 * dPt.right.x - 42 * dPt.tangent.x, tier1Y(170), dPt.z - 170 * dPt.right.z - 42 * dPt.tangent.z, 1.0, 1.0, 1.0, 0xffffff, 0, pYaw, 0, true);
                addInst('vertexColorPbr', 'postBox', dPt.x - 170 * dPt.right.x - 24 * dPt.tangent.x, tier1Y(170), dPt.z - 170 * dPt.right.z - 24 * dPt.tangent.z, 1.0, 1.0, 1.0, 0xffffff, 0, pYaw, 0, false);
            }

            // 10. SPECIAL ZONES 2 & 5: British Village Playgrounds (COURSE_LAYOUT.playground1 / playground2)
            for (const [pgZ, pSide] of [[COURSE_LAYOUT.playground1.z, 1], [COURSE_LAYOUT.playground2.z, -1]]) {
                const pgPt = profile.getPoint(pgZ);
                const pYaw = (pSide === -1) ? (pgPt.heading + Math.PI / 2) : (pgPt.heading - Math.PI / 2);
                const offC = 228.0;
                const cx = pgPt.x + pSide * offC * pgPt.right.x;
                const cz = pgPt.z + pSide * offC * pgPt.right.z;
                const py = tier1Y(offC);

                // Warm sunlit safety-bark / woodchip play court + footpath to road
                addInst('woodTrim', 'lowWallBox', pgPt.x + pSide * 174 * pgPt.right.x, tier1Y(174), pgPt.z + pSide * 174 * pgPt.right.z, 26, 0.5, 34, 0xd8ceb6, 0, pYaw, 0, false);
                addInst('woodTrim', 'lowWallBox', cx, py + 0.35, cz, 128, 0.8, 168, 0xdcb474, 0, pYaw, 0, false);

                // Rainbow Picket Fence perimeter
                for (let fzOff = -78; fzOff <= 78; fzOff += 22) {
                    const fxI = cx - pSide * 62 * pgPt.right.x + fzOff * pgPt.tangent.x;
                    const fzI = cz - pSide * 62 * pgPt.right.z + fzOff * pgPt.tangent.z;
                    if (Math.abs(fzOff) > 12) {
                        addInst('vertexColorPbr', 'colorFence', fxI, py + 0.5, fzI, 2.0, 1.6, 1.8, 0xffffff, 0, pYaw, 0, false);
                    }
                    const fxO = cx + pSide * 62 * pgPt.right.x + fzOff * pgPt.tangent.x;
                    const fzO = cz + pSide * 62 * pgPt.right.z + fzOff * pgPt.tangent.z;
                    addInst('vertexColorPbr', 'colorFence', fxO, py + 0.5, fzO, 2.0, 1.6, 1.8, 0xffffff, 0, pYaw, 0, false);
                }

                // Bright oversized playground structures (unmistakable from river!)
                addInst('vertexColorPbr', 'swingSet', cx - pSide * 12 * pgPt.right.x - 42 * pgPt.tangent.x, py + 0.6, cz - pSide * 12 * pgPt.right.z - 42 * pgPt.tangent.z, 2.1, 2.1, 2.1, 0xffffff, 0, pYaw, 0, true);
                addInst('vertexColorPbr', 'slideTower', cx + pSide * 14 * pgPt.right.x, py + 0.6, cz + pSide * 14 * pgPt.right.z, 2.1, 2.1, 2.1, 0xffffff, 0, pYaw, 0, true);
                addInst('vertexColorPbr', 'roundabout', cx - pSide * 22 * pgPt.right.x + 12 * pgPt.tangent.x, py + 0.6, cz - pSide * 22 * pgPt.right.z + 12 * pgPt.tangent.z, 2.2, 2.2, 2.2, 0xffffff, 0, pYaw, 0, true);
                addInst('vertexColorPbr', 'monkeyBars', cx + pSide * 14 * pgPt.right.x + 48 * pgPt.tangent.x, py + 0.6, cz + pSide * 14 * pgPt.right.z + 48 * pgPt.tangent.z, 2.0, 2.0, 2.0, 0xffffff, 0, pYaw, 0, true);
                addInst('vertexColorPbr', 'seesaw', cx - pSide * 26 * pgPt.right.x + 46 * pgPt.tangent.x, py + 0.6, cz - pSide * 26 * pgPt.right.z + 46 * pgPt.tangent.z, 2.0, 2.0, 2.0, 0xffffff, 0, pYaw + 0.4, 0, false);
                addInst('vertexColorPbr', 'duckRider', cx - pSide * 30 * pgPt.right.x - 16 * pgPt.tangent.x, py + 0.6, cz - pSide * 30 * pgPt.right.z - 16 * pgPt.tangent.z, 2.2, 2.2, 2.2, 0xffffff, 0, pYaw, 0, false);
                addInst('vertexColorPbr', 'picnicTable', cx - pSide * 44 * pgPt.right.x - 52 * pgPt.tangent.x, py + 0.6, cz - pSide * 44 * pgPt.right.z - 52 * pgPt.tangent.z, 1.5, 1.5, 1.5, 0xffffff, 0, pYaw, 0, false);
                addInst('vertexColorPbr', 'litterBin', cx - pSide * 48 * pgPt.right.x + 22 * pgPt.tangent.x, py + 0.6, cz - pSide * 48 * pgPt.right.z + 22 * pgPt.tangent.z, 1.5, 1.5, 1.5, 0xffffff, 0, pYaw, 0, false);
            }

            // 11. SPECIAL ZONE 3: Striped British Village Football Pitch (side = -1, COURSE_LAYOUT.pitch.z)
            {
                const fpZ = COURSE_LAYOUT.pitch.z;
                const fPt = profile.getPoint(fpZ);
                const side = -1;
                const offC = 236.0;
                const cx = fPt.x + side * offC * fPt.right.x;
                const cz = fPt.z + side * offC * fPt.right.z;
                const py = tier1Y(offC) + 0.35;

                // Striped grass pitch slab + razor-sharp white markings quad in sidingsGroup
                const pitchDeck = new THREE.Mesh(this.zoneAssets.pitchOverlayGeo, this.materials.pitchTurf);
                pitchDeck.scale.set(1.04, 1.04, 1.04);
                pitchDeck.position.set(cx, py, cz);
                pitchDeck.rotation.y = fPt.heading + Math.PI / 2;
                pitchDeck.receiveShadow = true;
                this.sidingsGroup.add(pitchDeck);

                const pitchLines = new THREE.Mesh(this.zoneAssets.pitchOverlayGeo, this.zoneAssets.pitchLinesMat);
                pitchLines.position.set(cx, py + 0.16, cz);
                pitchLines.rotation.y = fPt.heading + Math.PI / 2;
                this.sidingsGroup.add(pitchLines);

                // Both White Football Goals at ends of 180m pitch (pitch z ± 89m)
                addInst('vertexColorPbr', 'goalPost', cx + 89 * fPt.tangent.x, py, cz + 89 * fPt.tangent.z, 1.15, 1.15, 1.15, 0xffffff, 0, fPt.heading + Math.PI, 0, true);
                addInst('vertexColorPbr', 'goalPost', cx - 89 * fPt.tangent.x, py, cz - 89 * fPt.tangent.z, 1.15, 1.15, 1.15, 0xffffff, 0, fPt.heading, 0, true);

                // 4 Tall Stadium Floodlight Pylons + Dugout & Corner Flags
                for (const [fxS, fzS] of [[-62, -96], [62, -96], [-62, 96], [62, 96]]) {
                    const fx = cx + fxS * fPt.right.x + fzS * fPt.tangent.x;
                    const fz = cz + fxS * fPt.right.z + fzS * fPt.tangent.z;
                    addInst('vertexColorPbr', 'floodlight', fx, py, fz, 1.0, 1.0, 1.0, 0xffffff, 0, fPt.heading + (fxS < 0 ? Math.PI * 0.3 : -Math.PI * 0.3), 0, true);
                }
                // Covered Team Dugout + Low White Barrier Fence along near touchline
                addInst('woodTrim', 'box', cx - 64 * fPt.right.x, py + 4.5, cz - 64 * fPt.right.z, 5.5, 9.0, 36.0, 0x265480, 0, fPt.heading, 0, true);
                for (let pf = -90; pf <= 90; pf += 30) {
                    addInst('woodTrim', 'paddockFence', cx + 61 * fPt.right.x + pf * fPt.tangent.x, py, cz + 61 * fPt.right.z + pf * fPt.tangent.z, 26, 4.5, 1.2, 0xf2f4f7, 0, fPt.heading + Math.PI / 2, 0, false);
                }
            }

            // 12. SPECIAL ZONE 4: Quack Industrial Park (side = +1, +-235 m about COURSE_LAYOUT.industrial.z)
            {
                const ipZ = COURSE_LAYOUT.industrial.z;
                const iPt = profile.getPoint(ipZ);
                const side = 1;
                const riverFaceYaw = iPt.heading - Math.PI / 2;
                const offC = 242.0;
                const cx = iPt.x + side * offC * iPt.right.x;
                const cz = iPt.z + side * offC * iPt.right.z;
                const py = tier1Y(offC) - 0.1;

                // Large concrete/tarmac yard & twin asphalt road entries
                addInst('plainTarmac', 'lowWallBox', cx, py + 0.1, cz, 156, 0.7, 470, 0xffffff, 0, iPt.heading, 0, false);
                for (const ezOff of [-160, 160]) {
                    const ePt = profile.getPoint(ipZ + ezOff);
                    addInst('plainTarmac', 'lowWallBox', ePt.x + 158 * ePt.right.x, 7.30, ePt.z + 158 * ePt.right.z, 28, 0.4, 34, 0xffffff, 0, ePt.heading, 0, false);
                    addInst('vertexColorPbr', 'trafficCone', ePt.x + 156 * ePt.right.x - 16 * ePt.tangent.x, 7.35, ePt.z + 156 * ePt.right.z - 16 * ePt.tangent.z, 1.2, 1.2, 1.2, 0xffffff, 0, 0, 0, false);
                    addInst('vertexColorPbr', 'trafficCone', ePt.x + 156 * ePt.right.x + 16 * ePt.tangent.x, 7.35, ePt.z + 156 * ePt.right.z + 16 * ePt.tangent.z, 1.2, 1.2, 1.2, 0xffffff, 0, 0, 0, false);
                }

                // Chain-link Perimeter Fence along road edge of Industrial Yard
                for (let fzOff = -225; fzOff <= 225; fzOff += 22) {
                    if (Math.abs(Math.abs(fzOff) - 160) < 22) continue;
                    const fx = iPt.x + 166 * iPt.right.x + fzOff * iPt.tangent.x;
                    const fz = iPt.z + 166 * iPt.right.z + fzOff * iPt.tangent.z;
                    addInst('vertexColorPbr', 'chainFence', fx, py + 0.4, fz, 1.0, 1.0, 1.0, 0xffffff, 0, riverFaceYaw, 0, false);
                }

                // 4 Scaled Colorful Industrial Warehouses + 1 Flat-Roof Brick Factory + Signs + Skylights
                const spawnWarehouse = (locZ, locOff, W, H, D, wallHex, doorHex, signMat, addSolar = false) => {
                    const wPt = profile.getPoint(ipZ + locZ);
                    const wy = tier1Y(locOff) + 0.15;
                    const wx = wPt.x + locOff * wPt.right.x;
                    const wz = wPt.z + locOff * wPt.right.z;
                    const yaw = wPt.heading - Math.PI / 2;
                    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);

                    addInst('corrugatedMetal', 'wallBox', wx, wy + H / 2, wz, W, H, D, wallHex, 0, yaw, 0, true);
                    addInst('roofSlate', 'gableRoof', wx, wy + H - 0.1, wz, D + 1.4, 15, W + 1.6, 0x9aa4b0, 0, yaw + Math.PI / 2, 0, true);
                    // Front twin roller shutters + upper glass strip
                    for (const dx of [-W * 0.24, W * 0.24]) {
                        const sx = wx + dx * cosY + (D / 2 + 0.35) * sinY;
                        const sz = wz - dx * sinY + (D / 2 + 0.35) * cosY;
                        addInst('garageDoor', 'garagePane', sx, wy + H * 0.26, sz, W * 0.32, H * 0.50, 0.7, doorHex, 0, yaw, 0, false);
                    }
                    const frontX = wx + (D / 2 + 0.5) * sinY;
                    const frontZ = wz + (D / 2 + 0.5) * cosY;
                    if (signMat) {
                        const sMesh = new THREE.Mesh(this.zoneAssets.signPitchGeo, signMat);
                        sMesh.position.set(frontX, wy + H * 0.80, frontZ);
                        sMesh.rotation.y = yaw;
                        this.sidingsGroup.add(sMesh);
                    }
                    // Skylights or rooftop Solar Panel Array
                    if (addSolar) {
                        addInst('windowSash', 'box', wx, wy + H + 8.5, wz + 6, W * 0.65, 1.2, 16, 0x265480, 0.42, yaw, 0, false);
                    } else {
                        for (const sxOff of [-W * 0.22, W * 0.22]) {
                            addInst('windowSash', 'box', wx + sxOff * cosY, wy + H + 8.0, wz - sxOff * sinY, 16, 1.0, 10, 0xffffff, 0.36, yaw, 0, false);
                        }
                    }
                };

                spawnWarehouse(-165, 256, 78, 48, 56, 0xd84638, 0x2478b8, this.zoneAssets.signDepotMat, false);
                spawnWarehouse(-52,  262, 86, 52, 60, 0xd8dde4, 0xf2b426, this.zoneAssets.signMfgMat, false);
                spawnWarehouse(62,   258, 68, 44, 52, 0xf0bd32, 0x76808a, this.zoneAssets.signUnitMat, false);
                spawnWarehouse(168,  255, 62, 42, 48, 0x2898a8, 0xc2cad2, this.zoneAssets.signUnitMat, true);

                // Iconic Tall Silver Water Tower + Twin-Chimney Industrial Boiler Plant
                addInst('vertexColorPbr', 'waterTower', iPt.x + 286 * iPt.right.x - 105 * iPt.tangent.x, py, iPt.z + 286 * iPt.right.z - 105 * iPt.tangent.z, 1.0, 1.0, 1.0, 0xffffff, 0, iPt.heading, 0, true);
                addInst('brick', 'wallBox', iPt.x + 292 * iPt.right.x + 12 * iPt.tangent.x, py + 18, iPt.z + 292 * iPt.right.z + 12 * iPt.tangent.z, 42, 36, 46, 0x9aa2aa, 0, riverFaceYaw, 0, true);
                addInst('stone', 'cyl', iPt.x + 292 * iPt.right.x + 2 * iPt.tangent.x, py + 58, iPt.z + 292 * iPt.right.z + 2 * iPt.tangent.z, 7.5, 48, 7.5, 0xaab2ba, 0, 0, 0, true);
                addInst('stone', 'cyl', iPt.x + 292 * iPt.right.x + 22 * iPt.tangent.x, py + 56, iPt.z + 292 * iPt.right.z + 22 * iPt.tangent.z, 7.5, 44, 7.5, 0xaab2ba, 0, 0, 0, true);

                // Stacked Multi-Color Shipping Containers (Red, Blue, Green, Orange)
                const contCols = [0xd6343c, 0x2478b8, 0x3b9a4c, 0xe87c24];
                for (let c = 0; c < 4; c++) {
                    const isTop = c === 3;
                    const cBase = (c < 2) ? -108 : 114;
                    const cxS = iPt.x + (192 + (c % 2) * 18) * iPt.right.x + cBase * iPt.tangent.x;
                    const czS = iPt.z + (192 + (c % 2) * 18) * iPt.right.z + cBase * iPt.tangent.z;
                    addInst('corrugatedMetal', 'containerBox', cxS, py + (isTop ? 21.0 : 7.0), czS, 34, 14, 14, contCols[c], 0, iPt.heading, 0, true);
                }

                // Parked Delivery Lorries & Yellow Industrial Forklifts in Yard (clear of containers at 200% size with metallic paint)
                for (const [vzOff, vOff, vYaw] of [[-56, 198, 0.25], [48, 196, -0.35], [178, 198, 0.15]]) {
                    addInst('vehicleMulti', 'vanStatic', iPt.x + vOff * iPt.right.x + vzOff * iPt.tangent.x, py + 0.4, iPt.z + vOff * iPt.right.z + vzOff * iPt.tangent.z, 1.0, 1.0, 1.0, 0xffffff, 0, iPt.heading + vYaw, 0, true);
                }
                for (const [fzOff, fOff] of [[-166, 214], [-4, 212], [78, 214]]) {
                    addInst('vehicleMulti', 'forklift', iPt.x + fOff * iPt.right.x + fzOff * iPt.tangent.x, py + 0.4, iPt.z + fOff * iPt.right.z + fzOff * iPt.tangent.z, 0.85, 0.85, 0.85, 0xffffff, 0, riverFaceYaw + 0.4, 0, true);
                }
            }

            // 13. Three Cotswold Stone Arch Bridges Spanning the River + Bridge Road T-Junctions & Traffic Cones
            for (const bz of this.bridgeZPositions) {
                const bPt = profile.getPoint(bz);
                const bridge = new THREE.Group();
                bridge.position.set(bPt.x, 0, bPt.z);
                bridge.rotation.y = bPt.heading;

                const archMesh = new THREE.Mesh(this.bridgeGeos.bodyGeo, this.materials.bridgeStone);
                archMesh.castShadow = true;
                archMesh.receiveShadow = true;
                bridge.add(archMesh);

                const pFront = new THREE.Mesh(this.bridgeGeos.parapetGeo, this.materials.bridgeStone);
                pFront.position.z = 10.0;
                pFront.castShadow = true;
                const pBack = new THREE.Mesh(this.bridgeGeos.parapetGeo, this.materials.bridgeStone);
                pBack.position.z = -10.0;
                pBack.castShadow = true;
                bridge.add(pFront, pBack);

                this.bridgesGroup.add(bridge);

                // T-junction tarmac pads cleanly joining bridge ramps (104m) to the 2-lane river road (104..152m)
                for (const side of [-1, 1]) {
                    addInst(
                        'plainTarmac', 'box',
                        bPt.x + side * 116.0 * bPt.right.x, 7.28, bPt.z + side * 116.0 * bPt.right.z,
                        28.0, 0.32, 34.0, 0xffffff, 0, bPt.heading, 0, false
                    );
                    addInst(
                        'vertexColorPbr', 'trafficCone',
                        bPt.x + side * 103.5 * bPt.right.x - 14.5 * bPt.tangent.x, 7.30,
                        bPt.z + side * 103.5 * bPt.right.z - 14.5 * bPt.tangent.z,
                        1.1, 1.1, 1.1, 0xffffff, 0, 0, 0, false
                    );
                    addInst(
                        'vertexColorPbr', 'trafficCone',
                        bPt.x + side * 103.5 * bPt.right.x + 14.5 * bPt.tangent.x, 7.30,
                        bPt.z + side * 103.5 * bPt.right.z + 14.5 * bPt.tangent.z,
                        1.1, 1.1, 1.1, 0xffffff, 0, 0, 0, false
                    );
                }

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

            // Scenic Rear Cotswold Viaduct Arch at z = -460 (kept in sidingsGroup to preserve bridgesGroup count = 3)
            {
                const rPt = profile.getPoint(-460);
                const rearBridge = new THREE.Group();
                rearBridge.position.set(rPt.x, 0, rPt.z);
                rearBridge.rotation.y = rPt.heading;
                const rArch = new THREE.Mesh(this.bridgeGeos.bodyGeo, this.materials.bridgeStone);
                const rFront = new THREE.Mesh(this.bridgeGeos.parapetGeo, this.materials.bridgeStone);
                rFront.position.z = 10.0;
                const rBack = new THREE.Mesh(this.bridgeGeos.parapetGeo, this.materials.bridgeStone);
                rBack.position.z = -10.0;
                rearBridge.add(rArch, rFront, rBack);
                this.sidingsGroup.add(rearBridge);
                for (const side of [-1, 1]) {
                    addInst(
                        'plainTarmac', 'box',
                        rPt.x + side * 116.0 * rPt.right.x, 7.28, rPt.z + side * 116.0 * rPt.right.z,
                        28.0, 0.32, 34.0, 0xffffff, 0, rPt.heading, 0, false
                    );
                }
            }

            // 14. Grand Horizon Landmark: British Village Church Spire beyond Finish Bridge (scaled up ~165m tall!)
            const churchZ = raceDistance + 540;
            const cPt = profile.getPoint(churchZ);
            const cx = cPt.x + 210;
            const cy = tier1Y(210);
            const cz = cPt.z;
            addInst('stone', 'wallBox', cx, cy + 28, cz, 58, 56, 86, 0xe2d6b6, 0, 0.25, 0, false);
            addInst('roofSlate', 'gableRoof', cx, cy + 56, cz, 60, 26, 88, 0xb8c5d6, 0, 0.25, 0, false);
            addInst('stone', 'wallBox', cx, cy + 60, cz - 34, 36, 120, 36, 0xe8ddc0, 0, 0.25, 0, false);
            addInst('roofSlate', 'cone', cx, cy + 148, cz - 34, 36, 60, 36, 0xb8c5d6, 0, 0.25, 0, false);

            // 15. Village character dressing. Uses its OWN seeded stream so every placement above is unchanged.
            {
                const decoRng = createSeededRandom((RIVER_TRACKS.indexOf(track) + 1) * 104729 + 17);
                const nearViaduct = (z, r) => Math.abs(z + 460) < r;
                const nearBridgeBy = (z, r) => this.bridgeZPositions.some(bz => Math.abs(z - bz) < r);

                // Dry-stone field walls on the tier-1 meadow, in the gaps between houses (clear of drives)
                const wallOff = 176.0;
                for (let z = -1260; z <= raceDistance + 520; z += 156) {
                    for (const side of [-1, 1]) {
                        const keep = decoRng() < 0.82;
                        const z0 = z + 52, z1 = z + 104;
                        if (!keep || isNearBridge(z0) || isNearBridge(z1) || nearViaduct(z0, 70)
                            || isInSpecialZone(z0, side) || isInSpecialZone(z1, side)) continue;
                        const a = profile.getPoint(z0), b = profile.getPoint(z1);
                        const ax = a.x + side * wallOff * a.right.x, az = a.z + side * wallOff * a.right.z;
                        const bx = b.x + side * wallOff * b.right.x, bz = b.z + side * wallOff * b.right.z;
                        const len = Math.hypot(bx - ax, bz - az);
                        const yaw = Math.atan2(-(bz - az), bx - ax); // local +X along the wall
                        const shade = [0xd8d0bc, 0xc9c1ad, 0xe2dac6, 0xbdb5a2][Math.floor(decoRng() * 4)];
                        addInst('stone', 'dryStoneWall', (ax + bx) / 2, tier1Y(wallOff) - 0.1, (az + bz) / 2,
                            len, 4.6 + decoRng() * 1.0, 2.4, shade, 0, yaw, 0, false);
                    }
                }

                // Moored canoes alongside the timber banks: hull spans |x| 54.2-59.8 m, clear of the +-49.5 m duck lane limit (+ duck half-width)
                // and of the 60.5 m bank pilings. Purely decorative scenery: never added to activeHazards, so ducks cannot touch them.
                const boats = [];
                const boatTints = [0xffffff, 0xe9f1ff, 0xfff0dd, 0xeaffec];
                for (let z = -380; z <= raceDistance + 300; z += 190) {
                    for (const side of [-1, 1]) {
                        const keep = decoRng() > 0.42;
                        const bz = z + decoRng() * 70;
                        const flip = decoRng() > 0.5 ? 0 : Math.PI;
                        const tint = boatTints[Math.floor(decoRng() * boatTints.length)];
                        if (!keep || nearBridgeBy(bz, 120) || nearViaduct(bz, 130)) continue;
                        const pt = profile.getPoint(bz);
                        boats.push({ z: bz, side });
                        addInst('rowboat', 'rowingBoat',
                            pt.x + side * 57.0 * pt.right.x, -0.05, pt.z + side * 57.0 * pt.right.z,
                            1.0, 1.0, 1.0, tint, 0, pt.heading + flip, 0, false);
                    }
                }

                // Reed beds hugging the bank foot (sway in the wind)
                const reedTints = [0xffffff, 0xe8f0d0, 0xf4ecc8];
                for (let z = -700; z <= raceDistance + 300; z += 24) {
                    for (const side of [-1, 1]) {
                        const keep = decoRng() > 0.3;
                        const rz = z + decoRng() * 16;
                        const off = 57.6 + decoRng() * 2.2;
                        const h = 9.0 + decoRng() * 7.0;
                        const w = 6.0 + decoRng() * 4.0;
                        const yaw = decoRng() * 6.28;
                        const tint = reedTints[Math.floor(decoRng() * reedTints.length)];
                        if (!keep || nearBridgeBy(rz, 72) || nearViaduct(rz, 80)) continue;
                        if (boats.some(b => b.side === side && Math.abs(b.z - rz) < CANOE_LENGTH * 0.5 + 10)) continue;
                        const pt = profile.getPoint(rz);
                        addInst('reeds', 'reedClump', pt.x + side * off * pt.right.x, -0.6, pt.z + side * off * pt.right.z,
                            w, h, w, tint, 0, yaw, 0, false);
                    }
                }

                // Weeping willows on the verge, canopies drooping over the towpath
                const willowTints = [0xffffff, 0xe9f2cf, 0xf6f0c8];
                for (let z = -520; z <= raceDistance + 400; z += 150) {
                    for (const side of [-1, 1]) {
                        const keep = decoRng() > 0.45;
                        const wz = z + decoRng() * 90;
                        const off = 89.0 + decoRng() * 7.0;
                        const sc = 26.0 + decoRng() * 10.0;
                        const yaw = decoRng() * 6.28;
                        const tint = willowTints[Math.floor(decoRng() * willowTints.length)];
                        if (!keep || nearBridgeBy(wz, 110) || nearViaduct(wz, 90)) continue;
                        const pt = profile.getPoint(wz);
                        const wx = pt.x + side * off * pt.right.x, wzw = pt.z + side * off * pt.right.z;
                        if (this.benchTransforms.some(bn => Math.hypot(bn.x - wx, bn.z - wzw) < 36)) continue;
                        addInst('willow', 'weepingWillow', wx, 7.2, wzw, sc, sc, sc, tint, 0, yaw, 0, false);
                    }
                }
            }

            // Materialize instanced wooden benches if models/bench.glb has finished loading
            this.rebuildBenchInstances();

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
                instMesh.userData.batchKey = matKey + ':' + geoKey;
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

        rebuildBenchInstances() {
            this.benchGroup.children.forEach(m => { if (typeof m.dispose === 'function') m.dispose(); });
            this.benchGroup.clear();
            if (!this.benchParts || this.benchParts.length === 0 || !this.benchTransforms || this.benchTransforms.length === 0) return;

            const bounds = new THREE.Box3();
            for (let i = 0; i < this.benchTransforms.length; i++) {
                const b = this.benchTransforms[i];
                bounds.expandByPoint(new THREE.Vector3(b.x, b.y, b.z));
            }
            const center = bounds.getCenter(new THREE.Vector3());
            const radius = bounds.getSize(new THREE.Vector3()).length() / 2 + 80;
            const dummy = new THREE.Object3D();

            for (let p = 0; p < this.benchParts.length; p++) {
                const { geo, mat } = this.benchParts[p];
                const im = new THREE.InstancedMesh(geo, mat, this.benchTransforms.length);
                im.position.copy(center);
                im.castShadow = true;
                im.receiveShadow = true;
                im.frustumCulled = true;
                im.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);

                for (let i = 0; i < this.benchTransforms.length; i++) {
                    const b = this.benchTransforms[i];
                    dummy.position.set(b.x - center.x, b.y - center.y, b.z - center.z);
                    dummy.rotation.set(0, b.yaw, 0);
                    dummy.scale.setScalar(b.scale);
                    dummy.updateMatrix();
                    im.setMatrixAt(i, dummy.matrix);
                }
                im.instanceMatrix.needsUpdate = true;
                this.benchGroup.add(im);
            }
        }

        updateTraffic(dt, time) {
            if (!this.activeProfile || this.trafficItems.length === 0) return;

            // Update Red/Amber/Green traffic light lens colors on 12s staggered cycle
            if (this.trafficLightBulbMeshes && this.trafficLights.length > 0) {
                if (!this._tlColors) {
                    this._tlColors = {
                        cOnR: new THREE.Color(0xff2828), cOffR: new THREE.Color(0x280808),
                        cOnA: new THREE.Color(0xffae14), cOffA: new THREE.Color(0x2a1c04),
                        cOnG: new THREE.Color(0x28f064), cOffG: new THREE.Color(0x06240e)
                    };
                }
                const { cOnR, cOffR, cOnA, cOffA, cOnG, cOffG } = this._tlColors;
                const { redMesh, amberMesh, greenMesh } = this.trafficLightBulbMeshes;

                for (let i = 0; i < this.trafficLights.length; i++) {
                    const tl = this.trafficLights[i];
                    const cyc = (time + tl.phase) % 12.0;
                    const redOn = cyc < 6.0;
                    const amberOn = (cyc >= 5.0 && cyc < 6.0) || (cyc >= 10.8);
                    const greenOn = (cyc >= 6.0 && cyc < 10.8);
                    tl.isGreen = greenOn;
                    redMesh.setColorAt(i, redOn ? cOnR : cOffR);
                    amberMesh.setColorAt(i, amberOn ? cOnA : cOffA);
                    greenMesh.setColorAt(i, greenOn ? cOnG : cOffG);
                }
                if (redMesh.instanceColor) redMesh.instanceColor.needsUpdate = true;
                if (amberMesh.instanceColor) amberMesh.instanceColor.needsUpdate = true;
                if (greenMesh.instanceColor) greenMesh.instanceColor.needsUpdate = true;
            }

            const minZ = -920;
            const maxZ = (this.activeRaceDistance || COURSE_DEFAULT_LENGTH) + 420;
            const spanZ = maxZ - minZ;
            const dummy = this._trafficDummy || (this._trafficDummy = new THREE.Object3D());

            for (let i = 0; i < this.trafficItems.length; i++) {
                const car = this.trafficItems[i];
                let desiredSpeed = car.baseSpeed;

                // Check traffic light upstream of stop line along travel direction
                for (let j = 0; j < this.trafficLights.length; j++) {
                    const tl = this.trafficLights[j];
                    if (tl.side !== car.side || tl.isGreen) continue;
                    const stopZ = tl.z - car.dir * 32.0;
                    const ahead = (stopZ - car.z) * car.dir;
                    if (ahead > 2.0 && ahead < 96.0) {
                        desiredSpeed = Math.min(desiredSpeed, Math.max(0, (ahead - 8.0) * 0.35));
                    }
                }

                // Follow-distance check against nearest vehicle in same lane (200% scale clearance)
                for (let j = 0; j < this.trafficItems.length; j++) {
                    if (i === j) continue;
                    const other = this.trafficItems[j];
                    if (other.side !== car.side || other.dir !== car.dir) continue;
                    let dz = (other.z - car.z) * car.dir;
                    if (dz < 0) dz += spanZ;
                    if (dz > 0 && dz < 88.0) {
                        desiredSpeed = Math.min(desiredSpeed, Math.max(0, (dz - 60.0) * 1.15));
                    }
                }

                const accel = (desiredSpeed < car.speed) ? 6.5 : 3.2;
                car.speed += (desiredSpeed - car.speed) * Math.min(1.0, accel * dt);
                car.z += car.dir * car.speed * dt;
                if (car.z > maxZ) car.z -= spanZ;
                if (car.z < minZ) car.z += spanZ;

                const pt = this.activeProfile.getPoint(car.z);
                const wx = pt.x + car.side * car.laneOff * pt.right.x;
                const wz = pt.z + car.side * car.laneOff * pt.right.z;
                dummy.position.set(wx, 7.28, wz);
                dummy.rotation.set(0, pt.heading + (car.dir < 0 ? Math.PI : 0), 0);
                dummy.scale.set(car.scale, car.scale, car.scale);
                dummy.updateMatrix();
                car.instMesh.setMatrixAt(car.instIdx, dummy.matrix);
            }

            if (this.vehicleInstMeshes) {
                for (let k = 0; k < this.vehicleInstMeshes.length; k++) {
                    this.vehicleInstMeshes[k].instanceMatrix.needsUpdate = true;
                }
            }
        }
    }

    const theme = new VillageThemeImpl();
    global.VillageTheme = theme;
    if (global.ThemeManager) global.ThemeManager.register(theme);
})(window);
