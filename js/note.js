// The folded "Fun facts" note on page 13: one sheet folded in thirds, rolled shut.
// The top panel is taped to the page. Middle and bottom panels are one continuous strip whose side profile is
// integrated from fold angles, so folds are round, paper keeps its length and panels bow while they swing.
import * as THREE from 'three';
import { FACTS, FONTS, COLORS } from './content.js';
import { PagePatch, Spring, Tape, clamp, smooth, loadImage, texFrom, fontsReady, shadowMaterial, gridIndex, normals } from './polaroids.js';

const NX = 13, ROWS = 73, FINE = 6;      // rows along the sheet, integration steps per row
const EPS = .0014, PI = Math.PI;

function wrap(g, text, max) { const out = []; let l = ''; for (const w of text.split(' ')) { const t = l ? l + ' ' + w : w; if (g.measureText(t).width > max && l) { out.push(l); l = w; } else l = t; } out.push(l); return out; }

function paper(W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#EDE1CC'; g.fillRect(0, 0, W, H);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; // sparse fibres, very low contrast
  for (let i = 0; i < 420; i++) { const x = r() * W, y = r() * H, a = r() * 6.28, l = 3 + r() * 10; g.strokeStyle = r() > .5 ? 'rgba(120,92,52,.10)' : 'rgba(255,252,240,.22)'; g.lineWidth = .7 + r() * .6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .6 + r() * 3, y + Math.sin(a) * l * .6, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  return { c, g, r };
}
function wear(g, r, W, y, back) { // the fold rubbed a little paler, with tiny broken fibres
  const s = g.createLinearGradient(0, y - 9, 0, y + 9), hi = back ? .42 : .20; s.addColorStop(0, 'rgba(255,250,236,0)'); s.addColorStop(.5, `rgba(255,250,236,${hi})`); s.addColorStop(1, 'rgba(255,250,236,0)'); g.fillStyle = s; g.fillRect(0, y - 9, W, 18);
  if (!back) { g.fillStyle = 'rgba(120,96,60,.16)'; g.fillRect(0, y - .7, W, 1.4); }
  g.fillStyle = 'rgba(255,252,242,.55)'; for (let x = 0; x < W; x += 3 + r() * 16) if (r() > .45) g.fillRect(x, y - 1.6 + r() * 2.4, 1 + r() * 5, 1 + r() * 1.2);
}

export async function createNote({ scene, book, layout = 'wide', assetsBase = 'assets/', reducedMotion = false, calm }) {
  const L = FACTS[layout] || FACTS.wide, tall = layout === 'tall', w = L.w, H = book.H, ph = w * (tall ? .312 : .262), pb = ph * .945, pc = ph * .925, LEN = ph + pb + pc; // panels shrink so they nest
  const M = assetsBase + 'maps/', [, nImg, tImg, tN] = await Promise.all([fontsReady(), loadImage(M + 'note-normal.webp'), loadImage(M + 'tape-2.webp'), loadImage(M + 'tape-2-normal.webp')]); await calm?.();
  // ---- printed sides
  const W = 1200, HH = Math.round(W * LEN / w), f = paper(W, HH), b = paper(W, HH), y1 = HH * ph / LEN, y2 = HH * (ph + pb) / LEN;
  wear(f.g, f.r, W, y1, false); wear(f.g, f.r, W, y2, false); wear(b.g, b.r, W, HH - y1, true); wear(b.g, b.r, W, HH - y2, true);
  {
    const g = f.g, x = W * .075, mw = W * .85; g.textBaseline = 'alphabetic'; g.fillStyle = COLORS.pinkInk; let fs = y1 * .46; g.font = `${fs}px "${FONTS.hand}"`; g.save(); g.translate(x, y1 * .56); g.rotate(-.018); g.fillText(FACTS.title, 0, 0); g.restore();
    fs = W * (tall ? .0535 : .0385); g.fillStyle = COLORS.ink; let lines, gap, lh;
    const top = y1 * .76, room = HH * .965 - top;
    do { g.font = `500 ${fs}px "${FONTS.sans}"`; lines = FACTS.list.map(t => { let l = wrap(g, t, mw); for (let m = mw * .96; l.length === 2 && m > mw * .5; m *= .96) { const q = wrap(g, t, m); if (q.length > 2) break; l = q; } return l; }); /* even line breaks, no lone words */ lh = fs * 1.26; const n = lines.reduce((a, l) => a + l.length, 0); gap = (room - n * lh) / FACTS.list.length; if (gap > fs * .5) break; fs *= .97; } while (fs > 20);
    gap = Math.min(gap, fs * 1.25); let y = top + fs * .9;
    lines.forEach((ls, i) => { ls.forEach(l => { g.fillText(l, x, y); y += lh; }); if (i < lines.length - 1) { g.strokeStyle = 'rgba(194,58,80,.55)'; g.lineWidth = 2.6; g.lineCap = 'round'; const q = y - lh * .74 + gap * .52; g.beginPath(); g.moveTo(x, q); g.bezierCurveTo(x + mw * .2, q - 3, x + mw * .5, q + 4, x + mw * (.70 + .2 * f.r()), q - 1); g.stroke(); } y += gap; });
  }
  {
    // Back of the middle panel = cover when shut. Drawn upright for the shut state (texture row = distance from the sheet's bottom).
    const g = b.g, cy = (HH - y2 + HH - y1) / 2, bh = y2 - y1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = COLORS.pinkInk; g.font = `${bh * .60}px "${FONTS.hand}"`; g.save(); g.translate(W * .5, cy - bh * .08); g.rotate(-.022); g.fillText(FACTS.title, 0, 0); g.restore();
    g.fillStyle = COLORS.ink; g.font = `${bh * .27}px "${FONTS.hand}"`; g.save(); g.translate(W * .56, cy + bh * .29); g.rotate(-.022); g.fillText(FACTS.hint, 0, 0); g.restore();
  }
  // ---- sheet
  const patch = new PagePatch(book, FACTS.page, L.x + w / 2, L.y + LEN / 2 / H, tall ? -.9 : -1.2, w * .60, LEN * .60), hw = w / 2, top = LEN / 2;
  const n = NX * ROWS, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), uvB = new Float32Array(n * 2), geo = new THREE.BufferGeometry(), s1 = ph, s2 = ph + pb;
  // rows bunch up around the folds
  const S = new Float32Array(ROWS); { const seg = [[0, s1 - .02, 14], [s1 - .02, s1 + .02, 16], [s1 + .02, s2 - .012, 12], [s2 - .012, s2 + .012, 16], [s2 + .012, LEN, 14]]; let k = 0; for (const [a, e, m] of seg) for (let i = 0; i < m; i++) S[k++] = a + (e - a) * i / m; S[k] = LEN; }
  for (let j = 0, k = 0; j < ROWS; j++) for (let i = 0; i < NX; i++, k++) { const u = i / (NX - 1), v = 1 - S[j] / LEN; uv[k * 2] = u; uv[k * 2 + 1] = v; uvB[k * 2] = u; uvB[k * 2 + 1] = 1 - v; }
  const dyn = a => new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage), ix = gridIndex(NX, ROWS);
  geo.setIndex(ix); geo.setAttribute('position', dyn(pos)); geo.setAttribute('normal', dyn(nor)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const geoB = new THREE.BufferGeometry(), norB = new Float32Array(n * 3); geoB.setIndex(gridIndex(NX, ROWS, true)); geoB.setAttribute('position', geo.attributes.position); geoB.setAttribute('normal', dyn(norB)); geoB.setAttribute('uv', new THREE.BufferAttribute(uvB, 2));
  const tf = texFrom(f.c, { srgb: true }), tb = texFrom(b.c, { srgb: true }), tn = texFrom(nImg), ns = new THREE.Vector2(.75, .75);
  const mf = new THREE.MeshStandardMaterial({ map: tf, normalMap: tn, normalScale: ns, roughness: .93, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 }), mb = new THREE.MeshStandardMaterial({ map: tb, normalMap: tn, normalScale: ns, roughness: .93, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });
  for (const [m, t] of [[mf, tf], [mb, tb]]) { m.emissiveMap = t; m.emissive.setScalar(.13); m.color.setScalar(.86); } // light passes through thin paper
  const front = new THREE.Mesh(geo, mf), back = new THREE.Mesh(geoB, mb), group = new THREE.Group(); front.frustumCulled = back.frustumCulled = false; front.receiveShadow = back.receiveShadow = true; group.matrixAutoUpdate = false; group.add(front, back); scene.add(group);
  const tape = new Tape({ tex: texFrom(tImg, { srgb: true }), nrm: texFrom(tN), w: w * .27, h: w * .078, x: w * .03, y: top, ang: .035, unit: w }); group.add(tape.mesh);
  const tb2 = patch.bind(tape.xy);
  // ---- light contact shadow; follows the sheet's current outline
  const SX = 14, SY = 22, sn = SX * SY, sxy = new Float32Array(sn * 2), sl = new Float32Array(sn), sp = new Float32Array(sn * 3), sg = new THREE.BufferGeometry(), half = new THREE.Vector2(hw, LEN / 2); sg.setIndex(gridIndex(SX, SY)); sg.setAttribute('position', dyn(sp)); sg.setAttribute('aP', new THREE.BufferAttribute(sxy, 2).setUsage(THREE.DynamicDrawUsage)); sg.setAttribute('aLift', new THREE.BufferAttribute(sl, 1).setUsage(THREE.DynamicDrawUsage));
  const sm = shadowMaterial(half, w * .8, .62, -.78), sh = new THREE.Mesh(sg, sm); sh.frustumCulled = false; sh.renderOrder = 1; sh.matrixAutoUpdate = false; scene.add(sh);
  // binding weights are recomputed per row because rows travel over the page while unfolding
  const W16 = new Float32Array(16), I16 = new Uint16Array(16), R3 = [0, 0, 0];
  const res = (x, y) => { patch.weights(x, y, I16, W16, 0); let a = 0, c = 0, d = 0; for (let j = 0; j < 16; j++) { const q = W16[j], i = I16[j]; a += q * patch.res[i]; c += q * patch.res[i + 1]; d += q * patch.res[i + 2]; } R3[0] = a; R3[1] = c; R3[2] = d; };

  const A = new Spring(0, .95, .50), B = new Spring(0, 1.05, .52), hov = new Spring(0, 3, .55), PY = new Float32Array(ROWS), PZ = new Float32Array(ROWS);
  let open = false, dirty = true, vis = false, force = null; const waits = [];
  const bump = (s, c, r) => { const t = clamp((s - c) / r * .5 + .5, 0, 1); return t * t * (3 - 2 * t); };
  function profile() {
    // Shut angles stop a little short of flat and open angles stop a little early: springy paper.
    const a = clamp(A.x, -.05, 1.1), c = clamp(B.x, -.05, 1.1), th1 = Math.min(PI * .992, (PI - .035) * (1 - a) + .075 * a - hov.x * .20), th2 = Math.min(PI * .994, (PI - .02) * (1 - c) + .10 * c);
    const r1 = .0075, r2 = .0032, k1 = clamp(-A.v * .30, -.5, .5) / pb, k2 = clamp(-(A.v * .30 + B.v * .34), -.7, .7) / pc; // bow from air drag
    let y = top, z = 0, s = 0, j = 0; PY[0] = y; PZ[0] = 0;
    for (j = 1; j < ROWS; j++) {
      const h = (S[j] - S[j - 1]) / FINE;
      for (let q = 0; q < FINE; q++) { const m = s + h * .5, u1 = clamp((m - s1) / pb, 0, 1), u2 = clamp((m - s2) / pc, 0, 1), an = th1 * bump(m, s1, r1) + th2 * bump(m, s2, r2) + k1 * pb * (u1 - .5) * (m > s1 && m < s2 ? 1 : 0) + k2 * pc * (u2 - .5) * (m > s2 ? 1 : 0) + .05 * Math.sin(clamp(m / s1, 0, 1) * PI) * .3; y -= Math.cos(an) * h; z += Math.sin(an) * h; s += h; }
      PY[j] = y; PZ[j] = Math.max(0, z);
    }
  }
  function build() {
    profile(); let lo = top, li = 0; for (let j = 0; j < ROWS; j++) if (PY[j] < lo) { lo = PY[j]; li = j; }
    for (let j = 0, k = 0; j < ROWS; j++) for (let i = 0; i < NX; i++, k += 3) {
      const c = i / (NX - 1) * 2 - 1, x = c * hw, free = smooth(s1, LEN, S[j]) * A.x; res(x, PY[j]);
      pos[k] = x + R3[0]; pos[k + 1] = PY[j] + R3[1]; pos[k + 2] = PZ[j] + R3[2] + EPS + free * free * w * .012 * (c > 0 ? c * c * 1.3 : c * c * .5); // one corner lifts more
    }
    normals(pos, nor, NX, ROWS); for (let i = 0; i < n * 3; i++) norB[i] = -nor[i];
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geoB.attributes.normal.needsUpdate = true;
    const T = tape.pos, tv = patch.eval(tb2); for (let k = 0; k < tb2.n; k++) { const x = tape.xy[k * 2], y = tape.xy[k * 2 + 1], o = y - top, t = clamp(1 - o / (w * .012), 0, 1); T[k * 3] = x + tv[k * 3]; T[k * 3 + 1] = y + tv[k * 3 + 1]; T[k * 3 + 2] = tv[k * 3 + 2] + EPS * .5 + (o <= 0 ? EPS * 1.1 + clamp(-o / .02, 0, 1) * .0004 : EPS * t); } tape.commit();
    // shadow outline
    const lift = Math.min(.13, Math.max(PZ[li], PZ[ROWS - 1] * .5) * .42), m = w * .07 + lift * 2.4, cy = (top + lo) / 2, hy = (top - lo) / 2; half.set(hw, hy); 
    for (let j = 0, k = 0; j < SY; j++) for (let i = 0; i < SX; i++, k++) {
      const a = i / (SX - 1) * 2 - 1, e = j / (SY - 1) * 2 - 1, x = Math.sign(a) * Math.pow(Math.abs(a), .7) * (hw + m), y = -Math.sign(e) * Math.pow(Math.abs(e), .7) * (hy + m), v = clamp((1 - y / hy) / 2, 0, 1); res(x, y + cy);
      sxy[k * 2] = x; sxy[k * 2 + 1] = y; sl[k] = lift * v * v + .002; sp[k * 3] = x + R3[0]; sp[k * 3 + 1] = y + cy + R3[1]; sp[k * 3 + 2] = R3[2] + EPS * .7;
    }
    sg.attributes.position.needsUpdate = sg.attributes.aP.needsUpdate = sg.attributes.aLift.needsUpdate = true;
  }
  const lerp = (a, c, t) => a + (c - a) * t, inv = new THREE.Matrix4(), o = new THREE.Vector3(), d = new THREE.Vector3();
  return {
    get open() { return open; }, group,
    set(v) { force = v; dirty = true; }, // dev: freeze at 0..1
    update(dt) {
      dt = Math.min(dt || 0, .05); const v = book.pageVisible(FACTS.page) && patch.cover() > .10; if (v !== vis) { vis = v; dirty = true; } group.visible = sh.visible = vis; if (!vis) return false; tape.geo.setDrawRange(0, tape.half);
      if (force !== null) { A.snap(clamp(force / .6, 0, 1)); B.snap(clamp((force - .45) / .55, 0, 1)); }
      const moved = patch.update(dt, dirty); // open: middle swings first, then the bottom; shut: the reverse
      A.to = open ? 1 : (B.x < .45 ? 0 : A.to); B.to = open ? (A.x > .62 ? 1 : B.to) : 0; if (force !== null) { A.to = A.x; B.to = B.x; }
      const r = A.step(dt) | B.step(dt) | hov.step(dt); if (A.x < 0) { A.x = 0; A.v *= -.25; } if (B.x < 0) { B.x = 0; B.v *= -.25; }
      if (moved || r || dirty) { group.matrix.copy(patch.frame); group.matrixWorldNeedsUpdate = true; sh.matrix.copy(patch.frame); sh.matrixWorldNeedsUpdate = true; build(); }
      group.visible = patch.frame.elements[10] > .03; const on = moved || !!r || dirty; dirty = false;
      if (waits.length && Math.abs(A.x - (open ? 1 : 0)) < .03 && Math.abs(B.x - (open ? 1 : 0)) < .03) for (const q of waits.splice(0)) q();
      return on;
    },
    raycast(rc) {
      if (!vis || patch.frame.elements[10] < .5) return false; inv.copy(patch.inv); o.copy(rc.ray.origin).applyMatrix4(inv); d.copy(rc.ray.direction).transformDirection(inv); if (Math.abs(d.z) < 1e-4) return false;
      const t = (.012 - o.z) / d.z, x = o.x + d.x * t, y = o.y + d.y * t; let lo = top; for (let j = 0; j < ROWS; j++) lo = Math.min(lo, PY[j]); return t > 0 && Math.abs(x) <= hw && y <= top && y >= lo;
    },
    toggle() { open = !open; hov.to = 0; if (reducedMotion) { A.snap(open ? 1 : 0); B.snap(open ? 1 : 0); dirty = true; return Promise.resolve(); } if (open) A.v += .9; return new Promise(r => waits.push(r)); },
    setHover(on) { hov.to = on && !open && !reducedMotion ? 1 : 0; },
    dispose() { scene.remove(group, sh); geo.dispose(); geoB.dispose(); sg.dispose(); sm.dispose(); for (const m of [mf, mb]) m.dispose(); for (const t of [tf, tb, tn, tape.mat.map, tape.mat.normalMap]) t?.dispose(); tape.dispose(); }
  };
}
