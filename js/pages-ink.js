// Ink tools for the pages: tracked headlines, paragraphs, handwriting, pressure-sensitive brush strokes, riso grain.
// Every coordinate is in page-WIDTH units (x 0..1, y 0..H) so both layouts share one ruler.
import { COLORS as C, FONTS as F } from './content.js';

export function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const LOOSEN = /^(tm|th|st|it|ft)$/; // pairs that would touch in tight headlines

// Two tileable grain masks. Used with destination-out, so alpha = how much ink is missing.
let masks;
function grainMasks() {
  if (masks) return masks;
  const S = 1024, r = rng(77);
  const make = (fine, patch, holes) => {
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data, N = 16, grid = Float32Array.from({ length: N * N }, r);
    const at = (i, j) => grid[(j % N) * N + (i % N)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const gx = x / S * N, gy = y / S * N, x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const p = (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
      d[(y * S + x) * 4 + 3] = 255 * (fine * r() * (.5 + p) + (patch && r() > .985 - patch * p * p ? .3 + .4 * r() : 0));
    }
    g.putImageData(im, 0, 0);
    for (let i = 0; i < holes; i++) { // tiny irregular misses
      const x = r() * S, y = r() * S, big = r() < .07, q = big ? 2.2 + r() * 2.2 : .5 + r() * 1.4, k = 6;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        if (x + ox < -9 || x + ox > S + 9 || y + oy < -9 || y + oy > S + 9) continue;
        g.beginPath();
        for (let j = 0; j < k; j++) { const a = j / k * 6.283, m = q * (.6 + .6 * ((Math.sin(i * 12.9 + j * 78.2) + 1) / 2)); g.lineTo(x + ox + Math.cos(a) * m, y + oy + Math.sin(a) * m); }
        g.closePath(); g.fill();
      }
    }
    return c;
  };
  return masks = { solid: make(.05, .06, 900), light: make(.07, 0, 0) };
}

export class Ink {
  constructor(canvas, seed) {
    this.canvas = canvas; this.g = canvas.getContext('2d'); this.W = canvas.width; this.H = canvas.height / canvas.width;
    this.r = rng(seed + 11); this.items = []; this.links = [];
    this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, canvas.width, canvas.height);
    this.g.scale(this.W, this.W);
  }
  jit(a) { return (this.r() * 2 - 1) * a; }
  grain(g, kind) {
    const p = g.createPattern(grainMasks()[kind], 'repeat'), k = 1 / 1400;
    p.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = p; g.fillRect(0, 0, 1, this.H); g.restore();
  }
  // Draw something on its own sheet, take riso grain out of it, then overprint it.
  plate(fn, blend = 'multiply') {
    const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height;
    const g = c.getContext('2d'), main = this.g; g.scale(this.W, this.W); this.g = g; fn(g); this.g = main;
    this.grain(g, 'solid');
    main.save(); main.globalCompositeOperation = blend; main.drawImage(c, 0, 0, 1, this.H); main.restore();
    c.width = c.height = 0;
  }
  // The sheet multiplies over cream paper, which would dull every colour. Dividing the paper tint out first
  // makes blue land on COLORS.blue, and a cream print area land on plain paper.
  finish() {
    this.grain(this.g, 'light');
    const { width: w, height: h } = this.canvas, im = this.g.getImageData(0, 0, w, h), d = im.data, t = parseInt(C.paper.slice(1), 16), lut = [t >> 16, t >> 8 & 255, t & 255].map(p => Uint8ClampedArray.from({ length: 256 }, (_, v) => v * 255 / p));
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { d[i] = lut[0][d[i]]; d[i + 1] = lut[1][d[i + 1]]; d[i + 2] = lut[2][d[i + 2]]; }
    this.g.putImageData(im, 0, 0); return this.canvas;
  }
  // Text is measured at 100px and scaled: tiny font sizes in unit space would be rounded.
  font(weight, family) { this.g.font = `${weight} 100px "${family}", ${family === F.hand ? 'cursive' : 'sans-serif'}`; }
  measure(s, weight, size, track = 0, family = F.sans) { this.font(weight, family); return (this.g.measureText(s).width / 100 + track * (s.length - 1)) * size; }
  glyphs(s, x, y, size, track, wob = 0) {
    const g = this.g; let pre = '', i = 0, open = 0;
    g.save(); g.translate(x, y); g.scale(size / 100, size / 100);
    for (const ch of s) {
      if (track < -.02 && LOOSEN.test(pre.slice(-1) + ch)) open += 2.6;
      const w = g.measureText(pre + ch).width - g.measureText(ch).width + track * 100 * i++ + open; pre += ch;
      if (wob) { g.save(); g.translate(w, this.jit(2.2 * wob)); g.rotate(this.jit(.028 * wob)); g.fillText(ch, 0, 0); g.restore(); }
      else g.fillText(ch, w, 0);
    }
    g.restore();
  }
  note(x, y, w, h, name) { this.items.push({ x, y, w, h, name }); return { x, y, w, h }; }

  // Big headline. miss = second plate slightly out of register.
  head(text, x, y, size, { lead = .88, track = -.045, color = C.blue, miss = 0, weight = 900, align = 'left' } = {}) {
    const lines = text.split('\n'), left = l => align === 'right' ? x - this.measure(l, weight, size, track) : x;
    const run = (dx, dy, col, blend) => this.plate(g => { lines.forEach((l, i) => { const X = left(l); this.font(weight, F.sans); g.fillStyle = col; this.glyphs(l, X + dx, y + i * lead * size + dy, size, track); }); }, blend);
    if (miss) run(miss, miss * .8, color === C.blue ? C.pink : C.blue);
    run(0, 0, color, miss ? 'source-over' : 'multiply'); // blue is dense ink: it covers the pink instead of going purple
    return lines.map((l, i) => {
      const w = this.measure(l, weight, size, track), m = this.g.measureText(l), a = m.actualBoundingBoxAscent / 100 * size, d = m.actualBoundingBoxDescent / 100 * size;
      return this.note(left(l), y + i * lead * size - a, w, a + d, l);
    });
  }
  // Paragraph with no single-word last line. Returns word boxes so marks can find phrases.
  para(text, x, y, width, size, { lh = 1.42, weight = 500, color = C.ink, track = weight > 600 ? -.004 : .004, gap = .55, balance = false } = {}) {
    const words = [], W = s => this.measure(s, weight, size, track); let yy = y, maxW = 0;
    this.g.fillStyle = color;
    for (const block of text.split('\n\n')) {
      const ws = block.split(' ');
      const wrap = lim => { const L = [[]]; for (const w of ws) { const cur = L[L.length - 1]; if (cur.length && W([...cur, w].join(' ')) > lim) L.push([w]); else cur.push(w); } return L; };
      let L = wrap(width); const n = L.length;
      for (let k = .99; k > .7 && n > 1 && (L[n - 1].length < 2 || W(L[n - 1].join(' ')) < width * (balance ? .7 : .3)); k -= .01) { const t = wrap(width * k); if (t.length !== n) break; L = t; }
      for (const l of L) {
        this.font(weight, F.sans); this.glyphs(l.join(' '), x, yy, size, track);
        let pre = '';
        for (const w of l) { words.push({ t: w, x: x + (pre ? W(pre + ' ') + track * size : 0), y: yy, w: W(w), size }); pre = pre ? pre + ' ' + w : w; }
        maxW = Math.max(maxW, W(l.join(' '))); yy += lh * size;
      }
      yy += gap * size;
    }
    const bottom = yy - (gap + lh) * size;
    this.note(x, y - size * .74, maxW, bottom - y + size * .96, text.slice(0, 24));
    return { words, bottom, w: maxW };
  }
  // Box(es) of a phrase inside a paragraph, one per line. Empty when the wording changed, so marks just vanish.
  find(p, phrase) {
    const q = phrase.split(' '), ws = p.words;
    for (let i = 0; i <= ws.length - q.length; i++) if (q.every((w, j) => ws[i + j].t === w)) {
      const L = []; for (const w of ws.slice(i, i + q.length)) { const l = L[L.length - 1]; if (l && l.y === w.y) l.w = w.x + w.w - l.x; else L.push({ ...w }); }
      return L;
    }
    return [];
  }
  // Highlighter over printed words: flat chisel tip, a little uneven, darker where the pen stops.
  highlight(p, phrases, color = C.pink) {
    const g = this.g, bare = t => t.replace(/[.,]+$/, ''), ws = p.words.flatMap(w => { let x = w.x; return w.t.split('\u00a0').map((t, i, a) => { const part = a.length > 1 ? w.w * t.length / w.t.length : w.w, r = { t, x, y: w.y, w: part, size: w.size }; x += part + (a.length > 1 ? w.w / w.t.length : 0); return r; }); });
    for (const ph of phrases) {
      const q = ph.split(' '), i = ws.findIndex((_, i) => q.every((w, j) => ws[i + j] && bare(ws[i + j].t) === w)); if (i < 0) { console.warn('no words to highlight:', ph); continue; }
      const L = []; for (const w of ws.slice(i, i + q.length)) { const l = L[L.length - 1], ww = w.w * (bare(w.t).length + .001) / w.t.length + (bare(w.t) !== w.t ? w.size * .12 : 0); if (l && l.y === w.y) l.w = w.x + ww - l.x; else L.push({ x: w.x, y: w.y, w: ww, size: w.size }); }
      for (const l of L) {
        const s = l.size, a = l.x - s * .12, b = l.x + l.w + s * .08, t = l.y - s * .80, u = l.y + s * .26, j = () => this.jit(s * .05), sl = s * .09;
        g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.globalAlpha = .34;
        g.beginPath(); g.moveTo(a + sl + j(), t + j()); g.quadraticCurveTo((a + b) / 2, t + j() - s * .03, b + sl + j(), t + j() - s * .03); g.lineTo(b - sl * .3 + j(), u + j()); g.quadraticCurveTo((a + b) / 2, u + j(), a + j(), u + j() + s * .02); g.closePath(); g.fill();
        g.globalAlpha = .13; for (const [x, w] of [[a + sl * .4, s * .16], [b - s * .16, s * .18]]) { g.beginPath(); g.moveTo(x + sl * .5, t + s * .03); g.lineTo(x + w + sl * .5, t + s * .02); g.lineTo(x + w - sl * .3, u - s * .02); g.lineTo(x - sl * .3, u); g.closePath(); g.fill(); }
        g.restore();
      }
    }
  }
  handLines(text, size, width) { const L = ['']; for (const w of text.split(' ')) { const c = L[L.length - 1]; if (c && this.measure(c + ' ' + w, 400, size, 0, F.hand) > width) L.push(w); else L[L.length - 1] = c ? c + ' ' + w : w; } return L; }
  // Handwriting: slight tilt, each letter a hair off the baseline.
  hand(lines, x, y, size, { lead = .98, tilt = -2, color = C.blue, wob = 1, step = 0 } = {}) {
    const g = this.g, a = tilt * Math.PI / 180, s = Math.sin(a); let l0 = 9, r0 = 0, t0 = 9, b0 = 0;
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = color;
    lines.forEach((l, i) => {
      const w = this.measure(l, 400, size, 0, F.hand), bx = step * i, by = i * lead * size;
      g.save(); g.translate(bx + this.jit(.004), by); g.rotate(this.jit(.006)); this.glyphs(l, 0, 0, size, 0, wob); g.restore();
      for (const [u, v] of [[bx, by - size * .6], [bx + w, by - size * .6], [bx, by + size * .17], [bx + w, by + size * .17]]) { const X = x + u - v * s, Y = y + v + u * s; l0 = Math.min(l0, X); r0 = Math.max(r0, X); t0 = Math.min(t0, Y); b0 = Math.max(b0, Y); }
    });
    g.restore();
    return this.note(l0, t0, r0 - l0, b0 - t0, lines[0]);
  }
  // Pen stroke with pressure. pts in page units, smoothed.
  brush(pts, w, { color = C.blue, wob = .0016, ends = [.35, .2], alpha = 1 } = {}) {
    const P = [], n = pts.length, at = i => pts[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < n - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], steps = Math.max(5, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / .006));
      for (let k = 0; k < steps + (i === n - 2 ? 1 : 0); k++) {
        const t = k / steps, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
        P.push([f(0), f(1)]);
      }
    }
    const m = P.length, ph = [this.r() * 6, this.r() * 6, this.r() * 6], g = this.g; let prev;
    g.save(); g.globalAlpha = alpha; g.fillStyle = color;
    const path = new Path2D();
    for (let i = 0; i < m; i++) {
      const t = i / (m - 1), a = P[Math.max(0, i - 1)], b = P[Math.min(m - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      const press = Math.min(1, ends[0] + t * 9) * Math.min(1, ends[1] + (1 - t) * 5) * (.82 + .2 * Math.sin(t * 7 + ph[0]) + .1 * Math.sin(t * 23 + ph[1]));
      const o = Math.sin(t * 11 + ph[2]) * wob, h = w / 2 * press, cx = P[i][0] + nx * o, cy = P[i][1] + ny * o, q = [cx + nx * h, cy + ny * h, cx - nx * h, cy - ny * h];
      // quads plus round joints, wound the same way, in one path: tight turns stay solid
      if (prev) { path.moveTo(prev[0], prev[1]); path.lineTo(q[0], q[1]); path.lineTo(q[2], q[3]); path.lineTo(prev[2], prev[3]); path.closePath(); }
      path.moveTo(cx + h, cy); path.arc(cx, cy, h, 0, 6.2832, true); prev = q;
    }
    g.fill(path); g.restore();
  }
  underline(x, y, w, t = .007, o = {}) { const s = o.slope ?? -.006; this.brush([[x - .004, y + this.jit(.002)], [x + w * .3, y + .003 + w * s * .3], [x + w * .7, y - .002 + w * s * .7], [x + w + .008, y + w * s + this.jit(.003)]], t, o); }
  // A quick there-and-back underline, the way you do it when you mean it.
  swash(x, y, w, t = .009, o = {}) { this.brush([[x, y], [x + w * .5, y - .008], [x + w, y - .012], [x + w * .93, y + .002], [x + w * .45, y + .010], [x + w * .22, y + .018], [x + w * .5, y + .021], [x + w * .72, y + .018]], t, o); }
  ring(x, y, w, h, t = .005, o = {}) { // open, overshooting circle
    const cx = x + w / 2, cy = y + h / 2, P = []; for (let i = 0; i <= 15; i++) { const a = -2.3 + i / 15 * 6.9, k = 1 + i * .006; P.push([cx + Math.cos(a) * w / 2 * k, cy + Math.sin(a) * h / 2 * k + i * .0004]); }
    this.brush(P, t, o);
  }
  arrow(pts, t = .006, o = {}) {
    this.brush(pts, t, o); const e = pts[pts.length - 1], p = pts[pts.length - 2], a = Math.atan2(e[1] - p[1], e[0] - p[0]) + (o.turn || 0), l = o.headLen || .034;
    for (const s of [2.55, -2.65]) this.brush([e, [e[0] + Math.cos(a + s) * l * .5 + this.jit(.001), e[1] + Math.sin(a + s) * l * .5], [e[0] + Math.cos(a + s) * l, e[1] + Math.sin(a + s) * l]], t * .95, o);
  }
  pencil(x1, y1, x2, y2) { for (let i = 0; i < 2; i++) this.brush([[x1 + this.jit(.004), y1], [(x1 + x2) / 2, (y1 + y2) / 2 + this.jit(.0012)], [x2 + this.jit(.006), y2]], .0017, { color: C.ink, alpha: .17, wob: .0004, ends: [.6, .5] }); }
  // Underlined text you can click. hot = hovered. extraH / extraW widen the target over a descriptor.
  link(text, href, label, x, y, size, { hot = false, sans = false, tilt = -2, extraH = 0, extraW = 0 } = {}) {
    let w;
    if (sans) { w = this.measure(text, 900, size, -.03); this.g.fillStyle = C.blue; this.glyphs(text, x, y, size, -.03); this.note(x, y - size * .74, w, size * .95, text); }
    else { w = this.measure(text, 400, size, 0, F.hand); this.hand([text], x, y, size, { tilt }); }
    const s = sans ? -.004 : Math.tan(tilt * Math.PI / 180), uy = y + size * (sans ? .23 : .17);
    this.underline(x, uy, w, hot ? .013 : .0065, { color: hot ? C.pink : C.blue, slope: s });
    const pad = .018, top = y - size * (sans ? .76 : .66) + Math.min(0, s * w) - pad, rect = { x: x - pad, y: top / this.H, w: Math.max(w, extraW) + pad * 2, h: (Math.max(uy, y + extraH) + pad - top) / this.H };
    this.links.push({ href, label, rect }); return { x, y, w, right: x + w };
  }
  art(img, x, y, w, { rot = 0, alpha = 1, flip = false, blend = 'multiply', cut } = {}) {
    const g = this.g, h = w * img.naturalHeight / img.naturalWidth;
    g.save(); g.globalCompositeOperation = blend; g.globalAlpha = alpha; g.imageSmoothingQuality = 'high'; g.translate(x + w / 2, y + h / 2); g.rotate(rot * Math.PI / 180); g.scale(flip ? -1 : 1, 1);
    if (cut) { const p = new Path2D(); p.rect(-w, -h, w * 2, h * 2); p.rect(-w / 2 + cut[0] * w, -h / 2 + cut[1] * h, cut[2] * w, cut[3] * h); g.clip(p, 'evenodd'); } // leave out a stray scan mark
    g.drawImage(img, -w / 2, -h / 2, w, h); g.restore();
  }
}
