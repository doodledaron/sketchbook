// The compositions and the cover. T = phone page. Units: page width. All words come from content.js.
import { COLORS as C, FONTS as F, PAGES, LINKS } from './content.js';
const GLUE = ['Kling 2.0', '46 a month', 'Top 20', '22 seconds', 'A 3D', 'I showed', 'I advise', 'I spoke', '2 hours', 'Apps Script'];
export const glue = s => GLUE.reduce((t, g) => t.replace(g, g.replace(' ', '\u00a0')), s);
const P = Object.fromEntries(PAGES.map(p => [p.id, p]));

export const ART = { flower: ['flower_blue'], stage: ['daron'], eyes: ['eyebig_blue'], facts: ['stay_blue'], numbers: ['mohawk', 'curly', 'shaggy', 'horns', 'mane', 'crown'].map(n => 'face_' + n), jams: ['eyepen_blue'], cover: ['eyepen_blue'] };
const mark = (k, q, phrase, t = .0065) => { for (const m of k.find(q, phrase)) k.underline(m.x, m.y + m.size * .25, m.w, t, { color: C.pink }); };

// The one photo a page stirs now and then, to show that photos can be picked up: [tall page, wide page].
const STIR = { hello: ['talk', 'talk'], legal: ['aws', 'aws'], door: ['house', 'bells'], play: ['gal', 'gal'], content: ['doodle', 'doodle'], posts: ['rinjani', 'rinjani'], jams: ['mv1', 'mv1'] };
export const tapPhoto = (id, T) => STIR[id]?.[T ? 0 : 1];

export const PAINT = {
  flower(k, T, art) { // ribbons run off the outer edge and into the gutter
    k.art(art.flower_blue, T ? -.165 : -.08, T ? .085 : -.01, T ? 1.2 : 1.09);
  },

  hello(k, T) {
    const p = P.hello, s = T ? .325 : .3, x = .108, y1 = T ? .305 : .268, L = .86, [day, night] = p.hand;
    k.pencil(.02, y1, .985, y1); k.pencil(.02, y1 - s * .7, .97, y1 - s * .7); k.pencil(.02, y1 + s * L, .9, y1 + s * L);
    k.head(p.title, x, y1, s, { lead: L, miss: .0055, track: -.055 });
    const ys = T ? .735 : .632, ss = T ? .06 : .046;
    p.sub.split('\n').forEach((l, i) => k.para(l, x + .006, ys + i * ss * 1.22, .85, ss, { weight: 700, track: -.02 }));
    const h = T ? .08 : .063, yn = T ? 1.15 : .97;
    k.hand(k.handLines(day, h, .82), x + .004, T ? .935 : .795, h, { tilt: -1.6 });
    const i = night.indexOf(': ') + 1;
    k.hand([night.slice(0, i), ...k.handLines(night.slice(i + 1), h, T ? .3 : .45)], x + .004, yn, h, { tilt: -2.3, lead: T ? 1.04 : 1.14 });
    k.underline(x + .002, yn + .017, T ? .225 : .185, .0075, { color: C.pink });
    k.hand(k.handLines(p.foot, T ? .068 : .06, T ? .3 : .4), x + .008, T ? 1.43 : 1.15, T ? .068 : .06, { tilt: -2.2, color: C.pinkInk, lead: .94 });
  },

  about(k, T) {
    const p = P.about, x = .08, s = T ? .055 : .0465;
    const h = k.head(p.title, x - .008, T ? .33 : .27, T ? .2 : .208, { lead: .88, miss: .0055, track: -.055 });
    k.swash(x + .012, h[1].y + h[1].h + .012, .3, .008, { color: C.pink });
    const q = k.para(p.body, x, T ? .72 : .625, T ? .82 : .78, s, { lh: 1.42, weight: 500 });
    for (const m of k.find(q, 'actually feel.')) k.underline(m.x, m.y + m.size * .25, m.w, .0062, { color: C.pink });
    const hy = T ? 1.17 : 1.03, hs = T ? .086 : .054;
    k.hand(p.hand, T ? .11 : .47, hy, hs, { tilt: -3, color: C.pinkInk, step: .03 });
    k.arrow(T ? [[.76, 1.22], [.83, 1.225], [.89, 1.185], [.92, 1.095]] : [[.885, 1.065], [.915, 1.06], [.935, 1.02], [.94, .95]], .006, { color: C.pink, headLen: .03 });
  },

  venn(k, T) { // three riso plates: pink, blue, and a blue dot screen that thins out behind its label
    const p = P.venn, R = .272, cx = .522, cy = T ? .84 : .69, d = .182;
    const A = { x: cx, y: cy - d * 1.1 }, B = { x: cx - d * .97, y: cy + d * .62 }, D = { x: cx + d * .97, y: cy + d * .62 };
    const blob = (o, n, r = R) => { const q = []; for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832, m = r * (1 + .013 * Math.sin(2 * a + n) + .008 * Math.sin(3 * a + n * 2.1) + .003 * Math.sin(7 * a + n)); q.push([o.x + Math.cos(a) * m, o.y + Math.sin(a) * m]); } return q; };
    const path = q => { const s = new Path2D(); q.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; };
    k.plate(g => { g.fillStyle = C.pink; g.fill(path(blob(A, 1))); });
    k.plate(g => { g.fillStyle = C.blue; g.fill(path(blob(B, 2.4))); });
    k.plate(g => {
      g.save(); g.clip(path(blob(D, 4))); g.fillStyle = C.blue; const st = .0165, c = Math.cos(.42), s = Math.sin(.42), n = Math.ceil(R / st) + 2;
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
        const u = (i + (j & 1) / 2) * st, v = j * st * .866, x = D.x + u * c - v * s, y = D.y + u * s + v * c, far = Math.hypot(x - D.x - R * .5, (y - D.y - R * .12) * 1.5) / R; // empty around the word, dense towards the middle
        const r = Math.min(.0072, Math.max(0, (far - .42) * .0088)); if (r > .0007) { g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
      }
      g.restore();
    });
    const pen = (o, n, col, dx, dy) => { const q = blob({ x: o.x + dx, y: o.y + dy }, n, R * 1.004), a = 9 + n * 7 | 0, P = []; for (let i = 0; i <= 75; i += 3) P.push(q[(a + i) % 72]); k.brush(P, .0068, { color: col, wob: .0011, ends: [.5, .3] }); };
    pen(A, 1, C.blue, .006, -.005); pen(B, 2.4, C.pink, -.007, .005); pen(D, 4, C.blue, .003, .002);
    const s = .086, mid = (t, z) => k.measure(t, 400, z, 0, F.hand) / 2;
    k.hand([p.top], A.x - mid(p.top, s), A.y - R * .46, s, { tilt: -3, color: C.paper });
    k.hand([p.left], B.x - R * .42 - mid(p.left, s * 1.1), B.y + R * .2, s * 1.1, { tilt: -4, color: C.paper });
    k.hand([p.right], D.x + R * .455 - mid(p.right, s * .75), D.y + R * .27, s * .75, { tilt: -3 });
    for (const [x, y, z] of T ? [[.13, .5, .03], [.88, .47, .022], [.5, 1.36, .026]] : [[.15, .32, .028], [.87, .3, .02], [.52, 1.14, .022]]) for (const a of [0, 1.05, 2.1]) k.brush([[x - Math.cos(a) * z, y - Math.sin(a) * z], [x, y], [x + Math.cos(a) * z, y + Math.sin(a) * z]], .0055, { color: x > .6 ? C.blue : C.pink });
  },

  day(k, T) {
    const p = P.day, x = .07, [a, b] = p.stats;
    if (T) {
      k.head(p.title, x - .008, .205, .22);
      k.highlight(k.para(glue(p.body), x, .3, .85, .0435, { lh: 1.36 }), p.marks);
      k.head(a.n, x - .014, .775, .325, { miss: .0055, track: -.065 });
      mark(k, k.para(glue(a.t), x, .85, .84, .048, { weight: 700, lh: 1.27, balance: true }), '22\u00a0seconds.');
      k.head(b.n, x - .008, 1.13, .225, { color: C.pink, track: -.065 });
      k.para(glue(b.t), .505, 1.003, .4, .043, { weight: 700, lh: 1.27 });
      k.para(p.note, x, 1.238, .84, .0445, { lh: 1.36 });
    } else {
      k.head(p.title, x - .008, .205, .225);
      k.highlight(k.para(glue(p.body), x, .298, .83, .0365, { lh: 1.38 }), p.marks);
      k.head(a.n, x - .016, .7, .335, { miss: .0055, track: -.065 });
      mark(k, k.para(glue(a.t), x, .764, .8, .039, { weight: 700, lh: 1.28, balance: true }), '22\u00a0seconds.');
      k.head(b.n, x - .008, 1.035, .22, { color: C.pink, track: -.065 });
      k.para(glue(b.t), .5, .922, .4, .037, { weight: 700, lh: 1.28 });
      k.para(p.note, x, 1.112, .835, .029, { lh: 1.42 });
    }
  },

  legal(k, T, art, hot) {
    const p = P.legal, x = .11, [a, b] = p.items; // b: the hackathon, beside its photo
    const item = (it, y, w, S) => {
      k.brush([[x - .003, y - S.h * 1.12], [x + .1, y - S.h * 1.12 - .003], [x + S.rule, y - S.h * 1.12 + .001]], .0055);
      const h = k.para(it.h, x, y, w, S.h, { weight: 900, color: C.blue, track: -.032, lh: 1.02 });
      const q = k.para(glue(it.m), x, h.bottom + S.m * 1.5, S.mw || w, S.m, { weight: 700, lh: 1.25, color: C.pinkInk });
      const bw = S.bw || w, t = k.para(it.t, x, q.bottom + S.b * 1.55, bw, S.b, { lh: S.lh }); // bw: narrower text beside the photo
      return it.n ? k.para(it.n, x, t.bottom + S.b * 1.5, S.nw || bw, S.b, { lh: S.lh, weight: 700 }) : t;
    };
    const h = k.head(p.title, x - .006, T ? .16 : .185, T ? .16 : .182, { lead: .96 });
    k.swash(x + (T ? .27 : .32), h[1].y + h[1].h + .012, .18, .0075, { color: C.pink });
    k.hand([p.more.h], T ? .615 : .655, T ? .235 : .27, T ? .056 : .046, { tilt: -3, color: C.pinkInk });
    k.link(p.more.t, '#awards', `${p.more.t}: awards and certificates`, T ? .615 : .655, T ? .312 : .34, T ? .068 : .055, { hot: hot === 0, tilt: -3 });
    if (T) {
      item(a, .47, .84, { h: .062, m: .0385, b: .043, lh: 1.32, rule: .82 });
      item(b, .815, .84, { h: .062, m: .0385, b: .043, lh: 1.3, rule: .82, mw: .76, nw: .42 });
    } else {
      item(a, .515, .8, { h: .06, m: .031, b: .034, lh: 1.36, rule: .82 });
      item(b, .77, .82, { h: .06, m: .031, b: .0325, lh: 1.33, rule: .82, mw: .64, bw: .45 });
    }
  },

  door(k, T) {
    const p = P.door, x = .07, s = T ? .07 : .06;
    k.head(p.title, x - .008, T ? .163 : .17, T ? .185 : .19);
    k.hand([p.sub], x + .03, T ? .272 : .262, T ? .075 : .062, { tilt: -2.5, color: C.pinkInk });
    k.hand(k.handLines(p.hand[0], s, T ? .4 : .9), x + .008, T ? 1.31 : 1.17, s, { tilt: -2.5, lead: .95 });
  },

  play(k, T, art, hot) {
    const [a, b] = P.play.items, la = `${a.cta}: ${a.h.replace('\n', ' ')}`;
    if (T) {
      k.head(a.h, .108, .2, .1, { lead: .92 });
      k.link(a.cta, LINKS[a.link], la, .125, .45, .092, { hot: hot === 0, tilt: -4 });
      k.arrow([[.17, .515], [.2, .59], [.3, .615], [.385, .585]], .006, { color: C.pink, turn: -.15 });
      k.para(glue(a.t), .115, .765, .82, .044, { lh: 1.35 });
      k.head(b.h, .615, .955, .073, { lead: .95, track: -.05 });
      k.para(glue(b.t), .618, 1.095, .345, .0405, { lh: 1.3 });
    } else {
      k.head(a.h, .108, .165, .108, { lead: .92, track: -.055 });
      k.para(glue(a.t), .115, .34, .33, .0345, { lh: 1.4 });
      k.link(a.cta, LINKS[a.link], la, .125, .555, .078, { hot: hot === 0, tilt: -4 });
      k.arrow([[.325, .55], [.37, .563], [.41, .55], [.445, .51]], .0048, { color: C.pink, headLen: .026, turn: -.2 });
      k.head(b.h, .602, .725, .086, { lead: .94, track: -.05 });
      k.para(glue(b.t), .61, .88, .34, .0345, { lh: 1.4 });
    }
  },

  stage(k, T, art) {
    const L = P.stage.zh.split('\n'), s = T ? .107 : .106, y = T ? .17 : .148;
    k.art(art.daron, T ? .045 : .13, T ? .375 : .285, T ? .895 : .76);
    L.forEach((l, i) => { const yy = y + i * s * 1.12; k.plate(g => { k.font(400, F.zh); g.fillStyle = C.blue; k.glyphs(l, .055, yy, s, 0); }); k.note(.055, yy - s * .85, s * l.length, s, l); });
  },

  story(k, T, art, hot) {
    const p = P.story, x = .11, S = T ? .052 : .0415, o = { lh: T ? 1.4 : 1.46, gap: .8 };
    k.head(p.title, x - .008, T ? .225 : .212, .215, { lead: .87, miss: .005 });
    k.hand([p.sub], x + .008, T ? .57 : .535, T ? .095 : .08, { tilt: -2.5, color: C.pinkInk });
    const [one, two] = glue(p.body).split('\n\n'), q = k.para(one, x, T ? .715 : .655, T ? .84 : .82, S, o), r = k.para(two, x, q.bottom + S * 2.3, .82, S, o);
    mark(k, q, 'won gold in four times', .0055);
    const n = k.find(r, '50+')[0]; if (n) k.ring(n.x - .009, n.y - S * .98, n.w + .016, S * 1.38, .0038, { color: C.pink });
    k.link(p.cta, LINKS[p.link], `${p.cta} on LinkedIn`, x + .006, r.bottom + (T ? .11 : .1), T ? .088 : .078, { hot: hot === 0, tilt: -2.5 });
  },

  content(k, T, art, hot) { // the follower count is the picture
    const p = P.content, [a, b] = p.stats, x = .07;
    k.head(p.title, x - .006, T ? .15 : .145, T ? .093 : .091, { lead: 1.0 });
    k.head(a.n, x - .01, T ? .455 : .415, T ? .168 : .165, { color: C.pink, miss: .006, track: -.065 });
    k.head(b.n, T ? .52 : .515, T ? .455 : .415, T ? .168 : .165, { track: -.06 });
    k.para(a.t, x, T ? .528 : .474, .4, T ? .042 : .035, { weight: 700, lh: 1.27 });
    k.para(b.t, T ? .53 : .525, T ? .528 : .474, .39, T ? .042 : .035, { weight: 700, lh: 1.27 });
    k.link(p.cta, LINKS[p.link], `${p.cta} on Instagram`, x + .004, T ? .715 : .6, T ? .082 : .066, { hot: hot === 0, tilt: -2.5 });
    k.head(p.make, x - .006, T ? .925 : .775, T ? .122 : .118);
    k.hand([p.motto.join(' ')], T ? .52 : .53, T ? .78 : .65, T ? .069 : .068, { tilt: -4, color: C.pinkInk });
    k.hand([p.themes[0].h], .125, T ? 1.02 : .858, T ? .064 : .054, { tilt: -1.5, color: C.pinkInk });
  },

  posts(k, T) {
    P.posts.themes.forEach((t, i) => k.hand([t.h], .13, T ? .122 + i * .49 : .102 + i * .402, T ? .064 : .054, { tilt: -1.5, color: C.pinkInk }));
  },

  jams(k, T, art) {
    k.head(P.jams.title, .063, T ? .125 : .133, T ? .112 : .113, { lead: .92 });
    k.art(art.eyepen_blue, .64, .0, .125, { rot: -8, cut: [0, 0, .36, .17] });
  },

  numbers(k, T, art, hot) { // the two counts on top, Daron's drawn faces as the crowd below
    const p = P.numbers, [a, b] = p.stats, y = T ? .4 : .335, z = T ? .42 : .37, s = T ? .04 : .036, x2 = T ? .44 : .43;
    k.head(a.n, .098, y, z, { miss: .006 }); k.para(a.t, .108, y + s * 1.9, T ? .325 : .29, s, { weight: 700, lh: 1.26 });
    k.head(b.n, x2, y, z, { color: C.pink, track: -.075 }); k.para(b.t, x2 + .012, y + s * 1.9, .42, s, { weight: 700, lh: 1.26 });
    k.link(p.cta, LINKS[p.link], p.cta, .112, T ? .745 : .665, T ? .1 : .074, { hot: hot === 0, tilt: -3 });
    const spots = T ? { shaggy: [.085, .83, .22, 0], mohawk: [.36, .835, .28, 0], curly: [.665, .82, .285, 2], horns: [.085, 1.19, .265, -2], mane: [.39, 1.2, .275, 0], crown: [.74, 1.19, .175, 3] }
      : { mohawk: [.445, .555, .24, 0], curly: [.685, .545, .265, 2], shaggy: [.08, .775, .215, -2], horns: [.305, .865, .245, 0], mane: [.555, .87, .265, 0], crown: [.825, .87, .14, 3] };
    for (const [n, [x, yy, w, rot]] of Object.entries(spots)) k.art(art['face_' + n], x, yy, w, { rot });
  },

  eyes(k, T, art, hot) { // the eye looks down at what's on offer
    const p = P.eyes, x = .075, S = T ? .043 : .034, h = T ? .053 : .044;
    k.art(art.eyebig_blue, T ? -.1 : -.085, T ? -.03 : -.05, T ? .5 : .47, { cut: [.8, 0, .2, .012] });
    k.head(p.title, x - .008, T ? .635 : .54, T ? .135 : .12, { lead: .9, miss: .005, track: -.055 });
    let y = k.para(p.intro, x, T ? .85 : .725, T ? .86 : .82, S, { lh: 1.35 }).bottom + (T ? .072 : .057);
    for (const o of p.offers) { const q = k.para(o.h, x, y, .86, h, { weight: 900, color: C.blue, track: -.03 }), r = k.para(o.t, x, q.bottom + S * 1.25, .88, S, { lh: 1.28 }); y = r.bottom + (T ? .067 : .054); }
  },

  facts(k, T, art, hot) {
    const p = P.facts, x = .11, s = T ? .064 : .05, n = T ? .064 : .044;
    k.head(p.title, x - .01, T ? .915 : .79, T ? .18 : .2, { miss: .0055, track: -.06 });
    k.art(art.stay_blue, T ? .66 : .66, T ? .8 : .665, T ? .25 : .24, { rot: 2.5 });
    const col = x + Math.max(...p.links.map(l => k.measure(l.t, 900, s, -.03))) + .045;
    p.links.forEach((l, i) => {
      const y = T ? 1.01 + i * .121 : .885 + i * .083, nw = k.measure(l.n, 400, n, 0, F.hand);
      k.link(l.t, LINKS[l.link], `${l.t}, ${l.n}`, x, y, s, { hot: hot === i, sans: true, extraH: T ? .062 : 0, extraW: T ? nw : col - x + nw });
      k.hand([l.n], T ? x + .004 : col, T ? y + .064 : y, n, { tilt: -.8, color: C.pinkInk });
    });
  },

  cover(k, T, art) {
    k.plate(() => k.art(art.eyepen_blue, T ? .14 : .27, T ? .03 : -.04, T ? .86 : .66, { rot: 4, cut: [0, 0, .36, .17], blend: 'source-over' }));
    k.head(P.hello.title, .105, k.H - (T ? .395 : .37), T ? .33 : .32, { lead: .86, track: -.055 });
  },
};
