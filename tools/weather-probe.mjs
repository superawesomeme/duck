// Shared helpers for the browser-driven tools/ tests.
//
//  - installCdnShim(page): OPT-IN. When THREE_LOCAL_DIR points at an unpacked `three@0.180.0` npm package
//    (`npm pack three@0.180.0 && tar xzf three-0.180.0.tgz` -> <dir>/package), requests to
//    https://cdn.jsdelivr.net/npm/three@0.180.0/* are fulfilled from disk via CDP Fetch interception. This
//    lets the projector run in sandboxes that cannot reach the CDN. No-op without the variable, and the
//    app's importmap is never modified.
//  - WEATHER_IDS / in-page probe snippets used to verify live weather switching on the projector.
//
// Page objects must expose `send(method, params)` and `on(method, fn)` (the PageCDP classes in each test).

import fs from 'fs';
import path from 'path';

export const WEATHER_IDS = ['sunny', 'sunset', 'stormy', 'midnight'];

const CDN_PREFIX = 'https://cdn.jsdelivr.net/npm/three@0.180.0/';
const CDN_TYPES = {
    '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
    '.wasm': 'application/wasm', '.map': 'application/json'
};

export async function installCdnShim(page) {
    const dir = process.env.THREE_LOCAL_DIR;
    if (!dir) return false;
    const root = path.join(dir, 'package');
    if (!fs.existsSync(path.join(root, 'build', 'three.module.min.js'))) {
        throw new Error('THREE_LOCAL_DIR does not contain package/build/three.module.min.js: ' + dir);
    }
    page.on('Fetch.requestPaused', async (p) => {
        try {
            const rel = decodeURIComponent(p.request.url.slice(CDN_PREFIX.length).split('?')[0]);
            const file = path.normalize(path.join(root, rel));
            if (!file.startsWith(root) || !fs.existsSync(file)) {
                await page.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 404, body: Buffer.from('Not found').toString('base64') });
                return;
            }
            await page.send('Fetch.fulfillRequest', {
                requestId: p.requestId,
                responseCode: 200,
                responseHeaders: [
                    { name: 'Content-Type', value: CDN_TYPES[path.extname(file)] || 'application/octet-stream' },
                    { name: 'Access-Control-Allow-Origin', value: '*' }
                ],
                body: fs.readFileSync(file).toString('base64')
            });
        } catch (e) {
            await page.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'Failed' }).catch(() => {});
        }
    });
    await page.send('Fetch.enable', { patterns: [{ urlPattern: CDN_PREFIX + '*' }] });
    return true;
}

/**
 * Collects console errors/warnings and uncaught exceptions for a page. Warnings from three.js
 * (shader/GL problems) matter for weather switches, so they are recorded separately.
 * Known environmental noise can be filtered through `ignore` (array of RegExp).
 */
export function collectConsole(page, label, ignore = []) {
    const bag = { errors: [], warnings: [] };
    const text = (args) => args.map(a => a.value ?? a.description ?? '').join(' ');
    const skip = (t) => ignore.some(re => re.test(t));
    page.on('Runtime.consoleAPICalled', (p) => {
        const t = text(p.args);
        if (skip(t)) return;
        if (p.type === 'error') bag.errors.push(`[${label}] ${t}`);
        else if (p.type === 'warning') bag.warnings.push(`[${label}] ${t}`);
    });
    page.on('Runtime.exceptionThrown', (p) => {
        const t = p.exceptionDetails.exception?.description || p.exceptionDetails.text;
        if (!skip(t)) bag.errors.push(`[${label}] uncaught: ${t}`);
    });
    return bag;
}

/** In-page snapshot of everything a weather switch must keep stable or change predictably. */
export const WEATHER_SNAPSHOT_FN = `(() => {
    const mem = renderer.info.memory;
    let point = 0, spot = 0, casters = 0;
    scene.traverse(o => {
        if (o.isPointLight) point++;
        if (o.isSpotLight) spot++;
        if (o.isLight && o.castShadow) casters++;
    });
    const w = AtmosphereEngine.weatherState;
    return {
        presetId: w.presetId, emissive: w.emissiveMultiplier, rain: w.rainAmount, wind: w.wind,
        fogDensity: scene.fog && scene.fog.density, fogExp2: !!(scene.fog && scene.fog.isFogExp2),
        geometries: mem.geometries, textures: mem.textures,
        programs: renderer.info.programs ? renderer.info.programs.length : -1,
        point, spot, casters
    };
})()`;
