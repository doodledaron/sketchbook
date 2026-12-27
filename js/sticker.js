// "show, don't tell." as a die-cut vinyl sticker: stuck flat to the bent page, with one corner that never quite stayed down.
// Everything is drawn here from the site's own font, so there is no picture to download.
import * as THREE from 'three';
import { STICKER, COLORS, FONTS } from './content.js';
import { GFX } from './quality.js';
import { EPS, PagePatch, Spring, clamp, fontsReady, gridIndex, normals, photoMaterial, smooth, texFrom } from './polaroids.js';

const NX = 81, NY = 57, RIM = '#FFFBF2', PAD = 1.3, R0 = .026;          // height / width, grid
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function draw(W, A) {
  const H = Math.round(W * A), c = canvas(W, H), g = c.getContext('2d'), [a, b] = STICKER.text, f = s => `900 ${s}px "${FONTS.sans}"`;
  g.textBaseline = 'alphabetic'; g.lineJoin = g.lineCap = 'round'; if ('letterSpacing' in g) g.letterSpacing = `${-W * .008}px`;
  g.font = f(100); const s2 = 100 * W * .665 / g.measureText(b).width, s1 = s2 * 1.34, x2 = W * .15, y2 = H * .755, x1 = W * .155, y1 = y2 - s2 * .98;
  const words = fn => { g.font = f(s1); g[fn](a, x1, y1); g.font = f(s2); g[fn](b, x2, y2); };
  const blob = (col, lw) => { g.strokeStyle = g.fillStyle = col; g.lineWidth = lw; words('strokeText'); g.beginPath(); g.moveTo(x1 + s1 * .3, y1 - s1 * .2); g.lineTo(x2 + W * .5, y2 - s2 * .5); g.stroke(); };
  blob(RIM, W * .185); blob(COLORS.pink, W * .135);
  g.fillStyle = COLORS.blue; g.globalAlpha = .9; g.save(); g.translate(W * .007, W * .008); words('fillText'); g.restore(); g.globalAlpha = 1; // second ink, a touch off
  g.fillStyle = RIM; words('fillText');
  // the o of "show" is an eye
  g.font = f(s1); const ox = x1 + g.measureText(a.slice(0, 2)).width, ow = g.measureText('o').width, ex = ox + ow * .485, ey = y1 - s1 * .245, r = ow * .43;
  g.fillStyle = RIM; g.beginPath(); g.ellipse(ex, ey, r, r * 1.02, 0, 0, 7); g.fill(); g.fillStyle = COLORS.blue; g.beginPath(); g.arc(ex + r * .14, ey + r * .06, r * .62, 0, 7); g.fill();
  g.fillStyle = RIM; g.beginPath(); g.arc(ex - r * .08, ey - r * .2, r * .2, 0, 7); g.fill(); g.beginPath(); g.arc(ex + r * .36, ey + r * .3, r * .09, 0, 7); g.fill();
  return c;
}
// the round seal on the first page: wavy edge, a little polaroid, three lines
function drawSeal(W, A, def) {
  const H = Math.round(W * A), c = canvas(W, H), g = c.getContext('2d'), [t1, t2, t3] = def.text, x = W / 2; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const spaced = v => { if ('letterSpacing' in g) g.letterSpacing = `${v}px`; };
  const line = (font, t, w, y) => { g.font = font(100); g.font = font(100 * W * w / g.measureText(t).width); g.fillText(t, x, H * y); }, sans = s => `900 ${s}px "${FONTS.sans}"`, hand = s => `400 ${s}px "${FONTS.hand}"`;
  const seal = (r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i <= 240; i++) { const a = i / 240 * 6.2832, q = W * r * (1 + .028 * Math.cos(a * 16)); g.lineTo(x + Math.cos(a) * q, H / 2 + Math.sin(a) * q); } g.closePath(); g.fill(); };
  seal(.465, RIM); seal(.425, COLORS.pink);
  const p = W * .15; g.save(); g.translate(x, H * .25); g.rotate(-.12); g.lineWidth = p * .09; g.strokeStyle = COLORS.blue; g.fillStyle = RIM; g.beginPath(); g.rect(-p / 2, -p * .58, p, p * 1.16); g.fill(); g.stroke(); g.fillStyle = COLORS.pink; g.fillRect(-p * .34, -p * .42, p * .68, p * .62); g.restore();
  g.fillStyle = RIM; spaced(-W * .005); line(sans, t1, .36, .5); line(sans, t2, .56, .665); spaced(0); line(hand, t3, .46, .8);
  return c;
}
function blur(src, w, h, r) { // three box passes; canvas filters are missing on iPhones
  let a = src, b = new Float32Array(w * h);
  for (let pass = 0; pass < 6; pass++) { const hz = pass % 2 === 0, n = hz ? w : h, m = hz ? h : w, st = hz ? 1 : w, ln = hz ? w : 1;
    for (let j = 0; j < m; j++) { let s = 0; const o = j * ln; for (let i = -r; i <= r; i++) s += a[o + clamp(i, 0, n - 1) * st];
      for (let i = 0; i < n; i++) { b[o + i * st] = s / (2 * r + 1); s += a[o + Math.min(n - 1, i + r + 1) * st] - a[o + Math.max(0, i - r) * st]; } }
    a = a === src ? b : a; if (pass === 0) b = new Float32Array(w * h); else { const t = b; if (a !== t) { b = a; a = t; } } }
  return a;
}
function maps(art, A) {
  const w = 512, h = Math.round(w * A), c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(art, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data, al = new Float32Array(w * h); for (let i = 0; i < al.length; i++) al[i] = px[i * 4 + 3] / 255;
  const t = blur(al.slice(), w, h, 2), s1 = blur(al.slice(), w, h, 3), s2 = blur(al.slice(), w, h, 9), hgt = new Float32Array(w * h);
  for (let j = 0, i = 0; j < h; j++) for (let x = 0; x < w; x++, i++) { // rounded cut edge, one trapped air bubble, one soft wrinkle, faint orange peel
    const u = x / w, v = j / w, d = Math.hypot((u - .70) / .034, (v - .235) / .026), q = (u - .30) * .5 + (v - .50) * .866;
    hgt[i] = t[i] * 2.2 + 1.5 * Math.exp(-d * d * d) + .9 * Math.exp(-(q * q) / .00012) * smooth(.42, .12, Math.abs(u - .22)) + .014 * Math.sin(x * .37 + Math.sin(j * .21) * 2) * Math.sin(j * .33 + Math.sin(x * .17) * 2); }
  const N = g.createImageData(w, h), S = g.createImageData(w, h);
  for (let j = 0, i = 0; j < h; j++) for (let x = 0; x < w; x++, i++) {
    const X = (hgt[i - (x > 0)] - hgt[i + (x < w - 1)]) * .9, Y = (hgt[j < h - 1 ? i + w : i] - hgt[j > 0 ? i - w : i]) * .9, m = 127 / Math.hypot(X, Y, 1), o = i * 4;
    N.data[o] = 128 + X * m; N.data[o + 1] = 128 + Y * m; N.data[o + 2] = 128 + m; N.data[o + 3] = 255; S.data[o] = s1[i] * 255; S.data[o + 1] = s2[i] * 255; S.data[o + 3] = 255; }
  const n = canvas(w, h), s = canvas(w, h); n.getContext('2d').putImageData(N, 0, 0); s.getContext('2d').putImageData(S, 0, 0); return { n, s, al, w, h };
}

export async function createSticker({ scene, renderer, book, layout = 'wide', reducedMotion = false, calm, def = STICKER }) {
  const A = def.a || .70;
  await fontsReady(); await calm?.();
  const L = def[layout] || def.wide, w = L.w, hw = w / 2, hh = w * A / 2, n = NX * NY, aniso = Math.min(GFX.aniso, renderer.capabilities.getMaxAnisotropy());
  const art = (def.seal ? drawSeal : draw)(GFX.tier === 'light' ? 768 : 1024, A, def), M = maps(art, A), ro = canvas(4, 4), rg = ro.getContext('2d'); rg.fillStyle = 'rgb(0,98,0)'; rg.fillRect(0, 0, 4, 4); await calm?.();
  const tex = { albedo: texFrom(art, { srgb: true, aniso }), normal: texFrom(M.n, { aniso }), rough: texFrom(ro, { aniso: 1 }) }, shade = texFrom(M.s, { aniso: 2 });
  for (const t of [tex.albedo, tex.normal, tex.rough, shade]) renderer.initTexture(t);

  const patch = new PagePatch(book, def.page, L.x, L.y, L.rot, hw * 1.4, hh * 1.4), xy = new Float32Array(n * 2), uv = new Float32Array(n * 2), S = new Float32Array(n);
  // the loose corner: everything past a slanted line rolls up around a small cylinder
  const pa = L.peel * Math.PI / 180, px = Math.cos(pa), py = Math.sin(pa); let far = -9;
  for (let j = 0; j < M.h; j += 3) for (let i = 0; i < M.w; i += 3) if (M.al[j * M.w + i] > .5) far = Math.max(far, (i / M.w - .5) * px + (.5 - j / M.h) * A * py);
  for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++, k++) { const u = i / (NX - 1), v = j / (NY - 1); xy[k * 2] = (u - .5) * w; xy[k * 2 + 1] = (.5 - v) * 2 * hh; uv[k * 2] = u; uv[k * 2 + 1] = 1 - v; S[k] = (u - .5) * px + (.5 - v) * A * py - far + L.len; }
  const g0 = gridIndex(NX, NY), tri = []; for (let i = 0; i < g0.length; i += 3) tri.push([g0[i], g0[i + 1], g0[i + 2]]); tri.sort((a, b) => S[a[0]] + S[a[1]] + S[a[2]] - S[b[0]] - S[b[1]] - S[b[2]]); // the roll is drawn last, over the flat part
  const idx = tri.flat(), attr = (g, k, a, s) => { g.setAttribute(k, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage)); return a; };
  const geo = new THREE.BufferGeometry(), sGeo = new THREE.BufferGeometry(); for (const g of [geo, sGeo]) { g.setIndex(idx); g.setAttribute('uv', new THREE.BufferAttribute(g === geo ? uv : uv.map(v => (v - .5) * PAD + .5), 2)); } // the shadow sheet is a little larger, so its soft edge has room
  const pos = attr(geo, 'position', new Float32Array(n * 3), 3), nor = attr(geo, 'normal', new Float32Array(n * 3), 3), sPos = attr(sGeo, 'position', new Float32Array(n * 3), 3), sL = attr(sGeo, 'aL', new Float32Array(n), 1);

  const mat = photoMaterial(tex, null); mat.side = THREE.DoubleSide; mat.forceSinglePass = true; mat.transparent = true; mat.alphaTest = .02; mat.normalScale.set(1, 1); if (GFX.coat) { mat.clearcoat = .4; mat.clearcoatRoughness = .24; }
  const photo = mat.onBeforeCompile; mat.onBeforeCompile = q => { photo(q); q.fragmentShader = q.fragmentShader
    .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n if(!gl_FrontFacing) diffuseColor.rgb=vec3(.86,.83,.77);')           // the backing: plain, matte
    .replace('float gm=', 'if(!gl_FrontFacing) ro=1.; float gm='); };
  mat.customProgramCacheKey = () => 'sticker-1';
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 3; mesh.receiveShadow = true;
  const c = Math.cos(L.rot * Math.PI / 180), s = Math.sin(L.rot * Math.PI / 180), dx = .62 * c + .78 * s, dy = .62 * s - .78 * c;
  const sMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -.5, polygonOffsetUnits: -2,
    uniforms: { uT: { value: shade }, uD: { value: new THREE.Vector2(dx, dy / A) } },
    vertexShader: 'attribute float aL; varying vec2 vU; varying float vL; void main(){ vU=uv; vL=aL; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `precision highp float; varying vec2 vU; varying float vL; uniform sampler2D uT; uniform vec2 uD;
      void main(){ float l=smoothstep(-.03,.03,vL), gone=1.-smoothstep(.02,.085,vL); /* past the fold there is only the shade of the roll */ float a=(.40*(1.-l)*texture2D(uT,vU-uD*.006).r+mix(.14,.42,l)*texture2D(uT,vU-uD*mix(.012,.02,l)).g)*gone; gl_FragColor=vec4(.165,.11,.133,a);
      #include <colorspace_fragment>
      }` });
  const under = new THREE.Mesh(sGeo, sMat), group = new THREE.Group(); under.renderOrder = 1; mesh.frustumCulled = under.frustumCulled = false;
  group.matrixAutoUpdate = false; group.visible = false; group.add(under, mesh); scene.add(group);

  const sxy = xy.map(v => v * PAD), bind = patch.bind(xy), sBind = patch.bind(sxy), lift = new Spring(0, 3.6, .42); let vis = false, dirty = true;
  // the shake: a flick that dies away, as if the page had been tapped, at uneven gaps so it does not tick like a clock
  const turn = new THREE.Matrix4(), still = def.shake && !reducedMotion ? 0 : 99; let shakes = still, gap = 1.1, age = 9, power = 0, angle = 0;
  function shake(dt) {
    if (shakes < 14 && (gap -= dt) < 0) { shakes++; age = 0; power = .05 + Math.random() * .02; gap = 3.2 + Math.random() * 1.8; lift.v += 3.2; }
    if (age > 1.5) return false; age += dt; angle = age > 1.5 ? 0 : power * Math.sin(age * 25) * Math.exp(-age * 3.4) * smooth(0, .06, age); return true;
  }
  return {
    group, calmDown() { shakes = 99; },
    update(dt) {
      dt = Math.min(dt || 0, .05); const v = book.pageVisible(def.page) && patch.cover() > .10;
      if (v !== vis) { vis = v; dirty = true; } if (!v) { const was = group.visible; group.visible = false; return was; }
      const moved = patch.update(dt, dirty); if (!reducedMotion && moved && patch.speed > .4) lift.v += clamp(patch.speed, 0, 3) * dt * 5;   // the loose corner flaps when the page turns
      const sh = !document.hidden && !book.flipping && shake(dt), run = lift.step(dt) || sh; group.visible = patch.frame.elements[10] > .03; if (!moved && !run && !dirty) return false; dirty = false;
      const R = patch.eval(bind), Q = patch.eval(sBind), top = L.curl * clamp(1 - lift.x, .35, 1.12), arc = R0 * top;
      for (let k = 0, i = 0; k < n; k++, i += 3) {
        let x = xy[k * 2] + R[i], y = xy[k * 2 + 1] + R[i + 1], z = 0; const q = S[k];
        if (q > 0) { const a = Math.min(q, arc) / R0, st = Math.max(0, q - arc), m = (R0 * Math.sin(a) + st * Math.cos(a) - q) * w; x += px * m; y += py * m; z = (R0 * (1 - Math.cos(a)) + st * Math.sin(a)) * w; }
        const e = R[i + 2] + EPS + w * .0025; pos[i] = x; pos[i + 1] = y; pos[i + 2] = e + z;
        sPos[i] = sxy[k * 2] + Q[i]; sPos[i + 1] = sxy[k * 2 + 1] + Q[i + 1]; sPos[i + 2] = Q[i + 2] + EPS * .45; sL[k] = (S[k] + far - L.len) * PAD - far + L.len;
      }
      normals(pos, nor, NX, NY); for (const a of [geo.attributes.position, geo.attributes.normal, sGeo.attributes.position, sGeo.attributes.aL]) a.needsUpdate = true;
      group.matrix.copy(patch.frame); if (angle) group.matrix.multiply(turn.makeRotationZ(angle)); group.matrixWorldNeedsUpdate = true; return true;
    }
  };
}
