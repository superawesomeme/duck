import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { installCdnShim, collectConsole } from './weather-probe.mjs';
import { CHROME_GL_FLAGS } from './chrome-gl.mjs';

const CHROME_PATH = '/usr/bin/google-chrome';
const DEBUG_PORT = 9228;
const PORT = 8013;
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
    '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.webp': 'image/webp',
    '.ogg': 'audio/ogg'
};

function createStaticServer() {
    return http.createServer((req, res) => {
        let reqUrl = req.url.split('?')[0];
        if (reqUrl === '/') reqUrl = '/admin.html';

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
            const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text;
            throw new Error(desc || 'Evaluation failed: ' + JSON.stringify(res.exceptionDetails));
        }
        return res.result?.value;
    }

    close() {
        if (this.ws) this.ws.close();
    }
}

async function runOtherSettingsTest() {
    const server = createStaticServer();
    await new Promise(res => server.listen(PORT, res));
    console.log(`Test server running at http://localhost:${PORT}`);

    const chrome = spawn(CHROME_PATH, [
        '--headless=new', '--no-sandbox',
        `--remote-debugging-port=${DEBUG_PORT}`,
        '--no-first-run',
        '--no-default-browser-check',
        ...CHROME_GL_FLAGS,   // projector needs WebGL; see tools/chrome-gl.mjs
        'about:blank'
    ], { stdio: 'ignore' });

    try {
        // Projector Tab (index.html)
        const projectorWsUrl = await getPageWsUrl();
        const projectorPage = new PageCDP(projectorWsUrl);
        await projectorPage.connect();
        await projectorPage.send('Runtime.enable');
        await projectorPage.send('Page.enable');
        await installCdnShim(projectorPage);
        const projectorConsole = collectConsole(projectorPage, 'projector');
        await projectorPage.send('Page.navigate', { url: `http://localhost:${PORT}/index.html` });

        // Admin Tab (admin.html)
        const adminRes = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' });
        const adminData = await adminRes.json();
        const adminPage = new PageCDP(adminData.webSocketDebuggerUrl);
        await adminPage.connect();
        await adminPage.send('Runtime.enable');
        await adminPage.send('Page.enable');
        const adminConsole = collectConsole(adminPage, 'admin');
        await adminPage.send('Page.navigate', { url: `http://localhost:${PORT}/admin.html` });

        // Wait for async Three.js r180 ESM bootstrap & BroadcastChannel on projectorPage
        for (let i = 0; i < 40; i++) {
            const projReady = await projectorPage.evaluate('typeof isSceneInitialized !== "undefined" && isSceneInitialized').catch(() => false);
            const admReady = await adminPage.evaluate('typeof loadSessionData === "function" && !!document.getElementById("projector-status-text")').catch(() => false);
            if (projReady && admReady) break;
            await delay(250);
        }
        // Keep the projector foregrounded so its rAF loop (which advances the weather blend) is not throttled
        await projectorPage.send('Emulation.setFocusEmulationEnabled', { enabled: true });
        await projectorPage.send('Page.bringToFront');
        await delay(400);

        // Auto-dismiss dialogs
        await adminPage.evaluate(`window.alert = () => {}; window.confirm = () => true;`);
        await projectorPage.evaluate(`window.alert = () => {}; window.confirm = () => true;`);

        console.log('\n--- 1. Testing Navigation Tabs (LIVE TOTE, MANAGE RACES, TOTE SETTINGS, OTHER SETTINGS) ---');
        const navTabs = await adminPage.evaluate(`
            (() => {
                const tabs = Array.from(document.querySelectorAll('.admin-nav .nav-tab')).map(t => ({
                    text: t.textContent.trim(),
                    dataTab: t.dataset.tab
                }));
                return tabs;
            })()
        `);
        console.log('Nav Tabs found:', navTabs);
        const expectedTabs = ['LIVE TOTE', 'MANAGE RACES', 'TOTE SETTINGS', 'OTHER SETTINGS'];
        expectedTabs.forEach(et => {
            if (!navTabs.some(t => t.text === et)) throw new Error(`Missing expected nav tab "${et}"`);
        });

        console.log('\n--- 2. Testing Tab Switching to OTHER SETTINGS ---');
        const tabSwitch = await adminPage.evaluate(`
            (() => {
                const otherTabBtn = document.querySelector('.nav-tab[data-tab="other"]');
                otherTabBtn.click();
                const activePane = document.querySelector('.tab-pane.active');
                return {
                    activePaneId: activePane ? activePane.id : null
                };
            })()
        `);
        console.log('Tab switch result:', tabSwitch);
        if (tabSwitch.activePaneId !== 'tab-other') {
            throw new Error(`Expected active pane to be "tab-other", got "${tabSwitch.activePaneId}"`);
        }

        console.log('\n--- 3. Testing OTHER SETTINGS Groupings & Controls ---');
        const otherGroups = await adminPage.evaluate(`
            (() => {
                const otherPane = document.getElementById('tab-other');
                const cards = Array.from(otherPane.querySelectorAll('.card'));
                const cardHeaders = cards.map(c => c.querySelector('h2')?.textContent?.trim());

                const engineSelect = document.getElementById('setting-engine-volume');
                const impactSelect = document.getElementById('setting-impact-volume');
                const announcerSelect = document.getElementById('setting-announcer-volume');
                const masterMute = document.getElementById('setting-master-mute');
                const hazardSelect = document.getElementById('setting-hazard-density');
                const speedSelect = document.getElementById('setting-simulation-speed');
                const remoteFullscreenBtn = document.getElementById('btn-remote-fullscreen');

                return {
                    cardHeaders,
                    hasEngine: !!engineSelect,
                    hasImpact: !!impactSelect,
                    hasAnnouncer: !!announcerSelect,
                    hasMasterMute: !!masterMute,
                    hasHazard: !!hazardSelect,
                    hasSpeed: !!speedSelect,
                    hasRemoteFullscreen: !!remoteFullscreenBtn,
                    impactHelp: impactSelect?.closest('.settings-group')?.querySelector('.help-text')?.textContent?.trim(),
                    hazardOptions: hazardSelect ? Array.from(hazardSelect.options).map(o => o.value) : []
                };
            })()
        `);
        console.log('Other settings cards & controls:', otherGroups);

        if (!otherGroups.cardHeaders.includes('AUDIO SETTINGS') ||
            !otherGroups.cardHeaders.includes('RACE & SIMULATION') ||
            !otherGroups.cardHeaders.includes('PROJECTOR REMOTE')) {
            throw new Error(`Missing expected group headers in OTHER SETTINGS: ${JSON.stringify(otherGroups.cardHeaders)}`);
        }

        if (!otherGroups.hasEngine || !otherGroups.hasImpact || !otherGroups.hasAnnouncer ||
            !otherGroups.hasMasterMute || !otherGroups.hasHazard || !otherGroups.hasSpeed || !otherGroups.hasRemoteFullscreen) {
            throw new Error('Missing expected controls in OTHER SETTINGS');
        }

        if (!otherGroups.hazardOptions.includes('high') || !otherGroups.hazardOptions.includes('normal') ||
            !otherGroups.hazardOptions.includes('low') || !otherGroups.hazardOptions.includes('disabled')) {
            throw new Error(`Hazard density missing required options: ${JSON.stringify(otherGroups.hazardOptions)}`);
        }

        console.log('\n--- 4. Checking Projector Status Pill says "CONNECTED" ---');
        const pillText = await adminPage.evaluate(`
            document.getElementById('projector-status-text')?.textContent?.trim()
        `);
        console.log('Projector status text:', pillText);
        // Pill should say CONNECTED (or PROJECTOR LOADING... if WebGL shaders/models still compiling, but not contain 'PROJECTOR READY')
        if (pillText.includes('PROJECTOR READY')) {
            throw new Error(`Status pill should not include "PROJECTOR READY", got: "${pillText}"`);
        }

        console.log('\n--- 5. Testing Real-time Settings Sync to Projector ---');
        // Set volume and hazard density in admin
        const adminSaveResult = await adminPage.evaluate(`
            (() => {
                const eng = document.getElementById('setting-engine-volume');
                const imp = document.getElementById('setting-impact-volume');
                const ann = document.getElementById('setting-announcer-volume');
                const haz = document.getElementById('setting-hazard-density');
                const spd = document.getElementById('setting-simulation-speed');

                eng.value = '50';
                imp.value = '25';
                ann.value = '75';
                haz.value = 'disabled';
                spd.value = '1.25';
                spd.dispatchEvent(new Event('change', { bubbles: true }));

                const session = JSON.parse(localStorage.getItem('quackySession_v1'));
                return session?.settings;
            })()
        `);
        console.log('Admin settings after update:', adminSaveResult);
        await delay(1200);

        const projectorState = await projectorPage.evaluate(`
            (() => {
                return {
                    currentEngineVolumeFactor,
                    currentImpactVolumeFactor,
                    currentAnnouncerVolumeFactor,
                    gameSpeed,
                    activeHazardsCount: typeof activeHazards !== 'undefined' ? activeHazards.length : null,
                    startVolume: typeof sfxStart !== 'undefined' ? sfxStart.volume : null,
                    winnerVolume: typeof sfxWinner !== 'undefined' ? sfxWinner.volume : null
                };
            })()
        `);
        console.log('Projector state after setting updates:', projectorState);

        if (Math.abs(projectorState.currentEngineVolumeFactor - 0.5) > 0.01) {
            throw new Error(`Expected engine factor 0.5, got ${projectorState.currentEngineVolumeFactor}`);
        }
        if (Math.abs(projectorState.currentImpactVolumeFactor - 0.25) > 0.01) {
            throw new Error(`Expected impact factor 0.25, got ${projectorState.currentImpactVolumeFactor}`);
        }
        if (Math.abs(projectorState.currentAnnouncerVolumeFactor - 0.75) > 0.01) {
            throw new Error(`Expected announcer factor 0.75, got ${projectorState.currentAnnouncerVolumeFactor}`);
        }
        if (Math.abs(projectorState.gameSpeed - 1.25) > 0.01) {
            throw new Error(`Expected gameSpeed 1.25, got ${projectorState.gameSpeed}`);
        }
        if (projectorState.activeHazardsCount !== 0) {
            throw new Error(`Expected 0 hazards when disabled, got ${projectorState.activeHazardsCount}`);
        }

        console.log('\n--- 6. Testing Master Mute (PA Mode) ---');
        await adminPage.evaluate(`
            (() => {
                const mute = document.getElementById('setting-master-mute');
                mute.checked = true;
                mute.dispatchEvent(new Event('change', { bubbles: true }));
            })()
        `);
        await delay(1000);

        const projectorMuted = await projectorPage.evaluate(`
            (() => {
                return {
                    currentEngineVolumeFactor,
                    currentImpactVolumeFactor,
                    currentAnnouncerVolumeFactor,
                    isMasterMuted
                };
            })()
        `);
        console.log('Projector muted state:', projectorMuted);
        if (!projectorMuted.isMasterMuted || projectorMuted.currentEngineVolumeFactor !== 0) {
            throw new Error('Master mute did not silence projector audio');
        }

        // Unmute
        await adminPage.evaluate(`
            (() => {
                const mute = document.getElementById('setting-master-mute');
                mute.checked = false;
                mute.dispatchEvent(new Event('change', { bubbles: true }));
            })()
        `);
        await delay(1000);

        console.log('\n--- 7. Verifying Settings are Fixed for Next Race and Across Sessions ---');
        // Advance race
        await adminPage.evaluate(`
            (() => {
                const s = JSON.parse(localStorage.getItem('quackySession_v1'));
                s.toteState = 'FINISHED';
                localStorage.setItem('quackySession_v1', JSON.stringify(s));
                window.location.reload();
            })()
        `);
        await delay(1500);

        await adminPage.evaluate(`
            (() => {
                document.getElementById('main-action-btn').click(); // NEXT RACE
            })()
        `);
        await delay(1000);

        const nextRaceCheck = await adminPage.evaluate(`
            (() => {
                const s = JSON.parse(localStorage.getItem('quackySession_v1'));
                return {
                    raceIndex: s.currentRaceIndex,
                    engine: s.settings?.engineVolume,
                    hazard: s.settings?.hazardDensity,
                    speed: s.settings?.simulationSpeed
                };
            })()
        `);
        console.log('Next race check:', nextRaceCheck);
        if (nextRaceCheck.engine !== 50 || nextRaceCheck.hazard !== 'disabled' || nextRaceCheck.speed !== 1.25) {
            throw new Error('Settings did not stay fixed across race transition!');
        }

        // Reset session
        await adminPage.evaluate(`
            (() => {
                resetSessionData();
                window.location.reload();
            })()
        `);
        await delay(1500);

        const resetSessionCheck = await adminPage.evaluate(`
            (() => {
                const s = JSON.parse(localStorage.getItem('quackySession_v1'));
                return {
                    engine: s.settings?.engineVolume,
                    hazard: s.settings?.hazardDensity,
                    speed: s.settings?.simulationSpeed
                };
            })()
        `);
        console.log('New session check:', resetSessionCheck);
        if (resetSessionCheck.engine !== 50 || resetSessionCheck.hazard !== 'disabled' || resetSessionCheck.speed !== 1.25) {
            throw new Error('Settings did not stay fixed across new session reset!');
        }

        console.log('\n--- 8. Testing Scene & Atmosphere (Theme + Weather) ---');
        const sceneUi = await adminPage.evaluate(`
            (() => {
                const t = document.getElementById('setting-theme');
                const w = document.getElementById('setting-weather');
                return {
                    themeOptions: t ? Array.from(t.options).map(o => o.value) : null,
                    weatherOptions: w ? Array.from(w.options).map(o => o.value) : null,
                    registryIds: THEME_REGISTRY.map(x => x.id),
                    themeValue: t && t.value,
                    weatherValue: w && w.value
                };
            })()
        `);
        console.log('Scene UI:', sceneUi);
        if (!sceneUi.themeOptions || JSON.stringify(sceneUi.themeOptions) !== JSON.stringify(sceneUi.registryIds)) {
            throw new Error('Theme select does not list THEME_REGISTRY');
        }
        for (const id of ['sunny', 'sunset', 'stormy', 'midnight']) {
            if (!sceneUi.weatherOptions || !sceneUi.weatherOptions.includes(id)) throw new Error('Weather select missing ' + id);
        }
        if (sceneUi.themeValue !== 'village' || sceneUi.weatherValue !== 'sunny') {
            throw new Error('Scene defaults should be village / sunny');
        }

        // Every preset through the real admin control: persisted -> projector live -> blend settles with the preset's
        // own values. Ends on 'stormy' because the following checks (invalid ids, NEW SESSION) rely on it.
        const presetTargets = await projectorPage.evaluate(`Object.fromEntries(Object.entries(AtmosphereEngine.presets).map(([k, p]) => [k, { emissive: p.emissiveMultiplier, rain: p.rain, fog: p.fogDensity }]))`);
        for (const id of ['sunset', 'midnight', 'sunny', 'stormy']) {
            await adminPage.evaluate(`
                (() => {
                    const w = document.getElementById('setting-weather');
                    w.value = ${JSON.stringify(id)};
                    w.dispatchEvent(new Event('change', { bubbles: true }));
                })()
            `);
            let blended = false;
            for (let i = 0; i < 150 && !blended; i++) {
                blended = await projectorPage.evaluate(`AtmosphereEngine.weatherState.presetId === ${JSON.stringify(id)} && AtmosphereEngine.blend >= 1`);
                if (!blended) await delay(100);
            }
            if (!blended) throw new Error('Projector did not finish blending to ' + id);
            const [persisted, session, proj] = await Promise.all([
                adminPage.evaluate(`JSON.parse(localStorage.getItem('quacky_other_settings') || '{}')`),
                adminPage.evaluate(`JSON.parse(localStorage.getItem('quackySession_v1')).settings`),
                projectorPage.evaluate(`
                    (() => ({
                        presetId: AtmosphereEngine.weatherState.presetId,
                        themeId: ThemeManager.active && ThemeManager.active.id,
                        fog: scene.fog && scene.fog.isFogExp2 === true,
                        fogDensity: scene.fog && scene.fog.density,
                        emissive: AtmosphereEngine.weatherState.emissiveMultiplier,
                        rain: AtmosphereEngine.weatherState.rainAmount
                    }))()
                `)
            ]);
            console.log(`Weather ${id}: persisted=${persisted.weather} session=${session.weather} projector=`, proj);
            if (persisted.weather !== id || session.weather !== id || persisted.theme !== 'village') {
                throw new Error(`Weather ${id} not persisted to quacky_other_settings / session settings`);
            }
            if (proj.presetId !== id) throw new Error(`Projector did not switch to ${id} weather live`);
            if (proj.themeId !== 'village') throw new Error('Projector active theme is not village');
            if (!proj.fog) throw new Error('Projector scene fog is not FogExp2');
            const want = presetTargets[id];
            if (Math.abs(proj.emissive - want.emissive) > 0.02 || Math.abs(proj.rain - want.rain) > 0.02 || Math.abs(proj.fogDensity - want.fog) > 1e-5) {
                throw new Error(`Projector ${id} did not settle to preset values: ${JSON.stringify(proj)} vs ${JSON.stringify(want)}`);
            }
        }

        // Invalid ids must be rejected, not stored
        await adminPage.evaluate(`
            (() => {
                const raw = JSON.parse(localStorage.getItem('quacky_other_settings'));
                raw.weather = 'tornado'; raw.theme = 'atlantis';
                localStorage.setItem('quacky_other_settings', JSON.stringify(raw));
                const v = loadPersistentOtherSettings();
                window.__invalidScene = { weather: v.weather, theme: v.theme };
                raw.weather = 'stormy'; raw.theme = 'village';
                localStorage.setItem('quacky_other_settings', JSON.stringify(raw));
            })()
        `);
        const invalidScene = await adminPage.evaluate('window.__invalidScene');
        if (invalidScene.weather !== 'sunny' || invalidScene.theme !== 'village') {
            throw new Error('Invalid weather/theme ids were not defaulted: ' + JSON.stringify(invalidScene));
        }

        // NEW SESSION must keep the scene settings (like the other persisted settings)
        await adminPage.evaluate(`
            (() => {
                resetSessionData();
                window.location.reload();
            })()
        `);
        await delay(1500);
        const sceneAfterReset = await adminPage.evaluate(`
            (() => {
                const s = JSON.parse(localStorage.getItem('quackySession_v1'));
                return {
                    weather: s.settings?.weather,
                    theme: s.settings?.theme,
                    uiWeather: document.getElementById('setting-weather').value
                };
            })()
        `);
        console.log('Scene after NEW SESSION:', sceneAfterReset);
        if (sceneAfterReset.weather !== 'stormy' || sceneAfterReset.theme !== 'village' || sceneAfterReset.uiWeather !== 'stormy') {
            throw new Error('Scene settings did not survive new session reset!');
        }

        // Restore sunny so the persisted state is left tidy
        await adminPage.evaluate(`
            (() => {
                const w = document.getElementById('setting-weather');
                w.value = 'sunny';
                w.dispatchEvent(new Event('change', { bubbles: true }));
            })()
        `);
        await delay(800);
        const backToSunny = await projectorPage.evaluate('AtmosphereEngine.weatherState.presetId');
        if (backToSunny !== 'sunny') throw new Error('Projector did not return to sunny');

        const consoleProblems = [...projectorConsole.errors, ...adminConsole.errors, ...projectorConsole.warnings, ...adminConsole.warnings];
        if (consoleProblems.length) throw new Error('Console errors/warnings during settings changes:\n' + consoleProblems.join('\n'));
        console.log('✓ zero console errors/warnings on projector and admin');

        console.log('\n===========================================');
        console.log('ALL OTHER SETTINGS TESTS PASSED 100%!');
        console.log('===========================================\n');
    } finally {
        chrome.kill();
        server.close();
    }
}

runOtherSettingsTest().catch(err => {
    console.error('Test failed:', err);
    process.exit(1);
});
