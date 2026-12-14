/**
 * perf-stats.js — optional projector performance overlay. Enabled with `?perf=1` in the URL.
 *
 * Classic script. When the parameter is absent, window.PerfStats is a no-op object, so the
 * call in animate() costs a single property read + empty call.
 *
 * Reports (console every 2 s, on-screen overlay, and window.__perf for tests):
 *   fps (average), 1% low fps, ms/frame, draw calls, triangles, geometries, textures.
 * Draw calls / triangles come from renderer.info.render (reset each render() call, so the numbers
 * are for the last frame).
 */
(function (global) {
    'use strict';

    const enabled = /[?&]perf=1(&|$)/.test(global.location.search);
    if (!enabled) {
        global.PerfStats = { enabled: false, frame() {} };
        return;
    }

    const RING = 240;              // frames kept for the 1% low
    const REPORT_MS = 2000;
    const times = new Float32Array(RING);
    const sorted = new Float32Array(RING);
    let ringPos = 0, ringCount = 0;
    let last = 0, lastReport = 0;
    let overlay = null;

    function ensureOverlay() {
        if (overlay || !document.body) return;
        overlay = document.createElement('pre');
        overlay.id = 'perf-overlay';
        overlay.style.cssText = 'position:fixed;left:8px;bottom:8px;margin:0;padding:6px 9px;z-index:99999;' +
            'font:12px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#9dffb0;background:rgba(0,0,0,.62);' +
            'border-radius:4px;pointer-events:none;white-space:pre';
        document.body.appendChild(overlay);
    }

    function frame(renderer) {
        const now = performance.now();
        if (last > 0) {
            times[ringPos] = now - last;
            ringPos = (ringPos + 1) % RING;
            if (ringCount < RING) ringCount++;
        }
        last = now;
        if (now - lastReport < REPORT_MS || ringCount < 10) return;
        lastReport = now;

        let sum = 0;
        for (let i = 0; i < ringCount; i++) { sum += times[i]; sorted[i] = times[i]; }
        const view = sorted.subarray(0, ringCount);
        view.sort();
        const avgMs = sum / ringCount;
        const worstMs = view[Math.min(ringCount - 1, Math.floor(ringCount * 0.99))];
        const info = renderer.info;
        const stats = {
            fps: 1000 / avgMs,
            fps1Low: 1000 / worstMs,
            ms: avgMs,
            calls: info.render.calls,
            triangles: info.render.triangles,
            geometries: info.memory.geometries,
            textures: info.memory.textures,
            programs: info.programs ? info.programs.length : 0
        };
        global.__perf = stats;

        const line = `${stats.fps.toFixed(1)} fps (1% low ${stats.fps1Low.toFixed(1)}) | ${stats.ms.toFixed(2)} ms | ` +
            `${stats.calls} calls | ${(stats.triangles / 1000).toFixed(0)}k tris | ` +
            `${stats.geometries} geo | ${stats.textures} tex | ${stats.programs} prog`;
        console.log('[perf] ' + line);
        ensureOverlay();
        if (overlay) {
            overlay.textContent = `FPS      ${stats.fps.toFixed(1)}  (1% low ${stats.fps1Low.toFixed(1)})\n` +
                `Frame    ${stats.ms.toFixed(2)} ms\n` +
                `Calls    ${stats.calls}\n` +
                `Tris     ${stats.triangles.toLocaleString('en-GB')}\n` +
                `Geo/Tex  ${stats.geometries} / ${stats.textures}\n` +
                `Programs ${stats.programs}`;
        }
    }

    global.PerfStats = { enabled: true, frame };
})(window);
