/**
 * theme-manager.js — pluggable scenery themes for the Quacky Races projector.
 *
 * Loaded as a classic script (after Three.js has set window.THREE, before river-world.js).
 * Exposes: window.ThemeManager, window.TextureCache, window.ResourceTracker.
 *
 * ---------------------------------------------------------------------------------------
 * THEME INTERFACE CONTRACT
 * ---------------------------------------------------------------------------------------
 * A theme is a plain object registered with ThemeManager.register(theme). It owns everything
 * that is "world geometry" around the river: banks, terrain, buildings, bridges, foliage,
 * props, traffic. It does NOT own the water, riverbed, hazards, trout, splashes, start/finish
 * gates (river core) or sky, fog, lights, clouds, rain (AtmosphereEngine).
 *
 *   id        {string}   Unique key. Must match the `id` of its THEME_REGISTRY entry in data.js.
 *   label     {string}   Human label (shown in the admin dropdown via THEME_REGISTRY).
 *
 *   init(root, textureCache, coreMaterials) -> void | Promise
 *       Called ONCE when the theme becomes active (and again if it is re-activated after a
 *       dispose). Allocate shared templates here: textures, materials, shared geometries,
 *       glTF models. `root` is the THREE.Group the theme must parent ALL its objects under.
 *       `textureCache` is the shared TextureCache: acquire() textures from it (never
 *       `new TextureLoader().load` for files the core might also use). `coreMaterials` is the
 *       read-only core bag `{ water, riverbed }`; never mutate or dispose it.
 *
 *   build(ctx) -> void
 *       Called for EVERY race/track (and after a theme switch). Free the previous build first,
 *       then generate scenery for `ctx = { track, profile, raceDistance, channel }`, where
 *       `profile.getPoint(z)` is the river centre line and
 *       `channel = { halfWidth, minZ, maxZ, stepZ }` describes the water ribbon the core owns.
 *
 *   update(dt, elapsed, weatherState) -> void
 *       Per frame. MUST NOT allocate. `weatherState` is AtmosphereEngine's shared read-only
 *       object `{ presetId, emissiveMultiplier, flash, rainAmount, version }`. Themes make
 *       windows/lamps/boats glow by scaling emissiveIntensity by `emissiveMultiplier` (only
 *       when `weatherState.version` changed, not every frame).
 *
 *   dispose() -> void
 *       Free EVERYTHING the theme created in init() and build(): remove from `root`, dispose
 *       geometries, materials (array-aware), every texture slot, InstancedMeshes, and release
 *       every TextureCache texture it acquired. Null all references afterwards.
 *
 * Optional members:
 *   getBridgePositions() -> number[]   z of bridges (hazards avoid them). Default [575, 1275, 2210] (half of the original 4200 m course's [1150, 2550, 4420]).
 *   registerGlow(material, baseEmissiveIntensity)   (provided by the theme itself, see Village)
 *
 * ADDING A THEME
 *   1. Create js/themes/<name>-theme.js that defines the theme object and calls
 *      ThemeManager.register(theme).
 *   2. Add ONE entry to THEME_REGISTRY in data.js: { id, label, script, factory }.
 *   index.html loads every registry script automatically; admin builds its dropdown from it.
 * ---------------------------------------------------------------------------------------
 */
(function (global) {
    'use strict';

    const REQUIRED_MEMBERS = [
        ['id', 'string'],
        ['label', 'string'],
        ['init', 'function'],
        ['build', 'function'],
        ['update', 'function'],
        ['dispose', 'function']
    ];

    const TEXTURE_SLOTS = [
        'map', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'alphaMap',
        'aoMap', 'bumpMap', 'displacementMap', 'envMap', 'lightMap', 'specularMap',
        'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap'
    ];

    // ------------------------------------------------------------------------------------
    // TextureCache: ref-counted, one GPU texture per file, shared by core and themes.
    // Options apply when the texture is first created: { srgb=true, clampX=false, repeat=[1,1] }.
    // ------------------------------------------------------------------------------------
    class TextureCache {
        constructor(renderer) {
            this.loader = new THREE.TextureLoader();
            this.maxAnisotropy = (renderer && renderer.capabilities)
                ? Math.min(renderer.capabilities.getMaxAnisotropy(), 8)
                : 4;
            this.entries = new Map();
        }

        acquire(url, opts) {
            const o = opts || {};
            let e = this.entries.get(url);
            if (!e) {
                const tex = this.loader.load(url);
                const repeat = o.repeat || [1, 1];
                tex.wrapS = o.clampX ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
                tex.wrapT = THREE.RepeatWrapping;
                tex.repeat.set(repeat[0], repeat[1]);
                if (o.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace; // normal maps pass srgb:false
                tex.anisotropy = this.maxAnisotropy;
                tex.userData.__cached = true; // ResourceTracker skips these; the cache owns disposal
                e = { tex, refs: 0 };
                this.entries.set(url, e);
            }
            e.refs++;
            return e.tex;
        }

        release(url) {
            const e = this.entries.get(url);
            if (!e) return;
            e.refs--;
            if (e.refs <= 0) {
                e.tex.dispose();
                this.entries.delete(url);
            }
        }

        stats() {
            let refs = 0;
            this.entries.forEach(e => { refs += e.refs; });
            return { textures: this.entries.size, refs };
        }

        dispose() {
            this.entries.forEach(e => e.tex.dispose());
            this.entries.clear();
        }
    }

    // ------------------------------------------------------------------------------------
    // ResourceTracker: records resources a theme owns and disposes them all at once.
    // Use one tracker for init-lifetime resources and another for per-build resources.
    // ------------------------------------------------------------------------------------
    class ResourceTracker {
        constructor() {
            this.resources = new Set();
        }

        /** Track a geometry, material (or array of), texture, InstancedMesh, mesh or render target. Returns it. */
        track(obj) {
            if (!obj) return obj;
            if (Array.isArray(obj)) {
                for (let i = 0; i < obj.length; i++) this.track(obj[i]);
                return obj;
            }
            this.resources.add(obj);
            return obj;
        }

        untrack(obj) {
            this.resources.delete(obj);
        }

        static disposeMaterial(mat) {
            if (!mat) return;
            if (Array.isArray(mat)) {
                for (let i = 0; i < mat.length; i++) ResourceTracker.disposeMaterial(mat[i]);
                return;
            }
            for (let i = 0; i < TEXTURE_SLOTS.length; i++) {
                const t = mat[TEXTURE_SLOTS[i]];
                if (t && t.isTexture && !(t.userData && t.userData.__cached)) t.dispose();
            }
            mat.dispose();
        }

        static disposeOne(obj) {
            if (!obj) return;
            if (obj.isTexture) {
                if (!(obj.userData && obj.userData.__cached)) obj.dispose();
            } else if (obj.isMaterial || Array.isArray(obj)) {
                ResourceTracker.disposeMaterial(obj);
            } else if (obj.isInstancedMesh) {
                // InstancedMesh.dispose() releases its instance buffers; geometry/material are tracked separately
                obj.dispose();
                if (obj.parent) obj.parent.remove(obj);
            } else if (obj.isObject3D) {
                if (obj.parent) obj.parent.remove(obj);
            } else if (typeof obj.dispose === 'function') {
                obj.dispose(); // BufferGeometry, WebGLRenderTarget, ...
            }
        }

        get size() { return this.resources.size; }

        dispose() {
            this.resources.forEach(ResourceTracker.disposeOne);
            this.resources.clear();
        }
    }

    // ------------------------------------------------------------------------------------
    // ThemeManager
    // ------------------------------------------------------------------------------------
    const registry = new Map();
    const listeners = [];

    const ThemeManager = {
        active: null,
        textureCache: null,
        root: null,
        coreMaterials: null,
        getBuildContext: null,
        isBusy: null,
        ready: Promise.resolve(),
        pendingId: null,
        _switching: false,

        /** Validate and register a theme implementation. Throws naming every missing member. */
        register(theme) {
            const missing = [];
            if (!theme || typeof theme !== 'object') {
                throw new Error('ThemeManager.register: theme must be an object');
            }
            for (const [name, type] of REQUIRED_MEMBERS) {
                if (typeof theme[name] !== type) missing.push(`${name} (${type})`);
            }
            if (missing.length) {
                throw new Error(`ThemeManager.register: theme "${theme && theme.id}" is missing required member(s): ${missing.join(', ')}`);
            }
            registry.set(theme.id, theme);
            return theme;
        },

        get(id) { return registry.get(id) || null; },
        list() { return Array.from(registry.values()).map(t => ({ id: t.id, label: t.label })); },

        /**
         * configure({ root, textureCache, coreMaterials, getBuildContext, isBusy })
         *  - isBusy(): true while a race is live; theme switches are queued until it is false.
         */
        configure(cfg) {
            this.root = cfg.root;
            this.textureCache = cfg.textureCache;
            this.coreMaterials = cfg.coreMaterials || {};
            this.getBuildContext = cfg.getBuildContext || null;
            this.isBusy = cfg.isBusy || null;
        },

        onChange(fn) { listeners.push(fn); },

        /**
         * Activate a theme: dispose the previous one completely, then init the new one.
         * Does NOT build; callers follow with RiverWorld.buildRiverAndTerrain / rebuildTrackLandscape.
         * Resolves to the active theme. A request for the active theme is a no-op unless opts.force.
         */
        async setTheme(id, opts) {
            const force = Boolean(opts && opts.force);
            let next = registry.get(id);
            if (!next) {
                const fallbackId = (typeof DEFAULT_THEME_ID !== 'undefined') ? DEFAULT_THEME_ID : null;
                next = registry.get(fallbackId) || registry.values().next().value;
                if (!next) throw new Error('ThemeManager.setTheme: no themes registered');
                if (id) console.warn(`[ThemeManager] unknown theme "${id}", falling back to "${next.id}"`);
            }
            if (this.active && this.active.id === next.id && !force) return this.active;
            if (this._switching) {
                this.pendingId = next.id;
                return this.ready.then(() => this.active);
            }

            this._switching = true;
            const prev = this.active;
            // Everything up to the first `await` runs synchronously, so the new theme is `active` (with its
            // groups created) as soon as setTheme() returns; only its async asset loads are awaited via `ready`.
            if (prev) {
                this.active = null;
                try { prev.dispose(); } catch (e) { console.error('[ThemeManager] dispose failed', prev.id, e); }
            }
            let initResult = null;
            try {
                initResult = next.init(this.root, this.textureCache, this.coreMaterials);
            } catch (e) {
                console.error('[ThemeManager] init failed', next.id, e);
            }
            this.active = next;
            this.ready = Promise.resolve(initResult).catch(e => { console.error('[ThemeManager] async init failed', next.id, e); });
            try {
                await this.ready;
            } finally {
                this._switching = false;
            }
            listeners.forEach(fn => { try { fn(this.active, prev); } catch (e) { console.error(e); } });

            if (this.pendingId && this.pendingId !== (this.active && this.active.id)) {
                const queued = this.pendingId;
                this.pendingId = null;
                return this.setTheme(queued);
            }
            this.pendingId = null;
            return this.active;
        },

        /**
         * Race-safe request: applies now if idle, otherwise remembers it for flushPending().
         * Returns true when applied/started immediately.
         */
        requestTheme(id) {
            if (this.isBusy && this.isBusy()) {
                this.pendingId = id;
                return false;
            }
            this.pendingId = null;
            this.setTheme(id);
            return true;
        },

        hasPending() {
            return Boolean(this.pendingId && (!this.active || this.pendingId !== this.active.id));
        },

        /** Apply a queued theme request if the projector is idle. Returns a Promise<boolean> (true = switched). */
        async flushPending() {
            if (!this.hasPending() || (this.isBusy && this.isBusy())) return false;
            const id = this.pendingId;
            this.pendingId = null;
            await this.setTheme(id);
            return true;
        },

        build(ctx) {
            if (this.active) this.active.build(ctx || (this.getBuildContext && this.getBuildContext()));
        },

        update(dt, elapsed, weatherState) {
            if (this.active) this.active.update(dt, elapsed, weatherState);
        },

        getBridgePositions() {
            return (this.active && typeof this.active.getBridgePositions === 'function')
                ? this.active.getBridgePositions()
                : [575, 1275, 2210];
        }
    };

    global.TextureCache = TextureCache;
    global.ResourceTracker = ResourceTracker;
    global.ThemeManager = ThemeManager;
})(window);
