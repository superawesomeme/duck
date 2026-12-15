import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { installCdnShim, WEATHER_IDS, WEATHER_SNAPSHOT_FN } from './weather-probe.mjs';
import { CHROME_GL_FLAGS } from './chrome-gl.mjs';

const CHROME_PATH = '/usr/bin/google-chrome';
const DEBUG_PORT = 9222;
const PORT = 8001;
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
            this.pending.set(id, { resolve, reject });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }
    on(method, fn) {
        if (!this.handlers.has(method)) this.handlers.set(method, []);
        this.handlers.get(method).push(fn);
    }
    async evaluate(expression) {
        const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (res.exceptionDetails) throw new Error(res.exceptionDetails.text || 'Evaluation failed');
        return res.result?.value;
    }
    close() { if (this.ws) this.ws.close(); }
}

async function runBrowserTests() {
    const server = createStaticServer();
    await new Promise(res => server.listen(PORT, res));
    console.log(`HTTP Server running at http://localhost:${PORT}/`);

    const chromeProcess = spawn(CHROME_PATH, [
        '--headless=new', '--no-sandbox', '--window-size=1280,720',
        `--remote-debugging-port=${DEBUG_PORT}`,
        '--no-first-run', '--no-default-browser-check',
        '--disable-background-networking', '--disable-extensions',
        ...CHROME_GL_FLAGS,   // projector needs WebGL; see tools/chrome-gl.mjs
        '--user-data-dir=/tmp/quacky-browser-test',
        'about:blank'
    ], { stdio: 'ignore' });

    try {
        const wsUrl = await getPageWsUrl();
        const page = new PageCDP(wsUrl);
        await page.connect();

        await page.send('Runtime.enable');
        await page.send('Page.enable');
        await installCdnShim(page);
        await page.send('Network.enable');

        const consoleErrors = [];
        const networkErrors = [];

        page.on('Runtime.consoleAPICalled', (params) => {
            const text = params.args.map(a => a.value !== undefined ? a.value : (a.description || '')).join(' ');
            if (params.type === 'error') {
                consoleErrors.push(text);
                console.error(`[Browser Console Error]`, text);
            }
        });
        page.on('Runtime.exceptionThrown', (params) => {
            const text = params.exceptionDetails.exception?.description || params.exceptionDetails.text;
            consoleErrors.push(text);
            console.error(`[Browser Uncaught Exception]`, text);
        });
        page.on('Network.responseReceived', (params) => {
            const status = params.response.status;
            const url = params.response.url;
            if (status >= 400) {
                networkErrors.push({ url, status });
                console.error(`[Browser Network Error] ${status} for ${url}`);
            }
        });

        // TEST 1: tools/test-suite.html
        console.log('\nTEST PHASE 1: Loading tools/test-suite.html...');
        await page.send('Page.navigate', { url: `http://localhost:${PORT}/tools/test-suite.html` });
        let testResults = null;
        for (let i = 0; i < 60; i++) {
            await delay(500);
            testResults = await page.evaluate('window.__TEST_RESULTS__').catch(() => null);
            if (testResults && testResults.complete) break;
        }
        if (!testResults || testResults.failCount > 0) {
            throw new Error(`Test suite failed: ${JSON.stringify(testResults)}`);
        }
        console.log(`✓ Asset suite passed (${testResults.passCount}/${testResults.passCount})`);

        // TEST 2: index.html READY state
        console.log('\nTEST PHASE 2: Loading index.html & River Start Grid...');
        consoleErrors.length = 0;
        networkErrors.length = 0;
        await page.send('Page.navigate', { url: `http://localhost:${PORT}/index.html` });

        let ready = false;
        for (let i = 0; i < 80; i++) {
            await delay(500);
            ready = await page.evaluate('typeof DuckModelManager !== "undefined" && DuckModelManager.ready && ducks.length === 8').catch(() => false);
            if (ready) break;
        }
        if (!ready) throw new Error('DuckModelManager did not become ready within 40s!');
        await page.evaluate('RiverWorld.assetsReadyPromise.then(() => true)');

        await delay(800);
        const preRaceAudit = await page.evaluate(`({
            raceState,
            racerScale: CONFIG.racerScale,
            targetDuration: CONFIG.targetDuration,
            sceneryCount: RiverWorld.sceneryGroup.children.length,
            benchMeshCount: RiverWorld.benchGroup ? RiverWorld.benchGroup.children.length : 0,
            benchInstances: RiverWorld.benchGroup ? RiverWorld.benchGroup.children.reduce((n, m) => n + (m.count || 0), 0) : 0,
            benchScale: (RiverWorld.benchTransforms && RiverWorld.benchTransforms[0]) ? RiverWorld.benchTransforms[0].scale : 0,
            phoneBoxHeight: (() => {
                const g = RiverWorld.streetAssets && RiverWorld.streetAssets.phoneBox;
                if (!g) return 0;
                g.computeBoundingBox();
                return g.boundingBox ? (g.boundingBox.max.y - g.boundingBox.min.y) : 0;
            })(),
            postBoxHeight: (() => {
                const g = RiverWorld.streetAssets && RiverWorld.streetAssets.postBox;
                if (!g) return 0;
                g.computeBoundingBox();
                return g.boundingBox ? (g.boundingBox.max.y - g.boundingBox.min.y) : 0;
            })(),
            bridgesCount: RiverWorld.bridgesGroup.children.length,
            hazardsCount: activeHazards.length,
            hasWaterMesh: !!RiverWorld.waterMesh,
            hasLilyPad: activeHazards.some(h => h.type === 'lilypad'),
            hasReed: activeHazards.some(h => h.type === 'reed'),
            lilyCount: activeHazards.filter(h => h.type === 'lilypad').length,
            reedCount: activeHazards.filter(h => h.type === 'reed').length,
            rockCount: activeHazards.filter(h => h.type === 'rock').length,
            uniqueRockLanes: new Set(activeHazards.filter(h => h.type === 'rock').map(h => h.laneIdx)).size,
            minRockHazardSep: (() => {
                const rocks = activeHazards.filter(h => h.type === 'rock');
                const others = activeHazards.filter(h => h.type !== 'rock');
                let minD = Infinity;
                for (const r of rocks) {
                    for (const o of others) {
                        minD = Math.min(minD, Math.hypot(r.laneX - o.laneX, r.z - o.z));
                    }
                }
                return minD;
            })(),
            troutCount: RiverWorld.troutItems ? RiverWorld.troutItems.length : 0,
            troutMixersCount: RiverWorld.troutItems ? RiverWorld.troutItems.filter(t => !!t.mixer).length : 0,
            rearCurveX780: RiverWorld.activeProfile ? Math.abs(RiverWorld.activeProfile.getPoint(-780).x) : 0,
            startPointX0: RiverWorld.activeProfile ? Math.abs(RiverWorld.activeProfile.getPoint(0).x) : 999,
            creditsText: (typeof APP_INFO !== 'undefined' && Array.isArray(APP_INFO.credits)) ? JSON.stringify(APP_INFO.credits) : '',
            aboutText: document.getElementById('about-content-container')?.textContent || '',
            racers: ducks.map(d => ({
                id: d.id, name: d.name, usingGLB: d.usingGLB,
                posX: d.position.x, posZ: d.position.z, speed: d.currentSpeed
            }))
        })`);
        console.log(`✓ READY: scenery=${preRaceAudit.sceneryCount} batches, benches=${preRaceAudit.benchMeshCount} meshes (${preRaceAudit.benchInstances} inst, scale=${preRaceAudit.benchScale}), phoneH=${preRaceAudit.phoneBoxHeight.toFixed(1)}, postH=${preRaceAudit.postBoxHeight.toFixed(1)}, bridges=${preRaceAudit.bridgesCount}, hazards=${preRaceAudit.hazardsCount}, rocks=${preRaceAudit.rockCount} (lanes=${preRaceAudit.uniqueRockLanes}), lilies=${preRaceAudit.lilyCount}, reeds=${preRaceAudit.reedCount}, minRockSep=${preRaceAudit.minRockHazardSep.toFixed(1)}, fish=${preRaceAudit.troutCount} (mixers=${preRaceAudit.troutMixersCount}), rearX(-780)=${preRaceAudit.rearCurveX780.toFixed(1)}, scale=${preRaceAudit.racerScale}`);
        if (preRaceAudit.raceState !== 'READY') throw new Error(`Expected READY, got ${preRaceAudit.raceState}`);
        if (Math.abs(preRaceAudit.racerScale - 7.44) >= 0.01) throw new Error(`Expected racerScale 7.44, got ${preRaceAudit.racerScale}`);
        // Course halved (4200 m / 184 s -> 2100 m / 92 s): same duck speed, half the race time
        if (preRaceAudit.targetDuration !== 92) throw new Error(`Expected targetDuration 92, got ${preRaceAudit.targetDuration}`);
        if (!preRaceAudit.hasWaterMesh || preRaceAudit.bridgesCount !== 3) throw new Error('River water or 3 bridges missing');
        if (preRaceAudit.benchMeshCount < 2 || preRaceAudit.benchInstances < 20) {
            throw new Error(`Expected >=2 bench GLB meshes & >=20 instances, got meshes=${preRaceAudit.benchMeshCount}, instances=${preRaceAudit.benchInstances}`);
        }
        if (Math.abs(preRaceAudit.benchScale - 10.0) > 0.01) {
            throw new Error(`Expected benchScale 10.0, got ${preRaceAudit.benchScale}`);
        }
        if (preRaceAudit.phoneBoxHeight < 28.0 || preRaceAudit.postBoxHeight < 17.5) {
            throw new Error(`Expected 200% phoneBoxH>=28.0 & postBoxH>=17.5, got phoneH=${preRaceAudit.phoneBoxHeight}, postH=${preRaceAudit.postBoxHeight}`);
        }
        if (!preRaceAudit.hasLilyPad || !preRaceAudit.hasReed) throw new Error('Lily pad or river reed hazards missing');
        // Hazard counts are tuned for 4200 m and scaled by course length (2100 m => half): 16 rocks -> 8 (one per lane in Normal density)
        const hazardScale = 2100 / 4200;
        const expectedRocks = Math.round(16 * hazardScale);
        if (preRaceAudit.rockCount !== expectedRocks || preRaceAudit.uniqueRockLanes !== 8) {
            throw new Error(`Expected ${expectedRocks} river rocks across 8 lanes, got rocks=${preRaceAudit.rockCount}, uniqueLanes=${preRaceAudit.uniqueRockLanes}`);
        }
        if (preRaceAudit.lilyCount < Math.round(12 * hazardScale) || preRaceAudit.reedCount < Math.round(24 * hazardScale)) {
            throw new Error(`Expected >=${Math.round(12 * hazardScale)} lily pads & >=${Math.round(24 * hazardScale)} reeds, got lilies=${preRaceAudit.lilyCount}, reeds=${preRaceAudit.reedCount}`);
        }
        if (preRaceAudit.minRockHazardSep < 18.0) {
            throw new Error(`Rock overlapped another hazard: minRockHazardSep=${preRaceAudit.minRockHazardSep}`);
        }
        if (preRaceAudit.troutCount < 4 || preRaceAudit.troutCount > 7 || preRaceAudit.troutMixersCount !== preRaceAudit.troutCount) {
            throw new Error(`Expected 4..7 animated fish.glb mixers, got trout=${preRaceAudit.troutCount}, mixers=${preRaceAudit.troutMixersCount}`);
        }
        if (preRaceAudit.rearCurveX780 <= 400 || preRaceAudit.startPointX0 >= 0.001) {
            throw new Error(`Unexpected rear river profile: rearX(-780)=${preRaceAudit.rearCurveX780}, x(0)=${preRaceAudit.startPointX0}`);
        }
        if (!preRaceAudit.creditsText.includes('Low-Poly Wooden Bench') || !preRaceAudit.creditsText.includes('Stylized Fish')
            || !preRaceAudit.aboutText.includes('Low-Poly Wooden Bench') || !preRaceAudit.aboutText.includes('Stylized Fish')) {
            throw new Error('Missing CC BY 4.0 credits in APP_INFO or About modal');
        }
        for (let i = 0; i < preRaceAudit.racers.length; i++) {
            const r = preRaceAudit.racers[i];
            if (!r.usingGLB) throw new Error(`Duck #${r.id} is NOT using GLB`);
            if (Math.abs(r.posZ) > 0.001) throw new Error(`Duck #${r.id} drifted before start`);
            if (i > 0 && Math.abs((r.posX - preRaceAudit.racers[i - 1].posX) - 13.0) > 0.1) {
                throw new Error('Uneven start spacing');
            }
        }
        if (networkErrors.length > 0) throw new Error(`Network errors: ${JSON.stringify(networkErrors)}`);

        const rockDeflection = await page.evaluate(`(() => {
            const prevState = raceState;
            raceState = RACE_STATE.RACING;
            const r0 = activeHazards.find(h => h.type === 'rock');
            const d = ducks[0];
            d.position.z = r0.z - 16.0;
            d.laneX = r0.laneX;
            d.preferredX = r0.laneX;
            d.startX = r0.laneX;
            d.lateralVel = 0;
            d.bounceVelZ = 0;
            d.slowdownTimer = 0;
            d.lastRockHitTime = -10;
            d.currentSpeed = d.baseSpeed;
            let minDistToRock = Infinity;
            let maxLatShift = 0;
            for (let k = 0; k < 45; k++) {
                d.update(0.05, 20 + k * 0.05);
                minDistToRock = Math.min(minDistToRock, Math.hypot(d.laneX - r0.laneX, d.position.z - r0.z));
                maxLatShift = Math.max(maxLatShift, Math.abs(d.laneX - r0.laneX));
            }
            const res = {
                minDistToRock,
                rockRadius: r0.radius,
                maxLatShift,
                prefShift: Math.abs(d.preferredX - r0.laneX),
                hitSlowdown: d.slowdownTimer > 0,
                passedRock: d.position.z > r0.z
            };
            raceState = prevState;
            for (const h of activeHazards) {
                if (h.hitRacers) h.hitRacers.clear();
                h.scattered = false;
                if (h.type === 'reed') {
                    h.bendFactor = 0;
                    h.squashPhase = 'idle';
                    h.squashTimer = 0;
                    updateHazardAnimations(0.016, 0);
                }
            }
            resetRacersToStartGrid();
            return res;
        })()`);
        console.log(`✓ Rock Collision & Deflection verified: minDist=${rockDeflection.minDistToRock.toFixed(2)} (rockR=${rockDeflection.rockRadius.toFixed(2)}), maxLatShift=${rockDeflection.maxLatShift.toFixed(2)}, prefShift=${rockDeflection.prefShift.toFixed(2)}, slowed=${rockDeflection.hitSlowdown}, passed=${rockDeflection.passedRock}`);
        if (rockDeflection.minDistToRock < rockDeflection.rockRadius + 4.5) {
            throw new Error(`Duck penetrated rock: minDist=${rockDeflection.minDistToRock} < rockR+4.5=${rockDeflection.rockRadius + 4.5}`);
        }
        if (rockDeflection.maxLatShift <= 4.0 || rockDeflection.prefShift <= 4.0 || !rockDeflection.hitSlowdown || !rockDeflection.passedRock) {
            throw new Error(`Rock deflection assertion failed: ${JSON.stringify(rockDeflection)}`);
        }

        const reedAndSmoothCheck = await page.evaluate(`(() => {
            const prevState = raceState;
            raceState = RACE_STATE.RACING;
            const reed = activeHazards.find(h => h.type === 'reed');
            const d0 = ducks[0];
            const d1 = ducks[1];

            // Test Duck 0 hitting reed -> squash to ~1.0 -> recover to 30%..50% standing -> Duck 1 still gets hit!
            d0.position.z = reed.z;
            d0.laneX = reed.laneX;
            d0.slowdownTimer = 0;
            d1.position.z = reed.z - 250;
            d1.slowdownTimer = 0;
            checkHazardCollisions(10.0);
            const hit0Slowed = d0.slowdownTimer > 0;
            for (let k = 0; k < 12; k++) updateHazardAnimations(0.05, 10.0 + k * 0.05);
            const squashedBend = reed.bendFactor;
            for (let k = 0; k < 60; k++) updateHazardAnimations(0.10, 11.0 + k * 0.10);
            const recoveredBend = reed.bendFactor;

            // Now Duck 1 hits the SAME recovered reed
            d1.position.z = reed.z;
            d1.laneX = reed.laneX;
            checkHazardCollisions(18.0);
            const hit1Slowed = d1.slowdownTimer > 0;
            const hitCount = reed.hitRacers.size;
            for (let k = 0; k < 10; k++) updateHazardAnimations(0.05, 18.0 + k * 0.05);
            const reSquashedBend = reed.bendFactor;

            // Smoothness check: step Duck 0 in clean water for 30 frames (dt=1/60) & check max single-frame angular delta
            d0.position.z = 100;
            d0.laneX = -45;
            d0.preferredX = -45;
            d0.lateralVel = 0;
            d0.bounceVelZ = 0;
            d0.swerveRoll = 0;
            d0.swerveYaw = 0;
            d0.bounceSquash = 0;
            d0.slowdownTimer = 0;
            d0.currentSpeed = d0.baseSpeed;
            d0.update(1 / 60, 30.0);
            let prevRx = d0.kartTiltGroup.rotation.x;
            let prevRy = d0.kartTiltGroup.rotation.y;
            let prevRz = d0.kartTiltGroup.rotation.z;
            let maxRotDelta = 0;
            for (let k = 1; k <= 30; k++) {
                d0.update(1 / 60, 30.0 + k / 60);
                maxRotDelta = Math.max(
                    maxRotDelta,
                    Math.abs(d0.kartTiltGroup.rotation.x - prevRx),
                    Math.abs(d0.kartTiltGroup.rotation.y - prevRy),
                    Math.abs(d0.kartTiltGroup.rotation.z - prevRz)
                );
                prevRx = d0.kartTiltGroup.rotation.x;
                prevRy = d0.kartTiltGroup.rotation.y;
                prevRz = d0.kartTiltGroup.rotation.z;
            }

            raceState = prevState;
            for (const h of activeHazards) {
                if (h.hitRacers) h.hitRacers.clear();
                h.scattered = false;
                if (h.type === 'reed') {
                    h.bendFactor = 0;
                    h.squashPhase = 'idle';
                    h.squashTimer = 0;
                    for (const st of h.stalks) {
                        st.bendX = 0;
                        st.bendZ = 0;
                        st.pivot.scale.y = 1;
                    }
                    updateHazardAnimations(0.016, 0);
                }
            }
            resetRacersToStartGrid();
            return { hit0Slowed, squashedBend, recoveredBend, hit1Slowed, hitCount, reSquashedBend, maxRotDelta };
        })()`);
        console.log(`✓ Recovering Reeds & Smooth Motion verified: squash=${reedAndSmoothCheck.squashedBend.toFixed(2)}, recovered=${reedAndSmoothCheck.recoveredBend.toFixed(2)}, reSquash=${reedAndSmoothCheck.reSquashedBend.toFixed(2)}, hitCount=${reedAndSmoothCheck.hitCount}, maxRotDelta=${reedAndSmoothCheck.maxRotDelta.toFixed(4)}`);
        if (!reedAndSmoothCheck.hit0Slowed || !reedAndSmoothCheck.hit1Slowed || reedAndSmoothCheck.hitCount !== 2) {
            throw new Error(`Multi-racer reed hit failed: ${JSON.stringify(reedAndSmoothCheck)}`);
        }
        if (reedAndSmoothCheck.squashedBend < 0.88 || reedAndSmoothCheck.recoveredBend < 0.50 || reedAndSmoothCheck.recoveredBend > 0.70 || reedAndSmoothCheck.reSquashedBend < 0.85) {
            throw new Error(`Reed squash/recovery percentages out of bounds: ${JSON.stringify(reedAndSmoothCheck)}`);
        }
        if (reedAndSmoothCheck.maxRotDelta >= 0.03) {
            throw new Error(`Duck rotational jitter too high: ${reedAndSmoothCheck.maxRotDelta}`);
        }

        const fishCollisionCheck = await page.evaluate(`(() => {
            const prevState = raceState;
            raceState = RACE_STATE.RACING;
            const d0 = ducks[0];
            const origStartX = d0.startX;
            const fish = RiverWorld.troutItems[0];
            RiverWorld.nextTroutJumpTime = 1e9;

            // Place duck in clean start-reach water well ahead of hazards (minZ = 336)
            d0.position.z = 120;
            d0.laneX = -6.5;
            d0.preferredX = -6.5;
            d0.startX = -6.5;
            d0.lateralVel = 0;
            d0.bounceVelZ = 0;
            d0.hopY = 0;
            d0.hopVelY = 0;
            d0.slowdownTimer = 0;
            d0.slowdownMultiplier = 1.0;
            d0.lastFishHitTime = -10;
            d0.currentSpeed = d0.baseSpeed;

            // 1. Verify underwater swimming fish does NOT hit duck
            const ptSwim = getActiveTrackPoint(120);
            fish.state = 'swim';
            fish.s = 120;
            fish.lat = -6.5;
            fish.group.position.set(ptSwim.x + fish.lat * ptSwim.right.x, fish.depthY, ptSwim.z + fish.lat * ptSwim.right.z);
            checkHazardCollisions(40.0);
            const swimHitSlowed = d0.slowdownTimer > 0;

            // 2. Verify jumping fish collides with duck -> knocks sideways, hops, slows temporarily
            fish.state = 'jump';
            fish.jumpElapsed = 0.0;
            fish.jumpDuration = 1.2;
            fish.peakHeight = 13.0;
            fish.jumpStartS = 112;
            fish.jumpEndS = 142;
            fish.jumpStartLat = -7.5;
            fish.jumpEndLat = -5.5;
            if (fish.hitRacers) fish.hitRacers.clear();
            else fish.hitRacers = new Set();

            let maxLatShift = 0;
            let maxHopY = 0;
            let minSlowMult = 1.0;
            for (let k = 0; k < 18; k++) {
                const t = 41.0 + k * 0.05;
                RiverWorld.updateTrout(0.05, 0.05, t, camera);
                checkHazardCollisions(t);
                d0.update(0.05, t);
                maxLatShift = Math.max(maxLatShift, Math.abs(d0.laneX - (-6.5)));
                maxHopY = Math.max(maxHopY, d0.hopY);
                minSlowMult = Math.min(minSlowMult, d0.slowdownMultiplier);
            }
            const hitRegistered = (fish.hitRacers && fish.hitRacers.has(d0.id)) || d0.lastFishHitTime >= 40.5;
            const prefShift = Math.abs(d0.preferredX - (-6.5));
            const slowedSpeed = d0.currentSpeed;

            // 3. Verify temporary slowdown recovers over clean water
            fish.state = 'swim';
            fish.s = -160;
            for (let k = 0; k < 105; k++) {
                const t = 42.0 + k * 0.05;
                d0.update(0.05, t);
            }
            const recoveredMult = d0.slowdownMultiplier;
            const recoveredSpeed = d0.currentSpeed;

            // Clean restore
            raceState = prevState;
            d0.startX = origStartX;
            RiverWorld.resetTroutPositions(RiverWorld.activeProfile);
            for (const h of activeHazards) {
                if (h.hitRacers) h.hitRacers.clear();
                h.scattered = false;
            }
            resetRacersToStartGrid();
            return { swimHitSlowed, hitRegistered, maxLatShift, prefShift, maxHopY, minSlowMult, slowedSpeed, recoveredMult, recoveredSpeed };
        })()`);
        console.log(`✓ Jumping Fish Collision verified: swimHit=${fishCollisionCheck.swimHitSlowed}, hit=${fishCollisionCheck.hitRegistered}, maxLatShift=${fishCollisionCheck.maxLatShift.toFixed(2)}, prefShift=${fishCollisionCheck.prefShift.toFixed(2)}, maxHopY=${fishCollisionCheck.maxHopY.toFixed(2)}, minMult=${fishCollisionCheck.minSlowMult.toFixed(2)}, recMult=${fishCollisionCheck.recoveredMult.toFixed(2)} (${fishCollisionCheck.slowedSpeed.toFixed(2)} -> ${fishCollisionCheck.recoveredSpeed.toFixed(2)})`);
        if (fishCollisionCheck.swimHitSlowed) {
            throw new Error(`Underwater fish should not hit ducks: ${JSON.stringify(fishCollisionCheck)}`);
        }
        if (!fishCollisionCheck.hitRegistered || fishCollisionCheck.maxLatShift <= 4.0 || fishCollisionCheck.prefShift <= 4.0 || fishCollisionCheck.maxHopY <= 0.1 || fishCollisionCheck.minSlowMult > 0.65) {
            throw new Error(`Jumping fish collision/knockback failed: ${JSON.stringify(fishCollisionCheck)}`);
        }
        if (fishCollisionCheck.recoveredMult < 0.98 || fishCollisionCheck.recoveredSpeed <= fishCollisionCheck.slowedSpeed) {
            throw new Error(`Fish slowdown failed to recover cleanly: ${JSON.stringify(fishCollisionCheck)}`);
        }

        // TEST 3: Start Race, Countdown hold, Full Race & Finish
        console.log('\nTEST PHASE 3: Countdown Hold & Full Race...');
        await page.evaluate('document.getElementById("start-btn").click()');
        await delay(650);
        const cdCheck = await page.evaluate(`({
            raceState,
            maxZ: Math.max(...ducks.map(d => Math.abs(d.position.z))),
            maxSpeed: Math.max(...ducks.map(d => Math.abs(d.currentSpeed))),
            pigeonCount: activePigeons.length
        })`);
        if (cdCheck.raceState !== 'INTRO' && cdCheck.raceState !== 'COUNTDOWN') throw new Error(`Expected INTRO/COUNTDOWN, got ${cdCheck.raceState}`);
        if (cdCheck.maxZ > 0.001 || cdCheck.maxSpeed > 0.001) throw new Error('Ducks moved during countdown!');
        console.log(`✓ Intro/Countdown hold verified (pigeons spawned: ${cdCheck.pigeonCount})`);

        await page.evaluate(`
            if (countdownTimerId) { clearInterval(countdownTimerId); countdownTimerId = null; }
            const cd = document.getElementById('countdown-overlay');
            if (cd) { cd.innerHTML = ''; cd.style.display = 'none'; }
            setRaceState(RACE_STATE.RACING);
            gameSpeed = 80.0;
        `);

        let raceFinished = false;
        for (let i = 0; i < 240; i++) {
            await delay(500);
            const ended = await page.evaluate('raceEnded');
            if (ended) { raceFinished = true; break; }
        }
        if (!raceFinished) throw new Error('Race did not finish within timeout!');
        await delay(900);

        const endCheck = await page.evaluate(`({
            winnerMsg: document.getElementById("winner-text")?.innerText,
            endHidden: document.getElementById("end-screen")?.classList.contains("hidden"),
            placementsCount: document.querySelectorAll('#placements-list .placement-row').length,
            winnerColor: getComputedStyle(document.getElementById("restart-btn")).getPropertyValue('--winner-color').trim()
        })`);
        console.log('✓ Finish verified:', endCheck);
        if (endCheck.endHidden || endCheck.placementsCount !== 7 || !endCheck.winnerColor) {
            throw new Error(`End screen check failed: ${JSON.stringify(endCheck)}`);
        }

        // TEST 4: Next Race Reset
        console.log('\nTEST PHASE 4: Next Race Reset...');
        await page.evaluate('document.getElementById("restart-btn").click()');
        await delay(800);
        const restartCheck = await page.evaluate(`({
            duckCount: ducks.length,
            raceState,
            trackId: activeTrackProfile.id,
            maxZ: Math.max(...ducks.map(d => Math.abs(d.position.z))),
            allGLB: ducks.every(d => d.usingGLB)
        })`);
        if (restartCheck.duckCount !== 8 || restartCheck.raceState !== 'READY' || restartCheck.maxZ > 0.001 || !restartCheck.allGLB) {
            throw new Error(`Restart failed: ${JSON.stringify(restartCheck)}`);
        }
        console.log(`✓ Next race reset verified (now on track: ${restartCheck.trackId})`);

        // TEST 5: Track switching via #race-select
        console.log('\nTEST PHASE 5: Race Selector & Course Preview...');
        const switchCheck = await page.evaluate(`(() => {
            const sel = document.getElementById('race-select');
            sel.value = '6';
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            return {
                trackId: activeTrackProfile.id,
                previewText: document.getElementById('course-preview')?.textContent?.trim(),
                headerName: document.getElementById('header-race-name')?.textContent?.trim()
            };
        })()`);
        if (switchCheck.trackId !== 'test_valley' || !switchCheck.previewText.includes('Test Valley Splash')) {
            throw new Error(`Race switch failed: ${JSON.stringify(switchCheck)}`);
        }
        console.log(`✓ Race selector & preview verified (${switchCheck.headerName})`);

        console.log('\nTEST PHASE 6: Live Weather Switching (idle + mid-race, real render loop)...');
        const IDS6 = WEATHER_IDS;
        const snap6 = () => page.evaluate(WEATHER_SNAPSHOT_FN);
        // Drive the same path the admin uses: a BroadcastChannel OTHER_SETTINGS_UPDATED message to the projector
        const sendWeather = (id) => page.evaluate(`
            (() => {
                const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
                ch.postMessage({ type: 'OTHER_SETTINGS_UPDATED', settings: Object.assign({}, loadPersistentOtherSettings(), { weather: ${JSON.stringify(id)}, theme: 'village' }) });
                ch.close();
            })()
        `);
        const settle6 = async (id) => {
            for (let i = 0; i < 200; i++) {
                if (await page.evaluate(`AtmosphereEngine.weatherState.presetId === ${JSON.stringify(id)} && AtmosphereEngine.blend >= 1`)) return;
                await delay(100);
            }
            throw new Error('Weather never settled on ' + id);
        };
        const frameCount = () => page.evaluate('renderer.info.render.frame');

        // 6a. Idle (READY): warm every preset, then two verified cycles with a flat GPU footprint
        await page.evaluate('raceState').then(st => { if (st !== 'READY') throw new Error('Phase 6 expects READY, got ' + st); });
        for (const id of IDS6) { await sendWeather(id); await settle6(id); await delay(200); }
        await sendWeather('sunny'); await settle6('sunny'); await delay(300);
        const idleBase = await snap6();
        const idleSeen = {};
        for (let round = 0; round < 2; round++) {
            for (const id of IDS6) {
                const f0 = await frameCount();
                await sendWeather(id); await settle6(id); await delay(300);
                const sn = await snap6();
                idleSeen[id] = sn.emissive;
                if (sn.presetId !== id || !sn.fogExp2 || sn.point || sn.spot || sn.casters > 1) throw new Error(`Idle ${id}: bad state ${JSON.stringify(sn)}`);
                if (sn.geometries !== idleBase.geometries || sn.textures !== idleBase.textures) throw new Error(`Idle ${id}: GPU memory ${sn.geometries}/${sn.textures} != ${idleBase.geometries}/${idleBase.textures}`);
                if (sn.programs > idleBase.programs + 4) throw new Error(`Idle ${id}: shader programs grew ${idleBase.programs} -> ${sn.programs}`);
                if ((await frameCount()) <= f0) throw new Error('Render loop stalled during weather switch to ' + id);
            }
        }
        if (!(idleSeen.sunny < idleSeen.sunset && idleSeen.sunset < idleSeen.midnight)) throw new Error('Idle emissive ordering wrong: ' + JSON.stringify(idleSeen));
        console.log('✓ Idle weather cycling x2: footprint flat', JSON.stringify({ geometries: idleBase.geometries, textures: idleBase.textures, programs: idleBase.programs }));

        // 6b. True RACING: switch weather repeatedly while ducks run, then let the race finish
        await page.evaluate('document.getElementById("start-btn").click()');
        await delay(650);
        const forced = await page.evaluate(`(() => {
            try {
                if (countdownTimerId) { clearInterval(countdownTimerId); countdownTimerId = null; }
                const cd = document.getElementById('countdown-overlay');
                if (cd) { cd.innerHTML = ''; cd.style.display = 'none'; }
                setRaceState(RACE_STATE.RACING);
                gameSpeed = 12.0;
                return 'ok:' + raceState;
            } catch (e) { return 'ERR ' + (e && e.stack || e); }
        })()`);
        if (!String(forced).startsWith('ok:')) throw new Error('Could not force RACING: ' + forced);
        const raceBase = await snap6();
        const z0 = await page.evaluate('Math.max(...ducks.map(d => Math.abs(d.position.z)))');
        for (const id of ['stormy', 'midnight', 'sunset', 'sunny', 'midnight', 'stormy', 'sunny']) {
            await sendWeather(id);
            await delay(700);              // switch mid-blend on purpose: the next message interrupts it
            const st = await page.evaluate('raceState');
            if (st !== 'RACING' && st !== 'FINISHED') throw new Error('Race left RACING unexpectedly during weather switch: ' + st);
        }
        await settle6('sunny');
        const raceNow = await snap6();
        const z1 = await page.evaluate('Math.max(...ducks.map(d => Math.abs(d.position.z)))');
        if (!(z1 > z0)) throw new Error(`Ducks did not advance while weather changed (${z0} -> ${z1})`);
        if (raceNow.geometries !== raceBase.geometries || raceNow.textures !== raceBase.textures) {
            throw new Error(`Mid-race GPU memory changed ${raceBase.geometries}/${raceBase.textures} -> ${raceNow.geometries}/${raceNow.textures}`);
        }
        // finish under midnight so the whole finish sequence also runs under a non-default preset
        await sendWeather('midnight');
        await page.evaluate('gameSpeed = 80.0');
        let finished = false;
        for (let i = 0; i < 300 && !finished; i++) { finished = await page.evaluate(`raceState === 'FINISHED'`); if (!finished) await delay(200); }
        if (!finished) throw new Error('Race did not finish after mid-race weather switching');
        await settle6('midnight');
        console.log(`✓ Mid-race weather switching: ducks advanced ${z0.toFixed(1)} -> ${z1.toFixed(1)}, footprint flat, race finished under midnight`);

        // 6c. Next race after weather changes: weather persists, course rebuilds cleanly, back to sunny restores course palette
        await page.evaluate(`document.getElementById('restart-btn').click()`);
        await delay(1500);
        const afterNext = await snap6();
        if (afterNext.presetId !== 'midnight') throw new Error('Weather changed across NEXT RACE: ' + afterNext.presetId);
        await sendWeather('sunny'); await settle6('sunny');
        console.log('✓ Weather survives race rebuild; returned to sunny');

        if (consoleErrors.length > 0 || networkErrors.length > 0) {
            throw new Error(`Errors detected: console=${JSON.stringify(consoleErrors)}, network=${JSON.stringify(networkErrors)}`);
        }
        console.log('\n🎉 ALL QUACKY RACES BROWSER TESTS PASSED!');
    } finally {
        chromeProcess.kill();
        server.close();
    }
}

runBrowserTests().then(() => process.exit(0)).catch(err => {
    console.error('\n❌ BROWSER TEST FAILED:', err);
    process.exit(1);
});