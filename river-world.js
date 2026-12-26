// river-world.js - Quacky Races WebGL River Core (Three.js r180)
//
// Owns the theme-independent river: water + riverbed shaders and ribbons, hazard templates
// (rocks, lily pads, reeds, pigeons), trout, splash/wake FX and the start/finish gates.
// Scenery lives in js/themes/*, sky/fog/lights/weather in js/atmosphere-engine.js. This class keeps
// the original RiverWorld API as a thin facade so script.js and tools/ keep working unchanged.

(function (global) {
    'use strict';

    const {
        createSeededRandom, mergeParts, makeColoredBox, makeColoredSphere,
        createRockBoulderGeometry
    } = global.ThemeUtils;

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

    function createVoronoiCausticTexture(anisotropy) {
        const S = 256;
        const cvs = document.createElement('canvas');
        cvs.width = S;
        cvs.height = S;
        const ctx = cvs.getContext('2d');
        const img = ctx.createImageData(S, S);
        const d = img.data;
        const rng = createSeededRandom(7331);

        const buildGridPoints = (G) => {
            const pts = new Array(G * G);
            for (let j = 0; j < G; j++) {
                for (let i = 0; i < G; i++) {
                    pts[j * G + i] = {
                        x: i + 0.12 + rng() * 0.76,
                        y: j + 0.12 + rng() * 0.76
                    };
                }
            }
            return pts;
        };

        const evalVoronoiEdge = (pts, G, u, v) => {
            const gx = u * G;
            const gy = v * G;
            const ix = Math.floor(gx);
            const iy = Math.floor(gy);
            let f1 = 9.0, f2 = 9.0;
            for (let dj = -1; dj <= 1; dj++) {
                const nj = ((iy + dj) % G + G) % G;
                const wrapY = (iy + dj) - nj;
                for (let di = -1; di <= 1; di++) {
                    const ni = ((ix + di) % G + G) % G;
                    const wrapX = (ix + di) - ni;
                    const p = pts[nj * G + ni];
                    const dx = (p.x + wrapX) - gx;
                    const dy = (p.y + wrapY) - gy;
                    const distSq = dx * dx + dy * dy;
                    if (distSq < f1) {
                        f2 = f1;
                        f1 = distSq;
                    } else if (distSq < f2) {
                        f2 = distSq;
                    }
                }
            }
            return Math.sqrt(f2) - Math.sqrt(f1);
        };

        const G1 = 7, G2 = 11;
        const pts1 = buildGridPoints(G1);
        const pts2 = buildGridPoints(G2);
        const inv1 = 1.0 / (0.21 - 0.012);
        const inv2 = 1.0 / (0.19 - 0.012);

        for (let py = 0; py < S; py++) {
            const v = py / S;
            for (let px = 0; px < S; px++) {
                const u = px / S;
                const e1 = evalVoronoiEdge(pts1, G1, u, v);
                const e2 = evalVoronoiEdge(pts2, G2, u, v);
                const t1 = Math.max(0, Math.min(1, (0.21 - e1) * inv1));
                const t2 = Math.max(0, Math.min(1, (0.19 - e2) * inv2));
                const r = Math.round(t1 * t1 * (3 - 2 * t1) * 255);
                const g = Math.round(t2 * t2 * (3 - 2 * t2) * 255);
                const idx = (py * S + px) * 4;
                d[idx] = r;
                d[idx + 1] = g;
                d[idx + 2] = r;
                d[idx + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);

        const tex = new THREE.CanvasTexture(cvs);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = anisotropy || 4;
        tex.needsUpdate = true;
        return tex;
    }

    class RiverWorldManager {
        constructor() {
            this.scene = null;
            this.renderer = null;
            this.landscapeGroup = null;
            this.lights = null;
            this.textureCache = null;

            this.textures = {};
            this.materials = {};
            this.waterMat = null;
            this.riverbedMat = null;
            this.waterMesh = null;
            this.channelGroup = new THREE.Group();
            this.channelGeos = [];
            this.troutGroup = new THREE.Group();
            this.startGateGroup = new THREE.Group();
            this.finishGateGroup = new THREE.Group();
            this._emptyGroup = new THREE.Group();

            this.lilyPadTemplate = null;
            this.reedTemplate = null;
            this.pigeonTemplate = null;
            this.rockTemplates = [];
            this.fallbackRockTemplate = null;
            this.rockCollarTex = null;
            this.rockCollarGeo = null;
            this.troutTemplate = null;
            this.troutAnimations = [];
            this.fallbackTroutTemplate = null;
            this.troutItems = [];
            this.nextTroutJumpTime = 2.0;
            this.assetsReadyPromise = Promise.resolve();

            this.waterFX = null;
            this.activeTrack = null;
            this.activeProfile = null;
            this.activeRaceDistance = (typeof COURSE_LENGTH_M !== 'undefined') ? COURSE_LENGTH_M : 2100;
            this._lastBuild = null;

            // Analytic wave + ripple/wake impulse field (shared CPU physics + GPU water shader)
            this._waveTime = 0;
            this._RIPPLE_SPEED = 16.0;
            this._RIPPLE_MAX_AGE = 3.2;
            this._ripples = Array.from({ length: 16 }, () => ({ x: 0, z: 0, birthTime: -999, strength: 0, active: false }));
            this._rippleCursor = 0;
            this._duckWakes = Array.from({ length: 8 }, () => ({ x: 0, z: 0, heading: 0, sinH: 0, cosH: 1, speed: 0, active: false }));

            // Half-res planar reflection state (allocated once in init)
            this.reflectionsEnabled = true;
            this.reflectionRT = null;
            this.reflectionCamera = null;
            this._reflDir = new THREE.Vector3();
            this._reflLook = new THREE.Vector3();
            this._reflUp = new THREE.Vector3();
            this._reflPlane = new THREE.Plane();
            this._reflNormal = new THREE.Vector3();
            this._reflClipV4 = new THREE.Vector4();
            this._reflQ = new THREE.Vector4();
        }

        // ---------------------------------------------------------------
        // Facade: scenery/atmosphere now live in the active theme and the AtmosphereEngine.
        // Getters keep the original RiverWorld property names working for script.js and tools/.
        // ---------------------------------------------------------------
        get theme() { return global.ThemeManager ? global.ThemeManager.active : null; }
        get sceneryGroup() { const t = this.theme; return (t && t.sceneryGroup) || this._emptyGroup; }
        get benchGroup() { const t = this.theme; return (t && t.benchGroup) || this._emptyGroup; }
        get bridgesGroup() { const t = this.theme; return (t && t.bridgesGroup) || this._emptyGroup; }
        get sidingsGroup() { const t = this.theme; return (t && t.sidingsGroup) || this._emptyGroup; }
        get trafficGroup() { const t = this.theme; return (t && t.trafficGroup) || this._emptyGroup; }
        get surfaceGroup() { return this.channelGroup; }
        get cloudsGroup() { return (global.AtmosphereEngine && global.AtmosphereEngine.cloudsGroup) || this._emptyGroup; }
        get streetAssets() { const t = this.theme; return t ? t.streetAssets : null; }
        get benchTransforms() { const t = this.theme; return (t && t.benchTransforms) || []; }
        get skyDome() { return global.AtmosphereEngine ? global.AtmosphereEngine.skyDome : null; }
        get skyMat() { return global.AtmosphereEngine ? global.AtmosphereEngine.skyMat : null; }

        init(scene, renderer, landscapeGroup, lights) {
            this.scene = scene;
            this.renderer = renderer;
            this.landscapeGroup = landscapeGroup;
            this.lights = lights;
            this.textureCache = new global.TextureCache(renderer);

            landscapeGroup.add(this.channelGroup, this.troutGroup, this.startGateGroup, this.finishGateGroup);

            this.loadTextures();
            this.createWaterMaterial();
            this.createRiverbedMaterial();

            // Half-res planar reflection target (allocated once; reused across theme/weather/race rebuilds)
            const urlParams = (typeof window !== 'undefined' && window.location) ? new URLSearchParams(window.location.search) : null;
            this.reflectionsEnabled = !(urlParams && urlParams.get('reflections') === '0');
            const gl2 = renderer.capabilities && renderer.capabilities.isWebGL2;
            const halfFloatOk = gl2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
            const rtType = halfFloatOk ? THREE.HalfFloatType : THREE.UnsignedByteType;
            this.reflectionRT = new THREE.WebGLRenderTarget(2, 2, {
                minFilter: THREE.LinearFilter,
                magFilter: THREE.LinearFilter,
                type: rtType,
                depthBuffer: true,
                stencilBuffer: false
            });
            this.reflectionRT.texture.colorSpace = THREE.LinearSRGBColorSpace;
            this.reflectionCamera = new THREE.PerspectiveCamera();
            if (typeof window !== 'undefined') {
                this.resizeReflections(window.innerWidth, window.innerHeight);
            }
            if (this.waterMat) {
                this.waterMat.uniforms.uReflectionMap.value = this.reflectionRT.texture;
            }

            const saved = (typeof loadPersistentOtherSettings === 'function') ? loadPersistentOtherSettings() : {};
            global.AtmosphereEngine.init({
                scene, renderer, lights,
                waterMat: this.waterMat,
                riverbedMat: this.riverbedMat,
                parent: landscapeGroup,
                initialPreset: saved.weather
            });

            this.createTemplates();
            this.waterFX = new WaterFXSystem(
                scene,
                (x, z, strength) => this.addWaveImpulse(x, z, strength),
                () => this.resetWaveField()
            );

            global.ThemeManager.configure({
                root: landscapeGroup,
                textureCache: this.textureCache,
                coreMaterials: { water: this.waterMat, riverbed: this.riverbedMat },
                getBuildContext: () => this._lastBuild,
                isBusy: global.ThemeManager.isBusy
            });
            // init() of the theme runs synchronously up to its async asset loads, so the groups exist now.
            const themePromise = global.ThemeManager.setTheme(saved.theme);
            this.assetsReadyPromise = Promise.all([this.preloadWorldModels(), themePromise]).then(() => {});
        }

        /** Core-owned textures only (water normal, pebbles, caustics, lily pads). Theme textures load in the theme. */
        loadTextures() {
            const cache = this.textureCache;
            const maxAniso = cache.maxAnisotropy;
            this.textures.waterNormal = cache.acquire('images/textures/water-normal.jpg', { srgb: false });
            this.textures.riverbedPebbles = cache.acquire('images/textures/riverbed-pebbles.jpg');
            this.textures.voronoiCaustic = createVoronoiCausticTexture(maxAniso);
            this.textures.lilyPad = createLilyPadTexture();

            // Procedural-rock fallback (only used if models/rocks.glb fails to load)
            this.materials.fallbackRock = new THREE.MeshStandardMaterial({
                map: cache.acquire('images/textures/cliff-strata.jpg'),
                normalMap: cache.acquire('images/textures/cliff-strata-normal.jpg', { srgb: false }),
                normalScale: new THREE.Vector2(1.35, 1.35),
                roughness: 0.92,
                metalness: 0.02,
                envMapIntensity: 0.18
            });
        }

        /** Sky/fog/light/water colours for the course now come from AtmosphereEngine (sunny uses the track palette). */
        applyTrackTheme(track) {
            this.activeTrack = track;
            if (track && global.AtmosphereEngine) global.AtmosphereEngine.setTrackPalette(track);
        }

        /**
         * Builds the water channel (core) then asks the active theme to build its scenery around it.
         * Signature kept from the original API.
         */
        buildRiverAndTerrain(profile, raceDistance, track) {
            this.activeProfile = profile;
            this.activeRaceDistance = raceDistance;
            const channel = { halfWidth: 60.0, minZ: -1800, maxZ: raceDistance + 1500, stepZ: 18 };
            this.buildRiverChannel(profile, channel);
            this._lastBuild = { track, profile, raceDistance, channel };
            global.ThemeManager.build(this._lastBuild);
        }

        /** Finishes the core-owned parts of a course build: trout reset, start/finish gates, clouds. */
        buildVillageAndProps(track, profile, raceDistance) {
            this.activeProfile = profile;
            this.activeRaceDistance = raceDistance;
            this.resetTroutPositions(profile);
            this.startGateGroup.clear();
            this.finishGateGroup.clear();
            this.buildRegattaGates(profile, raceDistance);
            global.AtmosphereEngine.layoutClouds(profile, raceDistance, track);
        }

        getBridgePositions() {
            return global.ThemeManager.getBridgePositions();
        }

        /**
         * Hands the live hazard list (script.js activeHazards; the same array is filled afterwards) to the water shader.
         * Only rocks and reeds raise foam. The nearest 12 to the camera are re-picked a few times per second.
         */
        setWaterObstacles(hazards) {
            this._obstacleSrc = Array.isArray(hazards) ? hazards : null;
            this._obstacleTimer = 1;
            if (this.waterMat) this.waterMat.uniforms.uObstacleCount.value = 0;
        }

        _refreshWaterObstacles(camera) {
            const u = this.waterMat && this.waterMat.uniforms;
            if (!u) return;
            const src = this._obstacleSrc;
            if (!src || !camera) { u.uObstacleCount.value = 0; return; }
            if (!this._obsIdx) {
                this._obsIdx = new Int32Array(12);
                this._obsDist = new Float32Array(12);
            }
            const idx = this._obsIdx, dist = this._obsDist;
            let n = 0;
            // Bias the pick ~250 m along the view direction so the 12 slots go to obstacles that are on screen
            if (!this._obsFwd) this._obsFwd = new THREE.Vector3();
            camera.getWorldDirection(this._obsFwd);
            const cx = camera.position.x + this._obsFwd.x * 250, cz = camera.position.z + this._obsFwd.z * 250;
            for (let i = 0; i < src.length; i++) {
                const h = src[i];
                if (h.type !== 'rock' && h.type !== 'reed') continue;
                const dx = h.worldX - cx, dz = h.worldZ - cz;
                const d = dx * dx + dz * dz;
                if (d > 1600 * 1600) continue;
                if (n === 12 && d >= dist[11]) continue;
                let p = (n < 12) ? n++ : 11;
                while (p > 0 && dist[p - 1] > d) { dist[p] = dist[p - 1]; idx[p] = idx[p - 1]; p--; }
                dist[p] = d; idx[p] = i;
            }
            for (let k = 0; k < n; k++) {
                const h = src[idx[k]];
                u.uObstacles.value[k].set(h.worldX, h.worldZ, h.radius || 4.5, 0);
            }
            u.uObstacleCount.value = n;
        }

        update(deltaReal, deltaSim, time, camera) {
            this._waveTime = time;
            if (this.waterMat) {
                this.waterMat.uniforms.uTime.value = time;
                this._obstacleTimer = (this._obstacleTimer || 0) + (deltaReal || 0);
                if (this._obstacleTimer > 0.25) {
                    this._obstacleTimer = 0;
                    this._refreshWaterObstacles(camera);
                }
            }
            if (this.riverbedMat) {
                this.riverbedMat.uniforms.uTime.value = time;
            }
            global.AtmosphereEngine.update(deltaReal || 0, time, camera);
            global.ThemeManager.update(Math.min(deltaReal || 0.016, 0.05), time, global.AtmosphereEngine.weatherState);
            this.updateTrout(deltaReal, deltaSim, time, camera);
            if (this.waterFX) {
                this.waterFX.update(deltaSim);
            }
        }

        setReflectionsEnabled(enabled) {
            this.reflectionsEnabled = !!enabled;
            if (!this.reflectionsEnabled && this.waterMat) {
                this.waterMat.uniforms.uReflectionStrength.value = 0.0;
            }
        }

        resizeReflections(cssW, cssH) {
            if (!this.reflectionRT || !cssW || !cssH) return;
            const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1, 1.5);
            const rw = Math.max(2, Math.floor(cssW * dpr * 0.5));
            const rh = Math.max(2, Math.floor(cssH * dpr * 0.5));
            if (this.reflectionRT.width !== rw || this.reflectionRT.height !== rh) {
                this.reflectionRT.setSize(rw, rh);
            }
        }

        renderReflections(camera) {
            if (!this.reflectionsEnabled || !this.reflectionRT || !this.reflectionCamera || !this.renderer || !this.scene || !this.waterMat || !camera) {
                if (this.waterMat) this.waterMat.uniforms.uReflectionStrength.value = 0.0;
                return;
            }
            const rc = this.reflectionCamera;
            rc.fov = camera.fov;
            rc.aspect = camera.aspect;
            rc.near = camera.near;
            rc.far = camera.far;
            if (camera.view && camera.view.enabled) {
                rc.setViewOffset(
                    camera.view.fullWidth, camera.view.fullHeight,
                    -camera.view.offsetX, camera.view.offsetY,
                    camera.view.width, camera.view.height
                );
            } else if (rc.view && rc.view.enabled) {
                rc.clearViewOffset();
            }

            rc.position.set(camera.position.x, -camera.position.y, camera.position.z);
            this._reflUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
            this._reflUp.y *= -1;
            rc.up.copy(this._reflUp);

            camera.getWorldDirection(this._reflDir);
            this._reflDir.y *= -1;
            this._reflLook.copy(rc.position).add(this._reflDir);
            rc.lookAt(this._reflLook);
            rc.updateMatrixWorld(true);
            rc.updateProjectionMatrix();

            this.waterMat.uniforms.uReflectionMatrix.value.multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse);

            // Lengyel oblique near-plane clip at y = 0.02 so terrain/pilings below water don't bleed into reflection
            this._reflPlane.set(this._reflNormal.set(0, 1, 0), -0.02).applyMatrix4(rc.matrixWorldInverse);
            if (this._reflPlane.normal.z < 0) {
                const p = this._reflClipV4.set(
                    this._reflPlane.normal.x,
                    this._reflPlane.normal.y,
                    this._reflPlane.normal.z,
                    this._reflPlane.constant
                );
                const e = rc.projectionMatrix.elements;
                const q = this._reflQ.set(
                    (Math.sign(p.x) + e[8]) / e[0],
                    (Math.sign(p.y) + e[9]) / e[5],
                    -1.0,
                    (1.0 + e[10]) / e[14]
                );
                const dot = p.dot(q);
                if (Math.abs(dot) > 1e-6) {
                    p.multiplyScalar(2.0 / dot);
                    e[2] = p.x;
                    e[6] = p.y;
                    e[10] = p.z + 1.0;
                    e[14] = p.w;
                }
            }

            const renderer = this.renderer;
            const prevTarget = renderer.getRenderTarget();
            const prevShadowAuto = renderer.shadowMap.autoUpdate;
            const prevChannelVis = this.channelGroup.visible;
            const prevTroutVis = this.troutGroup.visible;
            const prevFxVis = this.waterFX ? this.waterFX.group.visible : false;

            try {
                this.channelGroup.visible = false;
                this.troutGroup.visible = false;
                if (this.waterFX) this.waterFX.group.visible = false;

                renderer.shadowMap.autoUpdate = false;
                renderer.setRenderTarget(this.reflectionRT);
                renderer.clear();
                renderer.render(this.scene, rc);
                this.waterMat.uniforms.uReflectionStrength.value = 1.0;
            } finally {
                this.channelGroup.visible = prevChannelVis;
                this.troutGroup.visible = prevTroutVis;
                if (this.waterFX) this.waterFX.group.visible = prevFxVis;
                renderer.shadowMap.autoUpdate = prevShadowAuto;
                renderer.setRenderTarget(prevTarget);
            }
        }

        addWaveImpulse(x, z, strength = 1.0) {
            const r = this._ripples[this._rippleCursor];
            this._rippleCursor = (this._rippleCursor + 1) % this._ripples.length;
            r.x = x;
            r.z = z;
            r.birthTime = this._waveTime;
            r.strength = Math.min(2.0, Math.max(0.15, strength));
            r.active = true;
        }

        resetWaveField() {
            for (let i = 0; i < this._ripples.length; i++) {
                const r = this._ripples[i];
                r.birthTime = -999;
                r.strength = 0;
                r.active = false;
                if (this.waterMat) this.waterMat.uniforms.uRipples.value[i].set(0, 0, -999, 0);
            }
            for (let i = 0; i < this._duckWakes.length; i++) {
                const w = this._duckWakes[i];
                w.speed = 0;
                w.active = false;
                if (this.waterMat) this.waterMat.uniforms.uDuckWakes.value[i].set(0, 0, 0, 0);
            }
        }

        syncDuckWakes(racers) {
            const uWakes = this.waterMat ? this.waterMat.uniforms.uDuckWakes.value : null;
            const uRipples = this.waterMat ? this.waterMat.uniforms.uRipples.value : null;
            for (let i = 0; i < this._duckWakes.length; i++) {
                const w = this._duckWakes[i];
                w.speed = 0;
                w.active = false;
                if (uWakes) uWakes[i].set(0, 0, 0, 0);
            }
            if (Array.isArray(racers)) {
                for (let i = 0; i < racers.length; i++) {
                    const r = racers[i];
                    if (!r || !r.mesh) continue;
                    const slot = (typeof r.id === 'number' && r.id >= 0 && r.id < this._duckWakes.length) ? r.id : i;
                    const w = this._duckWakes[slot];
                    if (!w) continue;
                    const h = r.kartTiltGroup ? r.kartTiltGroup.rotation.y : 0;
                    w.x = r.mesh.position.x;
                    w.z = r.mesh.position.z;
                    w.heading = h;
                    w.sinH = Math.sin(h);
                    w.cosH = Math.cos(h);
                    w.speed = r.currentSpeed || 0;
                    w.active = true;
                    if (uWakes) uWakes[slot].set(w.x, w.z, w.heading, w.speed);
                }
            }
            if (uRipples) {
                for (let i = 0; i < this._ripples.length; i++) {
                    const r = this._ripples[i];
                    if (r.active) {
                        uRipples[i].set(r.x, r.z, r.birthTime, r.strength);
                    } else {
                        uRipples[i].set(0, 0, -999, 0);
                    }
                }
            }
        }

        sampleWaterSurface(x, z, time, excludeDuckId, out) {
            const chop = this.waterMat ? this.waterMat.uniforms.uChop.value : 1.0;

            // 1. Base river sine waves (matching waterMat vertex shader)
            const p1 = z * 0.042 - time * 1.65 + x * 0.026;
            const p2 = x * 0.068 + z * 0.030 - time * 1.35;
            const p3 = (x - z) * 0.055 + time * 1.15;
            const c1 = Math.cos(p1), s2 = Math.sin(p2), c3 = Math.cos(p3);

            let h = (Math.sin(p1) * 0.24 + Math.cos(p2) * 0.14 + Math.sin(p3) * 0.08) * chop;
            let dx = (c1 * 0.24 * 0.026 - s2 * 0.14 * 0.068 + c3 * 0.08 * 0.055) * chop;
            let dz = (c1 * 0.24 * 0.042 - s2 * 0.14 * 0.030 - c3 * 0.08 * 0.055) * chop;
            let pushX = 0;
            let pushZ = 0;

            // 2. Expanding radial splash / hop / trout ripples
            const rSpeed = this._RIPPLE_SPEED;
            const rMaxAge = this._RIPPLE_MAX_AGE;
            for (let i = 0; i < this._ripples.length; i++) {
                const r = this._ripples[i];
                if (!r.active) continue;
                const age = time - r.birthTime;
                if (age < 0 || age > rMaxAge) continue;
                const rx = x - r.x;
                const rz = z - r.z;
                const dist = Math.hypot(rx, rz);
                if (dist < 0.05) continue;
                const R = age * rSpeed;
                const deltaR = dist - R;
                if (deltaR > 9.0 || deltaR < -9.0) continue;

                const fade = (1.0 - age / rMaxAge) * r.strength;
                const env = Math.exp(-(deltaR * deltaR) / 14.0) * fade;
                const wave = Math.cos(deltaR * 1.15);
                const dWave = -Math.sin(deltaR * 1.15) * 1.15;

                h += wave * env * 0.36;
                const ux = rx / dist;
                const uz = rz / dist;
                const slope = dWave * env * 0.36;
                dx += ux * slope;
                dz += uz * slope;
                const push = env * 1.85;
                pushX += ux * push;
                pushZ += uz * push;
            }

            // 3. Other ducks' Kelvin V-wakes
            for (let i = 0; i < this._duckWakes.length; i++) {
                if (i === excludeDuckId) continue;
                const w = this._duckWakes[i];
                if (!w.active || w.speed < 1.5) continue;
                const rx = x - w.x;
                const rz = z - w.z;
                const along = -(rx * w.sinH + rz * w.cosH);
                if (along < 1.5 || along > 54.0) continue;
                const across = rx * w.cosH - rz * w.sinH;
                const arm = 2.2 + along * 0.36;
                const armDist = Math.abs(across) - arm;
                if (armDist > 8.5 || armDist < -8.5) continue;

                const spdFactor = Math.min(1.3, w.speed / 24.0);
                const longFade = Math.min(1.0, (along - 1.5) / 5.0) * (1.0 - along / 54.0);
                const env = Math.exp(-(armDist * armDist) / 11.0) * longFade * spdFactor;
                const crest = Math.cos(armDist * 1.05);
                const dCrest = -Math.sin(armDist * 1.05) * 1.05;

                h += crest * env * 0.28;
                const sideSign = across >= 0 ? 1.0 : -1.0;
                const nx = w.cosH * sideSign;
                const nz = -w.sinH * sideSign;
                const slope = dCrest * env * 0.28;
                dx += nx * slope;
                dz += nz * slope;
                const push = env * 1.65;
                pushX += nx * push;
                pushZ += nz * push;
            }

            // 4. Environmental obstacle chop (rocks & reeds)
            const obs = this._obstacleSrc;
            if (obs && obs.length > 0) {
                for (let i = 0; i < obs.length; i++) {
                    const ob = obs[i];
                    if (ob.type !== 'rock' && ob.type !== 'reed') continue;
                    const rad = ob.radius || 4.5;
                    const maxR = rad * 3.8;
                    const rx = x - ob.worldX;
                    if (rx > maxR || rx < -maxR) continue;
                    const rz = z - ob.worldZ;
                    if (rz > maxR || rz < -maxR) continue;
                    const distSq = rx * rx + rz * rz;
                    if (distSq >= maxR * maxR) continue;
                    const dist = Math.sqrt(distSq);
                    const ringFade = Math.max(0, 1.0 - dist / maxR) * Math.min(1.0, dist / Math.max(1.0, rad));
                    const phase = (dist - rad) * 0.85 - time * 2.3;
                    h += Math.sin(phase) * 0.16 * ringFade;
                    const invD = 1.0 / Math.max(0.1, dist);
                    const ux = rx * invD;
                    const uz = rz * invD;
                    const slope = Math.cos(phase) * 0.85 * 0.16 * ringFade;
                    dx += ux * slope;
                    dz += uz * slope;
                    pushX += ux * ringFade * 1.1;
                    pushZ += uz * ringFade * 1.1;
                }
            }

            out.height = h;
            out.dx = dx;
            out.dz = dz;
            out.pushX = pushX;
            out.pushZ = pushZ;
            return out;
        }

        createRiverbedMaterial() {
            this.riverbedMat = new THREE.ShaderMaterial({
                fog: false,
                uniforms: {
                    uTime: { value: 0 },
                    uPebbleMap: { value: this.textures.riverbedPebbles },
                    uCausticMap: { value: this.textures.voronoiCaustic },
                    uShallowColor: { value: new THREE.Color(0x4ae4dc) },
                    uDeepColor: { value: new THREE.Color(0x117ca6) },
                    uFogColor: { value: new THREE.Color(0xaedfff) },
                    uFogDensity: { value: 4.4e-4 },
                    uLightLevel: { value: 1.0 }
                },
                vertexShader: `
                    varying vec2 vUv;
                    varying vec3 vWorldPos;
                    varying float vViewDist;
                    void main() {
                        vUv = uv;
                        vec4 wp = modelMatrix * vec4(position, 1.0);
                        vWorldPos = wp.xyz;
                        vec4 mvPos = viewMatrix * wp;
                        vViewDist = -mvPos.z;
                        gl_Position = projectionMatrix * mvPos;
                    }
                `,
                fragmentShader: `
                    uniform float uTime;
                    uniform sampler2D uPebbleMap;
                    uniform sampler2D uCausticMap;
                    uniform vec3 uShallowColor;
                    uniform vec3 uDeepColor;
                    uniform vec3 uFogColor;
                    uniform float uFogDensity;
                    uniform float uLightLevel;

                    varying vec2 vUv;
                    varying vec3 vWorldPos;
                    varying float vViewDist;

                    void main() {
                        vec2 pebbleUv = vWorldPos.xz / 38.0;
                        vec3 pebbles = texture2D(uPebbleMap, pebbleUv).rgb;

                        float edgeDist = min(vUv.x, 1.0 - vUv.x);
                        float depthT = smoothstep(0.0, 0.35, edgeDist);

                        // Scaled-up dual-layer animated Voronoi sunlight caustic web on shallow/mid pebble floor
                        vec2 warp = vec2(sin(vWorldPos.z * 0.045 + uTime * 1.15), cos(vWorldPos.x * 0.045 - uTime * 0.95)) * 0.016;
                        float w1 = texture2D(uCausticMap, vWorldPos.xz * 0.0080 + vec2(0.005, -0.022) * uTime + warp).r;
                        float w2 = texture2D(uCausticMap, vWorldPos.xz * 0.0094 + vec2(-0.008, -0.015) * uTime - warp * 0.7).g;
                        float cVal = clamp(w1 * 0.80 + w2 * 0.58 + w1 * w2 * 0.65, 0.0, 1.28);
                        vec3 causticLight = mix(vec3(0.58, 0.96, 1.0), vec3(0.96, 1.0, 0.92), 0.5) * cVal * (0.58 - depthT * 0.18);

                        // Luminous turquoise-emerald underwater absorption
                        vec3 absorb = mix(uShallowColor * 0.96, uDeepColor * 0.78, depthT);
                        vec3 col = mix(pebbles * 1.18, pebbles * absorb * 1.72, 0.24 + depthT * 0.46) + causticLight;

                        // Ambient occlusion darker near vertical timber retaining pilings
                        float bankAO = smoothstep(0.0, 0.08, edgeDist);
                        col *= mix(0.62, 1.0, bankAO);
                        col *= uLightLevel;

                        gl_FragColor = vec4(col, 1.0);
                        #include <tonemapping_fragment>
                        #include <colorspace_fragment>

                        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vViewDist * vViewDist);
                        vec3 fogOut = linearToOutputTexel(vec4(uFogColor, 1.0)).rgb;
                        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogOut, clamp(fogFactor, 0.0, 1.0));
                    }
                `
            });
        }

        createWaterMaterial() {
            this.waterMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                fog: false,
                uniforms: {
                    uTime: { value: 0 },
                    uWaterNormal: { value: this.textures.waterNormal },
                    uCausticMap: { value: this.textures.voronoiCaustic },
                    uShallowColor: { value: new THREE.Color(0x28c7d8) },
                    uDeepColor: { value: new THREE.Color(0x0c6ea8) },
                    uSkyColor: { value: new THREE.Color(0x7fd2ff) },
                    uSkyTopColor: { value: new THREE.Color(0x1b7be0) },
                    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
                    uSunColor: { value: new THREE.Color(0xfff8e2) },
                    uFogColor: { value: new THREE.Color(0xaedfff) },
                    uFogDensity: { value: 4.4e-4 },
                    uChop: { value: 1.0 },
                    uReflectivity: { value: 1.0 },
                    uSpecular: { value: 1.0 },
                    uLightLevel: { value: 1.0 },
                    uRain: { value: 0.0 },
                    uObstacleCount: { value: 0 },
                    uObstacles: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 1, 0)) },
                    uReflectionMap: { value: null },
                    uReflectionMatrix: { value: new THREE.Matrix4() },
                    uReflectionStrength: { value: 0.0 },
                    uRipples: { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, -999, 0)) },
                    uDuckWakes: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }
                },
                vertexShader: `
                    uniform float uTime;
                    uniform float uChop;
                    varying vec2 vUv;
                    varying vec3 vWorldPos;
                    varying float vViewDist;
                    varying float vWaveHeight;

                    void main() {
                        vUv = uv;
                        vec3 pos = position;
                        float bankTaper = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.92, uv.x);
                        float w1 = sin(pos.z * 0.042 - uTime * 1.65 + pos.x * 0.026) * 0.24;
                        float w2 = cos(pos.x * 0.068 + pos.z * 0.030 - uTime * 1.35) * 0.14;
                        float w3 = sin((pos.x - pos.z) * 0.055 + uTime * 1.15) * 0.08;
                        float disp = (w1 + w2 + w3) * bankTaper * uChop;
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
                    uniform sampler2D uWaterNormal;
                    uniform sampler2D uCausticMap;
                    uniform vec3 uShallowColor;
                    uniform vec3 uDeepColor;
                    uniform vec3 uSkyColor;
                    uniform vec3 uSkyTopColor;
                    uniform vec3 uSunDir;
                    uniform vec3 uSunColor;
                    uniform vec3 uFogColor;
                    uniform float uFogDensity;
                    uniform float uChop;
                    uniform float uReflectivity;
                    uniform float uSpecular;
                    uniform float uLightLevel;
                    uniform float uRain;
                    uniform int uObstacleCount;
                    uniform vec4 uObstacles[12]; // xy = world XZ, z = radius
                    uniform sampler2D uReflectionMap;
                    uniform mat4 uReflectionMatrix;
                    uniform float uReflectionStrength;
                    uniform vec4 uRipples[16]; // xy = world XZ, z = birthTime, w = strength
                    uniform vec4 uDuckWakes[8]; // xy = world XZ, z = heading, w = speed

                    varying vec2 vUv;
                    varying vec3 vWorldPos;
                    varying float vViewDist;
                    varying float vWaveHeight;

                    vec3 unpackNormal(vec2 uv) {
                        vec3 n = texture2D(uWaterNormal, uv).xyz * 2.0 - 1.0;
                        return n;
                    }

                    void main() {
                        // Scaled-up cross-flowing liquid ripple layers (~2.4x broader pattern)
                        vec2 uv1 = vWorldPos.xz * 0.0085 + vec2(0.007, -0.026) * uTime;
                        vec2 uv2 = vWorldPos.xz * 0.0175 + vec2(-0.012, -0.020) * uTime;

                        vec3 n1 = unpackNormal(uv1);
                        vec3 n2 = unpackNormal(uv2);
                        vec3 nMix = n1 * 0.58 + n2 * 0.42;
                        if (uRain > 0.02) {
                            // Rain: a fast, fine third layer (gated, so dry weather pays for no extra texture fetch)
                            vec3 n3 = unpackNormal(vWorldPos.xz * 0.052 + vec2(uTime * 0.05, -uTime * 0.37));
                            nMix += n3 * 0.42 * uRain;
                        }

                        // Dynamic expanding splash ripples + duck Kelvin V-wakes
                        vec2 dynGrad = vec2(0.0);
                        float dynFoam = 0.0;
                        for (int ri = 0; ri < 16; ri++) {
                            vec4 rp = uRipples[ri];
                            if (rp.w <= 0.001) continue;
                            float age = uTime - rp.z;
                            if (age < 0.0 || age > 3.2) continue;
                            vec2 rVec = vWorldPos.xz - rp.xy;
                            float dist = length(rVec);
                            if (dist < 0.05) continue;
                            float deltaR = dist - age * 16.0;
                            if (abs(deltaR) > 9.0) continue;
                            float fade = (1.0 - age / 3.2) * rp.w;
                            float env = exp(-(deltaR * deltaR) / 14.0) * fade;
                            float dWave = -sin(deltaR * 1.15) * 1.15;
                            vec2 rDir = rVec / dist;
                            dynGrad += rDir * (dWave * env * 0.36);
                            dynFoam = max(dynFoam, max(0.0, cos(deltaR * 1.15)) * env * 0.45);
                        }
                        for (int di = 0; di < 8; di++) {
                            vec4 dw = uDuckWakes[di];
                            if (dw.w < 1.5) continue;
                            vec2 dVec = vWorldPos.xz - dw.xy;
                            float sH = sin(dw.z);
                            float cH = cos(dw.z);
                            float along = -(dVec.x * sH + dVec.y * cH);
                            if (along < 1.5 || along > 54.0) continue;
                            float across = dVec.x * cH - dVec.y * sH;
                            float arm = 2.2 + along * 0.36;
                            float armDist = abs(across) - arm;
                            if (abs(armDist) > 8.5) continue;
                            float spdFactor = min(1.3, dw.w / 24.0);
                            float longFade = clamp((along - 1.5) / 5.0, 0.0, 1.0) * (1.0 - along / 54.0);
                            float env = exp(-(armDist * armDist) / 11.0) * longFade * spdFactor;
                            float dCrest = -sin(armDist * 1.05) * 1.05;
                            float sideSign = across >= 0.0 ? 1.0 : -1.0;
                            vec2 wDir = vec2(cH * sideSign, -sH * sideSign);
                            dynGrad += wDir * (dCrest * env * 0.28);
                            dynFoam = max(dynFoam, smoothstep(0.35, 1.0, cos(armDist * 1.05)) * env * 0.42);
                        }

                        float nStr = 0.58 * (0.7 + 0.3 * uChop);
                        vec3 N = normalize(vec3(nMix.x * nStr - dynGrad.x, 1.0, nMix.y * nStr - dynGrad.y));
                        vec3 V = normalize(cameraPosition - vWorldPos);
                        float NdotV = max(dot(N, V), 0.0);

                        // Schlick Fresnel reflection (clear & translucent near camera, glossy reflective ahead)
                        float fresnel = clamp((0.03 + 0.88 * pow(1.0 - NdotV, 4.2)) * uReflectivity, 0.0, 1.0);

                        // Sky & sunlit cloud reflection along reflected view vector
                        vec3 R = reflect(-V, N);
                        float reflElev = clamp(R.y, 0.0, 1.0);
                        vec3 skyRefl = mix(uFogColor * 1.02, uSkyColor, smoothstep(0.0, 0.32, reflElev));
                        skyRefl = mix(skyRefl, uSkyTopColor, smoothstep(0.28, 0.85, reflElev));
                        float cloudRefl = smoothstep(0.52, 0.88, sin(R.x * 5.2 + R.z * 3.1 + nMix.x * 2.5) * 0.5 + 0.5);
                        skyRefl = mix(skyRefl, vec3(0.96, 0.98, 1.0) * uLightLevel, cloudRefl * 0.24 * (1.0 - 0.5 * uRain));
                        // Overcast/storm: flatten the reflected sky towards a cold grey
                        skyRefl = mix(skyRefl, vec3(dot(skyRefl, vec3(0.333))) * vec3(0.82, 0.88, 0.95), uRain * 0.45);

                        float edgeDist = min(vUv.x, 1.0 - vUv.x);
                        float depthT = smoothstep(0.02, 0.28, edgeDist);
                        vec3 bodyCol = mix(uShallowColor, uDeepColor, depthT);

                        // Subtle bank greenery & timber bounce reflection close to walls
                        float bankReflMask = 1.0 - smoothstep(0.03, 0.17, edgeDist);
                        skyRefl = mix(skyRefl, vec3(0.28, 0.58, 0.32) * uLightLevel, bankReflMask * 0.30);

                        // Blend live half-res planar reflection (bridges, ducks, banks, sky)
                        float reflWeight = 0.0;
                        if (uReflectionStrength > 0.01) {
                            vec4 reflClip = uReflectionMatrix * vec4(vWorldPos.x, 0.0, vWorldPos.z, 1.0);
                            vec2 reflUv = reflClip.xy / max(reflClip.w, 0.0001) * 0.5 + 0.5;
                            vec2 reflDistort = N.xz * (0.016 + 0.010 * uChop);
                            vec2 distortedUv = reflUv + reflDistort;
                            float border = min(min(distortedUv.x, distortedUv.y), min(1.0 - distortedUv.x, 1.0 - distortedUv.y));
                            float reflEdge = smoothstep(0.0, 0.05, border) * step(0.0, reflClip.w);
                            reflWeight = reflEdge * uReflectionStrength;
                            vec3 planarRefl = texture2D(uReflectionMap, clamp(distortedUv, 0.002, 0.998)).rgb;
                            skyRefl = mix(skyRefl, planarRefl, reflWeight * 0.94);
                        }

                        float planarFresnel = clamp((0.32 + 0.68 * pow(1.0 - NdotV, 2.0)) * uReflectivity, 0.0, 0.94);
                        float reflBlend = mix(clamp(fresnel * 0.86, 0.06, 0.90), planarFresnel, reflWeight);
                        vec3 baseCol = mix(bodyCol, skyRefl, reflBlend);

                        // Stylized scaled-up Voronoi cellular water surface shimmer + Porto Miao sunlit crest sheen
                        float surfaceCell = texture2D(uCausticMap, vWorldPos.xz * 0.0074 + nMix.xy * 0.055 + vec2(0.004, -0.024) * uTime).r * 0.20;
                        float crestSheen = smoothstep(0.10, 0.34, vWaveHeight + n1.x * 0.08) * 0.10;
                        baseCol += mix(vec3(0.45, 0.94, 0.98), vec3(0.92, 1.0, 1.0), 0.45) * (surfaceCell + crestSheen) * uLightLevel;

                        // Dual-lobe crisp sunlight glints across ripples
                        vec3 L = normalize(uSunDir);
                        vec3 H = normalize(L + V);
                        float NdotH = max(dot(N, H), 0.0);
                        float broadSpec = pow(NdotH, 42.0) * 0.38;
                        float sharpSpec = pow(NdotH, 220.0) * 1.45;
                        baseCol += uSunColor * (broadSpec + sharpSpec) * uSpecular;

                        // Animated frothy shoreline foam hugging both timber banks
                        float foamNoise = n1.x * 0.012 + n2.y * 0.010;
                        float foamWave = sin(vWorldPos.z * 0.16 - uTime * 2.2) * 0.008 + foamNoise;
                        float foam = 1.0 - smoothstep(0.012, 0.044 + foamWave, edgeDist);
                        // Second, finer ripple contour drifting off the banks, broken up by the normal noise
                        float bankMask = smoothstep(0.045, 0.062, edgeDist) * (1.0 - smoothstep(0.115, 0.165, edgeDist));
                        float bankRing = sin((edgeDist - 0.05) * 150.0 - uTime * 1.5 + n1.y * 3.2 + vWorldPos.z * 0.01);
                        float bankLines = smoothstep(0.80, 1.0, bankRing) * bankMask * smoothstep(-0.2, 0.5, n2.x);

                        // Foam collar + concentric ripple lines around rocks and reeds (nearest 12, CPU-selected)
                        float obstFoam = 0.0;
                        float obstLines = 0.0;
                        for (int oi = 0; oi < 12; oi++) {
                            if (oi >= uObstacleCount) break;
                            vec4 ob = uObstacles[oi];
                            float od = distance(vWorldPos.xz, ob.xy);
                            if (od > ob.z * 4.0) continue;
                            float wob = n1.x * 0.22 + n2.y * 0.16;
                            float collar = smoothstep(ob.z * 0.78, ob.z * 1.0, od) * (1.0 - smoothstep(ob.z * (1.08 + wob), ob.z * (1.42 + wob), od));
                            float ringW = sin((od - ob.z) * 0.85 - uTime * 2.3 + wob * 4.0);
                            float rings = smoothstep(0.78, 1.0, ringW) * smoothstep(ob.z * 1.12, ob.z * 1.45, od) * (1.0 - smoothstep(ob.z * 1.6, ob.z * 4.0, od));
                            obstFoam = max(obstFoam, collar);
                            obstLines = max(obstLines, rings);
                        }

                        vec3 foamCol = vec3(0.95, 0.99, 1.0) * mix(0.35, 1.0, uLightLevel);
                        baseCol = mix(baseCol, foamCol, foam * 0.86);
                        baseCol = mix(baseCol, foamCol, clamp(bankLines * 0.38 + obstLines * 0.42 + obstFoam * 0.82 + dynFoam, 0.0, 0.9));

                        // More transparent water body so riverbed caustics, pebbles, weeds & trout shine clearly below
                        float bodyAlpha = mix(0.24, 0.46, depthT);
                        float specBoost = clamp((broadSpec + sharpSpec) * 0.32 * uSpecular, 0.0, 0.32);
                        float alphaRefl = max(fresnel * 0.72, planarFresnel * reflWeight * 0.62);
                        float alpha = clamp(mix(bodyAlpha, 0.88, alphaRefl) + foam * 0.52 + (bankLines * 0.18 + obstLines * 0.22 + obstFoam * 0.5 + dynFoam * 0.35) + surfaceCell * 0.14 + specBoost, 0.28, 0.94);

                        gl_FragColor = vec4(baseCol, alpha);
                        #include <tonemapping_fragment>
                        #include <colorspace_fragment>

                        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vViewDist * vViewDist);
                        vec3 fogOut = linearToOutputTexel(vec4(uFogColor, 1.0)).rgb;
                        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogOut, clamp(fogFactor, 0.0, 1.0));
                        gl_FragColor.a = mix(gl_FragColor.a, 1.0, clamp(fogFactor, 0.0, 1.0));
                    }
                `
            });
        }

        disposeChannel() {
            this.channelGroup.clear();
            for (const g of this.channelGeos) g.dispose();
            this.channelGeos = [];
        }

        /**
         * Water surface + pebble riverbed ribbons (river core, theme-independent).
         * `channel` = { halfWidth, minZ, maxZ, stepZ } is also handed to themes via build(ctx).
         */
        buildRiverChannel(profile, channel) {
            this.disposeChannel();
            const { minZ, maxZ, stepZ, halfWidth: halfW } = channel;
            const count = Math.ceil((maxZ - minZ) / stepZ) + 1;
            const wCols = 14;
            const wVertsPerRow = wCols + 1;
            const wPos = new Float32Array(count * wVertsPerRow * 3);
            const bedPos = new Float32Array(count * wVertsPerRow * 3);
            const wUv = new Float32Array(count * wVertsPerRow * 2);
            const wIdx = [];

            for (let i = 0; i < count; i++) {
                const z = Math.min(maxZ, minZ + i * stepZ);
                const pt = profile.getPoint(z);
                const rx = pt.right.x;
                const rz = pt.right.z;

                // Water surface & Deepened Sculpted Pebble Riverbed (for 600%-sized stylized fish!)
                for (let c = 0; c <= wCols; c++) {
                    const u = c / wCols;
                    const lat = (u - 0.5) * 2.0 * halfW;
                    const wx = pt.x + lat * rx;
                    const wz = pt.z + lat * rz;
                    const idx = (i * wVertsPerRow + c);
                    wPos[idx * 3] = wx;
                    wPos[idx * 3 + 1] = 0.0;
                    wPos[idx * 3 + 2] = wz;

                    const depthCurve = Math.sin(u * Math.PI);
                    const bedY = -1.40 - Math.pow(depthCurve, 0.68) * 12.60;
                    bedPos[idx * 3] = wx;
                    bedPos[idx * 3 + 1] = bedY;
                    bedPos[idx * 3 + 2] = wz;

                    wUv[idx * 2] = u;
                    wUv[idx * 2 + 1] = z / 60.0;
                }

                if (i < count - 1) {
                    for (let c = 0; c < wCols; c++) {
                        const a = i * wVertsPerRow + c;
                        const b = (i + 1) * wVertsPerRow + c;
                        wIdx.push(a, b, a + 1, a + 1, b, b + 1);
                    }
                }
            }

            // Assemble Caustic Pebble Riverbed Mesh (renders opaque underneath translucent water)
            const bedGeo = new THREE.BufferGeometry();
            bedGeo.setAttribute('position', new THREE.BufferAttribute(bedPos, 3));
            bedGeo.setAttribute('uv', new THREE.BufferAttribute(wUv.slice(), 2));
            bedGeo.setIndex(wIdx);
            bedGeo.computeVertexNormals();
            this.channelGeos.push(bedGeo);
            const bedMesh = new THREE.Mesh(bedGeo, this.riverbedMat);
            bedMesh.receiveShadow = false;
            bedMesh.renderOrder = 0;
            this.channelGroup.add(bedMesh);

            // Assemble Translucent Reflective Water Mesh
            const wGeo = new THREE.BufferGeometry();
            wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
            wGeo.setAttribute('uv', new THREE.BufferAttribute(wUv, 2));
            wGeo.setIndex(wIdx);
            wGeo.computeVertexNormals();
            this.channelGeos.push(wGeo);
            this.waterMesh = new THREE.Mesh(wGeo, this.waterMat);
            this.waterMesh.receiveShadow = false;
            this.waterMesh.renderOrder = 2;
            this.channelGroup.add(this.waterMesh);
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

        createTemplates() {
            this.rockCollarTex = (() => {
                const c = document.createElement('canvas');
                c.width = 128;
                c.height = 128;
                const ctx = c.getContext('2d');
                const g = ctx.createRadialGradient(64, 64, 30, 64, 64, 62);
                g.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
                g.addColorStop(0.55, 'rgba(220, 252, 255, 0.25)');
                g.addColorStop(0.76, 'rgba(248, 254, 255, 0.92)');
                g.addColorStop(0.88, 'rgba(215, 248, 255, 0.45)');
                g.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, 128, 128);
                const tex = new THREE.CanvasTexture(c);
                tex.colorSpace = THREE.SRGBColorSpace;
                return tex;
            })();
            this.rockCollarGeo = new THREE.PlaneGeometry(3.5, 3.5);
            this.lilyPadTemplate = this.createLilyPadClusterTemplate();
            this.reedTemplate = this.createReedClusterTemplate();
            this.pigeonTemplate = this.createPigeonTemplate();
            this.fallbackRockTemplate = this.createFallbackRockTemplate();
            this.fallbackTroutTemplate = this.createFallbackTroutTemplate();
        }

        createFallbackRockTemplate() {
            const group = new THREE.Group();
            const g = createRockBoulderGeometry();
            const m = new THREE.Mesh(g, this.materials.fallbackRock);
            m.scale.set(1.05, 0.85, 0.98);
            m.position.y = -0.05;
            m.castShadow = true;
            m.receiveShadow = true;
            group.add(m);
            return group;
        }

        createFallbackTroutTemplate() {
            const parts = [];
            parts.push(makeColoredSphere(0.18, 1, 0x3b7a4a, 0.48, 0.72, 2.55, 0, 0.02, 0.02));
            parts.push(makeColoredBox(0.05, 0.14, 0.22, 0xd95b7a, 0, 0.0, 0.0));
            parts.push(makeColoredBox(0.03, 0.16, 0.16, 0x2c5c39, 0, 0.11, -0.05));
            parts.push(makeColoredBox(0.03, 0.22, 0.18, 0xc95a72, 0, 0.0, -0.45));
            const geo = mergeParts(parts);
            geo.computeVertexNormals();
            geo.computeBoundingSphere();
            const mat = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                vertexColors: true,
                roughness: 0.22,
                metalness: 0.15,
                envMapIntensity: 0.95
            });
            const m = new THREE.Mesh(geo, mat);
            const g = new THREE.Group();
            g.add(m);
            return g;
        }

        createLilyPadClusterTemplate() {
            const root = new THREE.Group();
            const padMat = new THREE.MeshStandardMaterial({
                map: this.textures.lilyPad,
                roughness: 0.42,
                metalness: 0.04,
                envMapIntensity: 0.25
            });
            const meniscusMat = new THREE.MeshBasicMaterial({
                color: 0xd8faff,
                transparent: true,
                opacity: 0.30,
                depthWrite: false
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
                const ring = new THREE.Mesh(new THREE.RingGeometry(p.r * 0.96, p.r * 1.18, 18), meniscusMat);
                ring.rotation.x = -Math.PI / 2;
                ring.position.set(p.x, -0.04 + idx * 0.01, p.z);
                ring.renderOrder = 3;
                root.add(ring);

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

            const lowerStalkGeo = new THREE.CylinderGeometry(0.14, 0.24, 1, 5);
            lowerStalkGeo.translate(0, 0.5, 0);
            const upperStalkGeo = new THREE.CylinderGeometry(0.06, 0.14, 1, 5);
            upperStalkGeo.translate(0, 0.5, 0);
            const headGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.8, 7);
            const tipGeo = new THREE.ConeGeometry(0.08, 0.75, 5);

            const rng = createSeededRandom(4422);
            const stalkPivots = [];

            for (let i = 0; i < 18; i++) {
                const isCattail = i < 5;
                const dist = Math.pow(rng(), 0.65) * 3.8;
                const ang = rng() * Math.PI * 2;
                const h = isCattail ? (6.4 + rng() * 2.4) : (4.8 + rng() * 3.0);
                const lowerH = h * 0.48;
                const upperH = h * 0.52;

                const pivot = new THREE.Group();
                pivot.position.set(Math.cos(ang) * dist, -0.3, Math.sin(ang) * dist);
                const baseLeanX = (rng() - 0.5) * 0.26;
                const baseLeanZ = (rng() - 0.5) * 0.26;
                pivot.rotation.set(baseLeanX, 0, baseLeanZ);

                const mat = (i % 2 === 0) ? stalkMat : stalkAltMat;
                const lowerStalk = new THREE.Mesh(lowerStalkGeo, mat);
                lowerStalk.scale.y = lowerH;
                lowerStalk.castShadow = false;
                pivot.add(lowerStalk);

                const upperPivot = new THREE.Group();
                upperPivot.name = 'upperPivot';
                upperPivot.position.y = lowerH;
                const upperBaseX = baseLeanX * 0.55;
                const upperBaseZ = baseLeanZ * 0.55;
                upperPivot.rotation.set(upperBaseX, 0, upperBaseZ);
                pivot.add(upperPivot);

                const upperStalk = new THREE.Mesh(upperStalkGeo, mat);
                upperStalk.scale.y = upperH;
                upperStalk.castShadow = false;
                upperPivot.add(upperStalk);

                if (isCattail) {
                    const head = new THREE.Mesh(headGeo, cattailMat);
                    head.position.y = upperH - 1.15;
                    upperPivot.add(head);

                    const tip = new THREE.Mesh(tipGeo, stalkMat);
                    tip.position.y = upperH + 0.32;
                    upperPivot.add(tip);
                }

                root.add(pivot);
                stalkPivots.push({
                    pivot,
                    upperPivot,
                    height: h,
                    isCattail,
                    stiffness: isCattail ? (22 + rng() * 6) : (30 + rng() * 10),
                    damping: 3.8 + rng() * 1.2,
                    baseLeanX,
                    baseLeanZ,
                    upperBaseX,
                    upperBaseZ,
                    targetX: 0,
                    targetZ: 0,
                    curX: 0,
                    curZ: 0,
                    velX: 0,
                    velZ: 0,
                    impactDelay: 0,
                    pendingVelX: 0,
                    pendingVelZ: 0,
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
            const templateStalks = this.reedTemplate.userData.stalks || [];
            const stalks = [];
            clone.children.forEach((child, idx) => {
                const tpl = templateStalks[idx];
                const upperPivot = child.getObjectByName('upperPivot') || null;
                stalks.push({
                    pivot: child,
                    upperPivot,
                    height: tpl ? tpl.height : 6.0,
                    isCattail: tpl ? tpl.isCattail : false,
                    stiffness: tpl ? tpl.stiffness : 28,
                    damping: tpl ? tpl.damping : 4.2,
                    baseLeanX: tpl ? tpl.baseLeanX : child.rotation.x,
                    baseLeanZ: tpl ? tpl.baseLeanZ : child.rotation.z,
                    upperBaseX: tpl ? tpl.upperBaseX : (child.rotation.x * 0.55),
                    upperBaseZ: tpl ? tpl.upperBaseZ : (child.rotation.z * 0.55),
                    targetX: 0,
                    targetZ: 0,
                    curX: 0,
                    curZ: 0,
                    velX: 0,
                    velZ: 0,
                    impactDelay: 0,
                    pendingVelX: 0,
                    pendingVelZ: 0,
                    bendX: 0,
                    bendZ: 0,
                    phase: tpl ? tpl.phase : idx * 0.55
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

        preloadWorldModels() {
            if (!THREE.GLTFLoader) {
                this.initTroutPool();
                return Promise.resolve();
            }
            const gltfLoader = new THREE.GLTFLoader();
            if (THREE.DRACOLoader) {
                const dracoLoader = new THREE.DRACOLoader();
                dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/draco/gltf/');
                gltfLoader.setDRACOLoader(dracoLoader);
            }

            const rocksPromise = new Promise((resolve) => {
                gltfLoader.load(
                    'models/rocks.glb',
                    (gltf) => {
                        const templates = [];
                        gltf.scene.updateMatrixWorld(true);
                        gltf.scene.traverse((child) => {
                            if (child.isMesh && child.geometry) {
                                const mesh = new THREE.Mesh(child.geometry, child.material);
                                const box = new THREE.Box3().setFromObject(mesh);
                                const size = new THREE.Vector3();
                                const center = new THREE.Vector3();
                                box.getSize(size);
                                box.getCenter(center);
                                const maxR = Math.max(size.x, size.z) * 0.5 || 1.0;
                                const ns = 1.0 / maxR;
                                mesh.scale.setScalar(ns);
                                mesh.position.set(
                                    -center.x * ns,
                                    (-box.min.y - size.y * 0.34) * ns,
                                    -center.z * ns
                                );
                                mesh.castShadow = true;
                                mesh.receiveShadow = true;
                                if (mesh.material) {
                                    mesh.material.roughness = Math.max(0.72, mesh.material.roughness || 0.85);
                                    mesh.material.envMapIntensity = 0.35;
                                }
                                const grp = new THREE.Group();
                                grp.add(mesh);
                                templates.push(grp);
                            }
                        });
                        if (templates.length > 0) this.rockTemplates = templates;
                        resolve();
                    },
                    undefined,
                    (err) => {
                        console.warn('[RiverWorld] Failed to load models/rocks.glb, using procedural boulders:', err);
                        resolve();
                    }
                );
            });

            const troutPromise = new Promise((resolve) => {
                gltfLoader.load(
                    'models/fish.glb',
                    (gltf) => {
                        const root = gltf.scene;
                        root.updateMatrixWorld(true);
                        this.troutAnimations = Array.isArray(gltf.animations) ? gltf.animations : [];
                        const box = new THREE.Box3().setFromObject(root);
                        const size = new THREE.Vector3();
                        const center = new THREE.Vector3();
                        box.getSize(size);
                        box.getCenter(center);
                        const lenZ = size.z > 0.5 ? size.z : 5.0;
                        const ns = 1.0 / lenZ;
                        root.scale.setScalar(ns);
                        root.position.set(-center.x * ns, -center.y * ns, -center.z * ns);
                        root.traverse((child) => {
                            if (child.isMesh) {
                                child.frustumCulled = false;
                                if (child.material) {
                                    child.material.roughness = 0.24;
                                    child.material.metalness = 0.12;
                                    child.material.envMapIntensity = 0.95;
                                }
                            }
                        });
                        const grp = new THREE.Group();
                        grp.add(root);
                        this.troutTemplate = grp;
                        resolve();
                    },
                    undefined,
                    (err) => {
                        console.warn('[RiverWorld] Failed to load models/fish.glb, using procedural fish:', err);
                        resolve();
                    }
                );
            });

            return Promise.all([rocksPromise, troutPromise]).then(() => {
                this.initTroutPool();
            });
        }

        cloneRockHazard(variantIdx = 0) {
            const templates = this.rockTemplates;
            const src = (templates && templates.length > 0)
                ? templates[variantIdx % templates.length]
                : this.fallbackRockTemplate;
            const root = new THREE.Group();
            const rock = src.clone(true);
            root.add(rock);

            if (this.rockCollarGeo && this.rockCollarTex) {
                const collarMat = new THREE.MeshBasicMaterial({
                    map: this.rockCollarTex,
                    transparent: true,
                    opacity: 0.48,
                    depthWrite: false
                });
                const collar = new THREE.Mesh(this.rockCollarGeo, collarMat);
                collar.rotation.x = -Math.PI / 2;
                collar.position.y = 0.05;
                collar.renderOrder = 4;
                root.add(collar);
                root.userData.collar = collar;
            }
            return root;
        }

        initTroutPool() {
            if (this.troutItems.length > 0) return;
            const src = this.troutTemplate || this.fallbackTroutTemplate;
            if (!src) return;

            const TROUT_COUNT = 5;
            const rng = createSeededRandom(9042);
            const laneOffsets = [-32, -16, 0, 16, 32];

            for (let i = 0; i < TROUT_COUNT; i++) {
                const wrapper = new THREE.Group();
                wrapper.rotation.order = 'YXZ';
                const clone = (THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === 'function')
                    ? THREE.SkeletonUtils.clone(src)
                    : src.clone(true);
                // 600% larger stylized fish (~15.0..18.5m long) visible under deeper translucent channel & jumping cleanly above water
                const s = 15.0 + rng() * 3.5;
                clone.scale.setScalar(s);

                clone.traverse((child) => {
                    if (child.isMesh) {
                        child.frustumCulled = false;
                        child.castShadow = false;
                        child.receiveShadow = true;
                    }
                });

                let mixer = null;
                let swimAction = null;
                if (this.troutTemplate && this.troutAnimations && this.troutAnimations.length > 0) {
                    mixer = new THREE.AnimationMixer(clone);
                    const clip = this.troutAnimations[0];
                    swimAction = mixer.clipAction(clip);
                    swimAction.play();
                    swimAction.time = (i * 0.41) % (clip.duration || 1.0);
                    swimAction.timeScale = 1.15 + rng() * 0.35;
                }

                wrapper.add(clone);
                this.troutGroup.add(wrapper);

                const initLat = THREE.MathUtils.clamp(laneOffsets[i % laneOffsets.length] + (rng() - 0.5) * 6.0, -36, 36);
                this.troutItems.push({
                    group: wrapper,
                    mixer,
                    swimAction,
                    scale: s,
                    s: -168 + i * 84,
                    lat: initLat,
                    baseLat: initLat,
                    depthY: -6.3 - rng() * 0.7,
                    speed: 7.5 + rng() * 5.5,
                    dir: (i % 3 === 0) ? -1 : 1,
                    swimPhase: i * 1.15,
                    weaveFreq: 0.65 + rng() * 0.55,
                    weaveAmp: 2.5 + rng() * 3.5,
                    state: 'swim',
                    jumpElapsed: 0,
                    jumpDuration: 1.2,
                    peakHeight: 14.5,
                    jumpStartS: 0,
                    jumpEndS: 0,
                    jumpStartLat: 0,
                    jumpEndLat: 0,
                    fwdX: 0,
                    fwdY: 0,
                    fwdZ: 1,
                    hitRacers: new Set()
                });
            }
            this.resetTroutPositions(this.activeProfile);
        }

        resetTroutPositions(profile) {
            if (!this.troutItems || this.troutItems.length === 0) return;
            const prof = profile || this.activeProfile;
            for (let i = 0; i < this.troutItems.length; i++) {
                const t = this.troutItems[i];
                t.state = 'swim';
                t.s = -168 + i * 84;
                t.lat = t.baseLat;
                t.fwdX = 0;
                t.fwdY = 0;
                t.fwdZ = t.dir < 0 ? -1 : 1;
                if (t.hitRacers) t.hitRacers.clear();
                if (prof) {
                    const pt = prof.getPoint(t.s);
                    t.group.position.set(pt.x + t.lat * pt.right.x, t.depthY, pt.z + t.lat * pt.right.z);
                    const swimYaw = pt.heading + (t.dir < 0 ? Math.PI : 0);
                    t.group.rotation.set(0, swimYaw, 0);
                    t.fwdX = Math.sin(swimYaw);
                    t.fwdZ = Math.cos(swimYaw);
                }
            }
            this.nextTroutJumpTime = 2.2;
        }

        updateTrout(deltaReal, deltaSim, time, camera) {
            if (!this.activeProfile || this.troutItems.length === 0) return;
            const dt = Math.min(deltaSim || deltaReal || 0.016, 0.12);
            const prof = this.activeProfile;

            let anchorZ = 90;
            if (camera) {
                const viewDir = this._tmpTroutViewDir || (this._tmpTroutViewDir = new THREE.Vector3());
                camera.getWorldDirection(viewDir);
                anchorZ = camera.position.z + viewDir.z * 110.0;
            }
            const minWin = anchorZ - 210;
            const maxWin = anchorZ + 210;
            const span = maxWin - minWin;

            // Trigger occasional fish breach inside camera view window
            if (time >= this.nextTroutJumpTime) {
                this.nextTroutJumpTime = time + 2.8 + Math.random() * 2.2;
                const candidates = [];
                for (let i = 0; i < this.troutItems.length; i++) {
                    const tr = this.troutItems[i];
                    if (tr.state === 'swim' && tr.s > anchorZ - 110 && tr.s < anchorZ + 110) {
                        candidates.push(tr);
                    }
                }
                if (candidates.length > 0) {
                    const pick = candidates[Math.floor(Math.random() * candidates.length)];
                    pick.state = 'jump';
                    pick.jumpElapsed = 0;
                    pick.jumpDuration = 1.15 + Math.random() * 0.25;
                    pick.peakHeight = 12.0 + Math.random() * 4.5;
                    pick.jumpStartS = pick.s;
                    pick.jumpEndS = pick.s + pick.dir * (24.0 + Math.random() * 10.0);
                    pick.jumpStartLat = pick.lat;
                    pick.jumpEndLat = THREE.MathUtils.clamp(pick.lat + (Math.random() - 0.5) * 16.0, -42, 42);
                    if (pick.hitRacers) pick.hitRacers.clear();
                    else pick.hitRacers = new Set();
                    const p0 = prof.getPoint(pick.s);
                    const wx = p0.x + pick.lat * p0.right.x;
                    const wz = p0.z + pick.lat * p0.right.z;
                    if (this.waterFX) {
                        this.waterFX.spawnSplashBurst(wx, wz, 14, 1.25);
                        this.waterFX.spawnRipple(wx, wz, 3.4);
                    }
                    if (typeof global.onTroutSplash === 'function') global.onTroutSplash(wx, wz, 0.70);
                }
            }

            for (let i = 0; i < this.troutItems.length; i++) {
                const tr = this.troutItems[i];
                if (tr.state === 'jump') {
                    tr.jumpElapsed += dt;
                    const u = Math.min(1.0, tr.jumpElapsed / tr.jumpDuration);
                    tr.s = THREE.MathUtils.lerp(tr.jumpStartS, tr.jumpEndS, u);
                    tr.lat = THREE.MathUtils.lerp(tr.jumpStartLat, tr.jumpEndLat, u);

                    const y = 4.0 * tr.peakHeight * u * (1.0 - u) - 6.0;
                    const vy = (4.0 * tr.peakHeight * (1.0 - 2.0 * u)) / tr.jumpDuration;
                    const horizSpd = Math.hypot(tr.jumpEndS - tr.jumpStartS, tr.jumpEndLat - tr.jumpStartLat) / tr.jumpDuration;

                    const pt = prof.getPoint(tr.s);
                    const prevPt = prof.getPoint(tr.jumpStartS);
                    const nextPt = prof.getPoint(tr.jumpEndS);
                    const wx0 = prevPt.x + tr.jumpStartLat * prevPt.right.x;
                    const wz0 = prevPt.z + tr.jumpStartLat * prevPt.right.z;
                    const wx1 = nextPt.x + tr.jumpEndLat * nextPt.right.x;
                    const wz1 = nextPt.z + tr.jumpEndLat * nextPt.right.z;
                    const yaw = Math.atan2(wx1 - wx0, wz1 - wz0);
                    const pitch = -Math.atan2(vy, Math.max(1.0, horizSpd));
                    const cosP = Math.cos(pitch);
                    tr.fwdX = Math.sin(yaw) * cosP;
                    tr.fwdY = -Math.sin(pitch);
                    tr.fwdZ = Math.cos(yaw) * cosP;

                    const wx = pt.x + tr.lat * pt.right.x;
                    const wz = pt.z + tr.lat * pt.right.z;
                    tr.group.position.set(wx, y, wz);
                    tr.group.rotation.set(pitch, yaw, Math.sin(u * Math.PI) * 0.24);

                    if (tr.mixer) {
                        if (tr.swimAction) tr.swimAction.timeScale = 2.4;
                        tr.mixer.update(deltaReal || 0.016);
                    }

                    if (u >= 1.0) {
                        tr.state = 'swim';
                        tr.group.position.y = tr.depthY;
                        if (tr.hitRacers) tr.hitRacers.clear();
                        if (this.waterFX) {
                            this.waterFX.spawnSplashBurst(wx, wz, 14, 1.25);
                            this.waterFX.spawnRipple(wx, wz, 3.4);
                        }
                        if (typeof global.onTroutSplash === 'function') global.onTroutSplash(wx, wz, 0.85);
                    }
                } else {
                    tr.s += tr.dir * tr.speed * dt;
                    if (tr.s < minWin) tr.s += span;
                    else if (tr.s > maxWin) tr.s -= span;

                    const weave = Math.sin(time * tr.weaveFreq + i * 1.4) * tr.weaveAmp;
                    const newLat = THREE.MathUtils.clamp(tr.baseLat + weave, -36, 36);
                    const dLat = (newLat - tr.lat) / Math.max(0.008, dt);
                    tr.lat = newLat;

                    const pt = prof.getPoint(tr.s);
                    const wx = pt.x + tr.lat * pt.right.x;
                    const wz = pt.z + tr.lat * pt.right.z;
                    tr.group.position.set(wx, tr.depthY + Math.sin(time * 2.2 + i) * 0.16, wz);

                    const vx = tr.dir * tr.speed * pt.tangent.x + dLat * pt.right.x;
                    const vz = tr.dir * tr.speed * pt.tangent.z + dLat * pt.right.z;
                    const swimYaw = Math.atan2(vx, vz);
                    tr.fwdX = Math.sin(swimYaw);
                    tr.fwdY = 0;
                    tr.fwdZ = Math.cos(swimYaw);
                    tr.group.rotation.set(0, swimYaw, 0);

                    if (tr.mixer) {
                        if (tr.swimAction) tr.swimAction.timeScale = 1.1 + tr.speed * 0.04;
                        tr.mixer.update(deltaReal || 0.016);
                    }
                }
            }
        }
    }


    // --------------------------------------------------------
    // POOLED WATER WAKE, RIPPLE & SPLASH DROPLET SYSTEM
    // --------------------------------------------------------
    class WaterFXSystem {
        constructor(scene, onImpulse, onReset) {
            this.group = new THREE.Group();
            this.onImpulse = onImpulse || null;
            this.onReset = onReset || null;
            scene.add(this.group);

            // 128x128 Hydrodynamic V-Chevron Wave & Bubble Foam Texture
            // (Bottom y=108 maps forward to +tangent at duck stern; Top y=16 trails behind)
            const wakeCvs = document.createElement('canvas');
            wakeCvs.width = 128;
            wakeCvs.height = 128;
            const wCtx = wakeCvs.getContext('2d');
            wCtx.clearRect(0, 0, 128, 128);
            wCtx.lineCap = 'round';
            wCtx.lineJoin = 'round';

            // Soft aqua wake wash glow behind apex
            const wg = wCtx.createLinearGradient(64, 112, 64, 18);
            wg.addColorStop(0, 'rgba(215, 252, 255, 0.34)');
            wg.addColorStop(0.55, 'rgba(200, 248, 255, 0.18)');
            wg.addColorStop(1, 'rgba(200, 248, 255, 0)');
            wCtx.fillStyle = wg;
            wCtx.beginPath();
            wCtx.moveTo(64, 108);
            wCtx.quadraticCurveTo(34, 72, 16, 20);
            wCtx.lineTo(112, 20);
            wCtx.quadraticCurveTo(94, 72, 64, 108);
            wCtx.closePath();
            wCtx.fill();

            // Crisp sweeping outer V-chevron crest
            wCtx.strokeStyle = 'rgba(244, 254, 255, 0.94)';
            wCtx.lineWidth = 6.5;
            wCtx.beginPath();
            wCtx.moveTo(14, 22);
            wCtx.quadraticCurveTo(36, 78, 64, 108);
            wCtx.quadraticCurveTo(92, 78, 114, 22);
            wCtx.stroke();

            // Inner echo chevron crest
            wCtx.strokeStyle = 'rgba(218, 250, 255, 0.62)';
            wCtx.lineWidth = 3.8;
            wCtx.beginPath();
            wCtx.moveTo(30, 16);
            wCtx.quadraticCurveTo(46, 60, 64, 86);
            wCtx.quadraticCurveTo(82, 60, 98, 16);
            wCtx.stroke();

            // Crisp hollow foam bubble rings inside churn
            wCtx.strokeStyle = 'rgba(245, 255, 255, 0.85)';
            wCtx.lineWidth = 2.2;
            const bubbles = [
                [64, 72, 5.5], [52, 56, 4.2], [76, 54, 4.5], [64, 42, 6.2],
                [42, 38, 3.6], [85, 36, 3.8], [58, 24, 4.8], [72, 28, 3.4]
            ];
            for (const [bx, by, br] of bubbles) {
                wCtx.beginPath();
                wCtx.arc(bx, by, br, 0, Math.PI * 2);
                wCtx.stroke();
            }
            const wakeTex = new THREE.CanvasTexture(wakeCvs);
            wakeTex.colorSpace = THREE.SRGBColorSpace;

            // 128x128 Double Concentric Water Ripple Texture
            const ringCvs = document.createElement('canvas');
            ringCvs.width = 128;
            ringCvs.height = 128;
            const rCtx = ringCvs.getContext('2d');
            rCtx.clearRect(0, 0, 128, 128);
            rCtx.strokeStyle = 'rgba(246, 254, 255, 0.92)';
            rCtx.lineWidth = 4.6;
            rCtx.beginPath();
            rCtx.arc(64, 64, 52, 0, Math.PI * 2);
            rCtx.stroke();
            rCtx.strokeStyle = 'rgba(208, 248, 255, 0.58)';
            rCtx.lineWidth = 2.6;
            rCtx.beginPath();
            rCtx.arc(64, 64, 35, 0, Math.PI * 2);
            rCtx.stroke();
            const ringTex = new THREE.CanvasTexture(ringCvs);
            ringTex.colorSpace = THREE.SRGBColorSpace;

            this.WAKE_COUNT = 240;
            this.wakes = [];
            this.wakeIdx = 0;
            const wakeGeo = new THREE.PlaneGeometry(4.8, 5.6);
            for (let i = 0; i < this.WAKE_COUNT; i++) {
                const mat = new THREE.MeshBasicMaterial({
                    map: wakeTex,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false
                });
                const mesh = new THREE.Mesh(wakeGeo, mat);
                mesh.rotation.x = -Math.PI / 2;
                mesh.renderOrder = 4;
                mesh.visible = false;
                this.group.add(mesh);
                this.wakes.push({ mesh, active: false, age: 0, maxAge: 0.95, baseScale: 1 });
            }

            this.RING_COUNT = 140;
            this.rings = [];
            this.ringIdx = 0;
            const ringGeo = new THREE.PlaneGeometry(4.2, 4.2);
            for (let i = 0; i < this.RING_COUNT; i++) {
                const mat = new THREE.MeshBasicMaterial({
                    map: ringTex,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false
                });
                const mesh = new THREE.Mesh(ringGeo, mat);
                mesh.rotation.x = -Math.PI / 2;
                mesh.renderOrder = 4;
                mesh.visible = false;
                this.group.add(mesh);
                this.rings.push({ mesh, active: false, age: 0, maxAge: 1.15, baseScale: 1 });
            }

            this.DROP_COUNT = 260;
            this.drops = [];
            this.dropIdx = 0;
            const dropGeo = new THREE.SphereGeometry(0.30, 5, 4);
            const dropMat = new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.92 });
            for (let i = 0; i < this.DROP_COUNT; i++) {
                const mesh = new THREE.Mesh(dropGeo, dropMat);
                mesh.renderOrder = 5;
                mesh.visible = false;
                this.group.add(mesh);
                this.drops.push({ mesh, active: false, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 0.7, triggerRipple: false });
            }
        }

        spawnWake(x, z, heading, scale = 1.65) {
            const w = this.wakes[this.wakeIdx];
            this.wakeIdx = (this.wakeIdx + 1) % this.WAKE_COUNT;
            w.active = true;
            w.age = 0;
            w.maxAge = 0.95;
            w.baseScale = scale;
            w.mesh.position.set(x, 0.22, z);
            w.mesh.rotation.set(-Math.PI / 2, 0, heading);
            w.mesh.scale.set(scale, scale, 1);
            w.mesh.material.opacity = 0.72;
            w.mesh.visible = true;
        }

        spawnRipple(x, z, scale = 1.8) {
            const r = this.rings[this.ringIdx];
            this.ringIdx = (this.ringIdx + 1) % this.RING_COUNT;
            r.active = true;
            r.age = 0;
            r.maxAge = 1.15;
            r.baseScale = scale;
            r.mesh.position.set(x, 0.20, z);
            r.mesh.scale.set(scale, scale, 1);
            r.mesh.material.opacity = 0.56;
            r.mesh.visible = true;
        }

        spawnPaddleSplash(x, z, heading, intensity = 1.0) {
            const count = (Math.random() < 0.45) ? 3 : 2;
            for (let i = 0; i < count; i++) {
                const d = this.drops[this.dropIdx];
                this.dropIdx = (this.dropIdx + 1) % this.DROP_COUNT;
                d.active = true;
                d.age = 0;
                d.maxAge = 0.42 + Math.random() * 0.24;
                d.triggerRipple = true;
                const ang = heading + Math.PI + (Math.random() - 0.5) * 0.95;
                const spd = (4.5 + Math.random() * 5.5) * intensity;
                d.vx = Math.sin(ang) * spd;
                d.vy = (4.8 + Math.random() * 5.2) * intensity;
                d.vz = Math.cos(ang) * spd;
                d.mesh.position.set(x + (Math.random() - 0.5) * 2.2, 0.35, z + (Math.random() - 0.5) * 1.4);
                const s = (0.55 + Math.random() * 0.40) * intensity;
                d.mesh.scale.setScalar(s);
                d.mesh.visible = true;
            }
        }

        spawnSplashBurst(x, z, count = 12, intensity = 1.0) {
            this.spawnRipple(x, z, 2.2 * intensity);
            if (this.onImpulse) this.onImpulse(x, z, 0.75 * intensity);
            for (let i = 0; i < count; i++) {
                const d = this.drops[this.dropIdx];
                this.dropIdx = (this.dropIdx + 1) % this.DROP_COUNT;
                d.active = true;
                d.age = 0;
                d.maxAge = 0.55 + Math.random() * 0.35;
                d.triggerRipple = true;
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
                    const s = w.baseScale + p * 4.2;
                    w.mesh.scale.set(s * 1.28, s * 1.15, 1);
                    w.mesh.material.opacity = 0.72 * Math.pow(1 - p, 1.35);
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
                    const s = r.baseScale + p * 5.8;
                    r.mesh.scale.set(s, s, 1);
                    r.mesh.material.opacity = 0.56 * (1 - p);
                }
            }
            for (let i = 0; i < this.DROP_COUNT; i++) {
                const d = this.drops[i];
                if (!d.active) continue;
                d.age += delta;
                if (d.age >= d.maxAge || d.mesh.position.y < -0.2) {
                    if (d.triggerRipple && d.mesh.position.y <= 0.08 && Math.random() < 0.18) {
                        d.triggerRipple = false;
                        this.spawnRipple(d.mesh.position.x, d.mesh.position.z, 0.85);
                    }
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
            if (this.onReset) this.onReset();
        }
    }

    global.RiverWorld = new RiverWorldManager();
})(window);
