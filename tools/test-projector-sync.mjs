import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { installCdnShim, collectConsole, WEATHER_IDS, WEATHER_SNAPSHOT_FN } from './weather-probe.mjs';
import { CHROME_GL_FLAGS } from './chrome-gl.mjs';

const CHROME_PATH = '/usr/bin/google-chrome';
const DEBUG_PORT = 9226;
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
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webp': 'image/webp'
};

function createStaticServer() {
    return http.createServer((req, res) => {
        let reqUrl = req.url.split('?')[0];
        if (reqUrl === '/') reqUrl = '/index.html';

        const safePath = path.normalize(decodeURIComponent(reqUrl)).replace(/^(\.\.[\/\\])+/, '');
        const filePath = path.join(ROOT_DIR, safePath);

        fs.stat(filePath, (err, stats) => {
            if (err || !stats.isFile()) {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                res.end('404 Not Found: ' + reqUrl);
                return;
            }

            const ext = path.extname(filePath).toLowerCase();
            const contentType = MIME_TYPES[ext] || 'application/octet-stream';

            res.writeHead(200, {
                'Content-Type': contentType,
                'Content-Length': stats.size,
                'Access-Control-Allow-Origin': '*'
            });

            fs.createReadStream(filePath).pipe(res);
        });
    });
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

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
    throw new Error('Could not get page debugger URL from Chrome');
}

class PageCDP {
    constructor(wsUrl) {
        this.wsUrl = wsUrl;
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
        const res = await this.send('Runtime.evaluate', {
            expression,
            returnByValue: true,
            awaitPromise: true
        });
        if (res.exceptionDetails) {
            throw new Error(res.exceptionDetails.text || 'Evaluation failed: ' + JSON.stringify(res.exceptionDetails));
        }
        return res.result?.value;
    }

    close() {
        if (this.ws) this.ws.close();
    }
}

async function runDualScreenTest() {
    const server = createStaticServer();
    await new Promise(res => server.listen(PORT, res));
    console.log(`Server running on http://localhost:${PORT}`);

    const chrome = spawn(CHROME_PATH, [
        '--headless=new', '--no-sandbox',
        `--remote-debugging-port=${DEBUG_PORT}`,
        '--no-first-run',
        '--no-default-browser-check',
        ...CHROME_GL_FLAGS,   // projector needs WebGL; see tools/chrome-gl.mjs
        'about:blank'
    ], { stdio: 'ignore' });

    try {
        // Tab 1: Projector (index.html)
        const projectorWsUrl = await getPageWsUrl();
        const projectorPage = new PageCDP(projectorWsUrl);
        await projectorPage.connect();
        await projectorPage.send('Runtime.enable');
        await projectorPage.send('Page.enable');
        await installCdnShim(projectorPage);
        const projectorConsole = collectConsole(projectorPage, 'projector');
        await projectorPage.send('Page.navigate', { url: `http://localhost:${PORT}/index.html` });

        // Tab 2: Admin (admin.html)
        const adminRes = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' });
        const adminData = await adminRes.json();
        const adminPage = new PageCDP(adminData.webSocketDebuggerUrl);
        await adminPage.connect();
        await adminPage.send('Runtime.enable');
        await adminPage.send('Page.enable');
        const adminConsole = collectConsole(adminPage, 'admin');
        adminPage.on('Page.javascriptDialogOpening', async () => {
            await adminPage.send('Page.handleJavaScriptDialog', { accept: true });
        });
        await adminPage.send('Page.navigate', { url: `http://localhost:${PORT}/admin.html` });

        for (let i = 0; i < 40; i++) {
            const projReady = await projectorPage.evaluate('typeof isSceneInitialized !== "undefined" && isSceneInitialized').catch(() => false);
            const admReady = await adminPage.evaluate('typeof loadSessionData === "function" && !!document.getElementById("main-action-btn")').catch(() => false);
            if (projReady && admReady) break;
            await delay(250);
        }
        // Two tabs share one headless window: keep the projector "visible/focused" so its rAF loop (and the
        // weather blend, which advances in animate()) is not throttled like a background tab.
        await projectorPage.send('Emulation.setFocusEmulationEnabled', { enabled: true });
        await projectorPage.send('Page.bringToFront');
        console.log('Projector visibility:', await projectorPage.evaluate('document.visibilityState'));
        await delay(400);
        await adminPage.evaluate(`window.alert = () => {}; window.confirm = () => true;`);
        await projectorPage.evaluate(`window.alert = () => {}; window.confirm = () => true;`);

        console.log('Dual screen loaded. Checking projector readiness and admin connection...');
        const adminPill = await adminPage.evaluate(`
            document.getElementById('projector-status-text')?.textContent
        `);
        console.log('Admin projector status text:', adminPill);

        // Submit bets from admin
        console.log('Entering bets in admin and submitting...');
        const clickRes = await adminPage.evaluate(`
            (() => {
                const sInp = document.querySelector('.start-ticket-input[data-lane="0"]');
                const nInp = document.querySelector('.next-ticket-input[data-lane="0"]');
                sInp.value = "10";
                sInp.dispatchEvent(new Event('input', { bubbles: true }));
                nInp.value = "30";
                nInp.dispatchEvent(new Event('input', { bubbles: true }));

                const mainBtn = document.getElementById('main-action-btn');
                const beforeText = mainBtn.textContent.trim();
                mainBtn.click(); // SUBMIT BETS TO SCREEN
                const afterText = mainBtn.textContent.trim();
                const session = JSON.parse(localStorage.getItem('quackySession_v1'));
                return {
                    beforeText,
                    afterText,
                    betsSubmitted: session?.betsSubmitted,
                    toteState: session?.toteState,
                    bet0: session?.currentBets[0],
                    div0: session?.currentDividends[0]
                };
            })()
        `);
        console.log('Admin click result:', clickRes);

        await delay(1000);

        // Check if projector preview updated with dividend payout
        const projectorPreview = await projectorPage.evaluate(`
            (() => {
                const session = JSON.parse(localStorage.getItem('quackySession_v1'));
                const previewPayout = document.querySelector('.preview-payout');
                const previewBox = document.getElementById('racer-preview');
                return {
                    sessionBetsSubmitted: session?.betsSubmitted,
                    hasPayoutBadge: !!previewPayout,
                    payoutText: previewPayout ? previewPayout.textContent : '',
                    previewHtml: previewBox ? previewBox.innerHTML.substring(0, 300) : ''
                };
            })()
        `);
        console.log('Projector preview after bets submitted:', projectorPreview);

        if (!projectorPreview.hasPayoutBadge) {
            throw new Error('Projector did not update preview with dividend badge after submission');
        }

        // ---- Live weather sync: sunny / sunset / stormy / midnight over every admin->projector path ----
        const IDS = WEATHER_IDS;
        const projSnap = () => projectorPage.evaluate(WEATHER_SNAPSHOT_FN);
        const waitPreset = async (id, what) => {
            for (let i = 0; i < 40; i++) {
                if ((await projectorPage.evaluate('AtmosphereEngine.weatherState.presetId')) === id) return;
                await delay(100);
            }
            throw new Error(`Projector never reached "${id}" (${what})`);
        };
        const settleBlend = async () => { // real rAF loop; dt is clamped at low fps, so poll the engine rather than sleep
            for (let i = 0; i < 150; i++) {
                if (await projectorPage.evaluate('AtmosphereEngine.blend >= 1')) return;
                await delay(100);
            }
            throw new Error('Weather blend never completed');
        };
        const broadcast = (weather) => adminPage.evaluate(`
            (() => {
                const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
                ch.postMessage({ type: 'OTHER_SETTINGS_UPDATED', settings: Object.assign({}, loadPersistentOtherSettings(), { weather: ${JSON.stringify(weather)}, theme: 'village' }) });
                ch.close();
            })()
        `);
        const selectInAdmin = (weather) => adminPage.evaluate(`
            (() => {
                const w = document.getElementById('setting-weather');
                w.value = ${JSON.stringify(weather)};
                w.dispatchEvent(new Event('change', { bubbles: true }));
            })()
        `);

        // Warm every preset once so lazily uploaded rain/mote geometry exists, then take the footprint baseline
        for (const id of IDS) { await broadcast(id); await waitPreset(id, 'warm-up'); await settleBlend(); await delay(300); }
        await broadcast('sunny'); await waitPreset('sunny', 'warm-up'); await settleBlend();
        const baseSnap = await projSnap();
        console.log('Projector baseline:', baseSnap);

        const checkSnap = async (id, via) => {
            const sn = await projSnap();
            if (sn.presetId !== id) throw new Error(`${via}: presetId ${sn.presetId} != ${id}`);
            if (!sn.fogExp2) throw new Error(`${via}/${id}: fog is not FogExp2`);
            if (sn.point || sn.spot || sn.casters > 1) throw new Error(`${via}/${id}: lights point=${sn.point} spot=${sn.spot} casters=${sn.casters}`);
            if (sn.geometries !== baseSnap.geometries || sn.textures !== baseSnap.textures) {
                throw new Error(`${via}/${id}: GPU memory ${sn.geometries}/${sn.textures} != baseline ${baseSnap.geometries}/${baseSnap.textures}`);
            }
            // Shader programs are recompiled/released by three.js as light/fog state changes, so they must stay bounded, not exact
            if (sn.programs > baseSnap.programs + 4) throw new Error(`${via}/${id}: shader programs grew ${baseSnap.programs} -> ${sn.programs}`);
            return sn;
        };

        // 1. Raw BroadcastChannel message, each preset in turn (twice round, to catch leaks across cycles)
        const finals = {};
        for (let round = 0; round < 2; round++) {
            for (const id of IDS) {
                await broadcast(id); await waitPreset(id, 'OTHER_SETTINGS_UPDATED'); await settleBlend();
                finals[id] = await checkSnap(id, 'broadcast');
            }
        }
        if (!(finals.sunny.emissive < finals.sunset.emissive && finals.sunset.emissive < finals.midnight.emissive)) {
            throw new Error('Projector emissive multipliers did not follow sunny < sunset < midnight: ' + JSON.stringify(Object.fromEntries(IDS.map(i => [i, finals[i].emissive]))));
        }
        if (!(finals.stormy.rain > 0.9 && finals.sunny.rain === 0 && finals.midnight.rain === 0)) throw new Error('Rain amount wrong across presets');
        console.log('✓ OTHER_SETTINGS_UPDATED sync for', IDS.join(', '));

        // 2. Through the real admin control: select change -> localStorage -> broadcast -> projector
        for (const id of IDS) {
            await selectInAdmin(id); await waitPreset(id, 'admin select');
            const stored = await adminPage.evaluate(`JSON.parse(localStorage.getItem('quacky_other_settings') || '{}').weather`);
            if (stored !== id) throw new Error(`Admin select did not persist weather "${id}" (stored: ${stored})`);
            await settleBlend(); await checkSnap(id, 'admin select');
        }
        console.log('✓ Admin #setting-weather -> persisted -> projector for', IDS.join(', '));

        // 3. storage-event fallback: localStorage changed with NO broadcast (e.g. channel dropped)
        // Mirror saveOtherSettingsFromUI(): session.settings AND quacky_other_settings are both written, no broadcast
        await adminPage.evaluate(`(() => {
            const sess = JSON.parse(localStorage.getItem('quackySession_v1')); sess.settings.weather = 'sunset';
            const raw = JSON.parse(localStorage.getItem('quacky_other_settings') || '{}'); raw.weather = 'sunset';
            localStorage.setItem('quacky_other_settings', JSON.stringify(raw));
            localStorage.setItem('quackySession_v1', JSON.stringify(sess));
        })()`);
        await waitPreset('sunset', 'storage event fallback');
        console.log('✓ storage-event fallback applied weather');

        // 4. Rapid back-to-back switching must settle on the LAST request and not break anything
        for (const id of ['midnight', 'stormy', 'sunny', 'sunset', 'midnight', 'stormy']) { await broadcast(id); await delay(120); }
        await waitPreset('stormy', 'rapid switching'); await settleBlend();
        await checkSnap('stormy', 'rapid switching');

        // 5. Invalid ids are ignored: projector keeps its preset and does not throw
        await broadcast('tornado'); await delay(500);
        if ((await projSnap()).presetId !== 'stormy') throw new Error('Invalid weather id changed the projector preset');
        console.log('✓ rapid switching + invalid id handled');

        // 6. Weather applies live once the race has started (INTRO and later); the theme lock (isBusy) is on
        await broadcast('sunny'); await waitPreset('sunny', 'pre-race'); await settleBlend();
        await adminPage.evaluate(`document.getElementById('main-action-btn').click()`); // SUBMITTED -> START RACE
        let racing = false;
        for (let i = 0; i < 40 && !racing; i++) { racing = await projectorPage.evaluate(`raceState !== 'READY'`); if (!racing) await delay(100); }
        if (!racing) throw new Error('Projector never left READY after START_RACE');
        for (const id of ['stormy', 'midnight', 'sunset', 'sunny']) {
            await broadcast(id); await waitPreset(id, 'mid-race');
        }
        const midRace = await projectorPage.evaluate(`({ state: raceState, busy: ThemeManager.isBusy(), preset: AtmosphereEngine.weatherState.presetId, themeQueued: ThemeManager.hasPending() })`);
        if (midRace.state === 'READY' || !midRace.busy) throw new Error('Expected projector to be mid-race: ' + JSON.stringify(midRace));
        if (midRace.themeQueued) throw new Error('Weather change queued a theme swap mid-race');
        await broadcast('midnight'); await waitPreset('midnight', 'mid-race final');
        await settleBlend();
        const raceSnap = await projSnap();
        if (raceSnap.geometries > baseSnap.geometries + 40) throw new Error(`Geometry growth during race with weather changes: ${raceSnap.geometries} vs ${baseSnap.geometries}`);
        console.log('✓ weather applied live after START_RACE (non-READY, theme swaps locked):', midRace);

        // Restore sunny and make sure nothing logged errors/warnings on either page
        await broadcast('sunny'); await waitPreset('sunny', 'restore');
        await delay(500);
        const all = [...projectorConsole.errors, ...adminConsole.errors];
        if (all.length) throw new Error('Console errors/exceptions:\n' + all.join('\n'));
        const warns = [...projectorConsole.warnings, ...adminConsole.warnings];
        if (warns.length) throw new Error('Console warnings:\n' + warns.join('\n'));
        console.log('✓ zero console errors/warnings on projector and admin');

        console.log('\n===========================================');
        console.log('DUAL SCREEN PROJECTOR SYNC PASSED 100%!');
        console.log('===========================================\n');
    } finally {
        chrome.kill();
        server.close();
    }
}

runDualScreenTest().catch(err => {
    console.error('Dual screen test failed:', err);
    process.exit(1);
});
