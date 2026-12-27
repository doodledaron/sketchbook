// Materials, studio light environment and texture loading for the book.
import * as THREE from 'three';
import { getImage } from './load.js';
import { GFX } from './quality.js';
import { S_HOLE, PITCH, HOLE, WIRE } from './book-curve.js';

// ---------- textures ----------
function solid(hex, srgb) {
  const c = document.createElement('canvas'); c.width = c.height = 4;
  const g = c.getContext('2d'); g.fillStyle = hex; g.fillRect(0, 0, 4, 4);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
const FALLBACK = { 'paper-albedo': '#F7EFDF', 'kraft-albedo': '#B58A5C', 'desk-albedo': '#1D34D8', 'metal-rough': '#808080', 'paper-rough': '#ffffff' };
const MAPS = ['paper-albedo', 'paper-normal', 'page-normal', 'kraft-albedo', 'kraft-normal', 'desk-albedo', 'desk-normal', 'metal-rough'], early = {};
/** Starts the downloads before the book is ready to use them. */
export const fetchMaps = base => { for (const n of MAPS) (early[base + n] ||= getImage(`${base}maps/${n}.webp`).then(im => im || Promise.reject(new Error('missing ' + n)))).catch(() => {}); };
export async function loadMaps(base, aniso) {
  const out = {}; fetchMaps(base);
  await Promise.all(MAPS.map(async n => {
    const srgb = n.endsWith('albedo');
    try {
      const t = new THREE.Texture(await early[base + n]); t.needsUpdate = true;
      t.wrapS = t.wrapT = n === 'page-normal' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; out[n] = t;
    } catch { out[n] = solid(FALLBACK[n] || '#8080ff', srgb); }
  }));
  return out;
}

// ---------- studio, for the metal ----------
export function makeStudio(renderer) {
  const s = new THREE.Scene(), junk = [];
  const card = (w, h, pos, col, k) => {
    const g = new THREE.PlaneGeometry(w, h), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide });
    const p = new THREE.Mesh(g, m); p.position.set(...pos); p.lookAt(0, 0, 0); s.add(p); junk.push(g, m); return p;
  };
  s.background = new THREE.Color('#6f6f73').multiplyScalar(0.9);
  // window with four panes, upper left and high (z is up)
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const p = card(2.3, 2.3, [-4.6, 4.2, 6.2], '#fffaf2', 22); p.translateX(a * 1.28); p.translateY(b * 1.28);
  }
  card(5, 1.5, [6.5, -1.5, 5.2], '#ffeedd', 2.6);        // fill card on the right
  card(1.0, 7, [1.6, -7.5, 3.4], '#f4ecdf', 1.7);        // narrow strip near the viewer
  card(9, 9, [-5.2, 0, -3.6], '#F7EFDF', 0.62);          // the pages themselves, seen from below the loops
  card(9, 9, [5.2, 0, -3.6], '#F3E6CF', 0.46);
  card(1.8, 14, [0, 0, -6], '#1D34D8', 0.3);             // a sliver of blue desk in the gutter
  card(9, 1.6, [0, -7, 5.4], '#101116', 0.4);            // the dark shape of whoever is looking
  card(12, 3, [0, 9, 1.2], '#15161c', 0.25);             // a dark band, for contrast
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.012, 0.1, 60);
  pm.dispose(); junk.forEach(j => j.dispose());
  return rt;
}

// ---------- shared shader pieces ----------
// Softer shadow: a tight core plus a wide halo, so contacts stay crisp and far shadows melt.
const MATTE = 'material.specularColor = vec3(.007); material.specularColorBlended = vec3(.007); material.specularF90 = .12;';
function softShadow(sh) {
  sh.uniforms.uRad = sh.uniforms.uRad || { value: 1 };
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/shadow = \(\s*texture\( shadowMap[\s\S]*?\) \* 0\.2;/, `
    float a = 0.0, b = 0.0;
    ${GFX.core ? `for (int i = 0; i < ${GFX.core}; i++) { vec2 o = vogelDiskSample(i, ${GFX.core}, phi) * radius * .32; a += texture(shadowMap, vec3(shadowCoord.xy + o, shadowCoord.z + dot(o, rpdb))); }` : ''}
    for (int i = 0; i < ${GFX.taps}; i++) { vec2 o = vogelDiskSample(i, ${GFX.taps}, phi) * radius * uRad; b += texture(shadowMap, vec3(shadowCoord.xy + o, shadowCoord.z + dot(o, rpdb))); }
    shadow = ${GFX.core ? `a / ${GFX.core}. * .3 + b / ${GFX.taps}. * .7` : `b / ${GFX.taps}.`};`)
    // follow the slope of the receiving surface, so a wide blur never shadows itself
    .replace(/(defined\( SHADOWMAP_TYPE_PCF \)\s*float getShadow[\s\S]*?shadowCoord\.xyz \/= shadowCoord\.w;)/, `$1
      vec3 sdx = dFdx(shadowCoord.xyz), sdy = dFdy(shadowCoord.xyz); float sdet = sdx.x * sdy.y - sdx.y * sdy.x;
      vec2 rpdb = abs(sdet) < 1e-14 ? vec2(0.) : clamp(vec2(sdy.y * sdx.z - sdx.y * sdy.z, sdx.x * sdy.z - sdy.x * sdx.z) / sdet, vec2(-1.), vec2(1.));`);
  sh.fragmentShader = 'uniform float uRad;\n' + sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + MATTE).replace('#include <shadowmap_pars_fragment>', chunk);
}
const f = x => x.toFixed(5);
const HOLES = `
  float holeSd(vec2 sy, float nh){
    float i = clamp(floor(sy.y / ${f(PITCH)} + .5), -nh, nh);
    vec2 p = abs(vec2(sy.x - ${f(S_HOLE)}, sy.y - i * ${f(PITCH)})) - vec2(${f(HOLE.hs - HOLE.r)}, ${f(HOLE.hy - HOLE.r)});
    return length(max(p, 0.)) + min(max(p.x, p.y), 0.) - ${f(HOLE.r)};
  }
  // soft occlusion where the pair of wires dips into the paper
  float wireAo(vec2 sy, float nh){
    float i = clamp(floor(sy.y / ${f(PITCH)} + .5), -nh, nh);
    float dy = max(0., abs(sy.y - i * ${f(PITCH)}) - ${f(WIRE.pair)});
    float dx = max(0., sy.x - ${f(S_HOLE)});
    return exp(-dy * dy / .00012) * exp(-dx / .012);
  }`;
// coverage alpha without punching holes in the canvas' own alpha
export function coverage(m) {
  m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor;
  m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return m;
}

// ---------- paper with ink ----------
export function pageMaterial(maps, { H, nh, face, white, index }) {
  const m = coverage(new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0 }));
  const u = m.userData.u = {
    tPaper: { value: maps['paper-albedo'] }, tTooth: { value: maps['paper-normal'] }, tPage: { value: maps['page-normal'] },
    tInk: { value: white }, tBack: { value: white }, uInk: { value: 0 }, uBackInk: { value: 0 }, uFace: { value: face }, uH: { value: H }, uNh: { value: nh },
    uLift: { value: 0 }, uAir: { value: 0 }, uRad: { value: 1 }, uOff: { value: new THREE.Vector2(index * 0.37 % 1, index * 0.61 % 1) },
  };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSY; varying vec2 vSY, vWp; varying vec3 vYv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSY = aSY; vYv = normalMatrix * vec3(0.,1.,0.); vWp = transformed.xy;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vSY, vWp; varying vec3 vYv;
        uniform sampler2D tPaper, tTooth, tPage, tInk, tBack;
        uniform float uInk, uBackInk, uFace, uH, uNh, uLift, uAir; uniform vec2 uOff;
        vec3 gTooth, gPaper, gOther; ${HOLES}`)
      .replace('#include <map_fragment>', `
        vec2 tuv = vSY * 1.9 + uOff;
        vec2 puv = vec2(uFace > 0. ? vSY.x : 1. - vSY.x, .5 + vSY.y / uH);
        gTooth = texture2D(tTooth, tuv * 1.35).xyz * 2. - 1.;
        gPaper = texture2D(tPaper, tuv).rgb;
        vec3 ink = mix(vec3(1.), texture2D(tInk, puv).rgb, uInk);
        gOther = mix(vec3(1.), texture2D(tBack, vec2(1. - puv.x, puv.y)).rgb, uBackInk);
        // ink sits in the tooth: a little less of it on the high side of each grain
        float grain = clamp((gTooth.x - gTooth.y) * 1.6, -1., 1.);
        ink = mix(vec3(1.), ink, .988 + .012 * grain);
        diffuseColor.rgb = gPaper * ink * mix(vec3(1.), gOther, .055 * uLift);
        float hd = holeSd(vSY, uNh), aa = max(fwidth(hd), 1e-5);
        diffuseColor.a = clamp(hd / aa + .5, 0., 1.);
        float ao = 1. - .26 * exp(-max(hd, 0.) / .0035) - .16 * exp(-vSY.x / .03) - .09 * exp(-vSY.x / .1);
        ao *= 1. - .34 * wireAo(vSY, uNh);
        ao *= mix(1.015, .925, smoothstep(-1.1, 1.5, vWp.x * .75 - vWp.y * .8));      // the window is upper left
        diffuseColor.rgb *= ao;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 Yv = normalize(vYv), Tv = normalize(uFace * cross(Yv, normal));
        vec2 pg = texture2D(tPage, vec2(vSY.x, .5 + vSY.y / uH)).xy * 2. - 1.;
        vec2 nn = gTooth.xy * .36 + pg * .42;
        normal = normalize(normal + Tv * nn.x + Yv * nn.y);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float back = max(0., dot(-normal, directionalLights[0].direction));
          reflectedLight.directDiffuse += gPaper * gPaper * vec3(1., .94, .84) * mix(vec3(1.), gOther, .6) * directionalLights[0].color * RECIPROCAL_PI * back * 1.25 * uLift;
          // light bouncing between a lifted sheet and the bright pages around it
          float dim = 1. - clamp(dot(normal, directionalLights[0].direction), 0., 1.);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .96, .88) * directionalLights[0].color * RECIPROCAL_PI * dim * .2 * uAir;
        #endif`);
    softShadow(sh);
  };
  m.customProgramCacheKey = () => 'page'; return m;
}

// ---------- plain paper / board: tiled albedo + normal, vertex colour as occlusion ----------
export function tiledMaterial(albedo, normal, { scale, nk, rough = 0.95, holes = false, nh = 0, art = null, tint = '#ffffff', edgeShade = false }) {
  const m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: 0, vertexColors: true, color: tint });
  if (holes) coverage(m);
  const u = m.userData.u = { tAl: { value: albedo }, tNo: { value: normal }, uRad: { value: 1 }, uNh: { value: nh }, tArt: { value: art }, uArt: { value: art ? 1 : 0 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSY; attribute vec2 aArt; varying vec2 vSY, vArt; varying vec3 vYv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSY = aSY; vArt = aArt; vYv = normalMatrix * vec3(0.,1.,0.);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vSY, vArt; varying vec3 vYv; uniform sampler2D tAl, tNo, tArt; uniform float uNh, uArt; ${HOLES}`)
      .replace('#include <map_fragment>', `
        diffuseColor.rgb *= texture2D(tAl, vSY * ${f(scale)}).rgb;
        ${art ? 'if (vArt.x > -.5) diffuseColor.rgb *= mix(vec3(1.), texture2D(tArt, vArt).rgb, .97);' : ''}
        ${holes ? 'float hd = holeSd(vSY, uNh); diffuseColor.a = clamp(hd / max(fwidth(hd), 1e-5) + .5, 0., 1.); diffuseColor.rgb *= 1. - .3 * exp(-max(hd, 0.) / .004);' : ''}`)
      .replace('#include <normal_fragment_maps>', `
        vec3 Yv = normalize(vYv); vec3 Tv = cross(Yv, normal);
        if (dot(Tv, Tv) > .05) { vec2 nn = (texture2D(tNo, vSY * ${f(scale)}).xy * 2. - 1.) * ${f(nk)}; normal = normalize(normal + normalize(Tv) * nn.x + Yv * nn.y); }`);
    softShadow(sh);
  };
  m.customProgramCacheKey = () => 'tiled' + scale + nk + holes + !!art; return m;
}

// ---------- index tabs ----------
export function tabMaterial(maps, label, bg, fg) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true });
  const u = m.userData.u = { tTx: { value: label }, tTooth: { value: maps['paper-normal'] }, uBg: { value: new THREE.Color(bg) }, uFg: { value: new THREE.Color(fg) }, uRad: { value: 1 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSY; varying vec2 vSY; varying vec3 vYv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSY = aSY; vYv = normalMatrix * vec3(0.,1.,0.);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSY; varying vec3 vYv; uniform sampler2D tTx, tTooth; uniform vec3 uBg, uFg;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= mix(uBg, uFg, vSY.x < -.5 ? 0. : texture2D(tTx, vSY).r * .97);')
      .replace('#include <normal_fragment_maps>', `vec3 Yv = normalize(vYv); vec3 Tv = cross(Yv, normal);
        if (dot(Tv, Tv) > .05) { vec2 nn = (texture2D(tTooth, vSY * vec2(.5, .25)).xy * 2. - 1.) * .5; normal = normalize(normal + normalize(Tv) * nn.x + Yv * nn.y); }`);
    softShadow(sh);
  };
  m.customProgramCacheKey = () => 'tab'; return m;
}

// ---------- desk ----------
export function deskMaterial(maps, H) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0 });
  const u = m.userData.u = { tAl: { value: maps['desk-albedo'] }, tNo: { value: maps['desk-normal'] }, uH: { value: H }, uOpen: { value: 0 }, uRad: { value: 1 }, uBook: { value: new THREE.Vector2() } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; varying vec3 vXv, vYv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xy; vXv = normalMatrix * vec3(1.,0.,0.); vYv = normalMatrix * vec3(0.,1.,0.);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vP; varying vec3 vXv, vYv; uniform sampler2D tAl, tNo; uniform float uH, uOpen; uniform vec2 uBook;
        float box(vec2 p, float x0, float x1, float hy){ vec2 c = vec2((x0 + x1) * .5, 0.), q = abs(p - c) - vec2((x1 - x0) * .5, hy) + .02; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .02; }`)
      .replace('#include <map_fragment>', `
        diffuseColor.rgb = texture2D(tAl, vP * .62).rgb;
        vec2 bp = vP - uBook; float hy = uH * .5 + .02;
        float xl = mix(.02, -1.055, uOpen);
        float d = max(0., box(bp - vec2(.006, -.01), xl, 1.055, hy)), dw = max(0., box(bp - vec2(.05, -.07), xl, 1.055, hy));
        diffuseColor.rgb *= 1. - .5 * exp(-d / .014) - .2 * exp(-dw / .13);
        diffuseColor.rgb *= 1. - .82 * uOpen * step(abs(bp.x), .06) * smoothstep(0., .02, hy - abs(bp.y));
        diffuseColor.rgb *= 1. - .5 * (1. - uOpen) * (1. - smoothstep(.0, .05, max(abs(bp.x + .012) - .02, abs(bp.y) - hy + .06)));
        float v = length((bp - vec2(-.35, .3)) * vec2(.8, 1.)); diffuseColor.rgb *= mix(1.03, .72, smoothstep(.7, 4.2, v));`)
      .replace('#include <normal_fragment_maps>', `vec2 nn = (texture2D(tNo, vP * .62).xy * 2. - 1.) * .6; normal = normalize(normal + vXv * nn.x + vYv * nn.y);`);
    softShadow(sh);
  };
  m.customProgramCacheKey = () => 'desk'; return m;
}

export function wireMaterial(maps, env) {
  const t = maps['metal-rough']; t.repeat.set(3, 1);
  const m = new THREE.MeshPhysicalMaterial({ color: '#dedddb', metalness: 1, roughness: 0.3, roughnessMap: t, envMap: env, envMapIntensity: 1.25, bumpMap: t, bumpScale: 0.35 });
  // a polished wire only mirrors its surroundings, so the flat sky/ground fill is left out
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', 'irradiance = vec3(0.); radiance = vec3(0.);\n#include <lights_fragment_maps>'); };
  m.customProgramCacheKey = () => 'wire'; return m;
}
