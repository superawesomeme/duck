// river-world.js - Quacky Races WebGL River Shader, British Village Scenery, Bridges, Hazards, Pigeons & Water FX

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
    // PROCEDURAL CANVAS TEXTURES & NANO BANANA TEXTURE LOADER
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
        tex.encoding = THREE.sRGBEncoding;
        if (anisotropy > 1) tex.anisotropy = anisotropy;
        return tex;
    }

    function createTowpathTexture(anisotropy) {
        return makeCanvasTexture(256, 256, (ctx, w, h) => {
            ctx.fillStyle = '#c89d66';
            ctx.fillRect(0, 0, w, h);
            const rng = createSeededRandom(9012);
            for (let i = 0; i < 40; i++) {
                const x = rng() * w;
                const y = rng() * h;
                const r = 16 + rng() * 32;
                const g = ctx.createRadialGradient(x, y, 0, x, y, r);
                g.addColorStop(0, rng() > 0.5 ? 'rgba(182, 146, 98, 0.35)' : 'rgba(216, 186, 136, 0.35)');
                g.addColorStop(1, 'rgba(200, 157, 102, 0)');
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(x, y, r, 0, Math.PI * 2);
                ctx.fill();
            }
            for (let i = 0; i < 3200; i++) {
                const x = rng() * w;
                const y = rng() * h;
                ctx.fillStyle = rng() > 0.5 ? 'rgba(130, 96, 58, 0.28)' : 'rgba(232, 206, 168, 0.28)';
                ctx.fillRect(x, y, 2, 2);
            }
            // Soft grassy verge edge blend along left/right edges
            const lg = ctx.createLinearGradient(0, 0, 26, 0);
            lg.addColorStop(0, '#549e34');
            lg.addColorStop(1, 'rgba(84, 158, 52, 0)');
            ctx.fillStyle = lg;
            ctx.fillRect(0, 0, 26, h);

            const rg = ctx.createLinearGradient(w, 0, w - 26, 0);
            rg.addColorStop(0, '#549e34');
            rg.addColorStop(1, 'rgba(84, 158, 52, 0)');
            ctx.fillStyle = rg;
            ctx.fillRect(w - 26, 0, 26, h);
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
            cvs.width = 512;
            cvs.height = 128;
            const ctx = cvs.getContext('2d');

            if (p.type === 'checker') {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, 512, 128);
                ctx.fillStyle = '#1b2430';
                for (let row = 0; row < 4; row++) {
                    for (let col = 0; col < 16; col++) {
                        if ((row + col) % 2 === 0) {
                            ctx.fillRect(col * 32, row * 32, 32, 32);
                        }
                    }
                }
                // Gold star emblem in center
                ctx.save();
                ctx.translate(256, 64);
                ctx.fillStyle = '#ffd426';
                ctx.strokeStyle = '#141e28';
                ctx.lineWidth = 4;
                ctx.beginPath();
                for (let i = 0; i < 10; i++) {
                    const r = i % 2 === 0 ? 34 : 15;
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
                ctx.fillRect(0, 0, 512, 128);
                for (let i = 0; i < stripeCols.length; i++) {
                    ctx.fillStyle = stripeCols[i];
                    ctx.beginPath();
                    const x0 = 40 + i * 72;
                    ctx.moveTo(x0, 128);
                    ctx.lineTo(x0 + 42, 0);
                    ctx.lineTo(x0 + 82, 0);
                    ctx.lineTo(x0 + 40, 128);
                    ctx.closePath();
                    ctx.fill();
                }
            } else {
                ctx.fillStyle = p.bg;
                ctx.fillRect(0, 0, 512, 128);
                ctx.fillStyle = 'rgba(255,255,255,0.14)';
                ctx.fillRect(0, 0, 512, 22);
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 6;
                ctx.strokeRect(5, 5, 502, 118);
                ctx.fillStyle = p.accent;
                ctx.fillRect(14, 14, 14, 100);
                ctx.fillRect(484, 14, 14, 100);

                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.shadowColor = 'rgba(0,0,0,0.45)';
                ctx.shadowBlur = 6;
                ctx.font = 'bold 54px sans-serif';
                ctx.fillText(p.label, 256, 56);
                ctx.font = 'bold 20px sans-serif';
                ctx.fillStyle = p.accent;
                ctx.fillText(p.sub, 256, 98);
            }

            const tex = new THREE.CanvasTexture(cvs);
            tex.encoding = THREE.sRGBEncoding;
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
        tex.encoding = THREE.sRGBEncoding;
        return tex;
    }

    // --------------------------------------------------------
    // GEOMETRY HELPERS (GABLE ROOF, ARCH BRIDGE, EXTRUDED NOTCH)
    // --------------------------------------------------------
    function createGableRoofGeometry() {
        // Triangular prism width X=1 (-0.5..0.5), height Y=1 (0..1), length Z=1 (-0.5..0.5)
        // Ridge runs along Z! Slope faces on left (-X) and right (+X), gable ends at +/-Z
        const hw = 0.54, hl = 0.53, h = 1.0;
        const positions = new Float32Array([
            // Left slope (2 tris)
            -hw, 0, -hl,   -hw, 0, hl,    0, h, hl,
            -hw, 0, -hl,    0, h, hl,     0, h, -hl,
            // Right slope (2 tris)
             hw, 0,  hl,    hw, 0, -hl,   0, h, -hl,
             hw, 0,  hl,    0, h, -hl,    0, h, hl,
            // Front gable (+Z)
            -hw, 0,  hl,    hw, 0,  hl,   0, h, hl,
            // Back gable (-Z)
             hw, 0, -hl,   -hw, 0, -hl,   0, h, -hl,
            // Underside
            -hw, 0, -hl,    hw, 0, -hl,   hw, 0, hl,
            -hw, 0, -hl,    hw, 0, hl,   -hw, 0, hl
        ]);
        const uvs = new Float32Array([
            // Left slope
            0, 0,  2.5, 0,  2.5, 1.4,
            0, 0,  2.5, 1.4, 0, 1.4,
            // Right slope
            0, 0,  2.5, 0,  2.5, 1.4,
            0, 0,  2.5, 1.4, 0, 1.4,
            // Gables
            0, 0, 1, 0, 0.5, 0.8,
            0, 0, 1, 0, 0.5, 0.8,
            // Underside
            0, 0, 1, 0, 1, 1,
            0, 0, 1, 1, 0, 1
        ]);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geo.computeVertexNormals();
        return geo;
    }

    function createGableTriangleGeometry() {
        // Solid triangular gable infill matching wall width X=-0.5..0.5, height Y=0..1, depth Z=-0.5..0.5
        const hw = 0.5, hl = 0.5, h = 1.0;
        const positions = new Float32Array([
            // Front (+Z)
            -hw, 0, hl,  hw, 0, hl,  0, h, hl,
            // Back (-Z)
            hw, 0, -hl, -hw, 0, -hl, 0, h, -hl,
            // Left slope
            -hw, 0, -hl, -hw, 0, hl, 0, h, hl,
            -hw, 0, -hl, 0, h, hl, 0, h, -hl,
            // Right slope
            hw, 0, hl, hw, 0, -hl, 0, h, -hl,
            hw, 0, hl, 0, h, -hl, 0, h, hl
        ]);
        const uvs = new Float32Array([
            0, 0, 1, 0, 0.5, 0.8,
            0, 0, 1, 0, 0.5, 0.8,
            0, 0, 1, 0, 1, 0.8,
            0, 0, 1, 0.8, 0, 0.8,
            0, 0, 1, 0, 1, 0.8,
            0, 0, 1, 0.8, 0, 0.8
        ]);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geo.computeVertexNormals();
        return geo;
    }

    function createPennantGeometry() {
        // Double-sided triangular bunting flag hanging downward in -Y
        const pos = new Float32Array([
            -0.5, 0, 0,   0.5, 0, 0,   0, -1, 0
        ]);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.computeVertexNormals();
        return geo;
    }

    function createStoneBridgeGeometries() {
        // Span X: -94m to +94m, arch opening X: -56m to +56m, arch crown Y: 36m, deck Y: 41m, width Z: 22m
        const shape = new THREE.Shape();
        const archHalfW = 56;
        const archCrownY = 36;
        const deckTopY = 41;
        const rampEnd = 96;
        const bankY = 4.0;

        shape.moveTo(-rampEnd, bankY);
        shape.lineTo(-archHalfW, 0);

        const segs = 28;
        for (let i = 0; i <= segs; i++) {
            const t = i / segs;
            const angle = Math.PI * (1 - t); // PI -> 0
            const x = Math.cos(angle) * archHalfW;
            const y = Math.sin(angle) * archCrownY;
            shape.lineTo(x, y);
        }

        shape.lineTo(rampEnd, bankY);
        shape.lineTo(rampEnd, bankY + 3.5);
        shape.lineTo(archHalfW + 8, deckTopY - 1.0);
        shape.quadraticCurveTo(0, deckTopY + 3.0, -(archHalfW + 8), deckTopY - 1.0);
        shape.lineTo(-rampEnd, bankY + 3.5);
        shape.closePath();

        const bodyGeo = new THREE.ExtrudeGeometry(shape, {
            depth: 22,
            bevelEnabled: true,
            bevelThickness: 0.4,
            bevelSize: 0.3,
            bevelSegments: 1
        });
        bodyGeo.translate(0, 0, -11);

        // Normalize UVs for clean world-scale stone masonry tiling
        const pos = bodyGeo.attributes.position;
        const norm = bodyGeo.attributes.normal;
        const uv = bodyGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
            const nx = Math.abs(norm.getX(i));
            const ny = Math.abs(norm.getY(i));
            const px = pos.getX(i);
            const py = pos.getY(i);
            const pz = pos.getZ(i);
            if (ny > 0.65) {
                uv.setXY(i, px / 12, pz / 12);
            } else if (nx > 0.65) {
                uv.setXY(i, pz / 12, py / 12);
            } else {
                uv.setXY(i, px / 12, py / 12);
            }
        }
        uv.needsUpdate = true;

        // Parapet wall silhouette along front/back sides of bridge deck
        const wallShape = new THREE.Shape();
        wallShape.moveTo(-rampEnd, bankY + 2.8);
        wallShape.lineTo(-(archHalfW + 8), deckTopY - 1.2);
        wallShape.quadraticCurveTo(0, deckTopY + 2.8, (archHalfW + 8), deckTopY - 1.2);
        wallShape.lineTo(rampEnd, bankY + 2.8);
        wallShape.lineTo(rampEnd, bankY + 7.2);
        wallShape.lineTo((archHalfW + 8), deckTopY + 3.8);
        wallShape.quadraticCurveTo(0, deckTopY + 7.8, -(archHalfW + 8), deckTopY + 3.8);
        wallShape.lineTo(-rampEnd, bankY + 7.2);
        wallShape.closePath();

        const parapetGeo = new THREE.ExtrudeGeometry(wallShape, {
            depth: 2.4,
            bevelEnabled: false
        });
        parapetGeo.translate(0, 0, -1.2);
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
            this.surfaceGroup = new THREE.Group();
            this.bridgesGroup = new THREE.Group();
            this.sidingsGroup = new THREE.Group();
            this.sceneryGroup = new THREE.Group();
            this.cloudsGroup = new THREE.Group();
            this.startGateGroup = new THREE.Group();
            this.finishGateGroup = new THREE.Group();

            this.textures = {};
            this.materials = {};
            this.bridgeGeos = null;
            this.bridgeZPositions = [1150, 2550, 4420];
            this.cloudItems = [];

            this.lilyPadTemplate = null;
            this.reedTemplate = null;
            this.pigeonTemplate = null;

            this.waterFX = null;
            this.sidingBannerMats = [];
            this.sidingPostMat = null;
            this.sidingBackingMat = null;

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
            this.createTemplates();
            this.waterFX = new WaterFXSystem(scene);
        }

        loadTextures() {
            const maxAniso = (this.renderer && this.renderer.capabilities)
                ? Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8)
                : 4;
            const loader = new THREE.TextureLoader();

            const loadTex = (url, rx = 1, ry = 1) => {
                const tex = loader.load(url);
                tex.wrapS = THREE.RepeatWrapping;
                tex.wrapT = THREE.RepeatWrapping;
                tex.repeat.set(rx, ry);
                tex.encoding = THREE.sRGBEncoding;
                tex.anisotropy = maxAniso;
                return tex;
            };

            this.textures.brick = loadTex('images/textures/british-brick.jpg', 2, 1.5);
            this.textures.roofTerracotta = loadTex('images/textures/roof-terracotta.jpg', 2, 2);
            this.textures.roofSlate = loadTex('images/textures/roof-slate.jpg', 2, 2);
            this.textures.stone = loadTex('images/textures/cotswold-stone.jpg', 1, 1);
            this.textures.timber = loadTex('images/textures/timber-bank.jpg', 1, 1);
            this.textures.meadow = loadTex('images/textures/meadow-grass.jpg', 1, 1);
            this.textures.towpath = createTowpathTexture(maxAniso);
            this.textures.lilyPad = createLilyPadTexture();

            // Shared materials
            this.materials.brick = new THREE.MeshStandardMaterial({ map: this.textures.brick, roughness: 0.85, metalness: 0.02, envMapIntensity: 0.22 });
            this.materials.stucco = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.22 });
            this.materials.roofTerracotta = new THREE.MeshStandardMaterial({ map: this.textures.roofTerracotta, roughness: 0.78, metalness: 0.03, envMapIntensity: 0.22 });
            this.materials.roofSlate = new THREE.MeshStandardMaterial({ map: this.textures.roofSlate, roughness: 0.72, metalness: 0.08, envMapIntensity: 0.22 });
            this.materials.stone = new THREE.MeshStandardMaterial({ map: this.textures.stone, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.22 });
            this.materials.timber = new THREE.MeshStandardMaterial({ map: this.textures.timber, roughness: 0.84, metalness: 0.02, envMapIntensity: 0.22 });
            this.materials.woodTrim = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.04, envMapIntensity: 0.22 });
            this.materials.glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, metalness: 0.45, envMapIntensity: 1.0 });
            this.materials.foliage = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02, flatShading: true, envMapIntensity: 0.22 });
            this.materials.cloud = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.0, flatShading: true, envMapIntensity: 0.22 });
            this.materials.bunting = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 0.22 });

            this.materials.towpath = new THREE.MeshStandardMaterial({ map: this.textures.towpath, roughness: 0.92, metalness: 0.02, envMapIntensity: 0.22 });
            this.materials.meadow = new THREE.MeshStandardMaterial({ map: this.textures.meadow, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.22 });
            this.materials.hills = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.92,
                metalness: 0.01,
                flatShading: true,
                envMapIntensity: 0.22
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
                tex.encoding = THREE.sRGBEncoding;
                return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.04, envMapIntensity: 0.22 });
            });
            const regattaMats = createRegattaBannerMaterials();
            // Interleave regatta cheer banners with local club sponsor boards
            this.sidingBannerMats = [];
            const maxLen = Math.max(sponsorMats.length, regattaMats.length);
            for (let i = 0; i < maxLen; i++) {
                this.sidingBannerMats.push(regattaMats[i % regattaMats.length]);
                this.sidingBannerMats.push(sponsorMats[i % sponsorMats.length]);
            }
            this.sidingBackingMat = new THREE.MeshStandardMaterial({ color: 0x8a603e, roughness: 0.85, envMapIntensity: 0.22 });
            this.sidingPostMat = new THREE.MeshStandardMaterial({ color: 0x6f4a2e, roughness: 0.86, envMapIntensity: 0.22 });

            this.bridgeGeos = createStoneBridgeGeometries();
        }

        createSkyDome() {
            const skyGeo = new THREE.SphereGeometry(2250, 32, 20);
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
                extensions: { derivatives: true },
                fog: false,
                uniforms: {
                    uTime: { value: 0 },
                    uShallowColor: { value: new THREE.Color(0x3bd8d8) },
                    uDeepColor: { value: new THREE.Color(0x1384b6) },
                    uSkyColor: { value: new THREE.Color(0x7fd2ff) },
                    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
                    uSunColor: { value: new THREE.Color(0xfff8e2) },
                    uFogColor: { value: new THREE.Color(0xaedfff) },
                    uFogNear: { value: 550.0 },
                    uFogFar: { value: 2550.0 }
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
                        float w1 = sin(pos.z * 0.085 - uTime * 2.45 + pos.x * 0.04) * 0.24;
                        float w2 = cos(pos.x * 0.135 + pos.z * 0.055 - uTime * 1.90) * 0.15;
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

                        // Crisp faceted lighting + gentle downstream current sheen
                        float diff = dot(N, normalize(uSunDir));
                        float currentSheen = sin(vWorldPos.x * 0.22 + sin(vWorldPos.z * 0.035 - uTime * 1.4) * 1.6) * 0.5 + 0.5;
                        baseCol *= (0.86 + diff * 0.26 + vWaveHeight * 0.18 + currentSheen * 0.05);

                        // Fresnel sky reflection
                        vec3 V = normalize(cameraPosition - vWorldPos);
                        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
                        baseCol = mix(baseCol, uSkyColor, clamp(fresnel * 0.42, 0.0, 0.46));

                        // Crisp sun glints on wave facet peaks
                        vec3 H = normalize(normalize(uSunDir) + V);
                        float spec = pow(max(dot(N, H), 0.0), 72.0) * 0.55;
                        baseCol += uSunColor * spec;

                        // Animated white shoreline foam hugging both timber banks
                        float foamWave = sin(vWorldPos.z * 0.22 - uTime * 2.8) * 0.012 + cos(vWorldPos.z * 0.41 + uTime * 1.9) * 0.008;
                        float foam = 1.0 - smoothstep(0.015, 0.052 + foamWave, edgeDist);
                        baseCol = mix(baseCol, vec3(0.95, 0.99, 1.0), foam * 0.80);

                        // Distance horizon fog matching scene.fog
                        float fogFactor = smoothstep(uFogNear, uFogFar, vViewDist);
                        vec3 finalCol = mix(baseCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

                        gl_FragColor = vec4(finalCol, 1.0);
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
                    this.scene.fog.near = 550;
                    this.scene.fog.far = 2550;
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
            if (this.sunLight) {
                this.sunLight.color.setHex(track.sunColor);
                this.sunLight.intensity = track.sunIntensity || 1.18;
            }
        }

        // --------------------------------------------------------
        // BUILD RIVER SURFACE, TIMBER EMBANKMENTS, TOWPATHS & HILLS
        // --------------------------------------------------------
        disposeSurfaceGroup() {
            this.surfaceGroup.clear();
            for (const g of this.surfaceGeos) {
                g.dispose();
            }
            this.surfaceGeos = [];
        }

        buildRiverAndTerrain(profile, raceDistance, track) {
            this.disposeSurfaceGroup();

            const minZ = -1800;
            const maxZ = raceDistance + 1800;
            const stepZ = 14;
            const count = Math.ceil((maxZ - minZ) / stepZ) + 1;
            const halfW = 60.0; // CONFIG.roadWidth / 2

            // 1. Subdivided Water Surface Ribbon (16 columns across width for crisp faceted waves)
            const wCols = 16;
            const wVertsPerRow = wCols + 1;
            const wPos = new Float32Array(count * wVertsPerRow * 3);
            const wUv = new Float32Array(count * wVertsPerRow * 2);
            const wIdx = [];

            // 2. Left & Right Timber Retaining Walls + Oak Capping Beams
            const bankH = 4.3;
            const bankBot = -1.6;
            const wallThick = 3.2;
            const lBankPos = new Float32Array(count * 4 * 3);
            const lBankUv = new Float32Array(count * 4 * 2);
            const lBankIdx = [];
            const rBankPos = new Float32Array(count * 4 * 3);
            const rBankUv = new Float32Array(count * 4 * 2);
            const rBankIdx = [];

            // 3. Gravel Towpaths (offset 63.2 .. 85.0m, y = 4.3m)
            const pathInner = halfW + wallThick;
            const pathOuter = 85.0;
            const lPathPos = new Float32Array(count * 2 * 3);
            const lPathUv = new Float32Array(count * 2 * 2);
            const lPathIdx = [];
            const rPathPos = new Float32Array(count * 2 * 3);
            const rPathUv = new Float32Array(count * 2 * 2);
            const rPathIdx = [];

            // 4. Tier-1 Village Meadow Shelf (offset 85 .. 154m, y = 4.3 .. 6.2m)
            const t1Outer = 154.0;
            const lMeadowPos = new Float32Array(count * 2 * 3);
            const lMeadowUv = new Float32Array(count * 2 * 2);
            const lMeadowIdx = [];
            const rMeadowPos = new Float32Array(count * 2 * 3);
            const rMeadowUv = new Float32Array(count * 2 * 2);
            const rMeadowIdx = [];

            // 5. Layered Low-Poly Terraced Hills (offset 154 .. 1380m)
            // Profiles: [offset, baseY, waveAmp1, waveAmp2]
            const hillBands = [
                [154,  6.2,  0.0,  0.0],
                [172, 20.5,  1.2,  0.6], // Crisp terraced ridge behind lower cottages
                [288, 22.8,  2.2,  1.0], // Tier-2 upper village meadow shelf
                [430, 46.0, 14.0,  6.5],
                [690, 88.0, 26.0, 12.0],
                [1020, 132.0, 34.0, 16.0],
                [1420, 72.0, 18.0, 8.0]
            ];
            const hCols = hillBands.length;
            const lHillPos = new Float32Array(count * hCols * 3);
            const rHillPos = new Float32Array(count * hCols * 3);
            const hillIdx = [];

            const trackSeed = (RIVER_TRACKS.indexOf(track) + 1) * 1.37;

            for (let i = 0; i < count; i++) {
                const z = Math.min(maxZ, minZ + i * stepZ);
                const pt = profile.getPoint(z);
                const rx = pt.right.x;
                const rz = pt.right.z;

                // Water vertices across [-halfW, +halfW]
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

                // Timber Retaining Banks (4 verts per step: bottom-water, top-water, top-outer, outer-meet)
                // U runs along river Z so planks sit side-by-side; V runs bottom->top so planks stand upright
                const vB = i * 4;
                const bankU = z / 10.0;

                const liX = pt.x - halfW * rx, liZ = pt.z - halfW * rz;
                const loX = pt.x - pathInner * rx, loZ = pt.z - pathInner * rz;
                lBankPos[vB * 3]     = liX; lBankPos[vB * 3 + 1]     = bankBot; lBankPos[vB * 3 + 2]     = liZ; lBankUv[vB * 2]     = bankU; lBankUv[vB * 2 + 1]     = 0.0;
                lBankPos[(vB+1)*3]   = liX; lBankPos[(vB+1)*3 + 1]   = bankH;   lBankPos[(vB+1)*3 + 2]   = liZ; lBankUv[(vB+1)*2]   = bankU; lBankUv[(vB+1)*2 + 1]   = 0.78;
                lBankPos[(vB+2)*3]   = loX; lBankPos[(vB+2)*3 + 1]   = bankH;   lBankPos[(vB+2)*3 + 2]   = loZ; lBankUv[(vB+2)*2]   = bankU; lBankUv[(vB+2)*2 + 1]   = 0.92;
                lBankPos[(vB+3)*3]   = loX; lBankPos[(vB+3)*3 + 1]   = bankH - 0.2; lBankPos[(vB+3)*3 + 2] = loZ; lBankUv[(vB+3)*2] = bankU; lBankUv[(vB+3)*2 + 1]   = 1.0;

                const riX = pt.x + halfW * rx, riZ = pt.z + halfW * rz;
                const roX = pt.x + pathInner * rx, roZ = pt.z + pathInner * rz;
                rBankPos[vB * 3]     = riX; rBankPos[vB * 3 + 1]     = bankBot; rBankPos[vB * 3 + 2]     = riZ; rBankUv[vB * 2]     = bankU; rBankUv[vB * 2 + 1]     = 0.0;
                rBankPos[(vB+1)*3]   = riX; rBankPos[(vB+1)*3 + 1]   = bankH;   rBankPos[(vB+1)*3 + 2]   = riZ; rBankUv[(vB+1)*2]   = bankU; rBankUv[(vB+1)*2 + 1]   = 0.78;
                rBankPos[(vB+2)*3]   = roX; rBankPos[(vB+2)*3 + 1]   = bankH;   rBankPos[(vB+2)*3 + 2]   = roZ; rBankUv[(vB+2)*2]   = bankU; rBankUv[(vB+2)*2 + 1]   = 0.92;
                rBankPos[(vB+3)*3]   = roX; rBankPos[(vB+3)*3 + 1]   = bankH - 0.2; rBankPos[(vB+3)*3 + 2] = roZ; rBankUv[(vB+3)*2] = bankU; rBankUv[(vB+3)*2 + 1]   = 1.0;

                // Gravel Towpaths
                const v2 = i * 2;
                const pathV = z / 22.0;
                const lpOX = pt.x - pathOuter * rx, lpOZ = pt.z - pathOuter * rz;
                const rpOX = pt.x + pathOuter * rx, rpOZ = pt.z + pathOuter * rz;

                lPathPos[v2 * 3]   = loX;  lPathPos[v2 * 3 + 1]   = bankH; lPathPos[v2 * 3 + 2]   = loZ;  lPathUv[v2 * 2]   = 0; lPathUv[v2 * 2 + 1]   = pathV;
                lPathPos[(v2+1)*3] = lpOX; lPathPos[(v2+1)*3 + 1] = bankH; lPathPos[(v2+1)*3 + 2] = lpOZ; lPathUv[(v2+1)*2] = 1; lPathUv[(v2+1)*2 + 1] = pathV;

                rPathPos[v2 * 3]   = roX;  rPathPos[v2 * 3 + 1]   = bankH; rPathPos[v2 * 3 + 2]   = roZ;  rPathUv[v2 * 2]   = 0; rPathUv[v2 * 2 + 1]   = pathV;
                rPathPos[(v2+1)*3] = rpOX; rPathPos[(v2+1)*3 + 1] = bankH; rPathPos[(v2+1)*3 + 2] = rpOZ; rPathUv[(v2+1)*2] = 1; rPathUv[(v2+1)*2 + 1] = pathV;

                // Tier-1 Village Meadow Shelf
                const meadowV = z / 24.0;
                const meadowU = (t1Outer - pathOuter) / 24.0;
                const lmOX = pt.x - t1Outer * rx, lmOZ = pt.z - t1Outer * rz;
                const rmOX = pt.x + t1Outer * rx, rmOZ = pt.z + t1Outer * rz;

                lMeadowPos[v2 * 3]   = lpOX; lMeadowPos[v2 * 3 + 1]   = bankH; lMeadowPos[v2 * 3 + 2]   = lpOZ; lMeadowUv[v2 * 2]   = 0;        lMeadowUv[v2 * 2 + 1]   = meadowV;
                lMeadowPos[(v2+1)*3] = lmOX; lMeadowPos[(v2+1)*3 + 1] = 6.2;   lMeadowPos[(v2+1)*3 + 2] = lmOZ; lMeadowUv[(v2+1)*2] = -meadowU; lMeadowUv[(v2+1)*2 + 1] = meadowV;

                rMeadowPos[v2 * 3]   = rpOX; rMeadowPos[v2 * 3 + 1]   = bankH; rMeadowPos[v2 * 3 + 2]   = rpOZ; rMeadowUv[v2 * 2]   = 0;        rMeadowUv[v2 * 2 + 1]   = meadowV;
                rMeadowPos[(v2+1)*3] = rmOX; rMeadowPos[(v2+1)*3 + 1] = 6.2;   rMeadowPos[(v2+1)*3 + 2] = rmOZ; rMeadowUv[(v2+1)*2] = meadowU;  rMeadowUv[(v2+1)*2 + 1] = meadowV;

                // Layered Hills
                for (let b = 0; b < hCols; b++) {
                    const [off, baseY, amp1, amp2] = hillBands[b];
                    const hIdx = i * hCols + b;
                    const lH = baseY + Math.sin(z * 0.0028 + trackSeed + b * 0.7) * amp1 + Math.cos(z * 0.0067 - b) * amp2;
                    const rH = baseY + Math.sin(z * 0.0026 + trackSeed + 2.4 + b * 0.9) * amp1 + Math.cos(z * 0.0061 + 1.3 + b) * amp2;

                    lHillPos[hIdx * 3]     = pt.x - off * rx;
                    lHillPos[hIdx * 3 + 1] = (b === 0) ? baseY : lH;
                    lHillPos[hIdx * 3 + 2] = pt.z - off * rz;

                    rHillPos[hIdx * 3]     = pt.x + off * rx;
                    rHillPos[hIdx * 3 + 1] = (b === 0) ? baseY : rH;
                    rHillPos[hIdx * 3 + 2] = pt.z + off * rz;
                }

                if (i < count - 1) {
                    // Water quads
                    for (let c = 0; c < wCols; c++) {
                        const a = i * wVertsPerRow + c;
                        const b = (i + 1) * wVertsPerRow + c;
                        wIdx.push(a, b, a + 1, a + 1, b, b + 1);
                    }
                    // Timber banks
                    const la0 = vB, la1 = vB+1, la2 = vB+2, la3 = vB+3;
                    const lb0 = vB+4, lb1 = vB+5, lb2 = vB+6, lb3 = vB+7;
                    lBankIdx.push(la0, la1, lb0, la1, lb1, lb0, la1, la2, lb1, la2, lb2, lb1, la2, la3, lb2, la3, lb3, lb2);
                    rBankIdx.push(la0, lb0, la1, la1, lb0, lb1, la1, lb1, la2, la2, lb1, lb2, la2, lb2, la3, la3, lb2, lb3);

                    // Towpath & Tier-1 Meadow
                    const pA = v2, pB = v2 + 2;
                    lPathIdx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rPathIdx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

                    lMeadowIdx.push(pA + 1, pB + 1, pA, pA, pB + 1, pB);
                    rMeadowIdx.push(pA, pB, pA + 1, pA + 1, pB, pB + 1);

                    // Layered Hills
                    for (let b = 0; b < hCols - 1; b++) {
                        const ha = i * hCols + b;
                        const hb = (i + 1) * hCols + b;
                        hillIdx.push(ha, hb, ha + 1, ha + 1, hb, hb + 1);
                    }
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

            // Assemble Timber Banks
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
            addRibbon(lMeadowPos, lMeadowUv, lMeadowIdx, this.materials.meadow, true, false);
            addRibbon(rMeadowPos, rMeadowUv, rMeadowIdx, this.materials.meadow, true, false);

            // Build Flat-Shaded Vertex-Colored Layered Low-Poly Countryside Hills
            const nearCol = new THREE.Color(track ? track.hillNear : 0x56a82e).convertSRGBToLinear();
            const farCol = new THREE.Color(track ? track.hillFar : 0x62ab5b).convertSRGBToLinear();
            const stepCol = new THREE.Color(0x9c7b48).convertSRGBToLinear(); // Earthy terraced step hint on steep rise

            const buildHillSide = (posArr, flipWinding) => {
                const idx = [];
                for (let i = 0; i < count - 1; i++) {
                    for (let b = 0; b < hCols - 1; b++) {
                        const ha = i * hCols + b;
                        const hb = (i + 1) * hCols + b;
                        if (flipWinding) {
                            idx.push(ha + 1, hb + 1, ha, ha, hb + 1, hb);
                        } else {
                            idx.push(ha, hb, ha + 1, ha + 1, hb, hb + 1);
                        }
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
                    const ny = flatGeo.attributes.normal.getY(t);
                    const blend = THREE.MathUtils.clamp((avgY - 12) / 115, 0, 1);
                    tmpCol.copy(nearCol).lerp(farCol, blend);
                    // Steep terrace step face tint (reference image 3 earth-grass terraced wall)
                    if (ny < 0.72 && avgY < 24) {
                        tmpCol.lerp(stepCol, 0.35);
                    }
                    // Subtle triangle-to-triangle variation for crisp low-poly look
                    const jitter = (((t * 17) % 11) - 5) * 0.008;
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
        // CHUNKED INSTANCED BRITISH VILLAGE SCENERY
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
            this.bridgesGroup.clear();
            this.sidingsGroup.clear();
            this.cloudsGroup.clear();
            this.startGateGroup.clear();
            this.finishGateGroup.clear();
            this.cloudItems = [];

            if (!this.sceneryBuckets) {
                this.sceneryBuckets = {
                    geos: {
                        box: new THREE.BoxGeometry(1, 1, 1),
                        gableRoof: createGableRoofGeometry(),
                        gableWall: createGableTriangleGeometry(),
                        cyl: new THREE.CylinderGeometry(0.45, 0.55, 1, 7),
                        cone: new THREE.ConeGeometry(0.65, 1, 7),
                        crown: new THREE.IcosahedronGeometry(0.62, 1),
                        bush: new THREE.IcosahedronGeometry(0.55, 1),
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
                        glass: this.materials.glass,
                        foliage: this.materials.foliage,
                        bunting: this.materials.bunting,
                        cloud: this.materials.cloud
                    }
                };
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

            // Helper to check if Z is near one of the 3 stone arch bridges
            const isNearBridge = (z) => this.bridgeZPositions.some(bz => Math.abs(z - bz) < 42);

            // 1. Timber Embankment Pilings & Oak Capping Rail Posts (every 9m along both riverbanks)
            for (let z = -300; z <= raceDistance + 420; z += 9) {
                const pt = profile.getPoint(z);
                for (const side of [-1, 1]) {
                    const px = pt.x + side * 60.4 * pt.right.x;
                    const pz = pt.z + side * 60.4 * pt.right.z;
                    addInst('woodTrim', 'box', px, 2.2, pz, 1.0, 5.8, 1.0, 0x724e30, 0, pt.heading, 0, false);
                }
            }

            // 2. Build 5 Authentic British House Archetypes helper
            const spawnBritishHouse = (cx, cy, cz, yaw, archetype) => {
                const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
                const place = (matKey, geoKey, lx, ly, lz, sx, sy, sz, col, lry = 0, lrx = 0, castShadow = true) => {
                    const wx = cx + lx * cosY + lz * sinY;
                    const wz = cz - lx * sinY + lz * cosY;
                    addInst(matKey, geoKey, wx, cy + ly, wz, sx, sy, sz, col, lrx, yaw + lry, 0, castShadow);
                };

                // Archetypes matching Reference Images 1, 2, 3:
                // 0: Terracotta Brick Cottage + clay roof + blue door + bay window
                // 1: Buttercup Yellow Dormer Cottage + red door
                // 2: Sage Green Slate House + coral door + bay window
                // 3: Cream-over-Brick Cross-Gable House (Image 3) + grey door + black iron front railings
                // 4: Teal / Powder Blue Village Cottage + slate roof + white door
                const palettes = [
                    { wallMat: 'brick',  wallCol: 0xd8b4a0, roofMat: 'roofTerracotta', roofCol: 0xe6b496, doorCol: 0x185c7a, trimCol: 0xe8e4dc },
                    { wallMat: 'stucco', wallCol: 0xd6b040, roofMat: 'roofTerracotta', roofCol: 0xebb89a, doorCol: 0xb0222b, trimCol: 0xedeae0 },
                    { wallMat: 'stucco', wallCol: 0x7ba372, roofMat: 'roofSlate',      roofCol: 0xb8c5d6, doorCol: 0xc24834, trimCol: 0xe8e6de },
                    { wallMat: 'brick',  wallCol: 0xd8b4a0, roofMat: 'roofTerracotta', roofCol: 0xd9a88a, doorCol: 0x5c6873, trimCol: 0xe5ddc8, twoTone: true },
                    { wallMat: 'stucco', wallCol: 0x3b869e, roofMat: 'roofSlate',      roofCol: 0xb8c5d6, doorCol: 0xe6e7e8, trimCol: 0xeae8e0 }
                ];
                const pal = palettes[archetype % palettes.length];
                const W = 22.0, H = 13.5, D = 15.0;
                const roofH = 7.6;

                if (pal.twoTone) {
                    // Ground floor red brick, upper floor warm cream stucco render (Image 3!)
                    place('brick', 'box', 0, 3.4, 0, W, 6.8, D, 0xd4ac98);
                    place('stucco', 'box', 0, 10.1, 0, W + 0.1, 6.7, D + 0.1, 0xe0d1a8);
                    // Cross-gable wing on left front
                    place('brick', 'box', -5.4, 3.4, 4.5, 9.6, 6.8, 9.0, 0xd4ac98);
                    place('stucco', 'box', -5.4, 10.1, 4.5, 9.7, 6.7, 9.1, 0xe0d1a8);
                    place('stucco', 'gableWall', -5.4, H, 4.5, 9.7, roofH * 0.88, 9.1, 0xe0d1a8);
                    place('roofTerracotta', 'gableRoof', -5.4, H - 0.1, 4.5, 10.2, roofH * 0.92, 9.6, 0xd9a88a);
                } else {
                    place(pal.wallMat, 'box', 0, H / 2, 0, W, H, D, pal.wallCol);
                }

                // Main pitched gable roof running left-to-right (rotated 90 deg so ridge runs along X!)
                place(pal.wallMat, 'gableWall', 0, H, 0, D, roofH, W, pal.wallCol, Math.PI / 2);
                place(pal.roofMat, 'gableRoof', 0, H - 0.1, 0, D + 0.4, roofH + 0.3, W + 0.4, pal.roofCol, Math.PI / 2);

                // Chimney stack + terracotta pot
                const chimX = (archetype % 2 === 0) ? -W * 0.36 : W * 0.36;
                place('brick', 'box', chimX, H + roofH * 0.65, -0.5, 2.5, 5.8, 2.5, 0xd4ac98);
                place('woodTrim', 'cyl', chimX, H + roofH * 0.65 + 3.4, -0.5, 1.1, 1.3, 1.1, 0xa84b28, 0, 0, false);

                // Dormer windows for Buttercup Yellow cottage (Image 1 middle)
                if (archetype % 5 === 1) {
                    for (const dx of [-5.2, 5.2]) {
                        place('stucco', 'box', dx, H + 2.5, D * 0.28, 3.6, 3.2, 3.2, pal.wallCol);
                        place(pal.roofMat, 'gableRoof', dx, H + 4.0, D * 0.28, 3.8, 1.9, 3.4, pal.roofCol);
                        place('woodTrim', 'box', dx, H + 2.5, D * 0.28 + 1.62, 2.1, 2.0, 0.25, pal.trimCol, 0, 0, false);
                        place('glass', 'box', dx, H + 2.5, D * 0.28 + 1.72, 1.6, 1.5, 0.15, 0x255a82, 0, 0, false);
                    }
                }

                // Front door + gabled porch canopy (facing +Z towards river!)
                const doorX = pal.twoTone ? 3.5 : 0;
                const doorZ = D / 2 + 0.15;
                place('woodTrim', 'box', doorX, 2.6, doorZ, 2.6, 5.2, 0.4, pal.doorCol, 0, 0, false);
                place('woodTrim', 'box', doorX, 5.4, doorZ + 0.6, 4.0, 0.4, 1.8, pal.trimCol, 0, 0, false);
                place(pal.roofMat, 'gableRoof', doorX, 5.6, doorZ + 0.6, 4.2, 1.8, 2.0, pal.roofCol, 0, 0, false);

                // White sash windows (2 upstairs, 1-2 downstairs) + stone sills
                const winZ = D / 2 + 0.12;
                const upperXs = pal.twoTone ? [-5.4, 3.5] : [-6.4, 0, 6.4];
                for (const wx of upperXs) {
                    const wz = (pal.twoTone && wx < 0) ? (9.0 + 0.12) : winZ;
                    place('woodTrim', 'box', wx, 9.6, wz, 3.2, 3.4, 0.35, pal.trimCol, 0, 0, false);
                    place('glass', 'box', wx, 9.6, wz + 0.15, 2.5, 2.7, 0.15, 0x255a82, 0, 0, false);
                    place('stone', 'box', wx, 7.8, wz + 0.2, 3.5, 0.45, 0.6, 0xd4c8b4, 0, 0, false);
                }
                const lowerXs = pal.twoTone ? [-5.4, 7.2] : [-6.4, 6.4];
                for (const wx of lowerXs) {
                    const wz = (pal.twoTone && wx < 0) ? (9.0 + 0.12) : winZ;
                    if (!pal.twoTone && archetype % 5 !== 1 && wx < 0) {
                        // Projecting ground-floor bay window (Image 1!)
                        place('stucco', 'box', wx, 3.2, wz + 0.8, 4.6, 4.8, 1.8, pal.trimCol);
                        place('glass', 'box', wx, 3.4, wz + 1.65, 3.8, 3.2, 0.25, 0x255a82, 0, 0, false);
                        place(pal.roofMat, 'gableRoof', wx, 5.6, wz + 0.8, 5.0, 1.6, 2.2, pal.roofCol, 0, 0, false);
                    } else {
                        place('woodTrim', 'box', wx, 3.6, wz, 3.2, 3.5, 0.35, pal.trimCol, 0, 0, false);
                        place('glass', 'box', wx, 3.6, wz + 0.15, 2.5, 2.7, 0.15, 0x255a82, 0, 0, false);
                        place('stone', 'box', wx, 1.8, wz + 0.2, 3.5, 0.45, 0.6, 0xd4c8b4, 0, 0, false);
                    }
                }

                // Front garden boundary: Cotswold stone wall OR wooden picket fence OR black iron railings (Images 1 & 3)
                const fenceZ = D / 2 + 4.8;
                if (archetype % 3 === 0) {
                    place('stone', 'box', -6.8, 1.1, fenceZ, 8.2, 2.2, 1.2, 0xd8ceb8, 0, 0, false);
                    place('stone', 'box',  6.8, 1.1, fenceZ, 8.2, 2.2, 1.2, 0xd8ceb8, 0, 0, false);
                } else {
                    const railCol = pal.twoTone ? 0x262d34 : 0x9b7048;
                    place('woodTrim', 'box', -6.8, 1.1, fenceZ, 8.2, 1.8, 0.35, railCol, 0, 0, false);
                    place('woodTrim', 'box',  6.8, 1.1, fenceZ, 8.2, 1.8, 0.35, railCol, 0, 0, false);
                }

                // Front garden bushes & flower pots
                place('foliage', 'bush', -4.2, 1.2, D / 2 + 2.2, 2.6, 2.1, 2.6, 0x4ca642, 0, 0, false);
                place('foliage', 'bush',  4.6, 1.2, D / 2 + 2.2, 2.3, 1.9, 2.3, 0x56b248, 0, 0, false);
            };

            // 3. Low-Poly Tree & Vegetation Helpers (Image 1: lush green, autumn yellow, 3-tier pine)
            const spawnLowPolyTree = (x, y, z, scale, variant) => {
                if (variant === 2) {
                    // 3-tier pine/spruce tree
                    addInst('woodTrim', 'cyl', x, y + scale * 0.3, z, scale * 0.22, scale * 0.7, scale * 0.22, 0x6b472b);
                    addInst('foliage', 'cone', x, y + scale * 0.95, z, scale * 1.15, scale * 1.0, scale * 1.15, 0x47913e);
                    addInst('foliage', 'cone', x, y + scale * 1.45, z, scale * 0.88, scale * 0.9, scale * 0.88, 0x52a346);
                    addInst('foliage', 'cone', x, y + scale * 1.9,  z, scale * 0.58, scale * 0.75, scale * 0.58, 0x5eb44f);
                } else {
                    const crownCol = (variant === 1) ? 0xe5b936 : 0x64b342;
                    addInst('woodTrim', 'cyl', x, y + scale * 0.45, z, scale * 0.24, scale * 1.05, scale * 0.24, 0x765032);
                    addInst('foliage', 'crown', x, y + scale * 1.32, z, scale * 1.38, scale * 1.48, scale * 1.38, crownCol, 0, rng() * 6, 0);
                }
            };

            // 4. Populate Lower Village Terrace (Tier 1: offset 98..134m, y ~ 4.9m) & Upper Terrace (Tier 2: offset 205..265m, y ~ 22.8m)
            for (let z = -220; z <= raceDistance + 480; z += 76) {
                if (isNearBridge(z)) continue;
                const pt = profile.getPoint(z);

                for (const side of [-1, 1]) {
                    const riverFaceYaw = (side === -1) ? (pt.heading + Math.PI / 2) : (pt.heading - Math.PI / 2);

                    // Tier 1 British House (~80% density for charming village spacing)
                    if (rng() > 0.18) {
                        const off1 = 104 + rng() * 18;
                        const hx = pt.x + side * off1 * pt.right.x;
                        const hz = pt.z + side * off1 * pt.right.z;
                        const hy = 4.3 + ((off1 - 85) / (154 - 85)) * (6.2 - 4.3) - 0.15;
                        const arch = Math.floor(rng() * 5);
                        spawnBritishHouse(hx, hy, hz, riverFaceYaw + (rng() - 0.5) * 0.14, arch);
                    }

                    // Trees & bushes beside Tier 1 cottages
                    if (rng() > 0.22) {
                        const txOff = 93 + rng() * 44;
                        const tz = z + 34 + (rng() - 0.5) * 14;
                        const tPt = profile.getPoint(tz);
                        const ty = 4.3 + ((txOff - 85) / (154 - 85)) * (6.2 - 4.3) - 0.1;
                        spawnLowPolyTree(
                            tPt.x + side * txOff * tPt.right.x,
                            ty,
                            tPt.z + side * txOff * tPt.right.z,
                            11.5 + rng() * 6.5,
                            Math.floor(rng() * 3)
                        );
                    }

                    // Victorian green streetlamps & wooden park benches along gravel towpath (offset ~82m)
                    if (Math.floor((z + 300) / 76) % 2 === 0) {
                        const lOff = 82.5;
                        const lx = pt.x + side * lOff * pt.right.x;
                        const lz = pt.z + side * lOff * pt.right.z;
                        addInst('woodTrim', 'cyl', lx, 4.3 + 4.8, lz, 0.55, 9.6, 0.55, 0x1d4e3b, 0, 0, 0, false);
                        addInst('woodTrim', 'box', lx, 4.3 + 9.8, lz, 1.3, 1.5, 1.3, 0xfff3b0, 0, 0, 0, false);

                        // Park bench 16m downstream of lamp
                        const bPt = profile.getPoint(z + 18);
                        const bx = bPt.x + side * 80.5 * bPt.right.x;
                        const bz = bPt.z + side * 80.5 * bPt.right.z;
                        addInst('woodTrim', 'box', bx, 4.3 + 1.0, bz, 5.2, 1.1, 2.0, 0x936640, 0, riverFaceYaw, 0, false);
                        addInst('woodTrim', 'box', bx, 4.3 + 2.1, bz, 5.2, 1.2, 0.4, 0x7b5332, 0, riverFaceYaw, 0, false);
                    }

                    // Tier 2 Upper Meadow Cottages & Trees (offset 205..262m, y ~ 22.8m)
                    if (rng() > 0.34) {
                        const off2 = 212 + rng() * 44;
                        const tz2 = z + 26 + (rng() - 0.5) * 20;
                        const pt2 = profile.getPoint(tz2);
                        const hy2 = 22.2;
                        const yaw2 = (side === -1) ? (pt2.heading + Math.PI / 2) : (pt2.heading - Math.PI / 2);
                        spawnBritishHouse(
                            pt2.x + side * off2 * pt2.right.x,
                            hy2,
                            pt2.z + side * off2 * pt2.right.z,
                            yaw2 + (rng() - 0.5) * 0.25,
                            Math.floor(rng() * 5)
                        );
                    }

                    if (rng() > 0.28) {
                        const t2Off = 195 + rng() * 95;
                        const t2Z = z - 18 + (rng() - 0.5) * 24;
                        const t2Pt = profile.getPoint(t2Z);
                        spawnLowPolyTree(
                            t2Pt.x + side * t2Off * t2Pt.right.x,
                            22.3,
                            t2Pt.z + side * t2Off * t2Pt.right.z,
                            14.0 + rng() * 8.5,
                            Math.floor(rng() * 3)
                        );
                    }
                }
            }

            // 5. Red & White Racing Barriers near Start, Bridges & Finish (Image 1 & 2)
            const barrierZones = [[-40, 140], [1050, 1250], [2450, 2650], [4060, 4280]];
            for (const [z0, z1] of barrierZones) {
                for (let z = z0; z <= z1; z += 18) {
                    const pt = profile.getPoint(z);
                    for (const side of [-1, 1]) {
                        const bx = pt.x + side * 66.0 * pt.right.x;
                        const bz = pt.z + side * 66.0 * pt.right.z;
                        const isRed = (Math.floor(z / 18) % 2 === 0);
                        addInst('woodTrim', 'box', bx, 5.2, bz, 1.8, 1.8, 8.5, isRed ? 0xe53845 : 0xf4f6f8, 0, pt.heading, 0, false);
                    }
                }
            }

            // 6. Riverside Sponsor & Regatta Banners + Festival Bunting Poles along BOTH Embankments
            const bannerLen = 30.0;
            const bannerH = 4.6;
            const bannerGeo = new THREE.PlaneGeometry(bannerLen - 1.2, bannerH - 0.7);
            const bannerBackGeo = new THREE.BoxGeometry(1.0, bannerH, bannerLen);
            this.surfaceGeos.push(bannerGeo, bannerBackGeo);

            const pennantPalette = [0xf42941, 0xffd426, 0x00b4d8, 0x45c868, 0xff70a6];
            for (let z = -60; z <= raceDistance + 160; z += 44) {
                if (isNearBridge(z)) continue;
                const pt = profile.getPoint(z);

                for (const side of [-1, 1]) {
                    const off = 63.4;
                    const bx = pt.x + side * off * pt.right.x;
                    const bz = pt.z + side * off * pt.right.z;

                    // Banner frame + textured Picket Piece / Duck Derby board
                    const bGroup = new THREE.Group();
                    bGroup.position.set(bx, 4.3 + bannerH / 2, bz);
                    bGroup.rotation.y = pt.heading;

                    const backing = new THREE.Mesh(bannerBackGeo, this.sidingBackingMat);
                    bGroup.add(backing);

                    const matIdx = Math.abs(Math.floor((z + 120) / 44) + (side > 0 ? 3 : 0)) % this.sidingBannerMats.length;
                    const faceMat = this.sidingBannerMats[matIdx];
                    const face = new THREE.Mesh(bannerGeo, faceMat);
                    face.position.x = (side === -1) ? 0.55 : -0.55;
                    face.rotation.y = (side === -1) ? (Math.PI / 2) : (-Math.PI / 2);
                    bGroup.add(face);
                    this.sidingsGroup.add(bGroup);

                    // Wooden bunting pole + fluttering colourful triangular pennants above banner!
                    const poleZ = z - 22;
                    const pPt = profile.getPoint(poleZ);
                    const px = pPt.x + side * off * pPt.right.x;
                    const pz = pPt.z + side * off * pPt.right.z;
                    addInst('woodTrim', 'cyl', px, 4.3 + 5.0, pz, 0.45, 10.0, 0.45, 0x7c5434, 0, 0, 0, false);

                    // String 8 colourful triangular flags across the 44m span with subtle catenary sag
                    const nextPt = profile.getPoint(poleZ + 44);
                    const nx = nextPt.x + side * off * nextPt.right.x;
                    const nz = nextPt.z + side * off * nextPt.right.z;
                    for (let f = 1; f <= 7; f++) {
                        const u = f / 8;
                        const fx = THREE.MathUtils.lerp(px, nx, u);
                        const fz = THREE.MathUtils.lerp(pz, nz, u);
                        const sag = 4 * u * (1 - u) * 2.1;
                        const fy = 4.3 + 9.6 - sag;
                        const pCol = pennantPalette[(f + (side > 0 ? 2 : 0)) % pennantPalette.length];
                        addInst('bunting', 'pennant', fx, fy, fz, 2.4, 2.1, 1.0, pCol, 0, pt.heading + Math.PI / 2, 0, false);
                    }
                }
            }

            // 7. Three Cotswold Stone Arch Bridges Spanning the River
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
                pFront.position.z = 10.2;
                pFront.castShadow = true;
                const pBack = new THREE.Mesh(this.bridgeGeos.parapetGeo, this.materials.stone);
                pBack.position.z = -10.2;
                pBack.castShadow = true;
                bridge.add(pFront, pBack);

                this.bridgesGroup.add(bridge);

                // Stone pier caps via instanced boxes
                for (const sx of [-94, -58, 58, 94]) {
                    const py = (Math.abs(sx) > 70) ? 12.0 : 47.0;
                    for (const sz of [-10.4, 10.4]) {
                        const cosH = Math.cos(bPt.heading), sinH = Math.sin(bPt.heading);
                        addInst('stone', 'box', bPt.x + sx * cosH + sz * sinH, py, bPt.z - sx * sinH + sz * cosH, 3.8, 3.2, 3.8, 0xf2e9d6, 0, bPt.heading, 0, false);
                    }
                }
            }

            // 8. Horizon Landmark: British Village Church Spire beyond the finish bridge (Image 2 center horizon)
            const churchZ = raceDistance + 520;
            const cPt = profile.getPoint(churchZ);
            const cx = cPt.x + 125; // Perched overlooking the river on right-side village rise
            const cy = 22.0;
            const cz = cPt.z;
            addInst('stone', 'box', cx, cy + 12, cz, 24, 24, 38, 0xdccfa8, 0, 0.25, 0, false);
            addInst('roofSlate', 'gableRoof', cx, cy + 24, cz, 25, 11, 39, 0xb4c0ce, 0, 0.25, 0, false);
            // Bell tower + tall spire
            addInst('stone', 'box', cx, cy + 25, cz - 14, 16, 50, 16, 0xe0d4b0, 0, 0.25, 0, false);
            addInst('roofSlate', 'cone', cx, cy + 63, cz - 14, 16.5, 28, 16.5, 0xb4c0ce, 0, 0.25, 0, false);

            // 9. Low-Poly Fluffy Clouds across Sunny Sky
            for (let c = 0; c < 42; c++) {
                const cz = -600 + rng() * (raceDistance + 2200);
                const cBasePt = profile.getPoint(Math.max(0, Math.min(raceDistance, cz)));
                const cxCloud = cBasePt.x + (rng() - 0.5) * 1700;
                const cyCloud = 185 + rng() * 115;
                const cloudScale = 18 + rng() * 24;

                const cg = new THREE.Group();
                cg.position.set(cxCloud, cyCloud, cz);
                const puffs = 3 + Math.floor(rng() * 3);
                for (let p = 0; p < puffs; p++) {
                    const m = new THREE.Mesh(this.sceneryBuckets.geos.cloud, this.materials.cloud);
                    m.position.set((p - puffs / 2) * cloudScale * 0.72, (rng() - 0.3) * cloudScale * 0.28, (rng() - 0.5) * cloudScale * 0.45);
                    m.scale.set(cloudScale * (0.75 + rng() * 0.45), cloudScale * (0.55 + rng() * 0.25), cloudScale * (0.65 + rng() * 0.35));
                    cg.add(m);
                }
                this.cloudsGroup.add(cg);
                this.cloudItems.push({ group: cg, speed: 2.2 + rng() * 2.8, baseX: cxCloud });
            }

            // 10. Start & Finish Regatta Gates (Buoy lines + white-timber Checkered Arch)
            this.buildRegattaGates(profile, raceDistance);

            // 11. Materialize Chunked InstancedMeshes with exact r128 bounding spheres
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
                const radius = bounds.getSize(new THREE.Vector3()).length() / 2 + 80;

                const geoClone = baseGeo.clone();
                geoClone.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
                this.chunkGeos.push(geoClone);

                const instMesh = new THREE.InstancedMesh(geoClone, mat, items.length);
                instMesh.position.copy(center);
                instMesh.castShadow = castShadow;
                instMesh.receiveShadow = true;
                instMesh.frustumCulled = true;

                for (let i = 0; i < items.length; i++) {
                    const it = items[i];
                    dummy.position.set(it.x - center.x, it.y - center.y, it.z - center.z);
                    dummy.rotation.set(it.rx, it.ry, it.rz);
                    dummy.scale.set(it.sx, it.sy, it.sz);
                    dummy.updateMatrix();
                    instMesh.setMatrixAt(i, dummy.matrix);
                    instMesh.setColorAt(i, color.setHex(it.hexColor).convertSRGBToLinear());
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
                checkTex.encoding = THREE.sRGBEncoding;

                this.gateAssets = {
                    buoyMatRed: new THREE.MeshStandardMaterial({ color: 0xf42941, roughness: 0.35 }),
                    buoyMatWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
                    buoyGeo: new THREE.SphereGeometry(0.95, 10, 8),
                    postMat: new THREE.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.5 }),
                    archBannerMat: new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.45 }),
                    finishStripGeo: new THREE.PlaneGeometry(120, 3.2),
                    stripMat: new THREE.MeshBasicMaterial({ map: checkTex, transparent: true, opacity: 0.85, toneMapped: false }),
                    pillarGeo: new THREE.CylinderGeometry(1.6, 2.0, 29, 10),
                    bannerGeo: new THREE.BoxGeometry(128, 7.5, 2.4)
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
                b.position.set(x, 0.35, 0);
                this.startGateGroup.add(b);
            }

            // Finish Archway at z = raceDistance
            const fPt = profile.getPoint(raceDistance);
            this.finishGateGroup.position.set(fPt.x, 0, fPt.z);
            this.finishGateGroup.rotation.y = fPt.heading;

            const p1 = new THREE.Mesh(ga.pillarGeo, ga.postMat);
            p1.position.set(-62.5, 14.5, 0);
            p1.castShadow = true;
            const p2 = new THREE.Mesh(ga.pillarGeo, ga.postMat);
            p2.position.set(62.5, 14.5, 0);
            p2.castShadow = true;

            const banner = new THREE.Mesh(ga.bannerGeo, ga.archBannerMat);
            banner.position.set(0, 25.5, 0);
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
                metalness: 0.04
            });
            const flowerPinkMat = new THREE.MeshStandardMaterial({ color: 0xff8ab8, roughness: 0.45 });
            const flowerCreamMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.45 });
            const stamenMat = new THREE.MeshStandardMaterial({ color: 0xffd028, roughness: 0.4 });

            // Build notched lily pad disc (ExtrudeGeometry)
            const makeNotchedPad = (radius) => {
                const shape = new THREE.Shape();
                shape.moveTo(0, 0);
                const startA = 0.28;
                const endA = Math.PI * 2 - 0.28;
                shape.absarc(0, 0, radius, startA, endA, false);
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

            // Lotus blossom on main & secondary pads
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

            // 15 slender reed blades + 5 velvet-brown cattails rising from water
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

            // Plump streamlined body facing +Z
            const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), bodyMat);
            torso.scale.set(0.88, 0.85, 1.55);
            root.add(torso);

            // Neck iridescent collar
            const neck1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.32, 8), neckMat);
            neck1.position.set(0, 0.22, 0.42);
            neck1.rotation.x = 0.35;
            root.add(neck1);

            const neck2 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.14, 8), purpleNeckMat);
            neck2.position.set(0, 0.13, 0.38);
            neck2.rotation.x = 0.35;
            root.add(neck2);

            // Head, eyes, beak & white cere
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

            // Fan tail + dark terminal band
            const tail = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.72), bodyMat);
            tail.position.set(0, 0.02, -0.82);
            tail.rotation.x = 0.08;
            root.add(tail);

            const tailBand = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.07, 0.18), darkBandMat);
            tailBand.position.set(0, 0.0, -1.10);
            tailBand.rotation.x = 0.08;
            root.add(tailBand);

            // Articulated left and right wings with double dark pigeon wing bars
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

            // Soft foam wake texture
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

            // Concentric water ripple ring texture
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

            // Wake pool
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

            // Ripple ring pool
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

            // 3D airborne splash droplets pool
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
