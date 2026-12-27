// Joins the book, pages, polaroids and note. Owns camera, input and the render loop.
import * as THREE from 'three';
import { fetchMaps } from './book-mat.js';
import { TABS, PAGES, PHOTOS, LINKS, FACTS, TIP } from './content.js';
import { createPages, mountFallback, tapPhoto } from './pages.js';
import { createCutout } from './cutout.js';
import { createSticker } from './sticker.js';
import { GFX } from './quality.js';
import { loadStats } from './stats.js';
import { createPad } from './pad.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches || Q.has('still');
const canvas = $('stage'), root = document.documentElement;
const isTall = () => innerWidth / innerHeight < .92;
const layout = isTall() ? 'tall' : 'wide', tall = layout === 'tall';
const BASE = 'assets/';

function webgl() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }

async function start() {
  if (!webgl() || Q.has('plain')) { await loadStats(); return fallback(); }
  root.dataset.gfx = GFX.tier;
  const [{ createBook }, { createPolaroids, photoFiles, loadImage }, { createNote }] = await Promise.all([import('./book.js'), import('./polaroids.js'), import('./note.js'), loadStats()]);
  // start every download side by side; the book opens when all of it is in
  fetchMaps(BASE); for (const p of [...PHOTOS].sort((a, b) => a.page - b.page)) photoFiles(BASE + 'photos/', p.id);
  for (const k of ['albedo', 'normal', 'rough', 'shadow']) loadImage(`${BASE}face/face-${k}.webp`);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, .1, 30);
  scene.add(camera);

  const pages = await createPages({ layout, assetsBase: BASE, pxWidth: tall ? GFX.page.tall : GFX.page.wide });
  const drawings = pages.loadAll();
  const book = await createBook({ scene, renderer, layout, pageCount: PAGES.length, paintPage: pages.paintPage, paintCover: pages.paintCover, paintThumb: pages.paintThumb, tabs: TABS, assetsBase: BASE, reducedMotion });
  const pol = await createPolaroids({ scene, camera, renderer, book, layout, assetsBase: BASE, reducedMotion, first: 0 });
  // The magazine face and the sticker lie on the very next spread, so they are ready before the book opens.
  const none = { update: () => false }, orNone = p => p.catch(e => { console.error(e); return none; });
  const [face, sticker, tip] = await Promise.all([orNone(createCutout({ scene, renderer, book, layout, assetsBase: BASE, reducedMotion })), orNone(createSticker({ scene, renderer, book, layout, reducedMotion })), orNone(createSticker({ scene, renderer, book, layout, reducedMotion, def: TIP }))]);
  let note = { open: false, update: () => false, raycast: () => false, setHover() {}, toggle() {} };   // the real one lies on the last page and arrives later

  // ---------- where we are ----------
  // On a phone one page fills the screen, so `side` says which half of the spread we look at.
  let side = tall ? 1 : 0, dirty = 2;
  const wake = () => { dirty = 2; };
  const last = book.spreads - 1;

  // ---------- camera ----------
  const look = new THREE.Vector3(), aim = { x: 0, y: 0, px: 0, py: 0 }, cur = { x: 0, px: 0, py: 0, d: 0 };
  // Sharp when still. In light mode the picture is a little softer while something moves, and softer again if frames still come too slowly.
  let sharpness = 0, movingAt = GFX.moving, slow = 0, seen = 0, lastMove = -1e4;
  function sharpen(moving) {
    const want = Math.min(devicePixelRatio || 1, moving ? movingAt : GFX.sharp); if (Math.abs(want - sharpness) < .01) return;
    sharpness = want; renderer.setPixelRatio(want); renderer.setSize(canvas.clientWidth, canvas.clientHeight, false); dirty = 2;
  }
  // Under 25 frames a second over a stretch of movement: step down. 30 is left alone, since phones hold to 30 in Low Power Mode.
  function pace(ms) {
    if (ms > 400) return; seen++; slow += ms; if (seen < 18) return; const avg = slow / seen; seen = slow = 0;
    if (avg > 40 && movingAt > GFX.least) { movingAt = Math.max(GFX.least, Math.min(movingAt, devicePixelRatio || 1) * .8); if (GFX.tier === 'high' && movingAt <= GFX.least) try { sessionStorage.setItem('gfx', 'light'); } catch {} }
  }
  let dist = 4, tilt = tall ? .10 : .16, dragX = 0, drop = 0;
  function frame() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    sharpness = 0; sharpen(false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const needH = book.H * (tall ? 1.13 : 1.16), needW = tall ? 1.13 : 2.34;
    // short windows: keep a strip under the book free for the arrows
    const room = tall ? 0 : Math.max(h * (1 - 1 / 1.16), 66);
    dist = Math.max(tall ? needH / (2 * t) : book.H * h / (h - room) / (2 * t), needW / (2 * t * camera.aspect));
    const px = h / (2 * t * dist); drop = tall ? 0 : Math.max(0, 54 - (h - book.H * px) / 2) / px; wake();
  }
  let closed = !reducedMotion;
  const targetX = () => tall ? (side ? .52 : -.52) : closed ? .5 : 0;
  function moveCamera(dt) {
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 7), kx = reducedMotion ? 1 : 1 - Math.exp(-dt * (tall ? 9 : 6));
    const tx = targetX() + dragX, ox = cur.x, op = cur.px, oy = cur.py, od = cur.d;
    cur.x += (tx - cur.x) * kx; cur.px += (aim.px - cur.px) * k; cur.py += (aim.py - cur.py) * k;
    const td = dist * (1 + (book.flipping && !tall ? .09 : 0)); cur.d += (td - (cur.d || td)) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 2.6)); if (!od) cur.d = td;
    const sway = reducedMotion ? 0 : (tall ? .05 : .13);
    const yoff = tall ? -.035 : -.01 - drop;
    camera.position.set(cur.x + cur.px * sway, -cur.d * Math.sin(tilt) + cur.py * sway + yoff, cur.d * Math.cos(tilt));
    look.set(cur.x + cur.px * sway * .12, yoff, 0); camera.lookAt(look);
    return Math.abs(cur.x - ox) + Math.abs(cur.px - op) + Math.abs(cur.py - oy) + Math.abs(cur.d - od) > 2e-5;
  }

  // ---------- moving through the book ----------
  let hinted = false, isOpen = false, queued = null;
  const flipped = () => { if (!hinted) { hinted = true; root.classList.add('has-flipped'); } };
  function syncUI() {
    const atStart = book.spread === 0 && (!tall || side === 0), atEnd = book.spread === last && (!tall || side === 1);
    const p = $('prev'), n = $('next'); if (p) p.disabled = atStart; if (n) n.disabled = atEnd;
    pol.spreadChanged(book.spread); history.replaceState(null, '', book.spread ? '#' + (book.spread + 1) : location.pathname + location.search);
    root.dataset.spread = book.spread; tapHint(); wake();
  }
  // The sticker on the first page says photos can be tapped. On every page with photos one of them also stirs a little every few seconds until a photo on the page has been picked up.
  const pickedOn = new Set(); let nudgeT = 0;
  function tapHint() {
    clearTimeout(nudgeT); const open = [book.spread * 2, book.spread * 2 + 1].filter(p => !tall || p % 2 === side), here = open.filter(p => tapPhoto(PAGES[p].id, tall));
    const ids = here.filter(p => !pickedOn.has(p)).map(p => tapPhoto(PAGES[p].id, tall)); if (!ids.length || reducedMotion) return;
    let n = 0; const step = () => { if (!pol.held && !book.flipping && !down && !document.hidden) { pol.nudge(ids[n++ % ids.length]); wake(); } if (n < 12) nudgeT = setTimeout(step, 2400); }; nudgeT = setTimeout(step, 800);
  }
  let asked = 0;   // a photo or note asked for before it arrived is dropped if the visitor has moved on
  async function go(s, wantSide) {
    s = Math.max(0, Math.min(last, s)); if (!isOpen) { queued = () => go(s, wantSide); return; }
    if (pol.held) { showHolding(null); returnFocus = null; pol.putDown(); }
    if (wantSide !== undefined) side = wantSide;
    if (s !== book.spread) { flipped(); const f = book.flipTo(s); wake(); syncUI(); await f; }
    syncUI();
  }
  const next = () => { if (!isOpen) { queued = next; return; } if (tall && side === 0) { flipped(); side = 1; return syncUI(); } if (book.spread < last) return go(book.spread + 1, tall ? 0 : undefined); };
  const prev = () => { if (!isOpen) return; if (tall && side === 1) { flipped(); side = 0; return syncUI(); } if (book.spread > 0) return go(book.spread - 1, tall ? 1 : undefined); };

  // ---------- picking a print up ----------
  const holding = $('holding');
  function showHolding(id) {
    if (!holding) return; const p = PHOTOS.find(q => q.id === id), cap = $('holding-caption'), a = $('holding-link');
    holding.hidden = !p; root.classList.toggle('is-holding', !!p); if (!p) return;
    if (cap) cap.textContent = p.cap;
    if (a) { a.hidden = !p.link; if (p.link) { a.href = LINKS[p.link]; a.textContent = p.cta || 'Play it'; } }
  }
  const pad = createPad();
  let returnFocus = null;
  async function pick(id, viaKeys) { tip.calmDown?.(); pickedOn.add(PHOTOS.find(p => p.id === id)?.page); tapHint(); returnFocus = viaKeys ? document.activeElement : null; showHolding(id); wake(); if (viaKeys) $('putback')?.focus(); await pol.pickUp(id); wake(); }
  async function put() { showHolding(null); wake(); returnFocus?.focus?.(); returnFocus = null; await pol.putDown(); wake(); }
  $('putback')?.addEventListener('click', put);

  // ---------- pointer ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hitAt(x, y, touch) {
    const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    if (pol.held) { const h = pol.raycast(ray); return h && h.id === pol.held ? { held: h.id } : { away: true }; }
    if (!book.flipping) { const h = pol.raycast(ray); if (h) return { photo: h.id }; if (note.raycast(ray)) return { note: true }; }
    let b = book.raycast(ray);
    if (tall && touch && b?.tab === undefined) for (const o of [16, -16]) { // the tabs are thin on a phone: catch a near miss
      ndc.x = (x + o - r.left) / r.width * 2 - 1; ray.setFromCamera(ndc, camera); const q = book.raycast(ray); if (q?.tab !== undefined) { b = q; break; }
    }
    if (!b) return null;
    if (b.page !== undefined) { const l = pages.hitLink(b.page, b.u, b.v); if (l) return { link: l, page: b.page }; }
    return b;
  }
  const pagePx = () => canvas.clientHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist);
  let down = null, hoverPage = null;
  function hover(h) {
    pol.setHover(h?.photo || null); note.setHover(!!h?.note);
    book.setHover(h && (h.tab !== undefined || h.corner) ? h : null);
    const page = h?.link ? h.page : null;
    if (hoverPage !== null && hoverPage !== page && pages.setLinkHover(hoverPage, null)) book.repaint(hoverPage);
    if (page !== null) { const i = pages.linksOn(page).findIndex(l => l.href === h.link.href && l.label === h.link.label); if (pages.setLinkHover(page, i < 0 ? null : i)) book.repaint(page); }
    hoverPage = page;
    canvas.style.cursor = !h ? 'default' : h.photo || h.note || h.link || h.tab !== undefined || h.held || h.away ? 'pointer' : 'grab';
    wake();
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button) return; const h = hitAt(e.clientX, e.clientY, e.pointerType !== 'mouse');
    down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, v: 0, h, mode: null }; try { canvas.setPointerCapture(e.pointerId); } catch {}
  });
  canvas.addEventListener('pointermove', e => {
    aim.px = e.clientX / innerWidth * 2 - 1; aim.py = -(e.clientY / innerHeight * 2 - 1); pol.onPointer(aim.px, aim.py); book.setPointer?.(aim.px, aim.py); wake();
    if (!down) { if (e.pointerType === 'mouse') hover(hitAt(e.clientX, e.clientY)); return; }
    const dx = e.clientX - down.x, now = performance.now(), ddt = Math.max(1, now - down.t2 || 16); down.v = .6 * down.v + .4 * (e.clientX - down.lx) / ddt; down.lx = e.clientX; down.t2 = now;
    if (!down.mode && isOpen && !pol.held && Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(e.clientY - down.y) * .8) {
      const dir = dx < 0 ? 1 : -1;                                   // +1: towards the next page
      if (tall && ((dir > 0 && side === 0) || (dir < 0 && side === 1))) down.mode = 'pan';
      else if (dir > 0 ? book.spread < last : book.spread > 0) { down.mode = 'flip'; down.dir = dir; hover(null); book.dragStart(dir); flipped(); }
      else down.mode = 'none';
      canvas.style.cursor = 'grabbing';
    }
    if (down.mode === 'flip') { const p = Math.max(0, Math.min(1, -dx * down.dir / (pagePx() * (tall ? .95 : 1.75)))); down.p = p; book.dragMove(p); if (tall) dragX = -down.dir * p * 1.04; }
    if (down.mode === 'pan') dragX = -dx / pagePx();
  });
  async function up(e) {
    if (!down) return; const d = down; down = null; wake(); canvas.style.cursor = 'default';
    if (d.mode === 'flip') {
      const v = -d.v * d.dir * 1000 / (pagePx() * (tall ? .95 : 1.75)), done = d.p + v * .22 > .42; dragX = 0;
      const before = book.spread; if (tall && done) side = d.dir > 0 ? 0 : 1;
      const r = book.dragEnd(v); wake(); await r; if (tall && book.spread === before) side = d.dir > 0 ? 1 : 0; syncUI(); return;
    }
    if (d.mode === 'pan') { const m = dragX; dragX = 0; if (Math.abs(m) > .22 || Math.abs(d.v) > .35) { side = m > 0 ? 1 : 0; flipped(); } syncUI(); return; }
    if (d.mode || e.type === 'pointercancel' || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
    const h = d.h; if (!h) return;
    if (h.held) { pol.pickUp(h.held); return; }                      // tap the held print again: turn it over
    if (h.away) return put();
    if (h.photo) return pick(h.photo);
    if (h.note) { note.toggle(); return; }
    if (h.link?.href === '#awards') { hover(null); return pad.show(); }
    if (h.link) { window.open(h.link.href, '_blank', 'noopener'); return; }
    if (h.tab !== undefined) return go(TABS[h.tab].spread, tall ? 0 : undefined);
    if (h.corner) return h.corner > 0 ? next() : prev();
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { if (!down) { aim.px = aim.py = 0; hover(null); } });
  // One gesture turns one page. A trackpad keeps sending a fading tail after the fingers lift, so stay locked until it goes quiet or clearly speeds up again.
  let wheelAt = 0, wheelSum = 0, wheelLast = 0, wheelAvg = 0, wheelLock = false;
  addEventListener('wheel', e => { if (e.ctrlKey || pad.open) return; e.preventDefault(); 
    const n = performance.now(), gap = n - wheelLast, dl = (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 30 : 1), m = Math.abs(dl), was = wheelAvg; wheelLast = n; wheelAvg = gap > 150 ? m : .7 * was + .3 * m;
    if (pol.held || !isOpen) return; if (gap > 150) wheelSum = 0;
    if (wheelLock) { const age = n - wheelAt; if (age > 450 && (gap > 150 || (m > 24 && m > was * 1.8) || (age > 1000 && m > 60 && m >= was))) wheelLock = false; else return; }
    wheelSum = wheelSum * .8 + dl; if (Math.abs(wheelSum) > 60) { wheelAt = n; wheelLock = true; wheelSum > 0 ? next() : prev(); wheelSum = 0; } }, { passive: false });

  // ---------- keys, buttons, DOM mirror ----------
  addEventListener('keydown', e => {
    if (pad.open) return;
    if (e.key === 'Escape' && pol.held) return put();
    if (e.key === 'Tab' && pol.held && holding) { // stay in the little bar while a print is in the hand
      const f = [...holding.querySelectorAll('a,button')].filter(q => !q.hidden), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); return;
    }
    if (pol.held || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
    if (e.key === 'Home') { e.preventDefault(); go(0, tall ? 1 : undefined); } if (e.key === 'End') { e.preventDefault(); go(last, tall ? 1 : undefined); }
  });
  $('next')?.addEventListener('click', next); $('prev')?.addEventListener('click', prev);
  document.addEventListener('sketchbook:goto', e => { const { spread, page } = e.detail || {}; go(spread ?? 0, tall && page !== undefined ? page % 2 : undefined); });
  document.addEventListener('sketchbook:awards', () => { asked++; go(2, tall ? 1 : undefined).then(() => pad.show()); });
  document.addEventListener('sketchbook:facts', async e => { const mine = ++asked; await noteReady; if (mine !== asked) return; const want = e.detail?.open; if (want === undefined || want !== note.open) { go(FACTS.page >> 1, tall ? 1 : undefined).then(() => note.toggle()); } });
  document.addEventListener('sketchbook:photo', e => { const p = PHOTOS.find(q => q.id === e.detail?.id); const mine = ++asked; if (p) go(p.page >> 1, tall ? p.page % 2 : undefined).then(() => pol.whenReady(p.id)).then(() => { if (mine === asked && book.spread === p.page >> 1 && !pol.held) pick(p.id, true); }); });
  let rt; addEventListener('resize', () => { frame(); clearTimeout(rt); rt = setTimeout(() => { if (isTall() !== tall) location.reload(); }, 250); });
  document.addEventListener('visibilitychange', wake);
  // A phone short of memory can take the graphics away, which leaves blank paper. Start again on the same page; the second time in one visit, show the plain text version.
  canvas.addEventListener('webglcontextlost', () => {
    let n = 1; try { n = +sessionStorage.getItem('lost') + 1; sessionStorage.setItem('lost', n); sessionStorage.setItem('gfx', 'light'); } catch { n = 2; }
    const again = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', again); const u = new URL(location.href); u.hash = book.spread + 1; if (n > 1) u.searchParams.set('plain', ''); history.replaceState(null, '', u); location.reload(); };
    document.addEventListener('visibilitychange', again); again();
  });
  addEventListener('hashchange', () => go((parseInt(location.hash.slice(1), 10) || 1) - 1, tall ? 0 : undefined));

  // ---------- loop: only draws when something moves ----------
  let prevT = performance.now(), drawn = 0, noteIn; const noteReady = new Promise(r => { noteIn = r; });
  // Everything past the first spread. Behind the loading screen it only pauses for breath; if the book had to open early, painting waits for a still moment.
  const calm = async () => { if (!root.classList.contains('is-ready')) return new Promise(r => setTimeout(r, 0)); do await new Promise(r => setTimeout(r, 30)); while (!isOpen || book.flipping || down || pol.held || performance.now() - lastMove < 250); };
  async function loadRest() {
    const n = createNote({ scene, book, layout, assetsBase: BASE, reducedMotion, calm });
    await Promise.all([drawings, book.ready(), pol.loadRest(calm), book.loadRest(calm), n.then(x => { note = x; noteIn(); wake(); }, e => console.error('note', e))]);
    await calm(); await renderer.compileAsync(scene, camera); root.dataset.all = '1'; wake();
  }
  function tick(now) {
    requestAnimationFrame(tick); if (document.hidden) { prevT = now; return; }
    const ms = now - prevT, dt = Math.min(.05, ms / 1000), t = now / 1000; prevT = now;
    const a = book.update(dt, t), b = pol.update(dt, t), c = note.update(dt, t), d = moveCamera(dt), f = face.update(dt), l = sticker.update(dt), m = tip.update(dt);
    const moves = book.flipping || !isOpen && root.classList.contains('is-ready') || pol.moving && !pol.stirring || c || d || f || l; if (moves) { if (now - lastMove < 100) pace(ms); lastMove = now; }
    if (a || b || c || d || f || l || m) dirty = 2; sharpen(now - lastMove < 160); if (dirty > 0) { dirty--; renderer.render(scene, camera); drawn++; }
  }
  frame(); requestAnimationFrame(tick);
  window.sketchbook = { book, pol, tip, get note() { return note; }, pages, gfx: GFX, get movingAt() { return movingAt; }, get sharpness() { return sharpness; }, go, next, prev, pick, put, camera, renderer, scene, get side() { return side; }, get drawn() { return drawn; } };

  const want = Math.min(last, Math.max(0, (parseInt(location.hash.slice(1), 10) || 1) - 1));
  // Nobody turns a page before every page and photo is in. If nothing at all arrives for 20 seconds the connection is gone, so open with what there is and keep trying.
  const quiet = new Promise(r => { let had = -1, since = performance.now(); const t = setInterval(() => {
    const now = performance.getEntriesByType('resource').length + pol.prints.length; if (root.classList.contains('is-ready')) return clearInterval(t);
    if (now !== had) { had = now; since = performance.now(); } else if (performance.now() - since > 20000) { clearInterval(t); console.warn('opening early: the connection went quiet'); r(); } }, 500); });
  await Promise.race([loadRest().catch(e => console.error('rest', e)), quiet]);
  root.classList.add('is-ready');
  cur.x = targetX(); cur.d = reducedMotion ? dist : dist * 1.16; // starts a step back and comes in as the cover opens
  const opening = book.open(); setTimeout(() => { closed = false; wake(); }, 450); await opening; closed = false; isOpen = true;
  if (queued) { const f = queued; queued = null; f(); } else if (want) await go(want, tall ? 0 : undefined);
  pages.fontsLate?.then(() => book.repaintAll()).then(wake);
  syncUI(); root.classList.add('is-open'); root.dataset.ready = '1';
}
function fallback(err) { if (err) console.error(err); root.classList.add('is-plain'); mountFallback(); root.dataset.ready = 'plain'; }
start().catch(fallback);
