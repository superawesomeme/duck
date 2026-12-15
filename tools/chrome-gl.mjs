// Chrome WebGL flags for the headless test browsers (the projector cannot start without a WebGL context).
//
// SwiftShader (CPU) renders the projector at well under 1 fps, which is too slow for any test that waits on
// the real render loop (weather blends, race frames). So use the machine's GPU through ANGLE/Vulkan when a
// Vulkan driver and a DRM render node exist, and fall back to SwiftShader otherwise. Chrome does NOT fall back
// by itself: if Vulkan is requested and unavailable, WebGL simply fails.
//
// Override with QUACKY_TEST_GL=vulkan | gl | swiftshader.
import fs from 'fs';

function hasVulkanGpu() {
    const icdDirs = ['/usr/share/vulkan/icd.d', '/etc/vulkan/icd.d'];
    const hasIcd = icdDirs.some(d => { try { return fs.readdirSync(d).some(f => f.endsWith('.json')); } catch { return false; } });
    let hasRenderNode = false;
    try { hasRenderNode = fs.readdirSync('/dev/dri').some(f => f.startsWith('renderD')); } catch { /* no DRM */ }
    return hasIcd && hasRenderNode;
}

const MODES = {
    vulkan: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist'],
    gl: ['--use-angle=gl', '--ignore-gpu-blocklist'],
    swiftshader: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
};

export const CHROME_GL_MODE = MODES[process.env.QUACKY_TEST_GL] ? process.env.QUACKY_TEST_GL : (hasVulkanGpu() ? 'vulkan' : 'swiftshader');
export const CHROME_GL_FLAGS = MODES[CHROME_GL_MODE];
console.log(`[chrome-gl] WebGL backend: ${CHROME_GL_MODE}` + (CHROME_GL_MODE === 'swiftshader' ? ' (CPU; render-loop tests may be slow)' : ''));
