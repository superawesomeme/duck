/**
 * atmosphere-engine.js — data-driven weather / time-of-day controller for the projector.
 *
 * Classic script; needs window.THREE. Exposes window.AtmosphereEngine.
 *
 * Owns everything "sky": sky dome (gradient, sun/moon disc, stars, glare, lightning), FogExp2,
 * scene background, the sun/moon + fill DirectionalLights, HemisphereLight + AmbientLight,
 * PMREM environment (built once, scaled via scene.environmentIntensity), water/riverbed
 * colour+fog uniforms, instanced clouds, rain streaks, floating motes and lightning.
 *
 * It owns NO scenery. Themes read `weatherState` (passed to Theme.update) to make windows,
 * lamps and boats glow: material.emissiveIntensity = base * weatherState.emissiveMultiplier.
 *
 * Presets are plain data in ATMOSPHERE_PRESETS. Changing weather only retargets a blend between
 * preallocated state objects over TRANSITION_SECONDS: nothing is created or disposed per switch.
 * `sunny` has `usesTrackPalette: true`, so each course keeps its own sky/fog/water colours.
 */
(function (global) {
    'use strict';

    const TRANSITION_SECONDS = 2.5;
    const RAIN_STREAKS = 1400;
    const MOTE_COUNT = 420;
    const CLOUD_COUNT = 64;

    // ------------------------------------------------------------------------------------
    // PRESETS (data only). Colours are sRGB hex. Vectors are [x, y, z].
    //   sunOffset  : light position relative to the duck pack (also the sun/moon direction)
    //   skySunDir / waterSunDir : optional overrides so `sunny` matches the original look
    //   lightLevel : 0..1 brightness of the water-column / riverbed / reflections
    //   emissiveMultiplier : 0 = day (no glow), 1 = full night glow for windows/lamps/boats
    //   wind       : 0..1 foliage/reed sway strength (stormy = 1); blended like everything else
    // ------------------------------------------------------------------------------------
    const ATMOSPHERE_PRESETS = {
        sunny: {
            label: 'Sunny', usesTrackPalette: true,
            skyTop: 0x1b7be0, skyMid: 0x5ab8ff, skyHorizon: 0xaedfff,
            fogColor: 0xaedfff, fogDensity: 4.4e-4,
            sunColor: 0xfff1cc, sunIntensity: 2.95, sunOffset: [135, 210, 115],
            skySunDir: [0.42, 0.58, 0.68], waterSunDir: [0.45, 0.72, 0.52],
            fillColor: 0xaad8ff, fillIntensity: 0.68,
            hemiSky: 0x8ad6ff, hemiGround: 0x467f2e, hemiIntensity: 1.45,
            ambientColor: 0xdff2ff, ambientIntensity: 0.52,
            envIntensity: 1.0, exposure: 1.02,
            waterShallow: 0x28c7d8, waterDeep: 0x0c6ea8,
            reflectivity: 1.0, chop: 1.0, specular: 1.0, lightLevel: 1.0,
            emissiveMultiplier: 0.0,
            starAmount: 0.0, glare: 0.30,
            cloudColor: 0xffffff,
            rain: 0.0, motes: 0.55, moteColor: 0xfff0c8, lightning: 0.0, wind: 0.35
        },
        sunset: {
            label: 'Sunset',
            skyTop: 0x2c2f78, skyMid: 0xc8647c, skyHorizon: 0xffa05a,
            fogColor: 0xf0a070, fogDensity: 6.2e-4,
            sunColor: 0xffa24f, sunIntensity: 2.35, sunOffset: [240, 62, 70],
            fillColor: 0x7d7fd0, fillIntensity: 0.55,
            hemiSky: 0xff9d78, hemiGround: 0x3b3a58, hemiIntensity: 1.05,
            ambientColor: 0xffc7a0, ambientIntensity: 0.34,
            envIntensity: 0.62, exposure: 1.0,
            waterShallow: 0x4aa6b4, waterDeep: 0x1b4d86,
            reflectivity: 1.3, chop: 1.0, specular: 1.7, lightLevel: 0.72,
            emissiveMultiplier: 0.55,
            starAmount: 0.0, glare: 1.0,
            cloudColor: 0xffb89e,
            rain: 0.0, motes: 0.8, moteColor: 0xffc890, lightning: 0.0, wind: 0.30
        },
        stormy: {
            label: 'Stormy',
            skyTop: 0x262d38, skyMid: 0x434d5a, skyHorizon: 0x6a7480,
            fogColor: 0x5b6570, fogDensity: 1.15e-3,
            sunColor: 0xaeb9c9, sunIntensity: 0.75, sunOffset: [90, 240, 60],
            fillColor: 0x6b7f99, fillIntensity: 0.32,
            hemiSky: 0x7d8a99, hemiGround: 0x2b3830, hemiIntensity: 0.95,
            ambientColor: 0x8794a6, ambientIntensity: 0.46,
            envIntensity: 0.5, exposure: 0.96,
            waterShallow: 0x2a5f66, waterDeep: 0x0b2f48,
            reflectivity: 0.72, chop: 1.5, specular: 0.25, lightLevel: 0.55,
            emissiveMultiplier: 0.75,
            starAmount: 0.0, glare: 0.0,
            cloudColor: 0x4a525c,
            rain: 1.0, motes: 0.0, moteColor: 0xffffff, lightning: 1.0, wind: 1.0
        },
        midnight: {
            label: 'Midnight',
            skyTop: 0x03051a, skyMid: 0x0a1030, skyHorizon: 0x1a2650,
            fogColor: 0x0c1430, fogDensity: 7.2e-4,
            sunColor: 0xa9c5ff, sunIntensity: 0.5, sunOffset: [-150, 180, 120],
            fillColor: 0x3a58a0, fillIntensity: 0.18,
            hemiSky: 0x2c3f86, hemiGround: 0x0b1224, hemiIntensity: 0.4,
            ambientColor: 0x1d2c5c, ambientIntensity: 0.2,
            envIntensity: 0.16, exposure: 1.1,
            waterShallow: 0x123a58, waterDeep: 0x050f26,
            reflectivity: 1.15, chop: 0.8, specular: 0.5, lightLevel: 0.2,
            emissiveMultiplier: 1.4,
            starAmount: 1.0, glare: 0.0,
            cloudColor: 0x2a3550,
            rain: 0.0, motes: 0.0, moteColor: 0xbfe8ff, lightning: 0.0, wind: 0.20
        }
    };

    const NUM_KEYS = [
        'fogDensity', 'sunIntensity', 'fillIntensity', 'hemiIntensity', 'ambientIntensity',
        'envIntensity', 'exposure', 'reflectivity', 'chop', 'specular', 'lightLevel',
        'emissiveMultiplier', 'starAmount', 'glare', 'rain', 'motes', 'lightning', 'wind'
    ];
    const COL_KEYS = [
        'skyTop', 'skyMid', 'skyHorizon', 'fogColor', 'sunColor', 'fillColor',
        'hemiSky', 'hemiGround', 'ambientColor', 'waterShallow', 'waterDeep',
        'cloudColor', 'moteColor'
    ];
    const VEC_KEYS = ['sunOffset', 'skySunDir', 'waterSunDir'];

    class AtmosphereState {
        constructor() {
            for (const k of NUM_KEYS) this[k] = 0;
            for (const k of COL_KEYS) this[k] = new THREE.Color();
            for (const k of VEC_KEYS) this[k] = new THREE.Vector3();
        }
        copy(o) {
            for (const k of NUM_KEYS) this[k] = o[k];
            for (const k of COL_KEYS) this[k].copy(o[k]);
            for (const k of VEC_KEYS) this[k].copy(o[k]);
            return this;
        }
        /** Fill from preset data (+ optional track palette override for usesTrackPalette presets). */
        setFromPreset(p, track) {
            for (const k of NUM_KEYS) this[k] = (typeof p[k] === 'number') ? p[k] : 0;
            for (const k of COL_KEYS) this[k].setHex(p[k] !== undefined ? p[k] : 0xffffff);
            this.sunOffset.set(p.sunOffset[0], p.sunOffset[1], p.sunOffset[2]);
            if (p.skySunDir) this.skySunDir.set(p.skySunDir[0], p.skySunDir[1], p.skySunDir[2]);
            else this.skySunDir.copy(this.sunOffset).normalize();
            if (p.waterSunDir) this.waterSunDir.set(p.waterSunDir[0], p.waterSunDir[1], p.waterSunDir[2]);
            else this.waterSunDir.copy(this.sunOffset).normalize();

            if (p.usesTrackPalette && track) {
                this.skyTop.setHex(track.skyTop);
                this.skyMid.setHex(track.skyMid);
                this.skyHorizon.setHex(track.fogColor);
                this.fogColor.setHex(track.fogColor);
                this.sunColor.setHex(track.sunColor);
                this.sunIntensity = track.sunIntensity || p.sunIntensity;
                this.waterShallow.setHex(track.waterShallow);
                this.waterDeep.setHex(track.waterDeep);
            }
            return this;
        }
        lerpStates(a, b, t) {
            for (const k of NUM_KEYS) this[k] = a[k] + (b[k] - a[k]) * t;
            for (const k of COL_KEYS) this[k].copy(a[k]).lerp(b[k], t);
            for (const k of VEC_KEYS) this[k].copy(a[k]).lerp(b[k], t);
            return this;
        }
    }

    function createSeededRandom(seedInit) {
        let seed = (seedInit >>> 0) || 1337;
        return function () {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
    }

    // ------------------------------------------------------------------------------------
    // Engine
    // ------------------------------------------------------------------------------------
    class AtmosphereEngineImpl {
        constructor() {
            this.presets = ATMOSPHERE_PRESETS;
            this.scene = null;
            this.renderer = null;
            this.lights = null;
            this.waterMat = null;
            this.riverbedMat = null;
            this.fog = null;

            this.from = null;
            this.to = null;
            this.cur = null;
            this.blend = 1;
            this.presetId = 'sunny';
            this.track = null;

            // Public, read-only-by-convention shared state handed to themes every frame.
            this.weatherState = {
                presetId: 'sunny',
                emissiveMultiplier: 0,
                flash: 0,
                rainAmount: 0,
                lightLevel: 1,
                wind: 0.35,
                version: 0
            };
            this.sunOffset = new THREE.Vector3(135, 210, 115); // replaced by cur.sunOffset in init
            this.cloudsGroup = null;

            this._ownedGeometries = [];
            this._ownedMaterials = [];
            this._ownedTextures = [];
            this._renderTargets = [];
            this._lastPublishedEmissive = -1;

            // Lightning
            this._nextFlashAt = 6;
            this._flashStart = -10;
            this._flashPeaks = [0.55, 0.28, 0.42];
            this._flashDelays = [0.0, 0.11, 0.27];
            this._flashDir = new THREE.Vector3(0.3, 0.5, 0.8).normalize();
            this._flash = 0;

            this._scratchSize = null;
            this._dummy = null;
            this._initialised = false;
        }

        init(opts) {
            this.scene = opts.scene;
            this.renderer = opts.renderer;
            this.lights = opts.lights;
            this.waterMat = opts.waterMat || null;
            this.riverbedMat = opts.riverbedMat || null;
            const parent = opts.parent || this.scene;

            this.from = new AtmosphereState();
            this.to = new AtmosphereState();
            this.cur = new AtmosphereState();
            this.sunOffset = this.cur.sunOffset;
            this._scratchSize = new THREE.Vector2();
            this._dummy = new THREE.Object3D();
            this._tmpColor = new THREE.Color();

            const startId = this.presets[opts.initialPreset] ? opts.initialPreset : 'sunny';
            this.presetId = startId;
            this.to.setFromPreset(this.presets[startId], null);
            this.from.copy(this.to);
            this.cur.copy(this.to);

            this.fog = new THREE.FogExp2(this.cur.fogColor.getHex(), this.cur.fogDensity);
            this.scene.fog = this.fog;
            this.scene.background = new THREE.Color().copy(this.cur.fogColor);

            this._createSkyDome();
            this._createEnvironment();
            this._createClouds(parent);
            this._createRain();
            this._createMotes();

            this._initialised = true;
            this._apply(0, 0, null);
            this._publish();
        }

        // -------------------------------------------------------------------------------
        // Public API
        // -------------------------------------------------------------------------------
        getPresetIds() { return Object.keys(this.presets); }

        /** Course palette for `usesTrackPalette` presets (sunny). Applied instantly with the race. */
        setTrackPalette(track) {
            this.track = track || null;
            if (!this._initialised) return;
            const p = this.presets[this.presetId];
            if (p && p.usesTrackPalette) {
                this.to.setFromPreset(p, this.track);
                this.from.copy(this.to);
                this.cur.copy(this.to);
                this.blend = 1;
                this._apply(0, 0, null);
                this._publish();
            }
        }

        /** Retarget the blend. Allocation-free. immediate=true snaps. */
        setPreset(id, opts) {
            if (!this._initialised) return;
            const p = this.presets[id] ? id : 'sunny';
            if (p === this.presetId) return;
            this.presetId = p;
            this.from.copy(this.cur);
            this.to.setFromPreset(this.presets[p], this.track);
            this.blend = (opts && opts.immediate) ? 1 : 0;
            if (this.blend >= 1) {
                this.cur.copy(this.to);
                this.from.copy(this.to);
                this._apply(0, 0, null);
            }
            this._publish();
        }

        /** Re-seed the 64 drifting low-poly clouds for the active course. */
        layoutClouds(profile, raceDistance, track) {
            const idx = (typeof RIVER_TRACKS !== 'undefined' && track) ? RIVER_TRACKS.indexOf(track) : 0;
            const rng = createSeededRandom((Math.max(0, idx) + 1) * 8191 + 77);
            const dummy = this._dummy;
            const counts = [0, 0, 0];
            this._cloudItems.length = 0;
            for (let c = 0; c < CLOUD_COUNT; c++) {
                const cz = -700 + rng() * (raceDistance + 2700);
                const pt = profile.getPoint(Math.max(0, Math.min(raceDistance, cz)));
                const cx = pt.x + (rng() - 0.5) * 2400;
                const cy = (c % 3 === 0) ? (185 + rng() * 65) : (265 + rng() * 145);
                const scale = 38 + rng() * 48;
                const v = c % 3;
                this._cloudItems.push({
                    variant: v, slot: counts[v]++, x: cx, y: cy, z: cz, baseX: cx,
                    scale, rotY: (rng() - 0.5) * 0.6, speed: 2.2 + rng() * 2.8
                });
            }
            for (let v = 0; v < 3; v++) {
                this._cloudMeshes[v].count = counts[v];
            }
            for (let i = 0; i < this._cloudItems.length; i++) this._writeCloud(this._cloudItems[i], dummy);
            for (let v = 0; v < 3; v++) this._cloudMeshes[v].instanceMatrix.needsUpdate = true;
        }

        /**
         * Per frame. dt = real seconds, elapsed = clock seconds. No allocations.
         */
        update(dt, elapsed, camera) {
            if (!this._initialised) return;
            if (this.skyDome && camera) {
                this.skyDome.position.set(camera.position.x, 0, camera.position.z);
            }

            if (this.blend < 1) {
                this.blend = Math.min(1, this.blend + dt / TRANSITION_SECONDS);
                const e = this.blend * this.blend * (3 - 2 * this.blend); // smoothstep
                this.cur.lerpStates(this.from, this.to, e);
            }

            this._updateLightning(elapsed);
            this._apply(dt, elapsed, camera);
            this._updateClouds(dt);
            this._publish();
        }

        dispose() {
            if (!this._initialised) return;
            if (this.skyDome) this.skyDome.removeFromParent();
            if (this.cloudsGroup) this.cloudsGroup.removeFromParent();
            if (this.rainMesh) this.rainMesh.removeFromParent();
            if (this.moteMesh) this.moteMesh.removeFromParent();
            for (const m of this._cloudMeshes) m.dispose();
            this._ownedGeometries.forEach(g => g.dispose());
            this._ownedMaterials.forEach(m => m.dispose());
            this._ownedTextures.forEach(t => t.dispose());
            this._renderTargets.forEach(rt => rt.dispose());
            this._ownedGeometries = [];
            this._ownedMaterials = [];
            this._ownedTextures = [];
            this._renderTargets = [];
            if (this.scene) {
                this.scene.environment = null;
                this.scene.fog = null;
            }
            this._initialised = false;
        }

        // -------------------------------------------------------------------------------
        // Internals: apply state to the scene
        // -------------------------------------------------------------------------------
        _apply(dt, elapsed, camera) {
            const s = this.cur;
            const L = this.lights;
            const flash = this._flash;

            this.scene.background.copy(s.fogColor);
            this.fog.color.copy(s.fogColor);
            this.fog.density = s.fogDensity;
            this.renderer.toneMappingExposure = s.exposure;
            this.scene.environmentIntensity = s.envIntensity;

            if (L) {
                if (L.sunLight) { L.sunLight.color.copy(s.sunColor); L.sunLight.intensity = s.sunIntensity; }
                if (L.fillLight) { L.fillLight.color.copy(s.fillColor); L.fillLight.intensity = s.fillIntensity; }
                if (L.hemiLight) {
                    L.hemiLight.color.copy(s.hemiSky);
                    L.hemiLight.groundColor.copy(s.hemiGround);
                    L.hemiLight.intensity = s.hemiIntensity + flash * 2.4;
                }
                if (L.ambientLight) {
                    L.ambientLight.color.copy(s.ambientColor);
                    L.ambientLight.intensity = s.ambientIntensity + flash * 0.6;
                }
            }

            // Sky
            const su = this.skyMat.uniforms;
            su.uTopColor.value.copy(s.skyTop);
            su.uMidColor.value.copy(s.skyMid);
            su.uHorizonColor.value.copy(s.skyHorizon);
            su.uSunColor.value.copy(s.sunColor);
            su.uSunDir.value.copy(s.skySunDir).normalize();
            su.uStarAmount.value = s.starAmount;
            su.uGlare.value = s.glare;
            su.uFlash.value = flash;
            su.uFlashDir.value.copy(this._flashDir);
            su.uTime.value = elapsed;

            // Water + riverbed (visual uniforms only; duck motion never reads these)
            const lightLevel = Math.min(1.2, s.lightLevel + flash * 0.45);
            if (this.waterMat) {
                const u = this.waterMat.uniforms;
                u.uShallowColor.value.copy(s.waterShallow);
                u.uDeepColor.value.copy(s.waterDeep);
                u.uSkyColor.value.copy(s.skyMid);
                u.uSkyTopColor.value.copy(s.skyTop);
                u.uSunColor.value.copy(s.sunColor);
                u.uFogColor.value.copy(s.fogColor);
                u.uSunDir.value.copy(s.waterSunDir).normalize();
                u.uFogDensity.value = s.fogDensity;
                u.uChop.value = s.chop;
                u.uReflectivity.value = s.reflectivity;
                u.uSpecular.value = s.specular;
                u.uLightLevel.value = lightLevel;
                if (u.uRain) u.uRain.value = s.rain;
            }
            if (this.riverbedMat) {
                const u = this.riverbedMat.uniforms;
                u.uShallowColor.value.copy(s.waterShallow);
                u.uDeepColor.value.copy(s.waterDeep);
                u.uFogColor.value.copy(s.fogColor);
                u.uFogDensity.value = s.fogDensity;
                u.uLightLevel.value = lightLevel;
            }

            this.cloudMat.color.copy(s.cloudColor);

            // Rain + motes
            const rainOn = s.rain > 0.01;
            this.rainMesh.visible = rainOn;
            if (rainOn) {
                const ru = this.rainMat.uniforms;
                ru.uAmount.value = s.rain;
                ru.uTime.value = elapsed;
                this._tmpColor.copy(s.fogColor).multiplyScalar(1.7);
                ru.uTint.value.copy(this._tmpColor);
                if (camera) ru.uCamPos.value.copy(camera.position);
            }
            const moteOn = s.motes > 0.01;
            this.moteMesh.visible = moteOn;
            if (moteOn) {
                const mu = this.moteMat.uniforms;
                mu.uAmount.value = s.motes;
                mu.uTime.value = elapsed;
                mu.uColor.value.copy(s.moteColor);
                if (camera) mu.uCamPos.value.copy(camera.position);
                this.renderer.getDrawingBufferSize(this._scratchSize);
                mu.uViewH.value = this._scratchSize.y;
            }
        }

        _publish() {
            const w = this.weatherState;
            const s = this.cur;
            w.presetId = this.presetId;
            w.flash = this._flash;
            w.rainAmount = s.rain;
            w.lightLevel = s.lightLevel;
            w.wind = s.wind;
            if (Math.abs(s.emissiveMultiplier - this._lastPublishedEmissive) > 0.002) {
                this._lastPublishedEmissive = s.emissiveMultiplier;
                w.emissiveMultiplier = s.emissiveMultiplier;
                w.version++;
            }
        }

        _updateLightning(elapsed) {
            const enabled = this.cur.lightning > 0.5 && this.cur.rain > 0.5;
            if (!enabled) {
                this._flash = 0;
                this._nextFlashAt = elapsed + 4 + Math.random() * 6;
                return;
            }
            if (elapsed >= this._nextFlashAt) {
                this._flashStart = elapsed;
                this._nextFlashAt = elapsed + 8 + Math.random() * 12;
                // random azimuth for the distant strike
                const a = Math.random() * Math.PI * 2;
                this._flashDir.set(Math.cos(a), 0.25 + Math.random() * 0.4, Math.sin(a)).normalize();
            }
            const t = elapsed - this._flashStart;
            let f = 0;
            if (t >= 0 && t < 1.6) {
                for (let i = 0; i < 3; i++) {
                    const d = t - this._flashDelays[i];
                    if (d >= 0) f += this._flashPeaks[i] * Math.exp(-d * 9.0);
                }
            }
            this._flash = Math.min(f, 0.7);
        }

        _updateClouds(dt) {
            const items = this._cloudItems;
            if (items.length === 0) return;
            const dummy = this._dummy;
            for (let i = 0; i < items.length; i++) {
                const c = items[i];
                c.x += c.speed * dt;
                if (c.x > c.baseX + 260) c.x = c.baseX - 260;
                this._writeCloud(c, dummy);
            }
            for (let v = 0; v < 3; v++) this._cloudMeshes[v].instanceMatrix.needsUpdate = true;
        }

        _writeCloud(c, dummy) {
            dummy.position.set(c.x, c.y, c.z);
            dummy.rotation.set(0, c.rotY, 0);
            dummy.scale.set(c.scale, c.scale, c.scale);
            dummy.updateMatrix();
            this._cloudMeshes[c.variant].setMatrixAt(c.slot, dummy.matrix);
        }

        // -------------------------------------------------------------------------------
        // Internals: creation (once)
        // -------------------------------------------------------------------------------
        _own(geo, mat) {
            if (geo) this._ownedGeometries.push(geo);
            if (mat) this._ownedMaterials.push(mat);
        }

        _createSkyDome() {
            const geo = new THREE.SphereGeometry(3200, 32, 20);
            const s = this.cur;
            this.skyMat = new THREE.ShaderMaterial({
                side: THREE.BackSide,
                depthWrite: false,
                fog: false,
                uniforms: {
                    uTopColor: { value: new THREE.Color().copy(s.skyTop) },
                    uMidColor: { value: new THREE.Color().copy(s.skyMid) },
                    uHorizonColor: { value: new THREE.Color().copy(s.skyHorizon) },
                    uSunDir: { value: new THREE.Vector3().copy(s.skySunDir).normalize() },
                    uSunColor: { value: new THREE.Color().copy(s.sunColor) },
                    uStarAmount: { value: 0 },
                    uGlare: { value: 0 },
                    uFlash: { value: 0 },
                    uFlashDir: { value: new THREE.Vector3(0, 0.4, 1).normalize() },
                    uTime: { value: 0 }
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
                    uniform float uStarAmount;
                    uniform float uGlare;
                    uniform float uFlash;
                    uniform vec3 uFlashDir;
                    uniform float uTime;
                    varying vec3 vWorldDir;

                    float hash13(vec3 p) {
                        p = fract(p * 0.1031);
                        p += dot(p, p.zyx + 31.32);
                        return fract((p.x + p.y) * p.z);
                    }

                    void main() {
                        vec3 dir = normalize(vWorldDir);
                        vec3 sunDir = normalize(uSunDir);
                        float h = clamp(dir.y, 0.0, 1.0);
                        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
                        col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));

                        float sunDist = distance(dir, sunDir);
                        float sunCos = max(dot(dir, sunDir), 0.0);
                        float mieGlow = exp(-4.5 * sunDist) * 0.20;
                        float halo = pow(sunCos, 10.0) * 0.26;
                        float disc = smoothstep(0.9965, 0.9992, sunCos) * 0.95;
                        // warm sun glare (sunny / sunset): wide soft bloom around the sun
                        float glare = (exp(-2.4 * sunDist) * 0.22 + pow(sunCos, 3.0) * 0.14) * uGlare;
                        col = clamp(col + uSunColor * (mieGlow + halo + disc + glare), 0.0, 1.0);

                        // Stars (hashed 3D cells, fade near the horizon)
                        if (uStarAmount > 0.001) {
                            vec3 sp = dir * 240.0;
                            vec3 cell = floor(sp);
                            float rnd = hash13(cell);
                            if (rnd > 0.9955) {
                                vec3 jitter = vec3(hash13(cell + 7.1), hash13(cell + 13.7), hash13(cell + 29.3)) - 0.5;
                                float d = length(fract(sp) - 0.5 - jitter * 0.5);
                                float tw = 0.65 + 0.35 * sin(uTime * 2.1 + rnd * 120.0);
                                float star = smoothstep(0.30, 0.0, d) * tw * (0.45 + (rnd - 0.9955) * 110.0);
                                col += vec3(0.85, 0.9, 1.0) * star * uStarAmount * smoothstep(0.03, 0.30, dir.y);
                            }
                        }

                        // Distant lightning wash
                        float fl = uFlash * (0.30 + 0.70 * pow(max(dot(dir, normalize(uFlashDir)), 0.0), 2.0));
                        col += vec3(0.62, 0.68, 0.86) * fl * (1.0 - h * 0.35);

                        gl_FragColor = vec4(col, 1.0);
                        #include <colorspace_fragment>
                    }
                `
            });
            this._own(geo, this.skyMat);
            this.skyDome = new THREE.Mesh(geo, this.skyMat);
            this.skyDome.frustumCulled = false;
            this.skyDome.renderOrder = -10;
            this.scene.add(this.skyDome);
        }

        /** Procedural PMREM environment: built once, never rebuilt per weather change. */
        _createEnvironment() {
            if (!this.renderer || typeof THREE.PMREMGenerator === 'undefined') return;
            try {
                const pmrem = new THREE.PMREMGenerator(this.renderer);
                pmrem.compileEquirectangularShader();
                const envScene = new THREE.Scene();
                const tmp = [];
                const add = (geo, mat, setup) => {
                    const m = new THREE.Mesh(geo, mat);
                    if (setup) setup(m);
                    envScene.add(m);
                    tmp.push(geo, mat);
                };
                add(new THREE.SphereGeometry(20, 16, 12), new THREE.MeshBasicMaterial({ color: 0x6ec3ff, side: THREE.BackSide }));
                add(new THREE.CircleGeometry(18, 16), new THREE.MeshBasicMaterial({ color: 0x4ca87a }),
                    m => { m.rotation.x = -Math.PI / 2; m.position.y = -4; });
                add(new THREE.CircleGeometry(10, 16), new THREE.MeshBasicMaterial({ color: 0x3bd8d8 }),
                    m => { m.rotation.x = -Math.PI / 2; m.position.y = -3.85; });
                add(new THREE.CylinderGeometry(18, 18, 3.2, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffebc2, side: THREE.BackSide }),
                    m => { m.position.y = 0.5; });
                add(new THREE.SphereGeometry(2.8, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }),
                    m => { m.position.set(8, 11, 10); });

                const rt = pmrem.fromScene(envScene, 0.04);
                this.scene.environment = rt.texture;
                this._renderTargets.push(rt);

                for (let i = 0; i < tmp.length; i++) tmp[i].dispose();
                pmrem.dispose();
            } catch (e) {
                console.warn('[AtmosphereEngine] PMREM env map skipped:', e);
            }
        }

        _createClouds(parent) {
            this.cloudsGroup = new THREE.Group();
            parent.add(this.cloudsGroup);
            this.cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.0, flatShading: true, envMapIntensity: 0.22 });
            this._own(null, this.cloudMat);
            const rng = createSeededRandom(7331);
            this._cloudMeshes = [];
            this._cloudItems = [];
            for (let v = 0; v < 3; v++) {
                const puffCount = 3 + (v % 3);
                const parts = [];
                for (let p = 0; p < puffCount; p++) {
                    const g = new THREE.IcosahedronGeometry(1.0, 1);
                    g.scale(0.75 + rng() * 0.45, 0.55 + rng() * 0.25, 0.65 + rng() * 0.35);
                    g.translate((p - puffCount / 2) * 0.72, (rng() - 0.3) * 0.28, (rng() - 0.5) * 0.45);
                    parts.push(g);
                }
                let geo = (typeof THREE.mergeGeometries === 'function') ? THREE.mergeGeometries(parts) : parts[0];
                parts.forEach(g => { if (g !== geo) g.dispose(); });
                geo.computeVertexNormals();
                geo.computeBoundingSphere();
                this._own(geo, null);
                const im = new THREE.InstancedMesh(geo, this.cloudMat, CLOUD_COUNT);
                im.count = 0;
                im.frustumCulled = false; // clouds drift across the whole sky
                im.castShadow = false;
                im.receiveShadow = false;
                this.cloudsGroup.add(im);
                this._cloudMeshes.push(im);
            }
        }

        _createRain() {
            const N = RAIN_STREAKS;
            const seed = new Float32Array(N * 2 * 3);
            const endFlag = new Float32Array(N * 2);
            const pos = new Float32Array(N * 2 * 3); // unused by the shader but required for drawRange/bounds
            const rng = createSeededRandom(4242);
            for (let i = 0; i < N; i++) {
                const sx = rng(), sy = rng(), sz = rng();
                for (let e = 0; e < 2; e++) {
                    const k = (i * 2 + e) * 3;
                    seed[k] = sx; seed[k + 1] = sy; seed[k + 2] = sz;
                    endFlag[i * 2 + e] = e;
                }
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
            geo.setAttribute('aEnd', new THREE.BufferAttribute(endFlag, 1));
            this.rainMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                fog: false,
                uniforms: {
                    uTime: { value: 0 },
                    uAmount: { value: 0 },
                    uCamPos: { value: new THREE.Vector3() },
                    uTint: { value: new THREE.Color(0xc8d4e0) }
                },
                vertexShader: `
                    attribute vec3 aSeed;
                    attribute float aEnd;
                    uniform float uTime;
                    uniform vec3 uCamPos;
                    varying float vAlpha;
                    const float W = 220.0;
                    const float H = 130.0;
                    void main() {
                        float speed = 70.0 + aSeed.x * 25.0;
                        float x = uCamPos.x + mod(aSeed.x * W * 7.31 - uCamPos.x + W * 0.5, W) - W * 0.5;
                        float z = uCamPos.z + mod(aSeed.z * W * 5.17 - uCamPos.z + W * 0.5, W) - W * 0.5;
                        float y = mod(aSeed.y * H - uTime * speed, H) - 4.0;
                        vec3 head = vec3(x, y, z);
                        vec3 slant = normalize(vec3(0.16, -1.0, 0.05));
                        vec3 p = head - slant * aEnd * (2.6 + aSeed.y * 1.6);
                        float distFade = 1.0 - smoothstep(60.0, 110.0, distance(p.xz, uCamPos.xz));
                        vAlpha = (1.0 - aEnd * 0.85) * distFade * smoothstep(-4.0, 4.0, y);
                        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
                    }
                `,
                fragmentShader: `
                    uniform float uAmount;
                    uniform vec3 uTint;
                    varying float vAlpha;
                    void main() {
                        gl_FragColor = vec4(uTint, vAlpha * 0.42 * uAmount);
                        #include <colorspace_fragment>
                    }
                `
            });
            this._own(geo, this.rainMat);
            this.rainMesh = new THREE.LineSegments(geo, this.rainMat);
            this.rainMesh.frustumCulled = false;
            this.rainMesh.visible = false;
            this.rainMesh.renderOrder = 8;
            this.scene.add(this.rainMesh);
        }

        _createMotes() {
            const N = MOTE_COUNT;
            const seed = new Float32Array(N * 3);
            const pos = new Float32Array(N * 3);
            const rng = createSeededRandom(9917);
            for (let i = 0; i < N * 3; i++) seed[i] = rng();
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
            this.moteMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                fog: false,
                uniforms: {
                    uTime: { value: 0 },
                    uAmount: { value: 0 },
                    uCamPos: { value: new THREE.Vector3() },
                    uColor: { value: new THREE.Color(0xfff0c8) },
                    uViewH: { value: 1080 }
                },
                vertexShader: `
                    attribute vec3 aSeed;
                    uniform float uTime;
                    uniform vec3 uCamPos;
                    uniform float uViewH;
                    varying float vAlpha;
                    const vec3 BOX = vec3(150.0, 55.0, 150.0);
                    void main() {
                        vec3 drift = vec3(
                            sin(uTime * 0.21 + aSeed.y * 40.0) * 3.0 + uTime * 0.7,
                            sin(uTime * 0.33 + aSeed.x * 31.0) * 1.8,
                            cos(uTime * 0.17 + aSeed.z * 27.0) * 3.0);
                        vec3 base = aSeed * BOX * vec3(3.0, 1.0, 3.0) + drift;
                        vec3 p;
                        p.x = uCamPos.x + mod(base.x - uCamPos.x + BOX.x * 0.5, BOX.x) - BOX.x * 0.5;
                        p.z = uCamPos.z + mod(base.z - uCamPos.z + BOX.z * 0.5, BOX.z) - BOX.z * 0.5;
                        p.y = 2.0 + base.y;
                        vec4 mv = viewMatrix * vec4(p, 1.0);
                        float twinkle = 0.55 + 0.45 * sin(uTime * 1.3 + aSeed.x * 90.0);
                        vAlpha = twinkle * (1.0 - smoothstep(55.0, 75.0, length(p.xz - uCamPos.xz)));
                        gl_PointSize = clamp((0.34 + aSeed.y * 0.5) * uViewH * 0.9 / max(-mv.z, 1.0), 1.5, 12.0);
                        gl_Position = projectionMatrix * mv;
                    }
                `,
                fragmentShader: `
                    uniform float uAmount;
                    uniform vec3 uColor;
                    varying float vAlpha;
                    void main() {
                        float d = length(gl_PointCoord - 0.5);
                        float a = smoothstep(0.5, 0.05, d) * vAlpha * uAmount * 0.55;
                        gl_FragColor = vec4(uColor * a, a);
                        #include <colorspace_fragment>
                    }
                `
            });
            this._own(geo, this.moteMat);
            this.moteMesh = new THREE.Points(geo, this.moteMat);
            this.moteMesh.frustumCulled = false;
            this.moteMesh.visible = false;
            this.moteMesh.renderOrder = 9;
            this.scene.add(this.moteMesh);
        }
    }

    global.ATMOSPHERE_PRESETS = ATMOSPHERE_PRESETS;
    global.AtmosphereEngine = new AtmosphereEngineImpl();
})(window);
