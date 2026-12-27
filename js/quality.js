// Picks how much graphics work this device gets. `high` is the full look; `light` is for phones, tablets and weak graphics chips.
// Force one with ?gfx=high or ?gfx=light in the address.
const HIGH = { tier: 'high', core: 6, taps: 12, shadow: { tall: 1536, wide: 2048 }, aniso: 8, sceneEnv: true, coat: true, wire: { tall: [52, 9], wide: [72, 12] }, page: { tall: 1100, wide: 1400 }, sharp: 2, moving: 2, least: 1.25 };
// Light: 5 shadow samples a pixel in place of 18, no studio reflections on matte paper (the wire keeps its own), and a softer picture only while something moves.
const LIGHT = { tier: 'light', core: 0, taps: 5, shadow: { tall: 1024, wide: 1280 }, aniso: 2, sceneEnv: false, coat: false, wire: { tall: [36, 7], wide: [44, 8] }, page: { tall: 900, wide: 1200 }, sharp: 2, moving: 1.35, least: .9 };

function pick() {
  const forced = new URLSearchParams(location.search).get('gfx'); if (forced === 'high' || forced === 'light') return forced;
  try { if (sessionStorage.getItem('gfx') === 'light') return 'light'; } catch {}
  const phone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) || matchMedia('(hover: none) and (pointer: coarse)').matches;
  if (phone || (navigator.hardwareConcurrency || 8) < 4) return 'light';
  try { // browsers that hide the chip's name just say "Apple GPU" or similar, which counts as fine
    const gl = document.createElement('canvas').getContext('webgl2'), x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/SwiftShader|llvmpipe|Basic Render|Intel.*(HD|UHD) Graphics/i.test(n)) return 'light';
  } catch {}
  return 'high';
}
export const GFX = pick() === 'light' ? LIGHT : HIGH;
