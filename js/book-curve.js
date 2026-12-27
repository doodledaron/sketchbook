// Pure maths of the book: how a sheet bends. No three.js here, so it can be tested on its own.
//
// Every sheet is described along `s`, the distance from its inner edge (0) to its outer edge (1), and `y` up the page.
// A pose is a "turn" value per point: 0 = lying on the right stack, 1 = lying on the left stack. The turn gives the
// direction angle of the paper at that point, and the position comes from walking along those directions with fixed
// steps, so the paper can bend but never stretch. The walk starts at the punched holes, which slide along the wire ring.
export const RING = 0.046;      // radius of the wire loops
export const S_HOLE = 0.034;    // hole centre, measured from the inner edge
export const PITCH = 0.0641;    // 2:1 pitch at this scale
export const HOLE = { hs: 0.0108, hy: 0.0158, r: 0.0058 };
export const WIRE = { r: 0.0038, pair: 0.0088 };
export const BOARD = 0.0085;    // cover board thickness
export const SHEET = 0.0007;    // spacing of resting leaves
export const LAYER = 0.0014;    // visible sheets in the stack
export const CORNER = 0.02;     // corner radius of the paper
const LIFT = 0.028, DIVE = 0.02, DIVE_L = 0.06;

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// Height of a resting page above its outer edge: climbs towards the binding, then dives into the wire.
export const restF = s => LIFT * (1 - s) * (1 - s) - DIVE * Math.exp(-s / DIVE_L);
const restSlope = s => -2 * LIFT * (1 - Math.min(s, 1)) + DIVE / DIVE_L * Math.exp(-s / DIVE_L);
export const F_HOLE = restF(S_HOLE);

// Slow buckling shared by everything that lies in the book (offset along the paper normal).
export function buckle(s, y) {
  const e = smooth(0.04, 0.3, s);
  return e * (0.0011 * Math.sin(3.1 * y + 5.2 * s + 0.6) + 0.0008 * Math.sin(7.3 * y - 3.4 * s + 2.1));
}

// Grid along s: fine near the spine and around the rounded corner.
export const S = (() => {
  const a = [0, 0.017, S_HOLE, 0.047, 0.062, 0.082, 0.105, 0.132, 0.165];
  const n = 26, end = 1 - CORNER;
  for (let i = 1; i <= n; i++) a.push(0.165 + (end - 0.165) * i / n);
  for (let i = 1; i <= 5; i++) a.push(end + CORNER * Math.sin(i / 5 * Math.PI / 2));
  return a;
})();
export const NS = S.length;           // nodes
export const I_HOLE = 2;
export const cornerInset = s => { const d = s - (1 - CORNER); return d <= 0 ? 0 : CORNER - Math.sqrt(Math.max(0, CORNER * CORNER - d * d)); };

const MID = S.slice(1).map((s, i) => (s + S[i]) / 2), DS = S.slice(1).map((s, i) => s - S[i]);
const BASE = MID.map(s => Math.asin(restSlope(s)));
const G = MID.map(s => smooth(0, 1, s));

// Raw turn at (s, y) for one leaf state {q, d, c, hov, hovSide}
export function turnAt(L, s, g, yl, H) {
  let t = L.q + L.d * (g - 0.5) + L.c * yl * s * s;
  if (L.hov > 0.001) {
    const k = (1 - s) + (0.5 - yl) * H;                  // diagonal distance from the bottom outer corner
    t += L.hovSide * L.hov * 0.17 * (1 - smooth(0, 0.34, k));
  }
  return t;
}

// Fill x,z,psi (Float64Array NS) for a row at height y. `ahead` = leaves in flight that must stay further left.
export function evalRow(L, y, H, env, ahead, x, z, psi) {
  const yl = -y / H;                                      // -.5 top .. +.5 bottom
  const curl = env.curl * (0.055 + 0.03 * yl);
  const q0 = clamp(L.q - L.d * 0.5, 0, 1);
  const pr = Math.asin(clamp((env.HR - L.depR + F_HOLE - RING) / RING, -1, 1));
  const pl = Math.PI - Math.asin(clamp((env.HL - L.depL + F_HOLE - RING) / RING, -1, 1));
  const phi = pr + (pl - pr) * q0;
  x[I_HOLE] = RING * Math.cos(phi); z[I_HOLE] = RING + RING * Math.sin(phi);
  const seg = i => {
    const s = MID[i];
    let t = turnAt(L, s, G[i], yl, H);
    for (let j = 0; j < ahead.length; j++) { const A = ahead[j]; if (A.i < L.i) t = Math.min(t, turnAt(A, s, G[i], yl, H) - 0.012 * (L.i - A.i) * s); }
    t = clamp(t, 0, 1);
    const r = BASE[i] + curl * smooth(0.72, 1, s);
    return r + (Math.PI - 2 * r) * t;
  };
  let prev = 0;
  for (let i = I_HOLE; i < NS - 1; i++) {
    const a = seg(i);
    x[i + 1] = x[i] + DS[i] * Math.cos(a); z[i + 1] = z[i] + DS[i] * Math.sin(a);
    psi[i] = i === I_HOLE ? a : (a * DS[i - 1] + prev * DS[i]) / (DS[i - 1] + DS[i]); prev = a;
  }
  psi[NS - 1] = prev;
  for (let i = I_HOLE - 1; i >= 0; i--) {
    const a = seg(i);
    x[i] = x[i + 1] - DS[i] * Math.cos(a); z[i] = z[i + 1] - DS[i] * Math.sin(a); psi[i] = a;
  }
}

// Linear lookup in a row; beyond the outer edge it continues straight.
export function rowAt(x, z, psi, s, out) {
  if (s >= 1) { const a = psi[NS - 1], d = s - 1; out.x = x[NS - 1] + d * Math.cos(a); out.z = z[NS - 1] + d * Math.sin(a); out.a = a; return out; }
  if (s <= 0) { const a = psi[0]; out.x = x[0] + s * Math.cos(a); out.z = z[0] + s * Math.sin(a); out.a = a; return out; }
  let lo = 0, hi = NS - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
  const f = (s - S[lo]) / (S[hi] - S[lo]);
  out.x = x[lo] + (x[hi] - x[lo]) * f; out.z = z[lo] + (z[hi] - z[lo]) * f; out.a = psi[lo] + (psi[hi] - psi[lo]) * f;
  return out;
}
export const cellAt = s => { let lo = 0, hi = NS - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } return lo; };
