// Polaroids: thin, creased, taped-in prints that ride on the bent page and can be picked up.
//
// How one print works
//  - PagePatch samples book.surfacePoint on a small lattice, splits it into a rigid frame + a "residual" bend.
//    The mesh lives in that frame, so a held print is only a matrix change; vertices are rewritten only when it bends.
//  - Fold/curl shape comes from the height map (vertices), fine creases from the normal map, light from the scene
//    plus an analytic soft window that is reflected by the glossy photo area.
//  - Contact shadow is an analytic soft rectangle whose width follows how far the print lifts at that spot.
import { GFX } from './quality.js';
import * as THREE from 'three';
import { getImage } from './load.js';
import { PHOTOS, FONTS, COLORS } from './content.js';

const ASPECT = 851 / 700;                 // print height / width
const WIN = { x0: .062, x1: .938, y0: .0617, y1: .7825 }; // photo window, y down
const NX = 29, NY = 35;                   // front grid
export const EPS = .0013;                        // hair above the paper

export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;

// Damped spring. f = stiffness feel in Hz, z = damping ratio (<1 overshoots a little).
export class Spring {
  constructor(x = 0, f = 2, z = .8) { this.x = x; this.v = 0; this.to = x; this.f = f; this.z = z; }
  step(dt) {
    const w = 6.2832 * this.f, n = dt > .012 ? 3 : 1, h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (w * w * (this.to - this.x) - 2 * this.z * w * this.v) * h; this.x += this.v * h; }
    if (Math.abs(this.to - this.x) < 4e-4 && Math.abs(this.v) < 4e-3) { this.x = this.to; this.v = 0; return false; }
    return true;
  }
  snap(x) { this.x = this.to = x; this.v = 0; }
}

// ---------------------------------------------------------------- textures
const _imgs = new Map();
export function loadImage(url) {
  if (!_imgs.has(url)) _imgs.set(url, getImage(url));
  return _imgs.get(url);
}
export function texFrom(src, { srgb = false, aniso = 8, repeat = false } = {}) {
  if (!src) return null;
  const t = src instanceof HTMLCanvasElement ? new THREE.CanvasTexture(src) : new THREE.Texture(src);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso; t.needsUpdate = true;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export async function fontsReady() {
  try { await Promise.all([document.fonts.load(`40px "${FONTS.hand}"`), document.fonts.load(`500 40px "${FONTS.sans}"`), document.fonts.load(`900 40px "${FONTS.sans}"`)]); } catch { /* fallback font */ }
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------------------------------------------------------------- page patch
const LX = 10, LY = 9, _p = new THREE.Vector3(), _q = new THREE.Vector3(), _n = new THREE.Vector3(),
  _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
export class PagePatch {
  // cx,cy: page coords of the centre; rot degrees clockwise; hw/hh: half size to cover in world units (margin included)
  constructor(book, page, cx, cy, rot, hw, hh) {
    Object.assign(this, { book, page, cx, cy, hw, hh });
    this.c = Math.cos(rot * Math.PI / 180); this.s = Math.sin(rot * Math.PI / 180);
    this.world = new Float32Array(LX * LY * 3); this.res = new Float32Array(LX * LY * 3);
    this.probe = new Float32Array(15).fill(NaN); this.frame = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.speed = 0;
  }
  sample(lx, ly, out) { // local (y up) -> world, extrapolating a little past the page edge
    const u = this.cx + lx * this.c + ly * this.s, v = this.cy - (-lx * this.s + ly * this.c) / this.book.H;
    const uc = clamp(u, .002, .998), vc = clamp(v, .002, .998);
    this.book.surfacePoint(this.page, uc, vc, out, _n);
    if (u !== uc || v !== vc) {
      const ui = clamp(uc, .05, .95), vi = clamp(vc, .05, .95);
      if (u !== uc) { this.book.surfacePoint(this.page, ui, vc, _q, _n); out.addScaledVector(_q.sub(out), -(u - uc) / (uc - ui)); }
      if (v !== vc) { this.book.surfacePoint(this.page, uc, vi, _q, _n); this.book.surfacePoint(this.page, uc, vc, _z, _n); out.addScaledVector(_q.sub(_z), -(v - vc) / (vc - vi)); }
    }
    return out;
  }
  // returns true when the page under this patch has moved
  update(dt = 0, force = false) {
    let d = 0;
    for (let k = 0; k < 5; k++) {
      const x = (k === 1 || k === 3 ? -1 : k === 0 ? 0 : 1) * this.hw * .8, y = (k === 1 || k === 2 ? 1 : k === 0 ? 0 : -1) * this.hh * .8;
      this.sample(x, y, _p);
      for (let j = 0; j < 3; j++) { const v = _p.getComponent(j), o = this.probe[k * 3 + j]; d = Math.max(d, o !== o ? 1 : Math.abs(v - o)); this.probe[k * 3 + j] = v; }
    }
    this.speed = dt > 0 && d < 1 ? d / dt : 0;
    if (d < 1e-6 && !force) return false;
    const W = this.world; let i = 0;
    for (let b = 0; b < LY; b++) for (let a = 0; a < LX; a++, i += 3) {
      this.sample((a / (LX - 1) * 2 - 1) * this.hw, (b / (LY - 1) * 2 - 1) * this.hh, _p); W[i] = _p.x; W[i + 1] = _p.y; W[i + 2] = _p.z;
    }
    // rigid frame
    _x.set(0, 0, 0); _y.set(0, 0, 0); _p.set(0, 0, 0);
    for (let b = 0; b < LY; b++) { const l = b * LX * 3, r = l + (LX - 1) * 3; _x.x += W[r] - W[l]; _x.y += W[r + 1] - W[l + 1]; _x.z += W[r + 2] - W[l + 2]; }
    for (let a = 0; a < LX; a++) { const l = a * 3, r = ((LY - 1) * LX + a) * 3; _y.x += W[r] - W[l]; _y.y += W[r + 1] - W[l + 1]; _y.z += W[r + 2] - W[l + 2]; }
    for (i = 0; i < W.length; i += 3) { _p.x += W[i]; _p.y += W[i + 1]; _p.z += W[i + 2]; }
    _p.multiplyScalar(3 / W.length); _x.normalize(); _y.addScaledVector(_x, -_y.dot(_x)).normalize(); _z.crossVectors(_x, _y);
    this.frame.makeBasis(_x, _y, _z).setPosition(_p); this.inv.copy(this.frame).invert();
    i = 0;
    for (let b = 0; b < LY; b++) for (let a = 0; a < LX; a++, i += 3) {
      _p.set(W[i], W[i + 1], W[i + 2]).applyMatrix4(this.inv);
      this.res[i] = _p.x - (a / (LX - 1) * 2 - 1) * this.hw; this.res[i + 1] = _p.y - (b / (LY - 1) * 2 - 1) * this.hh; this.res[i + 2] = _p.z;
    }
    return true;
  }
  // How far the facing page is from this spot: a leaf closing over us. Largest of three probes, so 0 = covered.
  cover() {
    const o = this.page % 2 ? this.page - 1 : this.page + 1; let m = 0;
    for (let k = -1; k < 2; k++) { const y = k * this.hh * .7, u = clamp(this.cx + y * this.s, .02, .98), v = clamp(this.cy - y * this.c / this.book.H, .02, .98); this.book.surfacePoint(this.page, u, v, _p, _n); this.book.surfacePoint(o, 1 - u, v, _q, _n); m = Math.max(m, _p.distanceTo(_q)); }
    return m;
  }
  // weights for a fixed set of local points (xy pairs)
  bind(xy) {
    const n = xy.length / 2, idx = new Uint16Array(n * 16), w = new Float32Array(n * 16);
    for (let k = 0; k < n; k++) this.weights(xy[k * 2], xy[k * 2 + 1], idx, w, k * 16);
    return { n, idx, w, out: new Float32Array(n * 3) };
  }
  weights(x, y, idx, w, o) {
    const fx = clamp((x / this.hw + 1) / 2, 0, 1) * (LX - 1), fy = clamp((y / this.hh + 1) / 2, 0, 1) * (LY - 1);
    const ix = Math.min(LX - 2, fx | 0), iy = Math.min(LY - 2, fy | 0); cr(fx - ix, WX); cr(fy - iy, WY);
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
      idx[o] = (clamp(iy + b - 1, 0, LY - 1) * LX + clamp(ix + a - 1, 0, LX - 1)) * 3; w[o++] = WX[a] * WY[b];
    }
  }
  eval(b) {
    const { n, idx, w, out } = b, R = this.res;
    for (let k = 0, o = 0; k < n; k++) {
      let x = 0, y = 0, z = 0;
      for (let j = 0; j < 16; j++, o++) { const q = w[o], i = idx[o]; x += q * R[i]; y += q * R[i + 1]; z += q * R[i + 2]; }
      out[k * 3] = x; out[k * 3 + 1] = y; out[k * 3 + 2] = z;
    }
    return out;
  }
}
const WX = [0, 0, 0, 0], WY = [0, 0, 0, 0];
function cr(t, w) { const t2 = t * t, t3 = t2 * t; w[0] = (-t3 + 2 * t2 - t) / 2; w[1] = (3 * t3 - 5 * t2 + 2) / 2; w[2] = (-3 * t3 + 4 * t2 + t) / 2; w[3] = (t3 - t2) / 2; }

// ---------------------------------------------------------------- contact shadow
// A thin line of darkness that widens and fades where the edge lifts. Light sits upper left.
const SH_V = `attribute float aLift; attribute vec2 aP; varying vec2 vP; varying float vL; uniform vec3 uHov; uniform vec2 uHalf;
void main(){ vP=aP; vec2 c=clamp(aP/uHalf,-1.,1.); float v=(1.-c.y)*.5; vL=max(0.,aLift+uHov.x*v*v+uHov.y*c.x*v);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const SH_F = `precision highp float; varying vec2 vP; varying float vL; uniform vec2 uHalf; uniform vec2 uDir; uniform float uAlpha, uUnit; uniform vec3 uCol;
float sd(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float edge(float d,float r){ float x=clamp((d+r*.35)/(r*1.35),0.,1.); x=1.-x; return x*x*(3.-2.*x); }
void main(){ float L=vL, u=uUnit;
 float d1=sd(vP-uDir*(.0045*u+L*.35),uHalf,.014*u), d2=sd(vP-uDir*(.007*u+L*.55),uHalf,.02*u);
 float a=.31*edge(d1,.009*u+L*.7)/(1.+L/u*16.)+.13*edge(d2,.034*u+L*1.4)/(1.+L/u*5.);
 vec2 f=fwidth(vP); gl_FragColor=vec4(uCol,a*uAlpha);
 #include <colorspace_fragment>
}`;
export function shadowMaterial(half, unit, dirX, dirY) {
  return new THREE.ShaderMaterial({
    vertexShader: SH_V, fragmentShader: SH_F, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -.5, polygonOffsetUnits: -2,
    uniforms: { uHalf: { value: half }, uUnit: { value: unit }, uDir: { value: new THREE.Vector2(dirX, dirY) }, uAlpha: { value: 1 }, uHov: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color('#2a1c22') } }
  });
}
export function gridIndex(nx, ny, flip = false, off = 0) {
  const a = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const p = off + j * nx + i, q = p + nx; // j grows downwards (y decreasing)
    flip ? a.push(p, p + 1, q, p + 1, q + 1, q) : a.push(p, q, p + 1, p + 1, q, q + 1);
  }
  return a;
}

// ---------------------------------------------------------------- washi tape (shared with the note)
const TX = 21, TY = 13;
export class Tape {
  constructor({ tex, nrm, w, h, x, y, ang, unit }) {
    this.unit = unit; this.edge = y; const n = TX * TY, xy = this.xy = new Float32Array(n * 2), uv = new Float32Array(n * 2);
    const c = Math.cos(ang), s = Math.sin(ang); let k = 0;
    for (let j = 0; j < TY; j++) for (let i = 0; i < TX; i++, k++) {
      const a = (i / (TX - 1) - .5) * w, b = (.5 - j / (TY - 1)) * h + h * .06;
      xy[k * 2] = x + a * c - b * s; xy[k * 2 + 1] = y + a * s + b * c; uv[k * 2] = i / (TX - 1); uv[k * 2 + 1] = 1 - j / (TY - 1);
    }
    const g = this.geo = new THREE.BufferGeometry(); const ix = gridIndex(TX, TY); this.half = ix.length; g.setIndex([...ix, ...gridIndex(TX, TY, true)]); // second half: its back, drawn only off the page
    this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.mat = new THREE.MeshStandardMaterial({ map: tex, normalMap: nrm, normalScale: new THREE.Vector2(.8, .8), roughness: .5, metalness: 0, transparent: true, depthWrite: false, color: tex ? 0xffffff : COLORS.pink, opacity: tex ? .88 : .7, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -10 });
    if (tex) { this.mat.emissiveMap = tex; this.mat.emissive.setScalar(.26); this.mat.color.setScalar(.80); } // light comes through washi
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 4;
  }
  commit() { normals(this.pos, this.nor, TX, TY); this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
// vertex normals of a grid (rows going down), written to nor
export function normals(pos, nor, nx, ny) {
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k += 3) {
    const l = k - (i > 0 ? 3 : 0), r = k + (i < nx - 1 ? 3 : 0), u = k - (j > 0 ? nx * 3 : 0), d = k + (j < ny - 1 ? nx * 3 : 0);
    const ax = pos[r] - pos[l], ay = pos[r + 1] - pos[l + 1], az = pos[r + 2] - pos[l + 2], bx = pos[u] - pos[d], by = pos[u + 1] - pos[d + 1], bz = pos[u + 2] - pos[d + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, m = 1 / (Math.hypot(x, y, z) || 1);
    nor[k] = x * m; nor[k + 1] = y * m; nor[k + 2] = z * m;
  }
}

// ---------------------------------------------------------------- photo material
// Extra shader work on top of MeshPhysicalMaterial: moving picture in the window, and a soft window reflection.
const shared = { uGlare: { value: .62 } };
export function photoMaterial(tex, clearMask) {
  const m = new THREE.MeshPhysicalMaterial({ map: tex.albedo, normalMap: tex.normal, normalScale: new THREE.Vector2(1.3, 1.3), roughnessMap: tex.rough, roughness: 1, metalness: 0,
    ...(GFX.coat ? { clearcoat: .55, clearcoatMap: clearMask, clearcoatRoughness: .16, clearcoatNormalMap: tex.normal, clearcoatNormalScale: new THREE.Vector2(.22, .22), envMapIntensity: .9 } : {}), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });
  m.userData.u = { uVid: { value: 0 }, uVideo: { value: null }, uGlare: shared.uGlare };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uVid, uGlare; uniform sampler2D uVideo;
`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      if(uVid>0.){ vec2 q=vec2((vMapUv.x-${WIN.x0})/${(WIN.x1 - WIN.x0).toFixed(4)},(vMapUv.y-${(1 - WIN.y1).toFixed(4)})/${(WIN.y1 - WIN.y0).toFixed(4)});
        vec2 e=min(q,1.-q); float inW=smoothstep(.002,.007,min(e.x,e.y));
        if(inW>0.){ vec3 v=texture2D(uVideo,clamp(q,0.,1.)).rgb; // clips are already graded like the stills
          vec2 vg=q*2.-1.; v*=1.-.2*pow(clamp(dot(vg,vg)*.5,0.,1.),1.4);
          v=pow(v,vec3(2.2)); float wear=smoothstep(.46,.66,texture2D(roughnessMap,vRoughnessMapUv).g);
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(v,diffuseColor.rgb,wear),inW*uVid); } }`)
      .replace('#include <opaque_fragment>', `{
        vec3 dn=normal-nonPerturbedNormal; dn*=smoothstep(.03,.15,length(dn)); vec3 gn=normalize(nonPerturbedNormal+dn*.85); /* creases bend the reflection, paper tooth does not */ vec3 R=reflect(-normalize(vViewPosition),gn); R=normalize((vec4(R,0.)*viewMatrix).xyz);
        const vec3 C=vec3(-.4286,.4490,.7841); vec3 A=normalize(cross(vec3(0.,1.,0.),C)), B=cross(C,A);
        float k=dot(R,C); vec2 q=vec2(dot(R,A),dot(R,B))/max(k,.05); float ro=roughnessFactor; float s=.03+ro*.30;
        vec2 bx=smoothstep(vec2(-s),vec2(s),vec2(.17,.25)-abs(q)); float bar=smoothstep(.0,.016+s*.45,abs(q.x))*smoothstep(.0,.016+s*.45,abs(q.y-.03));
        float g=bx.x*bx.y*mix(1.,bar,.75)*step(0.,k); float gm=1.-smoothstep(.38,.80,ro);
        float halo=exp(-dot(q,q)*3.2)*step(0.,k)*.13;
        float fr=.75+2.5*pow(1.-clamp(dot(gn,normalize(vViewPosition)),0.,1.),3.);
        outgoingLight+=vec3(1.,.975,.93)*(g+halo)*gm*fr*uGlare*.42;
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'polaroid-front-1';
  return m;
}

// ---------------------------------------------------------------- print geometry (static parts are shared per size)
function axis(n, half, r) { // denser at the ends so the corners are round and the edge is crisp
  const a = [-half, -half + r * .32, -half + r]; const m = n - 6;
  for (let i = 1; i <= m; i++) a.push(-half + r + (2 * half - 2 * r) * i / (m + 1));
  a.push(half - r, half - r * .32, half); return a;
}
function perimeter() {
  const p = []; for (let i = 0; i < NX; i++) p.push(i); for (let j = 1; j < NY; j++) p.push(j * NX + NX - 1);
  for (let i = NX - 2; i >= 0; i--) p.push((NY - 1) * NX + i); for (let j = NY - 2; j > 0; j--) p.push(j * NX); return p;
}
const PERIM = perimeter(), NP = PERIM.length, NF = NX * NY;
function sheetIndex() {
  const f = gridIndex(NX, NY), b = gridIndex(NX, NY, true, NF), e = [], o = NF * 2;
  for (let k = 0; k < NP; k++) { const a = o + k * 2, c = o + ((k + 1) % NP) * 2; e.push(a, c, a + 1, c, c + 1, a + 1); }
  return { idx: new THREE.BufferAttribute(new Uint16Array([...f, ...e, ...b]), 1), nf: f.length, ne: e.length, nb: b.length };
}

// free = [from, to] in 0..1: the stretch of the lower border no other print covers
function captionCanvas(albedo, cap, k, free) {
  const W = Math.round(700 * k), H = Math.round(851 * k), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#f1ede2'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; if (albedo) g.drawImage(albedo, 0, 0, W, H);
  const y0 = WIN.y1 * H, bh = H - y0, maxW = W * Math.min(.80, free[1] - free[0] - .06); let fs = bh * .74;
  g.font = `${fs}px "${FONTS.hand}"`; const tw = g.measureText(cap).width; if (tw > maxW) { fs *= maxW / tw; g.font = `${fs}px "${FONTS.hand}"`; }
  g.save(); g.translate(W * ((free[0] + free[1]) / 2 + (rnd() - .5) * .02), y0 + bh * .47); g.rotate(-(.012 + rnd() * .022)); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(18,38,184,.97)'; g.fillText(cap, 0, 0);
  g.strokeStyle = 'rgba(18,38,184,.4)'; g.lineWidth = fs * .012; g.lineJoin = 'round'; g.strokeText(cap, 0, 0); // ink bleed: slightly fatter, darker line
  g.restore(); return c;
}
function freeSpan(d, i, layout, H) { // look along the caption line for later prints lying on top
  const L = d[layout] || d.wide, c = Math.cos(L.rot * Math.PI / 180), s = Math.sin(L.rot * Math.PI / 180), hh = L.w * ASPECT / 2; let a = .06, b = .94;
  for (const q of PHOTOS.slice(i + 1)) if (q.page === d.page) { const K = q[layout] || q.wide, C = Math.cos(K.rot * Math.PI / 180), S = Math.sin(K.rot * Math.PI / 180), kh = K.w * ASPECT / 2;
    for (let n = 0; n <= 40; n++) for (const yy of [-.60, -.78, -.94]) { const t = n / 40, lx = (t - .5) * L.w, ly = yy * hh, wx = L.x + lx * c + ly * s - K.x, wy = -L.y * H - lx * s + ly * c + K.y * H;
      if (Math.abs(wx * C - wy * S) < K.w / 2 + .01 && Math.abs(wx * S + wy * C) < kh + .01) { if (t > .5) b = Math.min(b, t - .02); else a = Math.max(a, t + .02); } } }
  return b - a > .4 ? [a, b] : [.06, .94];
}
function clearMask() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 156; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 156);
  g.fillStyle = '#fff'; g.fillRect(WIN.x0 * 128, WIN.y0 * 156, (WIN.x1 - WIN.x0) * 128, (WIN.y1 - WIN.y0) * 156); return texFrom(c, { aniso: 1 });
}
function heightSampler(img) {
  if (!img) return (u, v) => .5 + .12 * Math.sin(u * 2.4 + v * 1.7);
  const W = 140, H = 170, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#808080'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data;
  return (u, v) => { const x = clamp(u * W - .5, 0, W - 1.01), y = clamp(v * H - .5, 0, H - 1.01), i = x | 0, j = y | 0, a = x - i, b = y - j, o = (j * W + i) * 4;
    return (lerp(lerp(d[o], d[o + 4], a), lerp(d[o + W * 4], d[o + W * 4 + 4], a), b)) / 255; };
}

const AMP = .08; // full height-map range, as a fraction of print width
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _s1 = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'XYZ');

class Print {
  constructor(ctx, data, tex, order) {
    const { book, layout } = ctx, L = data[layout] || data.wide; this.ctx = ctx; this.data = data; this.id = data.id; this.page = data.page; this.order = order;
    const w = this.w = L.w, hw = this.hw = w / 2, hh = this.hh = w * ASPECT / 2; this.rot = L.rot; this.th = w * .0065; this.cx = L.x; this.cy = L.y;
    this.patch = new PagePatch(book, data.page, L.x, L.y, L.rot, hw * 1.26, hh * 1.22);
    // --- sheet
    const r = w * .014, xs = axis(NX, hw, r), ys = axis(NY, hh, r), xy = this.xy = new Float32Array(NF * 2), T = NF * 2 + NP * 2, uv = new Float32Array(T * 2);
    this.hz = new Float32Array(NF); this.rest = new Float32Array(NF); let k = 0; const hs = heightSampler(tex.height); let mean = 0;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++, k++) {
      let x = xs[i], y = -ys[j]; const dx = Math.abs(x) - (hw - r), dy = Math.abs(y) - (hh - r);
      if (dx > 0 && dy > 0) { const m = Math.hypot(dx, dy); if (m > r) { x = Math.sign(x) * (hw - r + dx * r / m); y = Math.sign(y) * (hh - r + dy * r / m); } }
      const e = w * .0012; x += e * Math.sin(y * 31 / w + order) * (i === 0 || i === NX - 1 ? 1 : 0); // hand-cut wobble, less than a pixel
      xy[k * 2] = x; xy[k * 2 + 1] = y; const u = .5 + x / w * .992, v = .5 + y / (2 * hh) * .992;
      uv[k * 2] = u; uv[k * 2 + 1] = v; uv[(NF + k) * 2] = u; uv[(NF + k) * 2 + 1] = v; this.hz[k] = (hs(u, 1 - v) - .5) * AMP * w; mean += this.hz[k];
    }
    for (k = 0; k < NF; k++) this.hz[k] -= mean / NF;
    for (k = 0; k < NP; k++) { uv[(NF * 2 + k * 2) * 2] = uv[(NF * 2 + k * 2 + 1) * 2] = .5; uv[(NF * 2 + k * 2) * 2 + 1] = uv[(NF * 2 + k * 2 + 1) * 2 + 1] = .02; }
    this.pos = new Float32Array(T * 3); this.nor = new Float32Array(T * 3); this.fn = new Float32Array(NF * 3);
    const g = this.geo = new THREE.BufferGeometry(), ix = ctx.index; g.setIndex(ix.idx); g.addGroup(0, ix.nf, 0); g.addGroup(ix.nf, ix.ne, 1); this.ix1 = g.groups[1];
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.mat = photoMaterial(tex, ctx.clear); this.backMat = ctx.backMat.clone(); this.backMat.normalMap = tex.normal; this.backMat.normalScale.set(-.9, -.9); // same folds, seen from behind
    this.mesh = new THREE.Mesh(g, [this.mat, this.backMat]); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.bind = this.patch.bind(xy);
    this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.group.add(this.mesh); ctx.scene.add(this.group);
    // --- contact shadow
    this.buildShadow(ctx);
    // --- tape
    if (data.tape) {
      const t = ctx.tapes[order % ctx.tapes.length], rr = ((order * 37) % 10) / 10;
      this.tape = new Tape({ tex: t.map, nrm: t.normal, w: w * (.40 + rr * .10), h: w * .125, x: w * (rr - .5) * .10, y: hh, ang: (rr - .45) * .16, unit: w });
      this.tapeBind = this.patch.bind(this.tape.xy); this.tapeCell = this.cells(this.tape.xy); this.group.add(this.tape.mesh);
    }
    // --- motion
    this.hov = new Spring(0, 3.2, .55); this.tilt = new Spring(0, 3, .6); this.flut = new Spring(0, 3.5, .45); this.peel = new Spring(0, 3.4, .9); this.rise = new Spring(0, 3.2, .7);
    this.a = new Spring(0, 1.25, .84); this.b = new Spring(0, 1.0, .74); this.flip = new Spring(0, 1.15, .72); this.tx = new Spring(0, 2.0, .62); this.ty = new Spring(0, 2.0, .62);
    this.home = new THREE.Matrix4(); this.vis = false; this.dirty = true; this.above = []; this.hit = { id: data.id };
  }
  // bilinear lookup of the sheet's top surface for points on/near it
  cells(xy) {
    const n = xy.length / 2, i0 = new Uint16Array(n), fa = new Float32Array(n), fb = new Float32Array(n), G = this.xy;
    for (let k = 0; k < n; k++) {
      const x = clamp(xy[k * 2], -this.hw, this.hw), y = clamp(xy[k * 2 + 1], -this.hh, this.hh); let i = 0, j = 0; const mid = (NY >> 1) * NX;
      while (i < NX - 2 && G[(mid + i + 1) * 2] < x) i++; while (j < NY - 2 && G[((j + 1) * NX + (NX >> 1)) * 2 + 1] > y) j++;
      i0[k] = j * NX + i; const xa = G[(mid + i) * 2], xb = G[(mid + i + 1) * 2], ya = G[(j * NX + (NX >> 1)) * 2 + 1], yb = G[((j + 1) * NX + (NX >> 1)) * 2 + 1];
      fa[k] = clamp((x - xa) / (xb - xa), 0, 1); fb[k] = clamp((y - ya) / (yb - ya), 0, 1);
    }
    return { n, i0, fa, fb };
  }
  at(arr, c, k) { const i = c.i0[k], a = c.fa[k], b = c.fb[k]; return lerp(lerp(arr[i], arr[i + 1], a), lerp(arr[i + NX], arr[i + NX + 1], a), b); }
  // Resting shape: gravity and tape press the sheet down; it rides over any print already lying below it.
  settle(below) {
    const n = NF, z = this.rest, h = Float32Array.from(this.hz).sort(), lo = h[(n * .06) | 0], sup = new Float32Array(n), w = this.w;
    for (const q of below) q.above.push(this);
    for (let k = 0; k < n; k++) sup[k] = this.support(below, this.xy[k * 2], this.xy[k * 2 + 1], .02 * w);
    const base = Float32Array.from(sup);
    for (let it = 0; it < 26; it++) for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++, k++) {
      const m = (sup[k - (i > 0)] + sup[k + (i < NX - 1)] + sup[k - (j > 0 ? NX : 0)] + sup[k + (j < NY - 1 ? NX : 0)]) / 4; sup[k] = Math.max(base[k], m * .985);
    }
    for (let k = 0; k < n; k++) {
      const x = this.xy[k * 2], y = this.xy[k * 2 + 1]; let v = Math.max(0, this.hz[k] - lo) * .62;
      if (this.data.tape) v *= 1 - .9 * smooth(.30 * w, .16 * w, Math.abs(x)) * smooth(.30 * w, .03 * w, this.hh - y);
      const cx = Math.abs(x) / this.hw, cy = -y / this.hh; v += w * .010 * Math.pow(clamp(cx, 0, 1), 5) * Math.pow(clamp(cy, 0, 1), 4); // free corners lift a touch
      z[k] = v + sup[k];
    }
    const s = this.sh;
    for (let k = 0; k < s.n; k++) { s.sup[k] = this.support(below, s.xy[k * 2], s.xy[k * 2 + 1], .03 * w); s.lift[k] = Math.max(0, this.at(z, s.cell, k) - this.support(below, clamp(s.xy[k * 2], -this.hw, this.hw), clamp(s.xy[k * 2 + 1], -this.hh, this.hh), 0)) * .8; }
    s.geo.attributes.aLift.needsUpdate = true;
  }
  support(below, x, y, grow) {
    let s = 0; const P = this.patch, u = this.cx + x * P.c + y * P.s, v = -this.cy * this.ctx.book.H + (-x * P.s + y * P.c);
    for (const q of below) {
      const dx = u - q.cx, dy = v + q.cy * this.ctx.book.H, Q = q.patch, lx = dx * Q.c - dy * Q.s, ly = dx * Q.s + dy * Q.c;
      if (Math.abs(lx) < q.hw + grow && Math.abs(ly) < q.hh + grow) { ONE[0] = lx; ONE[1] = ly; const c = q.cells(ONE); s = Math.max(s, q.at(q.rest, c, 0) + q.th + EPS * .6); }
      if (q.tape && Math.abs(lx) < q.w * .27 && Math.abs(ly - q.hh) < q.w * .08) s = Math.max(s, q.th + EPS * 1.5);
    }
    return s;
  }
  buildShadow(ctx) {
    const nx = 18, ny = 20, n = nx * ny, m = this.w * .115, xy = new Float32Array(n * 2), lift = new Float32Array(n); let k = 0;
    const ax = (i, c, h) => { const t = i / (c - 1) * 2 - 1; return Math.sign(t) * Math.pow(Math.abs(t), .7) * (h + m); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) { xy[k * 2] = ax(i, nx, this.hw); xy[k * 2 + 1] = -ax(j, ny, this.hh); }
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3); geo.setIndex(gridIndex(nx, ny)); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aP', new THREE.BufferAttribute(xy, 2)); geo.setAttribute('aLift', new THREE.BufferAttribute(lift, 1));
    const P = this.patch, dx = .62, dy = -.78; // light from upper left, turned into the print's own axes
    const mat = shadowMaterial(new THREE.Vector2(this.hw, this.hh), this.w, dx * P.c - dy * P.s, dx * P.s + dy * P.c), mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 1 + this.order * .01; mesh.matrixAutoUpdate = false;
    this.sh = { n, xy, lift, sup: new Float32Array(n), pos, geo, mat, mesh, bind: P.bind(xy), cell: this.cells(xy) }; ctx.scene.add(mesh);
  }
  air() { // soft shadow on the book while the print is up
    if (!this.airSh) {
      const g = new THREE.PlaneGeometry(1, 1), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { uH: { value: new THREE.Vector2() }, uS: { value: .1 }, uA: { value: 0 }, uQ: { value: new THREE.Vector2() } },
        vertexShader: 'varying vec2 vP; uniform vec2 uQ; void main(){ vP=position.xy*uQ; gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,0.,1.); }',
        fragmentShader: `precision highp float; varying vec2 vP; uniform vec2 uH; uniform float uS,uA; float f(float x){ x=clamp(x,0.,1.); return x*x*(3.-2.*x); }
          void main(){ vec2 e=(uH+uS-abs(vP))/(2.*uS); gl_FragColor=vec4(.055,.035,.06,uA*f(e.x)*f(e.y)); 
          #include <colorspace_fragment>
          }` });
      this.airSh = new THREE.Mesh(g, m); this.airSh.renderOrder = 8; this.airSh.frustumCulled = false; this.airSh.matrixAutoUpdate = false; this.ctx.scene.add(this.airSh);
    }
    return this.airSh;
  }
  // write vertices
  bend() {
    const { pos, nor, fn, xy, hz, rest, w, hh, hw, th } = this, a = clamp(this.a.x, 0, 1), pg = 1 - smooth(0, .55, a), R = this.patch.eval(this.bind), hv = (this.hov.x + this.flut.x) * w, tl = this.tilt.x * w * (this.hov.x > 0 ? clamp(this.hov.x * 14, 0, 1) : 0);
    const flex = clamp(this.a.v * .010 + this.b.v * .006, -.05, .05) * w + .024 * w * a; // sheet lags behind the hand
    for (let k = 0, i = 0; k < NF; k++, i += 3) {
      const x = xy[k * 2], y = xy[k * 2 + 1], v = (hh - y) / (2 * hh), c = x / hw, q = y / hh;
      const lift = Math.max(0, hv * v * v + tl * c * v);
      const z = (rest[k] + EPS + Math.max(0, this.rise.x) * w) * pg + hz[k] * .85 * (1 - pg) + lift * (1 - a) - flex * (q * q * .8 + c * c * .35 - .4) * a;
      pos[i] = x + R[i] * pg; pos[i + 1] = y + R[i + 1] * pg + lift * v * .12; pos[i + 2] = z + R[i + 2] * pg + th;
    }
    normals(pos, fn, NX, NY); nor.set(fn); const o = NF * 3;
    for (let i = 0; i < o; i += 3) { const nx = fn[i], ny = fn[i + 1], nz = fn[i + 2]; pos[o + i] = pos[i] - nx * th; pos[o + i + 1] = pos[i + 1] - ny * th; pos[o + i + 2] = pos[i + 2] - nz * th; nor[o + i] = -nx; nor[o + i + 1] = -ny; nor[o + i + 2] = -nz; }
    for (let k = 0, e = o * 2; k < NP; k++, e += 6) {
      const f = PERIM[k] * 3, pv = PERIM[(k + NP - 1) % NP] * 3, nx = PERIM[(k + 1) % NP] * 3; let ox = -(pos[nx + 1] - pos[pv + 1]), oy = pos[nx] - pos[pv]; const m = 1 / (Math.hypot(ox, oy) || 1); ox *= m; oy *= m;
      for (let j = 0; j < 3; j++) { pos[e + j] = pos[f + j]; pos[e + 3 + j] = pos[o + f + j]; }
      nor[e] = nor[e + 3] = ox * .8; nor[e + 1] = nor[e + 4] = oy * .8; nor[e + 2] = .6; nor[e + 5] = .1;
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
    if (this.tape) this.bendTape(pg);
    const s = this.sh; if (a < .3) {
      const S = this.patch.eval(s.bind); for (let k = 0; k < s.n; k++) { s.pos[k * 3] = s.xy[k * 2] + S[k * 3]; s.pos[k * 3 + 1] = s.xy[k * 2 + 1] + S[k * 3 + 1]; s.pos[k * 3 + 2] = S[k * 3 + 2] + s.sup[k] + EPS * .45; }
      s.geo.attributes.position.needsUpdate = true; s.mat.uniforms.uHov.value.set(hv, tl, 0);
    }
  }
  bendTape(pg) {
    const T = this.tape, P = T.pos, B = this.patch.eval(this.tapeBind), c = this.tapeCell, w = this.w, stuck = this.peel.x < .999 && this.a.x > 0, pl = this.peel.x;
    if (stuck) { _m.copy(this.group.matrix).invert().multiply(this.home); }
    const Z = this.pos, up = EPS * .7, far = w * .075;
    for (let k = 0; k < c.n; k++) {
      const x = T.xy[k * 2], y = T.xy[k * 2 + 1], i = c.i0[k] * 3, fa = c.fa[k], fb = c.fb[k], r = NX * 3;
      const zt = lerp(lerp(Z[i + 2], Z[i + 5], fa), lerp(Z[i + r + 2], Z[i + r + 5], fa), fb), out = y - this.hh, bx = B[k * 3], by = B[k * 3 + 1], bz = B[k * 3 + 2];
      if (out <= 0) { P[k * 3] = x + bx * pg; P[k * 3 + 1] = y + by * pg; P[k * 3 + 2] = zt + up; continue; }
      const h = zt - bz * pg, tent = Math.max(0, 1 - out / (w * .022 + Math.max(0, h) * 1.2)); // tape bridges the thin step at the photo's edge
      const zs = h * tent * tent + EPS * 1.2 * (1 - tent);
      const e = smooth(0, 1, (pl * 1.7 - clamp(out / far, 0, 1)) / .7), cu = out * out / w; // free part keeps a little curl
      const fx = x + bx * pg, fy = y + by * pg - cu * 1.1, fz = zt + up + cu * 3.2 + out * clamp(this.a.v * -.12, -.5, .5);
      if (e >= 1) { P[k * 3] = fx; P[k * 3 + 1] = fy; P[k * 3 + 2] = fz; continue; }
      _v.set(x + bx, y + by, bz + zs); if (stuck) _v.applyMatrix4(_m);
      P[k * 3] = lerp(_v.x, fx, e); P[k * 3 + 1] = lerp(_v.y, fy, e); P[k * 3 + 2] = lerp(_v.z, fz, e);
    }
    T.commit();
  }
  // where a held print floats: large, centred, above a 90px caption bar
  place() {
    const cam = this.ctx.camera, a = this.a.x, el = this.ctx.renderer.domElement, ph = el.clientHeight || 900, tan = Math.tan(cam.fov * Math.PI / 360) / (cam.zoom || 1);
    const bar = clamp(90 / ph, 0, .3), roomH = 1 - bar, dH = this.hh / (tan * roomH * .84), dW = this.hw / (tan * cam.aspect * .84), d = Math.max(dH, dW, cam.near * 1.5);
    this.home.copy(this.patch.frame); cam.updateMatrixWorld(); _m2.copy(cam.matrixWorld).invert();
    _v.setFromMatrixPosition(this.home).applyMatrix4(_m2); const zh = Math.max(.1, -_v.z), iz = Math.max(.02, lerp(1 / zh, 1 / d, a)); // move evenly on screen, not in depth
    const sx = _v.x / zh, sy = _v.y / zh, z = 1 / iz; _v.set(lerp(sx, 0, a) * z, lerp(sy, bar * tan * .92, a) * z, -z).applyMatrix4(cam.matrixWorld);
    // orientation: page -> camera, plus pointer tilt, plus a swing from its own weight
    _qa.setFromRotationMatrix(this.home); _qb.setFromRotationMatrix(cam.matrixWorld);
    const sw = clamp(this.a.v * .07, -.4, .4);
    _e.set(this.tx.x - sw, this.ty.x + Math.PI * this.flip.x, this.rot * -.004 * (1 - clamp(this.flip.x, 0, 1))); _qb.multiply(_qc.setFromEuler(_e));
    _qa.slerp(_qb, clamp(this.b.x, 0, 1.06)); this.group.matrix.compose(_v, _qa, _s1); this.group.matrixWorldNeedsUpdate = true;
    // Shadow on the book: grows, softens and slides out from under the print as it comes up to the eye.
    const s = this.air(), u = s.material.uniforms, k = clamp(a, 0, 1), f = this.w, zc = 1 / iz; _v2.setFromMatrixPosition(this.home);
    const g = lerp(1, zh / zc, k), hx = this.hw * g, hy = this.hh * g, r = lerp(.09 * f, .20 * f * g, Math.min(1, k * 2.2)); u.uH.value.set(hx, hy); u.uS.value = r; u.uQ.value.set((hx + r) * 2, (hy + r) * 2); u.uA.value = lerp(.12, .18, k) * smooth(0, .16, k);
    _v.applyMatrix4(_m2).multiplyScalar(zh / zc).applyMatrix4(cam.matrixWorld); _v2.lerp(_v, k); // same line of sight, down on the page
    _v2.x += k * f * g * .05; _v2.y -= k * f * g * .07; _v2.z = lerp(this.home.elements[14] + .015, .16, k); _qa.setFromRotationMatrix(this.home); s.matrix.compose(_v2, _qa, _s1); s.matrixWorldNeedsUpdate = true; s.visible = k > .001;
  }
  step(dt, force) {
    const up = this.a.x !== 0 || this.a.to !== 0, vis = up || (this.ctx.book.pageVisible(this.page) && this.patch.cover() > .10);
    if (vis !== this.vis) { this.vis = vis; this.dirty = true; } this.group.visible = vis; this.sh.mesh.visible = vis && this.a.x < .16;
    if (!vis) { if (this.airSh) this.airSh.visible = false; return false; }
    const moved = this.patch.update(dt, this.dirty); this.flut.to = up ? 0 : clamp(this.patch.speed * .006, 0, .035);
    if (this.a.to === 1) { this.hov.to = .09; this.peel.to = 1; } else if (this.a.x > .02) { this.peel.to = 1; this.hov.to = .04; } else this.peel.to = 0;
    const lift = this.hov.step(dt), t = this.tilt.step(dt), fl = this.flut.step(dt) | this.rise.step(dt), pe = this.tape ? this.peel.step(dt) : false;
    let ab = false, tl = false;
    if (up) {
      const go = this.a.to === 0 || !this.tape || this.peel.x > .30 || this.a.x > .01; if (go) { ab = this.a.step(dt); this.b.to = this.a.to; ab = this.b.step(dt) || ab; } else ab = true;
      if (this.a.x < 0) { this.hov.v += clamp(-this.a.v * .02, 0, .3); this.a.x = 0; if (this.a.to === 0) { this.a.v = 0; } }
      if (this.a.to === 0 && this.a.x < .0015) { this.a.snap(0); this.b.snap(0); this.flip.snap(0); this.hov.to = 0; this.hov.v += .12; }
      tl = this.flip.step(dt); tl = this.tx.step(dt) || tl; tl = this.ty.step(dt) || tl; this.place();
    } else { if (this.airSh) this.airSh.visible = false; if (moved || this.dirty || ab) this.group.matrix.copy(this.patch.frame), this.group.matrixWorldNeedsUpdate = true; }
    if (this.a.x === 0 && this.a.to === 0) { this.group.matrix.copy(this.patch.frame); this.group.matrixWorldNeedsUpdate = true; if (this.airSh) this.airSh.visible = false; }
    const s = this.sh.mesh; s.matrix.copy(this.patch.frame); s.matrixWorldNeedsUpdate = true; const lit = .95 + .24 * clamp(this.b.x, 0, 1); this.mat.color.setScalar(lit); this.backMat.color.setScalar(lit); /* nearer the window in the hand */ this.sh.mat.uniforms.uAlpha.value = 1 - smooth(0, .12, this.a.x);
    this.ix1.count = up ? this.ctx.index.ne + this.ctx.index.nb : this.ctx.index.ne; if (this.tape) this.tape.geo.setDrawRange(0, up ? Infinity : this.tape.half); // backs exist only in the air
    const change = moved || this.dirty || lift || t || fl || pe || ab || force; if (change) this.bend(); this.dirty = false;
    return change || tl;
  }
  // ray against the sheet (plane + local bend); returns distance or -1
  ray(r) {
    if (!this.vis) return -1; _m.copy(this.group.matrix).invert(); _v.copy(r.origin).applyMatrix4(_m); _v2.copy(r.direction).transformDirection(_m); if (Math.abs(_v2.z) < 1e-4) return -1;
    let z = this.th, t = 0; for (let k = 0; k < 2; k++) { t = (z - _v.z) / _v2.z; ONE[0] = _v.x + _v2.x * t; ONE[1] = _v.y + _v2.y * t; if (k === 0 && Math.abs(ONE[0]) < this.hw && Math.abs(ONE[1]) < this.hh) z = this.near(ONE[0], ONE[1]); }
    return t > 0 && Math.abs(ONE[0]) <= this.hw && Math.abs(ONE[1]) <= this.hh ? t : -1;
  }
  near(x, y) { const i = Math.round((x / this.hw + 1) / 2 * (NX - 1)), j = Math.round((1 - y / this.hh) / 2 * (NY - 1)); return this.pos[(j * NX + i) * 3 + 2]; }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.backMat.dispose(); this.tape?.dispose(); this.sh.geo.dispose(); this.sh.mat.dispose(); this.ctx.scene.remove(this.group, this.sh.mesh); if (this.airSh) { this.airSh.geometry.dispose(); this.airSh.material.dispose(); this.ctx.scene.remove(this.airSh); } }
}
const ONE = new Float32Array(2);

// ---------------------------------------------------------------- moving polaroids
class Clip {
  constructor(print, url, onFrame) {
    const v = this.v = document.createElement('video'); v.muted = v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.loop = true; v.preload = 'none'; v.src = url;
    this.p = print; this.want = false; this.fail = false; this.mix = 0; this.tex = null; this.fresh = false; this.onFrame = onFrame;
    const tick = () => { this.fresh = true; if (this.want) this.arm(); }; this.arm = () => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(tick) : 0; v.onerror = () => { this.fail = true; };
  }
  set(on) {
    on = on && !this.fail; if (on === this.want) return; this.want = on;
    if (!on) { this.v.pause(); return; } this.v.preload = 'auto'; this.arm(); const pr = this.v.play(); if (pr) pr.catch(() => { if (this.want) this.want = false; });
  }
  step(dt) {
    const v = this.v, live = this.want && v.readyState >= 2 && v.currentTime > 0; if (live && !this.tex) { this.tex = new THREE.VideoTexture(v); this.tex.colorSpace = THREE.NoColorSpace; this.p.mat.userData.u.uVideo.value = this.tex; }
    const to = live ? 1 : this.want ? this.mix : 0, was = this.mix; this.mix += clamp(to - this.mix, -dt * 2.2, dt * 2.2); this.p.mat.userData.u.uVid.value = this.tex ? smooth(0, 1, this.mix) : 0;
    const f = this.fresh || (live && !v.requestVideoFrameCallback); this.fresh = false; return this.p.vis && (f || was !== this.mix);
  }
  dispose() { this.want = false; this.v.pause(); this.v.removeAttribute('src'); this.v.load(); this.tex?.dispose(); }
}

// ---------------------------------------------------------------- public
export const photoFiles = (P, id) => Promise.all(['albedo', 'normal', 'height', 'rough'].map(k => loadImage(`${P}${id}-${k}.webp`)));
export async function createPolaroids({ scene, camera, renderer, book, layout = 'wide', assetsBase = 'assets/', reducedMotion = false, first }) {
  // `first`: only make the prints of that spread now, and the others in loadRest(). Without it everything is made at once.
  const M = assetsBase + 'maps/', P = assetsBase + 'photos/', max = renderer.capabilities.getMaxAnisotropy(), aniso = Math.min(GFX.aniso, max);
  const [, back, tapes] = await Promise.all([fontsReady(), loadImage(P + 'polaroid-back.webp'),
    Promise.all([1, 2, 3].map(async i => { const [a, n] = await Promise.all([loadImage(`${M}tape-${i}.webp`), loadImage(`${M}tape-${i}-normal.webp`)]); return { map: texFrom(a, { srgb: true, aniso }), normal: texFrom(n, { aniso }) }; }))]);
  for (const t of tapes) for (const x of [t.map, t.normal]) if (x) renderer.initTexture(x);
  const backMat = new THREE.MeshStandardMaterial({ map: texFrom(back, { srgb: true, aniso }), roughness: .55, color: back ? 0xffffff : 0xefeae0 }), clear = clearMask();
  const ctx = { scene, camera, renderer, book, layout, index: sheetIndex(), tapes, backMat, clear }, prints = [], byId = new Map(), clips = [], k = layout === 'tall' ? 1.25 : 1.45;
  async function make(d, i, calm) {
    const [al, nm, hg, rg] = await photoFiles(P, d.id); await calm?.(); const tex = { albedo: texFrom(captionCanvas(al, d.cap, k, freeSpan(d, i, layout, book.H)), { srgb: true, aniso }), normal: texFrom(nm, { aniso }), rough: texFrom(rg, { aniso: 2 }), height: hg };
    const p = new Print(ctx, d, tex, i); p.tex = tex; p.settle(prints.filter(q => q.page === d.page)); prints.push(p); byId.set(d.id, p); for (const t of [tex.albedo, tex.normal, tex.rough]) if (t) renderer.initTexture(t);
    tex.albedo.image.width = tex.albedo.image.height = 1; // the graphics chip has it now; phones allow only so much canvas memory
    if (d.video) clips.push(new Clip(p, `${assetsBase}video/${d.video}.mp4`));
    if (calm) { if (!reducedMotion && book.pageVisible(d.page)) p.hov.x = .07; playing(); } // arrives late: it is laid down on the page
    arrived.get(d.id)?.r();
  }
  let held = null, hover = null, spread = book.spread ?? 0, nx = 0, ny = 0; let moving = false, stirT = -1e4; const waits = [], arrived = new Map(), later = [];
  PHOTOS.forEach((d, i) => { let r; const p = new Promise(q => { r = q; }); arrived.set(d.id, { p, r }); if (first !== undefined && d.page >> 1 !== first) later.push([d, i]); });
  for (const [i, d] of PHOTOS.entries()) if (first === undefined || d.page >> 1 === first) photoFiles(P, d.id);
  // Starting a clip costs a phone a few frames, so they wait for the page to land and then start one by one.
  let startT = 0; const wanted = c => !reducedMotion && !document.hidden && (held === c.p.id || (c.p.page >> 1) === spread);
  const startNext = () => { startT = 0; const c = clips.find(q => !q.want && !q.fail && wanted(q)); if (!c) return; if (!book.flipping) c.set(true); if (book.flipping || clips.some(q => !q.want && !q.fail && wanted(q))) startT = setTimeout(startNext, 180); };
  const playing = () => { for (const c of clips) if (!wanted(c)) c.set(false); else if (held === c.p.id) c.set(true); startT ||= setTimeout(startNext, 60); };
  document.addEventListener('visibilitychange', playing);
  for (const [i, d] of PHOTOS.entries()) if (first === undefined || d.page >> 1 === first) await make(d, i);
  playing();
  const aim = () => { const p = byId.get(held); if (p) { p.ty.to = nx * .34; p.tx.to = -ny * .28; } };
  const settled = p => new Promise(r => waits.push({ p, to: p.a.to, r }));
  function release(p) { p.a.to = 0; p.flip.to = 0; p.tx.to = p.ty.to = 0; if (reducedMotion) { for (const s of [p.a, p.b, p.flip, p.tx, p.ty, p.peel, p.hov, p.rise]) s.snap(0); p.dirty = true; } }
  const api = {
    get held() { return held; }, prints, whenReady: id => arrived.get(id)?.p,
    /** The other prints, one at a time and nearest spread first. `calm` resolves when nothing is moving. */
    async loadRest(calm) {
      for (const [d] of later) photoFiles(P, d.id);
      while (later.length) { let b = 0; later.forEach(([d], i) => { if (Math.abs((d.page >> 1) - spread) < Math.abs((later[b][0].page >> 1) - spread)) b = i; }); const [d, i] = later.splice(b, 1)[0]; try { await make(d, i, calm); } catch (e) { console.error('print', d.id, e); } }
    },
    get stirring() { return !held && performance.now() - stirT < 1600; }, // only the small hint movement, not worth a softer picture
    get moving() { return moving; }, // true while a print itself moves; a playing clip does not count
    update(dt) {
      dt = Math.min(dt || 0, .05); let on = false;
      if (hover && !held) { const p = byId.get(hover); _v.setFromMatrixPosition(p.patch.frame).project(camera); p.tilt.to = clamp((nx - _v.x) * 2.2, -1, 1) * .022; }
      for (const p of prints) on = p.step(dt) || on; moving = on; for (const c of clips) on = c.step(dt) || on;
      for (let i = waits.length - 1; i >= 0; i--) { const w = waits[i]; if (w.p.a.to !== w.to || Math.abs(w.p.a.x - w.to) < .02) { waits.splice(i, 1); w.r(); } }
      return on;
    },
    raycast(rc) {
      if (held) { const p = byId.get(held); return p.ray(rc.ray) >= 0 ? p.hit : null; }
      for (let i = prints.length - 1; i >= 0; i--) { const p = prints[i]; if (p.a.x < .3 && p.vis && p.group.matrix.elements[10] > .5 && p.ray(rc.ray) >= 0) return p.hit; } return null;
    },
    setHover(id) {
      if (id === hover) return; const o = byId.get(hover); hover = id; if (o) { o.hov.to = 0; o.tilt.to = 0; for (const q of o.above) q.rise.to = q.hov.to = 0; }
      const p = byId.get(id); if (p && !held && !reducedMotion) { p.hov.to = p.above.length ? .034 : .062; for (const q of p.above) { q.rise.to = .030; q.hov.to = .012; } } // lifting one lifts what lies on it
    },
    /** A small stir, to show that a print can be picked up. */
    nudge(id) { const p = byId.get(id); if (!p || held || hover === id || reducedMotion) return; stirT = performance.now(); p.hov.to = .05; p.tilt.to = .022; setTimeout(() => { if (hover !== id && held !== id) p.tilt.to = -.016; }, 260); setTimeout(() => { if (hover !== id && held !== id) { p.hov.to = 0; p.tilt.to = 0; } }, 560); },
    // Pick up; calling it again on the held print turns it over.
    pickUp(id) {
      const p = byId.get(id); if (!p) return Promise.resolve(); if (held === id) return api.flip(); if (held) release(byId.get(held));
      api.setHover(null); held = id; p.a.to = 1; if (!reducedMotion) for (const q of p.above) q.hov.v += .5; aim(); playing();
      if (reducedMotion) { p.a.snap(1); p.b.snap(1); p.peel.snap(1); p.tx.x = p.tx.to; p.ty.x = p.ty.to; p.dirty = true; } return settled(p);
    },
    flip() { const p = byId.get(held); if (!p) return Promise.resolve(); p.flip.to = p.flip.to ? 0 : 1; if (reducedMotion) p.flip.snap(p.flip.to); return Promise.resolve(); },
    get flipped() { const p = byId.get(held); return !!p && p.flip.to === 1; },
    putDown() { const p = byId.get(held); held = null; if (!p) return Promise.resolve(); release(p); playing(); return settled(p); },
    onPointer(x, y) { nx = clamp(x, -1, 1); ny = clamp(y, -1, 1); aim(); },
    spreadChanged(s) { spread = s; playing(); },
    dispose() { clearTimeout(startT); document.removeEventListener('visibilitychange', playing); for (const c of clips) c.dispose(); for (const p of prints) { p.dispose(); for (const t of [p.tex.albedo, p.tex.normal, p.tex.rough]) t?.dispose(); } for (const t of tapes) { t.map?.dispose(); t.normal?.dispose(); } backMat.map?.dispose(); backMat.dispose(); clear.dispose(); }
  };
  return api;
}
