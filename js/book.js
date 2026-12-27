// The sketchbook: pages that bend, twin-loop wire, card covers, index tabs, desk and light.
// Interface is described in dev/CONTRACT.md. Sheet maths lives in book-curve.js, shaders in book-mat.js.
import * as THREE from 'three';
import * as C from './book-curve.js';
import { GFX } from './quality.js';
import { loadMaps, makeStudio, pageMaterial, tiledMaterial, tabMaterial, deskMaterial, wireMaterial } from './book-mat.js';

const { S, NS, I_HOLE, S_HOLE, RING, PITCH, BOARD, SHEET, LAYER, buckle, smooth } = C;
const clamp = THREE.MathUtils.clamp, NY = 22;
const H0 = 0.0042;                            // paper that always stays on each side
const COVER_M = 0.02;                      // how far the board sticks out past the paper
const COL = { cream: '#F3E8D2', blue: '#1D34D8', pink: '#E4566A', paper: '#FBF4E6' };

export async function createBook({ scene, renderer, layout = 'wide', pageCount = 12, paintPage, paintCover, paintThumb, tabs = [], assetsBase = 'assets/', reducedMotion = false }) {
  const tall = layout === 'tall', H = 1 / (tall ? 0.62 : 0.78), N = pageCount / 2 - 1, spreads = pageCount / 2;
  const TH = .023 / N;                                      // what one turn moves across: the whole stack keeps its thickness however many pages there are
  const nh = Math.floor(((H - 0.04) / PITCH - 1) / 2);      // holes run from -nh to +nh
  const aniso = Math.min(GFX.aniso, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group(); group.name = 'book'; scene.add(group);
  const trash = []; const keep = o => (trash.push(o), o);
  const maps = await loadMaps(assetsBase, aniso); Object.values(maps).forEach(keep);

  // ---------- light ----------
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const env = keep(makeStudio(renderer));
  const oldEnv = scene.environment; scene.environment = GFX.sceneEnv ? env.texture : null; scene.environmentIntensity = 0.16;
  scene.environmentRotation.set(0, 0, 0);
  const key = new THREE.DirectionalLight('#f8fcfe', 2.2); key.position.set(-2.7, 2.9, 5.2); key.target.position.set(0, 0, 0);
  key.castShadow = true; const sc = key.shadow.camera, span = tall ? 1.35 : 1.45;
  sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 4.2; sc.far = 8.6; sc.updateProjectionMatrix();
  key.shadow.mapSize.setScalar(tall ? GFX.shadow.tall : GFX.shadow.wide); key.shadow.bias = -0.00035; key.shadow.normalBias = 0.0025; key.shadow.radius = 9; key.shadow.intensity = 0.72;
  const hemi = new THREE.HemisphereLight('#fafcfc', '#f3d8ae', GFX.sceneEnv ? 0.96 : 1.64);   // light mode has no studio reflections on paper, so the fill light makes up for them
  scene.add(key, key.target, hemi);

  // ---------- desk ----------
  const deskM = keep(deskMaterial(maps, H)), desk = new THREE.Mesh(keep(new THREE.PlaneGeometry(30, 30)), deskM);
  desk.receiveShadow = true; desk.renderOrder = .9; /* last, so the pixels the book covers are never shaded */ desk.position.z = -0.001; scene.add(desk);

  // ---------- state ----------
  const envS = { HR: 0, HL: 0, curl: 0 };
  let coverQ = 0, coverD = 0, coverRun = null, opened = false, spread = 0, P = 0, lastP = -1, lastCover = -1, dirty = true, hover = null, drag = null, waiters = [];
  const white = (() => { const c = document.createElement('canvas'); c.width = c.height = 2; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 2, 2); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return t; })();

  // ---------- leaves ----------
  // leaf i carries page 2i-1 on its front and page 2i on its back. 0 = inside of the cover side, N+1 = last page.
  const FN = NS * (NY + 1), aSY = new Float32Array(FN * 2), halfY = new Float32Array(NS);
  for (let i = 0; i < NS; i++) halfY[i] = H / 2 - C.cornerInset(S[i]);
  const yAt = (i, j) => halfY[i] * (1 - 2 * j / NY);        // j = 0 is the top row
  for (let j = 0; j <= NY; j++) for (let i = 0; i < NS; i++) { const k = (j * NS + i) * 2; aSY[k] = S[i]; aSY[k + 1] = yAt(i, j); }
  const idxF = [], idxB = [];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NS - 1; i++) { const a = j * NS + i, b = a + 1, c = a + NS, d = c + 1; idxF.push(a, c, b, b, c, d); idxB.push(a, b, c, b, d, c); }
  const syAttr = new THREE.BufferAttribute(aSY, 2), iF = new THREE.Uint16BufferAttribute(idxF, 1), iB = new THREE.Uint16BufferAttribute(idxB, 1);
  // rim: outline of the sheet, so a lifted leaf shows its thickness
  const rimIdx = []; for (let i = 0; i < NS; i++) rimIdx.push(i); for (let j = 1; j <= NY; j++) rimIdx.push(j * NS + NS - 1); for (let i = NS - 2; i >= 0; i--) rimIdx.push(NY * NS + i);
  const huge = new THREE.Sphere(new THREE.Vector3(0, 0, 0.3), 3);
  const rx = new Float64Array(NS), rz = new Float64Array(NS), ra = new Float64Array(NS);

  const leaves = [];
  for (let i = 0; i <= N + 1; i++) {
    const L = { i, q: 0, v: 0, d: 0, dv: 0, c: 0, cv: 0, target: 0, delay: 0, dir: 1, moving: false, hov: 0, hovSide: 1, hovT: 0, depR: 0, depL: 0, movable: i >= 1 && i <= N, shown: false };
    L.pos = new Float32Array(FN * 3); L.nF = new Float32Array(FN * 3); L.nB = new Float32Array(FN * 3);
    const pa = new THREE.BufferAttribute(L.pos, 3).setUsage(THREE.DynamicDrawUsage), na = new THREE.BufferAttribute(L.nF, 3).setUsage(THREE.DynamicDrawUsage), nb = new THREE.BufferAttribute(L.nB, 3).setUsage(THREE.DynamicDrawUsage);
    L.attrs = [pa, na, nb]; L.meshes = [];
    const face = (page, f) => {
      const g = keep(new THREE.BufferGeometry()); g.setIndex(f > 0 ? iF : iB); g.setAttribute('position', pa); g.setAttribute('normal', f > 0 ? na : nb); g.setAttribute('aSY', syAttr); g.setAttribute('uv', syAttr); g.boundingSphere = huge;
      const m = keep(pageMaterial(maps, { H, nh, face: f, white, index: page + 1 })); m.shadowSide = THREE.DoubleSide;
      const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = f > 0 || i === 0; mesh.frustumCulled = false; mesh.userData = { page, face: f }; group.add(mesh); L.meshes.push(mesh); return mesh;
    };
    L.front = i > 0 ? face(2 * i - 1, 1) : null; L.back = i <= N ? face(2 * i, -1) : null;
    if (L.movable) {
      const n = rimIdx.length, g = keep(new THREE.BufferGeometry()), ix = []; L.rimPos = new Float32Array(n * 6);
      for (let k = 0; k < n - 1; k++) ix.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 2, 2 * k + 1, 2 * k + 3);
      const ra2 = new THREE.BufferAttribute(L.rimPos, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', ra2); g.setIndex(ix); g.boundingSphere = huge; L.attrs.push(ra2);
      const nr = new Float32Array(n * 6); for (let k = 0; k < n; k++) for (const o of [0, 3]) nr[k * 6 + o + 2] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
      L.rim = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ color: '#d9ccb4', side: THREE.DoubleSide }))); L.rim.frustumCulled = false; group.add(L.rim);
    }
    leaves.push(L);
  }
  const floorTab = { R: { x: new Float64Array(NS), z: new Float64Array(NS), a: new Float64Array(NS) }, L: { x: new Float64Array(NS), z: new Float64Array(NS), a: new Float64Array(NS) } };
  function floorZ(tab, ax) {                                 // height of a resting stack at distance ax from the binding
    const x = tab.x, z = tab.z; let lo = I_HOLE, hi = NS - 1; if (ax <= x[lo] || ax >= x[hi]) return -1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (x[m] <= ax) lo = m; else hi = m; }
    return z[lo] + (z[hi] - z[lo]) * (ax - x[lo]) / (x[hi] - x[lo]);
  }
  const inFlight = L => L.movable && (L.q > 0.0004 && L.q < 0.9996 || Math.abs(L.d) > 0.002 || L.moving);
  const flight = [];

  function poseLeaf(L) {
    const pos = L.pos, nF = L.nF, nB = L.nB, fly = L.movable && inFlight(L);
    for (let j = 0; j <= NY; j++) {
      const y = H / 2 * (1 - 2 * j / NY);
      C.evalRow(L, y, H, envS, flight, rx, rz, ra);
      for (let i = 0; i < NS; i++) {
        const k = (j * NS + i) * 3, yy = yAt(i, j), sn = Math.sin(ra[i]), cs = Math.cos(ra[i]);
        const t = clamp(L.i === 0 ? coverQ : L.q, 0, 1), b = buckle(S[i], yy) * (1 - 2 * t);
        let x = rx[i] - sn * b, z = rz[i] + cs * b;
        if (fly && i > I_HOLE) { const fz = floorZ(x > 0 ? floorTab.R : floorTab.L, Math.abs(x)); if (fz > 0) z = Math.max(z, fz + buckle(S[i], yy) + SHEET); }
        pos[k] = x; pos[k + 1] = yy; pos[k + 2] = z;
      }
    }
    // smooth normals from the grid itself
    for (let j = 0; j <= NY; j++) for (let i = 0; i < NS; i++) {
      const k = (j * NS + i) * 3, a = i ? k - 3 : k, b = i < NS - 1 ? k + 3 : k, c = j ? k - NS * 3 : k, d = j < NY ? k + NS * 3 : k;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[d], vy = pos[c + 1] - pos[d + 1], vz = pos[c + 2] - pos[d + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = 1 / Math.hypot(nx, ny, nz); nx *= l; ny *= l; nz *= l;
      nF[k] = nx; nF[k + 1] = ny; nF[k + 2] = nz; nB[k] = -nx; nB[k + 1] = -ny; nB[k + 2] = -nz;
    }
    if (L.rim) { const r = L.rimPos; for (let n = 0; n < rimIdx.length; n++) { const k = rimIdx[n] * 3, o = n * 6; for (let c = 0; c < 3; c++) { r[o + c] = pos[k + c] + nF[k + c] * 0.0006; r[o + 3 + c] = pos[k + c] - nF[k + c] * 0.0006; } } }
    L.attrs.forEach(a => { a.needsUpdate = true; });
    const lift = fly ? smooth(0, 0.12, Math.min(L.q + Math.abs(L.d) * .5, 1 - L.q + Math.abs(L.d) * .5)) : 0;
    for (const m of L.meshes) { m.material.userData.u.uLift.value = lift; m.material.userData.u.uAir.value = L.i === 0 ? Math.sin(Math.PI * clamp(coverQ, 0, 1)) : lift; m.material.userData.u.uRad.value = 1 - 0.85 * lift; }
  }

  // ---------- the two stacks: boards, sheets, punched tubes ----------
  const pt = { x: 0, z: 0, a: 0 };
  const LN = 22;                                             // most sheets on one side
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function makeStack(side) {                                 // side +1 right, -1 left
    const st = { side, x: new Float64Array(NS), z: new Float64Array(NS), a: new Float64Array(NS), top: 0 };
    // --- sheets ---
    const path = []; const rr = C.CORNER, e = H / 2;
    for (let i = 0; i <= 16; i++) path.push([0.002 + (1 - rr - 0.002) * i / 16, e, 0, 1]);
    for (let i = 1; i <= 4; i++) { const a = Math.PI / 2 * (1 - i / 4); path.push([1 - rr + rr * Math.cos(a), e - rr + rr * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    for (let i = 1; i < 14; i++) path.push([1, (e - rr) * (1 - 2 * i / 14), 1, 0]);
    for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 * i / 4; path.push([1 - rr + rr * Math.cos(a), -e + rr + rr * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    for (let i = 15; i >= 0; i--) path.push([0.002 + (1 - rr - 0.002) * i / 16, -e, 0, -1]);
    const M = path.length, V = LN * M * 4, pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), col = new Float32Array(V * 3), sy = new Float32Array(V * 2), art = new Float32Array(V * 2).fill(-1), ix = [];
    st.sheets = []; for (let l = 0; l < LN; l++) st.sheets.push({ jx: (rnd() - .5) * .0042, jy: (rnd() - .5) * .003, rot: (rnd() - .5) * .0016, tone: .87 + rnd() * .12 });
    for (let l = 0; l < LN; l++) for (let p = 0; p < M; p++) {
      const o = (l * M + p) * 4, sh = st.sheets[l];
      for (let k = 0; k < 4; k++) { const c = k === 0 ? sh.tone * .74 : k === 1 ? sh.tone : k === 2 ? sh.tone : sh.tone * .8; col.fill(c, (o + k) * 3, (o + k) * 3 + 3); sy[(o + k) * 2] = path[p][0] + l * .13; sy[(o + k) * 2 + 1] = path[p][1] + l * .29; }
      if (p < M - 1) { const n = o + 4; ix.push(o, n, o + 1, o + 1, n, n + 1, o + 2, n + 2, o + 3, o + 3, n + 2, n + 3); }
    }
    if (side > 0) for (let k = 0; k < ix.length; k += 3) { const q = ix[k]; ix[k] = ix[k + 1]; ix[k + 1] = q; }
    const g = keep(new THREE.BufferGeometry()); g.setIndex(ix); const pa = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), na = new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSY', new THREE.BufferAttribute(sy, 2)); g.setAttribute('aArt', new THREE.BufferAttribute(art, 2)); g.boundingSphere = huge;
    const m = keep(tiledMaterial(maps['paper-albedo'], maps['paper-normal'], { scale: 2, nk: .5 })); m.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = .5; group.add(mesh); Object.assign(st, { path, M, pos, nor, pa, na, mesh });

    // --- board ---
    const s0 = 0.003, s1 = 1 + COVER_M, br = 0.03, bn = []; for (let i = 0; i <= 14; i++) bn.push(s0 + (s1 - br - s0) * i / 14); for (let i = 1; i <= 7; i++) bn.push(s1 - br + br * Math.sin(i / 7 * Math.PI / 2));
    const bh = bn.map(s => { const d = s - (s1 - br); return H / 2 + COVER_M * .8 - (d > 0 ? br - Math.sqrt(Math.max(0, br * br - d * d)) : 0); });
    const B = bn.length, bV = [], bI = [], add = (i, t, tb, kind, c, u) => { bV.push({ i, t, tb, kind, c, u }); return bV.length - 1; };
    for (const tb of [0, 1]) { const st0 = bV.length; for (let i = 0; i < B; i++) for (let r = 0; r <= 4; r++) add(i, 1 - r / 2, tb, 0, 1, tb); for (let i = 0; i < B - 1; i++) for (let r = 0; r < 4; r++) { const a = st0 + i * 5 + r; tb ? bI.push(a, a + 5, a + 1, a + 1, a + 5, a + 6) : bI.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); } }
    const ring = []; for (let i = 0; i < B; i++) ring.push([i, 1]); for (let i = B - 1; i >= 0; i--) ring.push([i, -1]); ring.push([0, 1]);
    const r0 = bV.length; ring.forEach(([i, t]) => { add(i, t, 0, 1, .98, 0); add(i, t, 1, 1, .7, 0); }); for (let k = 0; k < ring.length - 1; k++) { const a = r0 + k * 2; bI.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const bg = keep(new THREE.BufferGeometry()), bp = new Float32Array(bV.length * 3), bs = new Float32Array(bV.length * 2), ba = new Float32Array(bV.length * 2), bc = new Float32Array(bV.length * 3);
    bV.forEach((v, k) => { v.s = bn[v.i]; v.y = bh[v.i] * v.t; bs[k * 2] = v.kind ? v.s + .37 : v.s; bs[k * 2 + 1] = v.kind ? v.y + 40 : v.y; const show = v.tb === 1 && !v.kind && side < 0; ba[k * 2] = show ? (v.s - s0) / (s1 - s0) : -1; ba[k * 2 + 1] = .5 + v.y / (H + COVER_M * 1.6); bc.fill(v.c, k * 3, k * 3 + 3); });
    const bpa = new THREE.BufferAttribute(bp, 3).setUsage(THREE.DynamicDrawUsage); bg.setAttribute('position', bpa); bg.setAttribute('aSY', new THREE.BufferAttribute(bs, 2)); bg.setAttribute('aArt', new THREE.BufferAttribute(ba, 2)); bg.setAttribute('color', new THREE.BufferAttribute(bc, 3)); bg.setIndex(bI); bg.boundingSphere = huge;
    const bm = keep(tiledMaterial(maps['kraft-albedo'], maps['kraft-normal'], { scale: 1.5, nk: .8, holes: true, nh, art: side < 0 ? white : null })); bm.side = THREE.DoubleSide;
    const bmesh = new THREE.Mesh(bg, bm); bmesh.castShadow = bmesh.receiveShadow = true; bmesh.frustumCulled = false; bmesh.renderOrder = .6; group.add(bmesh); Object.assign(st, { bV, bp, bpa, bg, board: bmesh });

    // --- punched holes, seen from inside: tube walls that go dark, and a floor ---
    const hp = [], hc = [], hn = [], hi = [], hsY = [], K = 20, hs = C.HOLE.hs, hy = C.HOLE.hy, r = C.HOLE.r, ringP = [];
    for (let k = 0; k < K; k++) { const a = k / K * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a); ringP.push([Math.sign(cx) * (hs - r) * (Math.abs(cx) > 1e-6 ? 1 : 0) + r * cx, Math.sign(cy) * (hy - r) * (Math.abs(cy) > 1e-6 ? 1 : 0) + r * cy, -cx, -cy]); }
    for (let h = -nh; h <= nh; h++) {
      const o = hp.length / 3, LV = 7;
      for (let l = 0; l <= LV; l++) for (const [a, b, nx, ny] of ringP) { hp.push(a * 1.02, b * 1.02 + h * PITCH, -l / LV); hn.push(nx, ny, .3); const c = Math.pow(1 - l / LV, 1.7) * .62 * (l % 2 ? .86 : 1) + .05; hc.push(c, c, c * .97); hsY.push(a, l * .07); }
      for (let l = 0; l < LV; l++) for (let k = 0; k < K; k++) { const a = o + l * K + k, b = o + l * K + (k + 1) % K; hi.push(a, b, a + K, a + K, b, b + K); }
      const f = hp.length / 3; for (const [a, b] of ringP) { hp.push(a * 1.02, b * 1.02 + h * PITCH, -.96); hn.push(0, 0, 1); hc.push(.035, .03, .03); hsY.push(a, b); } for (let k = 1; k < K - 1; k++) hi.push(f, f + k, f + k + 1);
    }
    const hg = keep(new THREE.BufferGeometry()); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setAttribute('normal', new THREE.Float32BufferAttribute(hn, 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3)); hg.setAttribute('aSY', new THREE.Float32BufferAttribute(hsY, 2)); hg.setAttribute('aArt', new THREE.Float32BufferAttribute(new Float32Array(hp.length / 3 * 2).fill(-1), 2)); hg.setIndex(hi);
    st.tubes = new THREE.Mesh(hg, keep(new THREE.MeshStandardMaterial({ color: '#e9dcc2', roughness: 1, vertexColors: true, side: THREE.DoubleSide }))); st.tubes.receiveShadow = true; st.tubes.frustumCulled = false; st.tubes.matrixAutoUpdate = false; group.add(st.tubes);
    return st;
  }
  const right = makeStack(1), left = makeStack(-1);
  const flatR = { i: 0, q: 0, d: 0, c: 0, hov: 0, depR: 0, depL: 0 }, flatL = { i: 0, q: 0, d: 0, c: 0, hov: 0, depR: 0, depL: 0 }, noCurl = { HR: 0, HL: 0, curl: 0 }, none = [];
  const mB = new THREE.Matrix4(), vX = new THREE.Vector3(), vY = new THREE.Vector3(0, 1, 0), vZ = new THREE.Vector3();

  function poseStack(st) {
    const R = st.side > 0, state = R ? flatR : flatL; noCurl.HR = envS.HR; noCurl.HL = envS.HL;
    if (!R) { state.q = coverQ; state.d = coverD; }
    C.evalRow(state, 0, H, noCurl, none, st.x, st.z, st.a);
    const paper = (R ? H0 + (N - P) * TH : H0 + P * TH), down = R ? -1 : 1, bk = R ? 1 : 1 - 2 * coverQ;   // `down` = sign of the paper normal that points into the stack
    // sheets, top one first
    const { path, M, pos, nor } = st; let vis = 0;
    for (let l = 0; l < LN; l++) {
      const dep = SHEET * 1.2 + l * LAYER; if (dep > paper - LAYER * .3) break; vis++;
      const sh = st.sheets[l], fan = .002 + dep * .62, d1 = Math.min(dep + LAYER * .92, paper);
      for (let p = 0; p < M; p++) {
        const [ps, py, nx, ny] = path[p], s = ps + (ps > .5 ? (sh.jx + fan) * smooth(.5, 1, ps) : 0) + py * sh.rot, y = py + sh.jy + Math.sign(py) * dep * .06;
        const b = buckle(Math.min(s, 1), y) * bk, o = (l * M + p) * 12;
        C.rowAt(st.x, st.z, st.a, s, pt); const sn = Math.sin(pt.a), cs = Math.cos(pt.a);
        const put = (k, d, ss, yy, ax, ay, az) => { const n = d * down + b; pos[o + k] = pt.x - sn * n + ss * cs; pos[o + k + 1] = yy; pos[o + k + 2] = pt.z + cs * n + ss * sn; nor[o + k] = ax; nor[o + k + 1] = ay; nor[o + k + 2] = az; };
        const ex = nx * cs, ez = nx * sn; put(0, d1, 0, y, ex, ny, ez); put(3, dep, 0, y, ex, ny, ez);
        put(6, dep, 0, y, down * sn, 0, -down * cs); put(9, dep, -nx * .03, y - ny * .03, down * sn, 0, -down * cs);
      }
    }
    st.mesh.geometry.setDrawRange(0, vis * (M - 1) * 12); st.pa.needsUpdate = st.na.needsUpdate = true;
    // board: stiff, so it ignores the buckling
    const { bV, bp } = st;
    for (let k = 0; k < bV.length; k++) { const v = bV[k], n = (paper + .0004 + v.tb * BOARD) * down; C.rowAt(st.x, st.z, st.a, v.s, pt); bp[k * 3] = pt.x - Math.sin(pt.a) * n; bp[k * 3 + 1] = v.y; bp[k * 3 + 2] = pt.z + Math.cos(pt.a) * n; }
    st.bpa.needsUpdate = true; st.bg.computeVertexNormals();
    // tubes
    C.rowAt(st.x, st.z, st.a, S_HOLE, pt); vX.set(Math.cos(pt.a), 0, Math.sin(pt.a)); vZ.set(-Math.sin(pt.a), 0, Math.cos(pt.a)).multiplyScalar(-down * (paper + BOARD * .98));
    mB.makeBasis(vX, vY, vZ).setPosition(pt.x, 0, pt.z); st.tubes.matrix.copy(mB);
  }

  // ---------- twin-loop wire ----------
  const wireM = keep(wireMaterial(maps, env.texture));
  const wire = (() => {
    const [U, W] = tall ? GFX.wire.tall : GFX.wire.wide, hp = [], hn = [], hu = [], hi = [];
    for (const sgn of [-1, 1]) {
      const o = hp.length / 3;
      for (let i = 0; i <= U; i++) {
        const t = i / U * Math.PI * 2, ct = Math.cos(t), stt = Math.sin(t), y0 = sgn * (C.WIRE.pair + .0011 * ct * ct * Math.sign(ct) * -1);
        for (let k = 0; k <= W; k++) { const a = k / W * Math.PI * 2, n = Math.cos(a), m = Math.sin(a); hp.push((RING + C.WIRE.r * n) * ct, y0 + C.WIRE.r * m, RING + (RING + C.WIRE.r * n) * stt); hn.push(n * ct, m, n * stt); hu.push(i / U, k / W); }
      }
      for (let i = 0; i < U; i++) for (let k = 0; k < W; k++) { const a = o + i * (W + 1) + k, b = a + W + 1; hi.push(a, a + 1, b, b, a + 1, b + 1); }
    }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(hn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(hu, 2)); g.setIndex(hi);
    const n = nh * 2 + 1, im = new THREE.InstancedMesh(g, wireM, n), m = new THREE.Matrix4(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) { e.set((rnd() - .5) * .02, 0, (rnd() - .5) * .035 + .012); m.makeRotationFromEuler(e); m.setPosition((rnd() - .5) * .0008, (i - nh) * PITCH + (rnd() - .5) * .0014, (rnd() - .5) * .0014); im.setMatrixAt(i, m); }
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; group.add(im); return im;
  })();

  // ---------- index tabs ----------
  const TW = tall ? .052 : .062, TA = [0, .3, .6, .775, .84, .9, .95, .985, 1], TG = 8, TN = 7, slot = (H - .13) / Math.max(1, tabs.length), TT = .0003;
  if (tabs.length && document.fonts) { try { await Promise.race([document.fonts.load('700 60px "DM Sans"', 'Hello'), new Promise(r => setTimeout(r, 1500))]); } catch {} }
  const tabObjs = tabs.map((tb, i) => {
    const len = Math.min(slot - .016, .2), c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * TW / len);
    const g2 = c.getContext('2d'); g2.fillStyle = '#000'; g2.fillRect(0, 0, c.width, c.height); g2.fillStyle = '#fff'; g2.textAlign = 'center'; g2.textBaseline = 'alphabetic';
    let fs = tall ? c.height * .56 : c.height * .52; g2.font = `700 ${fs}px "DM Sans", system-ui, sans-serif`; const w = g2.measureText(tb.label).width; if (w > 440) { fs *= 440 / w; g2.font = `700 ${fs}px "DM Sans", system-ui, sans-serif`; }
    g2.fillText(tb.label, c.width / 2, c.height / 2 + fs * .34); const tx = keep(new THREE.CanvasTexture(c)); tx.anisotropy = aniso;
    const mat = keep(tabMaterial(maps, tx, COL.cream, COL.blue)); mat.side = THREE.DoubleSide;
    // grid (out, along) for two faces plus a rim
    const nV = (TG + 1) * (TN + 1), V = nV * 2 + (TG * 2 + TN + 1) * 2, pos = new Float32Array(V * 3), uv = new Float32Array(V * 2), col = new Float32Array(V * 3).fill(1), ix = [], rim = [];
    for (const f of [0, 1]) for (let b = 0; b <= TN; b++) for (let a = 0; a <= TG; a++) { const k = f * nV + b * (TG + 1) + a; uv[k * 2] = b / TN; uv[k * 2 + 1] = f ? 1 - TA[a] : TA[a]; }
    for (let b = 0; b < TN; b++) for (let a = 0; a < TG; a++) { const k = b * (TG + 1) + a, n = k + TG + 1; ix.push(k, n, k + 1, k + 1, n, n + 1); const q = k + nV, r = n + nV; ix.push(q, q + 1, r, q + 1, r + 1, r); }
    for (let a = 0; a <= TG; a++) rim.push(a); for (let b = 1; b <= TN; b++) rim.push(b * (TG + 1) + TG); for (let a = TG - 1; a >= 0; a--) rim.push(TN * (TG + 1) + a);
    rim.forEach((k, n) => { const o = nV * 2 + n * 2; uv[o * 2] = uv[o * 2 + 2] = -1; col.fill(.8, o * 3, o * 3 + 6); if (n < rim.length - 1) ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); });
    const g = keep(new THREE.BufferGeometry()), pa = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pa); g.setAttribute('aSY', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(ix); g.boundingSphere = huge;
    const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.tab = i; group.add(mesh);
    return { i, leaf: leaves[Math.min(tb.spread + 1, N + 1)], y: H / 2 - .065 - slot * (i + .5), len, mesh, pos, pa, nV, rim, on: i === 0 ? 1 : 0, hov: 0, spread: tb.spread, bend: (rnd() - .5) * .1 + .05, tilt: (rnd() - .5) * .012 };
  });
  const rowA = [0, 1].map(() => ({ x: new Float64Array(NS), z: new Float64Array(NS), a: new Float64Array(NS) })), cA = new THREE.Color(), pa0 = { x: 0, z: 0, a: 0 }, pa1 = { x: 0, z: 0, a: 0 };
  function poseTab(T) {
    const L = T.leaf, yT = T.y + T.len / 2, yB = T.y - T.len / 2;
    [yT, yB].forEach((y, k) => { const r = rowA[k]; C.evalRow(L, y, H, envS, flight, r.x, r.z, r.a); });
    const t = clamp(L.q, 0, 1), W = TW + T.hov * .012 + T.on * .004, up = 1 - 2 * t, s0 = .984;
    const pos = T.pos, rr = .014;
    for (let a = 0; a <= TG; a++) {
      const o = TA[a], s = Math.max(s0 + (1 - s0 + W) * o, L.shown ? 0 : 1), over = Math.max(0, s - 1);
      C.rowAt(rowA[0].x, rowA[0].z, rowA[0].a, s, pa0); C.rowAt(rowA[1].x, rowA[1].z, rowA[1].a, s, pa1);
      const cd = s - (1 + W - rr), ins = cd > 0 ? rr - Math.sqrt(Math.max(0, rr * rr - cd * cd)) : 0;
      for (let b = 0; b <= TN; b++) {
        const f = b / TN, y0 = yT + (yB - yT) * f, y = T.y + (y0 - T.y) * (1 - ins / (T.len / 2)) + T.tilt * over * 6;
        const x = pa0.x + (pa1.x - pa0.x) * f, z = pa0.z + (pa1.z - pa0.z) * f, ang = pa0.a + (pa1.a - pa0.a) * f, sn = Math.sin(ang), cs = Math.cos(ang);
        const bend = buckle(Math.min(s, 1), y) * up + T.bend * over * over * 2.2 * up;
        for (const fc of [0, 1]) { const n = bend + (fc ? -TT : TT), k = (fc * T.nV + b * (TG + 1) + a) * 3; pos[k] = x - sn * n; pos[k + 1] = y; pos[k + 2] = z + cs * n; }
      }
    }
    T.rim.forEach((k, n) => { const o = (T.nV * 2 + n * 2) * 3; for (let c = 0; c < 3; c++) { pos[o + c] = pos[k * 3 + c]; pos[o + 3 + c] = pos[(k + T.nV) * 3 + c]; } });
    T.pa.needsUpdate = true; T.mesh.geometry.computeVertexNormals(); T.mesh.geometry.boundingSphere = huge;
    const u = T.mesh.material.userData.u; u.uBg.value.set(COL.cream).lerp(cA.set(COL.pink), T.on); u.uFg.value.set(COL.blue).lerp(cA.set(COL.paper), T.on);
  }

  // ---------- whole pose ----------
  function solve() {
    P = 0; for (let i = 1; i <= N; i++) P += leaves[i].q;
    leaves[0].q = coverQ; leaves[0].d = coverD;
    envS.HR = BOARD + H0 + (N - P) * TH; envS.HL = BOARD + H0 + P * TH; envS.curl = smooth(.3, 1, coverQ);
    flight.length = 0; for (let i = 1; i <= N; i++) if (inFlight(leaves[i])) flight.push(leaves[i]);
    let acc = 0; for (let i = 1; i <= N + 1; i++) { leaves[i].depR = SHEET * acc; if (i <= N) acc += 1 - leaves[i].q; }
    acc = 0; for (let i = N; i >= 0; i--) { leaves[i].depL = SHEET * acc; if (i > 0) acc += leaves[i].q; }
    leaves[0].depR = -SHEET * 1.5;
    noCurl.HR = envS.HR; noCurl.HL = envS.HL; flatL.q = 1; flatL.d = 0;
    // resting surfaces under a leaf in flight = the next leaf down on either side
    const nR = leaves.find(l => l.i >= 1 && !flight.includes(l) && l.q < .5) || leaves[N + 1], nL = [...leaves].reverse().find(l => l.i <= N && !flight.includes(l) && l.q > .5) || leaves[0];
    if (flight.length) {
      C.evalRow(nR, 0, H, envS, none, floorTab.R.x, floorTab.R.z, floorTab.R.a); C.evalRow(nL, 0, H, envS, none, floorTab.L.x, floorTab.L.z, floorTab.L.a);
      for (let i = 0; i < NS; i++) floorTab.L.x[i] *= -1;
    }
    const topR = nR.i, topL = nL.i; let high = 0;
    for (const L of leaves) {
      const fly = flight.includes(L), show = fly || L.i === topR || L.i === topL || L.hov > .001;
      L.fly = fly; L.shown = show; L.seeF = L.i > 0 && coverQ > .02 && (fly || L.i === topR); L.seeB = L.i <= N && coverQ > .02 && (fly || L.i === topL);
      for (const m of L.meshes) m.visible = show; if (L.rim) L.rim.visible = show;
      if (show) poseLeaf(L); if (fly) high = Math.max(high, Math.sin(Math.PI * clamp(L.q, 0, 1)));
    }
    high = Math.max(high, coverQ < 1 ? Math.sin(Math.PI * clamp(coverQ, 0, 1)) : 0);
    key.shadow.radius = (8 + 30 * high) * key.shadow.mapSize.x / 2048;
    if (P !== lastP || coverQ !== lastCover) { poseStack(right); poseStack(left); lastP = P; lastCover = coverQ; }
    for (const T of tabObjs) poseTab(T);
    deskM.userData.u.uOpen.value = smooth(.55, 1, coverQ); deskM.userData.u.uBook.value.set(group.position.x, group.position.y);
    group.updateMatrixWorld();
  }

  // ---------- page textures: current spread and its neighbours ----------
  const tex = new Map(), thumbs = new Map(); let painting = false, holdUntil = 0, clock = 0; const queue = [];
  const wants = p => p >= 0 && p < pageCount && (Math.abs((p >> 1) - spread) <= 1 || leaves.some(l => (l.fly || l.moving) && (p === 2 * l.i || p === 2 * l.i - 1)));
  function applyTex(p) {
    const e = tex.get(p), th = thumbs.get(p), t = e?.t || th || white, k = th ? 1 : e?.t ? e.k : 0, L = leaves[(p + 1) >> 1], own = p & 1 ? L.front : L.back, oth = p & 1 ? L.back : L.front;
    if (own) { own.material.userData.u.tInk.value = t; own.material.userData.u.uInk.value = k; }
    if (oth) { oth.material.userData.u.tBack.value = t; oth.material.userData.u.uBackInk.value = t === white ? 0 : 1; }
  }
  async function paint(p) {
    const src = await paintPage(p); if (!src || dead) return;
    let e = tex.get(p); if (!e || !e.c) { e = { c: document.createElement('canvas'), k: 0, t: null }; }
    if (e.c.width !== src.width || e.c.height !== src.height) { e.c.width = src.width; e.c.height = src.height; e.t?.dispose(); e.t = null; }
    const g = e.c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, e.c.width, e.c.height); g.drawImage(src, 0, 0);
    if (!e.t) { e.t = new THREE.CanvasTexture(e.c); e.t.colorSpace = THREE.SRGBColorSpace; e.t.anisotropy = aniso; e.t.generateMipmaps = true; e.t.minFilter = THREE.LinearMipmapLinearFilter; } else e.t.needsUpdate = true;
    renderer.initTexture(e.t); tex.set(p, e); applyTex(p); dirty = true;   // only listed once it worked, so a page that failed is tried again
    if (!src.keep) src.width = src.height = e.c.width = e.c.height = 1;   // hand the memory back: phones allow only so much canvas, and past that pages come out blank
  }
  const again = async f => { for (let n = 0; ; n++) try { return await f(); } catch (e) { if (n > 1) throw e; await new Promise(r => setTimeout(r, 250 * (n + 1))); } };
  async function pump() {
    if (painting) return; painting = true;
    while (queue.length && !dead) {
      // the pages we are turning to come first; their neighbours wait until nothing moves, so painting never drops a frame mid-turn
      let n = queue.findIndex(p => p >> 1 === spread); if (n < 0) { holdUntil = 0; if (busy() || coverRun || opened && coverQ < 1) { await new Promise(r => setTimeout(r, 60)); continue; } n = 0; }
      const p = queue.splice(n, 1)[0]; if (!wants(p)) { continue; } try { await again(() => paint(p)); } catch (err) { console.error('page', p, err); } if (firstWait && tex.has(spread * 2) && tex.has(spread * 2 + 1)) { firstWait(); firstWait = null; } await new Promise(r => setTimeout(r, 0)); }
    holdUntil = 0; painting = false; loadWait.splice(0).forEach(f => f());
  }
  const loadWait = []; let firstWait = null;
  function ensure() {
    const order = [spread * 2 + 1, spread * 2, spread * 2 + 2, spread * 2 + 3, spread * 2 - 1, spread * 2 - 2];
    for (const p of order) if (p >= 0 && p < pageCount && !tex.has(p) && !queue.includes(p)) queue.push(p);
    queue.sort((a, b) => order.indexOf(a) - order.indexOf(b)); pump();
  }
  function prune() { for (const [p, e] of tex) if (!wants(p)) { e.t?.dispose(); if (e.c) e.c.width = e.c.height = 1; tex.delete(p); applyTex(p); } }
  let dead = false;
  // small prints of every page, so a page flying past is never blank; the ones nearest to the open spread come first
  async function smallPages(calm) { if (paintThumb) for (const todo = [...Array(pageCount).keys()]; todo.length && !dead;) { const p = todo.splice(todo.reduce((b, q, i) => Math.abs((q >> 1) - spread) < Math.abs((todo[b] >> 1) - spread) ? i : b, 0), 1)[0]; await calm?.();
    try { await again(async () => { const c = await paintThumb(p); await calm?.(); const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; const g = k.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, k.width, k.height); g.drawImage(c, 0, 0);
      const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; renderer.initTexture(t); thumbs.get(p)?.dispose(); thumbs.set(p, t); applyTex(p); c.width = c.height = k.width = k.height = 1; }); } catch (e) { console.error('small page', p, e); }
  } }

  // ---------- motion ----------
  const spr = (x, v, to, w, z, dt) => { const a = w * w * (to - x) - 2 * z * w * v; v += a * dt; return [x + v * dt, v]; };
  function stepLeaf(L, dt) {
    if (L.delay > 0) { L.delay -= dt; if (L.delay > 0) return; }
    const held = drag && drag.L === L, pq = L.q;
    if (held) [L.q, L.v] = spr(L.q, L.v, drag.to, 24, 1, dt);
    else {
      [L.q, L.v] = spr(L.q, L.v, L.target, (L.w || 6.9) * (.42 + .58 * smooth(0, .26, L.age = (L.age || 0) + dt)), .94, dt);   // the hand lifts first, then the page goes L.v = clamp(L.v, -3.4, 3.4);
    }
    if (L.q < 0) { L.q = 0; L.v *= -.12; } if (L.q > 1) { L.q = 1; L.v *= -.12; }
    const dir = held ? drag.side : L.target > .5 ? 1 : -1, r = dir > 0 ? L.q : 1 - L.q, bow = Math.sin(Math.PI * r);
    const lead = held ? .74 * bow * (1 - .55 * r) + .10 * smooth(0, .05, r) * (1 - r) : .82 * bow * (1 - 1.55 * r);   // edge leads while pulled, trails on its air cushion while falling
    [L.d, L.dv] = spr(L.d, L.dv, dir * lead, 17, .5, dt);
    [L.c, L.cv] = spr(L.c, L.cv, dir * .42 * bow * (1 - .8 * r), 11, .8, dt);
    if (!held && Math.abs(L.target - L.q) < .0008 && Math.abs(L.v) < .012 && Math.abs(L.d) < .003 && Math.abs(L.dv) < .06 && Math.abs(L.c) < .003) { L.q = L.target; L.v = L.d = L.dv = L.c = L.cv = 0; L.moving = false; }
    return pq;
  }
  const busy = () => leaves.some(l => l.moving) || !!drag;
  function setSpread(s) { spread = s; ensure(); }

  function flipTo(s) {
    s = clamp(Math.round(s), 0, spreads - 1); if (drag) { drag.L.moving = true; drag = null; }
    const fwd = s >= spread, list = []; for (let i = 1; i <= N; i++) { const to = i <= s ? 1 : 0, L = leaves[i]; if (L.target !== to || (L.moving && L.target === to)) list.push(L); L.target = to; }
    setSpread(s);
    if (reducedMotion) { for (const L of list) { L.q = L.target; L.v = L.d = L.dv = L.c = L.cv = 0; L.moving = false; } dirty = true; prune(); return Promise.resolve(); }
    const fresh = list.filter(L => !L.moving); fresh.sort((a, b) => fwd ? a.i - b.i : b.i - a.i);
    const start = () => fresh.forEach((L, n) => { L.moving = true; L.delay = n * .085; L.age = 0; L.w = fresh.length > 1 ? 8 : 7.6; });
    if (list.length) { if (!busy() && !(tex.has(2 * s) && tex.has(2 * s + 1))) holdUntil = clock + .4; start(); return new Promise(r => waiters.push(r)); } return Promise.resolve();
  }
  function dragStart(side) {
    if (coverRun || coverQ < 1) return false;
    const i = side > 0 ? spread + 1 : spread, L = leaves[i]; if (i < 1 || i > N) return false;
    drag = { L, side: side > 0 ? 1 : -1, to: L.q, p: 0, from: L.q }; L.moving = true; L.delay = 0; return true;
  }
  // p = how far the pointer has pulled the page across, 0..1, for either side
  function dragMove(p) { if (!drag) return; p = clamp(p, 0, 1); drag.p = p; const r = Math.acos(1 - 2 * p) / Math.PI; drag.to = clamp(drag.side > 0 ? r : 1 - r, .0, 1); }
  function dragEnd(vel = 0) {
    if (!drag) return Promise.resolve(); const { L, side, p } = drag, done = p + vel * .22 > .42; drag = null;
    L.target = (side > 0) === done ? 1 : 0; L.v = clamp(L.v + side * vel * .5, -3.4, 3.4); L.w = 6.9; L.age = 1; L.moving = true;
    if (done) setSpread(clamp(spread + side, 0, spreads - 1));
    if (reducedMotion) { L.q = L.target; L.v = L.d = L.dv = L.c = L.cv = 0; L.moving = false; dirty = true; prune(); return Promise.resolve(); }
    return new Promise(r => waiters.push(r));
  }
  function open() {
    if (opened) return Promise.resolve(); opened = true;
    if (reducedMotion) { coverQ = 1; coverD = 0; dirty = true; return Promise.resolve(); }
    return new Promise(r => { coverRun = { t: 0, r }; });
  }
  function stepCover(dt) {
    const R = coverRun; R.t += dt; const T = 1.45, x = clamp(R.t / T, 0, 1);
    // slow lift, quick middle, a cushion of air at the end
    const e = x < .42 ? 1.55 * Math.pow(x, 2.1) : 0, a = 1.55 * Math.pow(.42, 2.1), sl = 1.55 * 2.1 * Math.pow(.42, 1.1), u = (x - .42) / .58;
    coverQ = x < .42 ? e : (() => { const m0 = sl * .58, h = u * u * (3 - 2 * u); return a * (2 * u * u * u - 3 * u * u + 1) + m0 * (u * u * u - 2 * u * u + u) + h; })();
    coverQ = clamp(coverQ, 0, 1); coverD = .07 * Math.sin(Math.PI * coverQ) * (1 - 1.5 * coverQ);
    if (!R.puff && x > .5 && !leaves[1].moving && leaves[1].target === 0) { R.puff = 1; leaves[1].moving = true; leaves[1].target = 0; leaves[1].dv = 3.1; leaves[1].cv = 1.2; }   // the first page is sucked up a little by the cover
    if (x >= 1 && !leaves[1].moving) { coverQ = 1; coverD = 0; coverRun = null; R.r(); } else if (R.t > 2.2) { coverQ = 1; coverRun = null; R.r(); }
  }

  let ptr = [0, 0], ptrC = [0, 0];
  function update(dt, t) {
    let moving = dirty; dirty = false; dt = Math.min(dt, .05);
    if (coverRun) { stepCover(dt); moving = true; }
    const was = busy();
    clock += dt; if (was && clock < holdUntil) moving = true; else if (was) { const n = Math.max(1, Math.ceil(dt * 120)); for (let k = 0; k < n; k++) for (const L of leaves) if (L.moving) stepLeaf(L, dt / n); moving = true; }
    for (const L of leaves) if (L.hov !== L.hovT) { L.hov += (L.hovT - L.hov) * (1 - Math.exp(-dt * 11)); if (Math.abs(L.hov - L.hovT) < .002) L.hov = L.hovT; moving = true; }
    for (const T of tabObjs) {
      const on = T.spread === spread ? 1 : 0, hv = hover && hover.tab === T.i ? 1 : 0;
      if (T.on !== on) { T.on += (on - T.on) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 9)); if (Math.abs(T.on - on) < .004) T.on = on; moving = true; }
      if (T.hov !== hv) { T.hov += (hv - T.hov) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 14)); if (Math.abs(T.hov - hv) < .004) T.hov = hv; moving = true; }
    }
    for (const [p, e] of tex) if (e.t && e.k < 1) { e.k = Math.min(1, e.k + dt * 6); applyTex(p); moving = true; }
    for (let k = 0; k < 2; k++) { const d = ptr[k] - ptrC[k]; if (Math.abs(d) > .002) { ptrC[k] += d * (1 - Math.exp(-dt * 6)); moving = true; } }
    wireM.envMapRotation.set(-ptrC[1] * .22, ptrC[0] * .3, 0);
    if (moving) solve();
    if (was && !busy()) { prune(); waiters.splice(0).forEach(f => f()); }
    return !!moving;
  }

  // ---------- questions from the others ----------
  const vA = new THREE.Vector3();
  function surfacePoint(page, u, v, outPos, outN) {
    const L = leaves[(page + 1) >> 1], fr = page & 1, s = clamp(fr ? u : 1 - u, 0, 1), y = clamp((.5 - v) * H, -H / 2, H / 2);
    if (!L.shown) poseLeaf(L);
    const i = Math.min(C.cellAt(s), NS - 2), fx = (s - S[i]) / (S[i + 1] - S[i]), hw = halfY[i] + (halfY[i + 1] - halfY[i]) * fx;
    const jj = clamp((1 - y / hw) * NY / 2, 0, NY - 1e-6), j = Math.floor(jj), fy = jj - j, a = (j * NS + i) * 3, b = a + 3, c = a + NS * 3, d = c + 3;
    // same triangles as the mesh: a,c,b and b,c,d
    let wa, wb, wc, wd; if (fx + fy <= 1) { wa = 1 - fx - fy; wb = fx; wc = fy; wd = 0; } else { wa = 0; wb = 1 - fy; wc = 1 - fx; wd = fx + fy - 1; }
    const p = L.pos, n = fr ? L.nF : L.nB;
    outPos.set(p[a] * wa + p[b] * wb + p[c] * wc + p[d] * wd, p[a + 1] * wa + p[b + 1] * wb + p[c + 1] * wc + p[d + 1] * wd, p[a + 2] * wa + p[b + 2] * wb + p[c + 2] * wc + p[d + 2] * wd).applyMatrix4(group.matrixWorld);
    if (outN) outN.set(n[a] * wa + n[b] * wb + n[c] * wc + n[d] * wd, n[a + 1] * wa + n[b + 1] * wb + n[c + 1] * wc + n[d + 1] * wd, n[a + 2] * wa + n[b + 2] * wb + n[c + 2] * wc + n[d + 2] * wd).transformDirection(group.matrixWorld);
    return outPos;
  }
  const pageVisible = page => { const L = leaves[(page + 1) >> 1]; return !!(page & 1 ? L.seeF : L.seeB); };
  function raycast(rc) {
    if (coverQ < .5) return null;
    const objs = tabObjs.map(T => T.mesh); for (const L of leaves) for (const m of L.meshes) if (m.visible) objs.push(m);
    const hs = rc.intersectObjects(objs, false); if (!hs.length) return null; let h = hs[0];
    const tb = hs.find(x => x.object.userData.tab !== undefined && x.distance < h.distance + .004); if (tb) return { tab: tb.object.userData.tab };
    const { page, face } = h.object.userData, s = h.uv.x, y = h.uv.y, u = face > 0 ? s : 1 - s, v = .5 - y / H;
    if (Math.hypot(1 - s, y + H / 2) < .15) { const side = face > 0 ? 1 : -1; if (side > 0 ? spread < spreads - 1 : spread > 0) return { corner: side, page, u, v }; }
    return { page, u, v };
  }
  function setHover(hit) {
    hover = hit; for (const L of leaves) L.hovT = 0;
    if (hit?.corner && !reducedMotion && !busy()) { const L = leaves[hit.corner > 0 ? spread + 1 : spread]; if (L.movable) { L.hovT = 1; L.hovSide = hit.corner > 0 ? 1 : -1; } }
  }
  function dispose() { dead = true; for (const e of tex.values()) e.t?.dispose(); thumbs.forEach(t => t.dispose()); trash.forEach(o => o.dispose()); wire.dispose(); key.shadow.dispose?.(); scene.remove(group, desk, key, key.target, hemi); scene.environment = oldEnv; }

  // cover print
  try { const c = await paintCover?.(); if (c) { const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; const g = k.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, k.width, k.height); g.drawImage(c, 0, 0); const t = keep(new THREE.CanvasTexture(k)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; left.board.material.userData.u.tArt.value = t; } } catch (e) { console.error('cover', e); }

  const book = {
    group, H, spreads, loadRest: smallPages, get spread() { return spread; }, get flipping() { return busy(); },
    open, flipTo, dragStart, dragMove, dragEnd, surfacePoint, pageVisible, raycast, setHover, update, dispose,
    repaint: p => (tex.has(p) ? paint(p) : Promise.resolve()),
    async repaintAll() { await smallPages(); for (const p of [...tex.keys()].sort((a, b) => pageVisible(b) - pageVisible(a))) await paint(p); dirty = true; },   // the lettering arrived late
    setPointer(x, y) { ptr[0] = x; ptr[1] = y; },            // optional: lets the wire highlight follow the pointer
    ready: () => (painting ? new Promise(r => loadWait.push(r)) : Promise.resolve()),
    // for tests and stills
    debug: { leaves, S, NS, NY, left, right, key, hemi, scene, wire, wireM, envS, tabObjs, solve, tex,
      pose(o) { if (o.cover !== undefined) { coverQ = o.cover; opened = true; coverD = .07 * Math.sin(Math.PI * coverQ) * (1 - 1.5 * coverQ); } if (o.spread !== undefined) { for (let i = 1; i <= N; i++) { leaves[i].q = leaves[i].target = i <= o.spread ? 1 : 0; leaves[i].d = leaves[i].c = 0; } setSpread(o.spread); } if (o.leaf) { const L = leaves[o.leaf.i]; Object.assign(L, o.leaf); } dirty = true; lastP = -1; } },
  };
  const first = new Promise(r => { firstWait = r; }); setSpread(0); await first; solve();   // only the open spread; loadRest() fetches the others
  return book;
}
