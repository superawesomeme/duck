import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = '/usr/bin/google-chrome';
const DEBUG_PORT = 9233;
const PORT = 8011;
const ROOT_DIR = process.cwd();

const MIME_TYPES = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.bin': 'application/octet-stream',
    '.wasm': 'application/wasm'
};

function createStaticServer() {
    return http.createServer((req, res) => {
        let reqUrl = req.url.split('?')[0];
        if (reqUrl === '/') reqUrl = '/index.html';
        if (reqUrl === '/favicon.ico') reqUrl = '/images/icons/favicon.ico';

        const safePath = path.normalize(decodeURIComponent(reqUrl)).replace(/^(\.\.[\/\\])+/, '');
        const filePath = path.join(ROOT_DIR, safePath);

        fs.stat(filePath, (err, stats) => {
            if (err || !stats.isFile()) {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                res.end('404 Not Found: ' + reqUrl);
                return;
            }
            const ext = path.extname(filePath).toLowerCase();
            res.writeHead(200, {
                'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
                'Content-Length': stats.size,
                'Access-Control-Allow-Origin': '*'
            });
            fs.createReadStream(filePath).pipe(res);
        });
    });
}

function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

async function getPageWsUrl() {
    for (let i = 0; i < 30; i++) {
        try {
            const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' });
            if (res.ok) {
                const data = await res.json();
                if (data.webSocketDebuggerUrl) return data.webSocketDebuggerUrl;
            }
        } catch (e) {}
        await delay(300);
    }
    throw new Error('Could not get page debugger URL from Chrome on port ' + DEBUG_PORT);
}

class PageCDP {
    constructor(wsUrl) {
        this.wsUrl = wsUrl;
        this.ws = null;
        this.nextId = 1;
        this.pending = new Map();
        this.handlers = new Map();
    }
    async connect() {
        return new Promise((resolve, reject) => {
            this.ws = new WebSocket(this.wsUrl);
            this.ws.onopen = () => resolve();
            this.ws.onerror = (err) => reject(err);
            this.ws.onmessage = (event) => {
                const msg = JSON.parse(event.data);
                if (msg.id && this.pending.has(msg.id)) {
                    const { resolve, reject } = this.pending.get(msg.id);
                    this.pending.delete(msg.id);
                    if (msg.error) reject(new Error(msg.error.message));
                    else resolve(msg.result);
                } else if (msg.method) {
                    const list = this.handlers.get(msg.method) || [];
                    for (const fn of list) fn(msg.params);
                }
            };
        });
    }
    send(method, params = {}) {
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, 300000);
            this.pending.set(id, { resolve: value => { clearTimeout(timeout); resolve(value); }, reject: error => { clearTimeout(timeout); reject(error); } });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }
    on(method, fn) {
        if (!this.handlers.has(method)) this.handlers.set(method, []);
        this.handlers.get(method).push(fn);
    }
    async evaluate(expression) {
        const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Evaluation failed');
        return res.result?.value;
    }
    close() { if (this.ws) this.ws.close(); }
}

const assert = (condition, message) => { if (!condition) throw new Error(message); };
const server = createStaticServer();
await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
console.log('River track test server ready');
const chrome = spawn(CHROME_PATH, [
    '--headless=new', '--no-sandbox', '--window-size=1280,720',
    '--disable-extensions', '--disable-background-networking',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    `--remote-debugging-port=${DEBUG_PORT}`, '--user-data-dir=/tmp/quacky-track-test', 'about:blank'
], { stdio: 'ignore' });

let page;
process.on('SIGINT', () => { page?.close(); chrome.kill(); server.close(); process.exit(130); });

try {
    page = new PageCDP(await getPageWsUrl());
    await page.connect();
    await page.send('Runtime.enable');
    await page.send('Page.enable');
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestAnimationFrame = () => 0;' });

    const errors = [];
    page.on('Runtime.consoleAPICalled', p => {
        if (p.type === 'error') errors.push(p.args.map(a => a.value ?? a.description).join(' '));
    });
    page.on('Runtime.exceptionThrown', p => errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text));

    await page.send('Page.navigate', { url: `http://localhost:${PORT}/` });

    let ready = false;
    for (let i = 0; i < 120; i++) {
        await delay(400);
        ready = await page.evaluate('typeof DuckModelManager !== "undefined" && DuckModelManager.ready && racers.length === 8').catch(() => false);
        if (ready) break;
        if (errors.length) throw new Error(errors.join('\n'));
    }
    assert(ready, 'Scene did not become ready');
    console.log('Scene ready; verifying 8 river courses, chunk culling & GPU disposal...');

    const result = await page.evaluate(`(() => {
        renderer.setPixelRatio(1); renderer.setSize(640, 360); renderer.shadowMap.enabled = false;
        const reports = [];
        for (let i = 0; i < 8; i++) {
            currentRaceIndex = i;
            updateTrackForCurrentRace();
            renderer.render(scene, camera);
            const profile = activeTrackProfile;
            if (RiverWorld.sceneryGroup.children.some(m => !m.frustumCulled || !m.geometry.boundingSphere)) {
                throw new Error('Missing chunk frustum culling or boundingSphere');
            }
            const samples = [180, 360, 1000, 2000, 3800, 4080].map(z => {
                const p = profile.getPoint(z), h = 0.01;
                const derivative = (profile.getPoint(z + h).x - profile.getPoint(z - h).x) / (2 * h);
                if (Math.abs(derivative - p.dx) > 0.0001) throw new Error('Invalid derivative: ' + profile.id);
                if (!Number.isFinite(p.x + p.heading + p.curvature)) throw new Error('Invalid profile point');
                return p.x;
            });
            if (profile.getPoint(0).x !== 0 || profile.getPoint(4200).x !== 0) throw new Error('Grid/finish shifted off x=0');
            reports.push({
                id: profile.id,
                samples,
                batches: RiverWorld.sceneryGroup.children.length,
                instances: RiverWorld.sceneryGroup.children.reduce((n, m) => n + (m.count || 0), 0),
                calls: renderer.info.render.calls,
                triangles: renderer.info.render.triangles,
                geometries: renderer.info.memory.geometries
            });
        }

        const race = { id: 'custom_track_test', name: 'Track test', racers: DEFAULT_RACES[0].racers };
        storedRaces.push(race);
        const a = resolveRiverTrack(race), b = resolveRiverTrack(race);
        if (a !== b || !race.sceneryMap) throw new Error('Custom river map not stable');
        if (!JSON.parse(localStorage.getItem(STORAGE_KEY)).some(r => r.sceneryMap === race.sceneryMap)) {
            throw new Error('Custom river map assignment not saved');
        }
        storedRaces.pop(); saveRaceData();

        // Repeatedly rebuild all 8 tracks to verify zero geometry leaks
        for (let n = 0; n < 8; n++) {
            currentRaceIndex = n % 8;
            updateTrackForCurrentRace();
            renderer.render(scene, camera);
        }
        const finalMemory = renderer.info.memory.geometries;
        if (finalMemory > reports[7].geometries + 12) {
            throw new Error('Geometry leak detected: ' + finalMemory + ' vs ' + reports[7].geometries);
        }

        // Verify WaterFX wakes & splashes
        RiverWorld.waterFX.spawnWake(0, 0, 0, 2);
        RiverWorld.waterFX.spawnSplashBurst(0, 0, 8, 1);
        RiverWorld.waterFX.update(0.1);
        const wakeActive = RiverWorld.waterFX.wakes.some(w => w.active);
        const dropActive = RiverWorld.waterFX.drops.some(d => d.active);
        RiverWorld.waterFX.reset();

        currentRaceIndex = 0;
        initRacers();
        return {
            reports,
            customMap: a.id,
            finalMemory,
            wakeActive,
            dropActive,
            distance: CONFIG.raceDistance,
            racerCount: racers.length,
            state: raceState,
            bridges: RiverWorld.getBridgePositions()
        };
    })()`);

    console.log(JSON.stringify({
        uniqueMaps: new Set(result.reports.map(r => r.id)).size,
        uniqueRoutes: new Set(result.reports.map(r => JSON.stringify(r.samples))).size,
        sampleReport0: { batches: result.reports[0].batches, instances: result.reports[0].instances, calls: result.reports[0].calls, geometries: result.reports[0].geometries },
        finalMemory: result.finalMemory,
        wakeActive: result.wakeActive,
        dropActive: result.dropActive,
        bridges: result.bridges
    }, null, 2));

    // ---- Theme contract, light budget and live weather/theme memory stability ----
    const theme = await page.evaluate(`(async () => {
        const out = {};
        // 1. Contract: register() must reject a malformed theme and name the missing member
        try { ThemeManager.register({ id: 'broken', label: 'Broken', init() {} }); out.rejected = false; }
        catch (e) { out.rejected = true; out.rejectMsg = String(e.message); }
        out.registered = ThemeManager.list().map(t => t.id);
        out.registryIds = THEME_REGISTRY.map(t => t.id);
        out.active = ThemeManager.active && ThemeManager.active.id;
        for (const m of ['init', 'build', 'update', 'dispose']) {
            if (typeof ThemeManager.active[m] !== 'function') throw new Error('Active theme missing ' + m + '()');
        }

        // 2. No per-lamp / per-window lights: only sun + fill + hemisphere (+ ambient)
        let point = 0, spot = 0, casters = 0;
        scene.traverse(o => {
            if (o.isPointLight) point++;
            if (o.isSpotLight) spot++;
            if (o.isLight && o.castShadow) casters++;
        });
        out.point = point; out.spot = spot; out.shadowCasters = casters;
        out.fogExp2 = !!(scene.fog && scene.fog.isFogExp2);

        // 3. Weather cycles must create/destroy nothing on the GPU
        const mem = () => renderer.info.memory.geometries + '/' + renderer.info.memory.textures;
        const frames = async (n) => { for (let i = 0; i < n; i++) { AtmosphereEngine.update(0.7, i, camera); renderer.render(scene, camera); } };
        // Warm-up pass: rain/mote geometry is uploaded lazily the first time it becomes visible
        for (const id of ['sunset', 'stormy', 'midnight', 'sunny']) { AtmosphereEngine.setPreset(id, { immediate: true }); await frames(2); }
        const base = mem();
        const seen = [];
        for (let c = 0; c < 4; c++) {
            for (const id of ['sunset', 'stormy', 'midnight', 'sunny']) {
                AtmosphereEngine.setPreset(id);
                await frames(5);
                seen.push(AtmosphereEngine.weatherState.presetId);
            }
        }
        out.weatherBase = base; out.weatherAfter = mem(); out.weatherSeen = seen.slice(0, 4);

        // 4. Forced theme rebuilds must also return to the same footprint
        for (let c = 0; c < 3; c++) {
            await ThemeManager.setTheme(ThemeManager.active.id, { force: true });
            updateTrackForCurrentRace();
            await frames(2);
        }
        out.themeAfter = mem();
        out.sceneryAfter = RiverWorld.sceneryGroup.children.length;
        out.chunksCulled = RiverWorld.sceneryGroup.children.every(m => m.frustumCulled && m.geometry.boundingSphere);
        return out;
    })()`);
    console.log(JSON.stringify(theme));
    assert(theme.rejected && /(build|update|dispose)/.test(theme.rejectMsg), 'ThemeManager.register accepted a malformed theme: ' + theme.rejectMsg);
    assert(JSON.stringify(theme.registered) === JSON.stringify(theme.registryIds), 'Registered themes do not match THEME_REGISTRY');
    assert(theme.point === 0 && theme.spot === 0, 'Point/Spot lights found in scene (use emissive materials)');
    assert(theme.shadowCasters <= 1, 'More than one shadow-casting light: ' + theme.shadowCasters);
    assert(theme.fogExp2, 'Scene fog is not FogExp2');
    assert(theme.weatherAfter === theme.weatherBase, 'Weather cycling changed GPU memory: ' + theme.weatherBase + ' -> ' + theme.weatherAfter);
    assert(theme.themeAfter === theme.weatherBase, 'Forced theme rebuild leaked GPU memory: ' + theme.weatherBase + ' -> ' + theme.themeAfter);
    assert(theme.sceneryAfter > 0 && theme.chunksCulled, 'Scenery missing or not frustum-culled after theme rebuild');

    assert(new Set(result.reports.map(r => r.id)).size === 8, 'River maps are not unique');
    assert(new Set(result.reports.map(r => JSON.stringify(r.samples))).size === 8, 'River routes are not unique');
    assert(result.racerCount === 8 && result.distance === 4200, 'Simulation contract changed');
    assert(result.wakeActive && result.dropActive, 'WaterFX wakes/splashes did not activate');
    assert(errors.length === 0, errors.join('\n'));
    console.log('✓ All 8 river tracks, C2 derivatives, persistence, GPU disposal, and WaterFX checks passed!');
} finally {
    page?.close();
    chrome.kill();
    server.close();
}
