// Paints the pages and the cover as ink on a transparent ground.
import { PAGES, FONTS as F } from './content.js';
import { Ink } from './pages-ink.js';
import { getImage } from './load.js';
import { PAINT, ART } from './pages-paint.js';
export { tapPhoto } from './pages-paint.js';
export { mountMirror, mountFallback } from './pages-dom.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

function requestFonts(assetsBase) {
  // site.css declares all three; the dev pages do not, so add whatever is missing.
  const have = [...document.fonts].map(f => f.family.replace(/["']/g, ''));
  const add = (family, file, opts) => { if (!have.includes(family)) document.fonts.add(new FontFace(family, `url(${JSON.stringify(new URL(`${assetsBase}fonts/${file}`, document.baseURI).href)})`, opts)); };
  add(F.sans, 'DMSans-Variable.ttf', { weight: '100 1000' }); add(F.hand, 'NanumPenScript-latin.woff2'); add(F.zh, 'ZhiMangXing.woff2');
  const one = (font, text) => document.fonts.load(font, text).then(f => f.length > 0, () => false);
  const zh = PAGES.find(p => p.zh).zh.replace('\n', '');
  return Promise.all([...[500, 700, 900].map(w => one(`${w} 40px "${F.sans}"`, 'Daron')), one(`400 40px "${F.hand}"`, 'by day'), one(`400 40px "${F.zh}"`, zh)]);
}

/** Extras beyond the contract: `fontsLate` (null, or a promise that resolves when slow fonts arrive: repaint then) and `inspect(i)` for dev/pages.html. */
export async function createPages({ layout = 'wide', assetsBase = 'assets/', pxWidth = 1400 } = {}) {
  const tall = layout === 'tall', w = Math.round(pxWidth), h = Math.round(w / (tall ? .62 : .78));
  const images = {}, hot = {}, links = {}, kept = {}, info = {};
  const image = n => images[n] ||= getImage(`${assetsBase}art/${n}.webp`).then(im => im && im.decode().catch(() => {}).then(() => im));
  const loadArt = async id => { const names = ART[id] || [], got = await Promise.all(names.map(image)); return Object.fromEntries(names.map((n, i) => [n, got[i]])); };
  const fonts = requestFonts(assetsBase);
  const [ready, coverArt] = await Promise.all([Promise.race([fonts.then(() => true), wait(5000).then(() => false)]), loadArt('cover')]);

  function render(id, key, art, canvas) {
    canvas ||= Object.assign(document.createElement('canvas'), { width: w, height: h });
    const k = new Ink(canvas, key), art0 = k.art;
    k.art = function (img, ...a) { if (img) art0.call(k, img, ...a); }; // a drawing that failed to load leaves its spot empty; the words still print
    PAINT[id](k, tall, art, hot[key] ?? null);
    k.finish(); links[key] = k.links; info[key] = k.items;
    return canvas;
  }
  // Link rects have to exist before the first paint, so lay those pages out once on a small sheet.
  PAGES.forEach((p, i) => { links[i] = []; if (p.link || p.links || p.more || p.items?.some(t => t.link)) render(p.id, i, {}, Object.assign(document.createElement('canvas'), { width: 200, height: Math.round(h * 200 / w) })); });

  return {
    async paintPage(i) {
      const c = render(PAGES[i].id, i, await loadArt(PAGES[i].id), kept[i]);
      if (links[i].length) { kept[i] = c; c.keep = true; } // repainted on hover, so reuse the canvas
      return c;
    },
    // a small sheet, shown while a page flies past before its full print is ready
    async paintThumb(i) { return render(PAGES[i].id, i, await loadArt(PAGES[i].id), Object.assign(document.createElement('canvas'), { width: 600, height: Math.round(h * 600 / w) })); },
    loadAll: () => Promise.all(Object.keys(ART).map(loadArt)),   // every drawing in the book
    paintCover: () => render('cover', 99, coverArt),
    linksOn: page => links[page] || [],
    hitLink: (page, u, v) => (links[page] || []).find(({ rect: r }) => u >= r.x && u <= r.x + r.w && v >= r.y && v <= r.y + r.h) || null,
    setLinkHover(page, i) { const n = i == null || !links[page]?.[i] ? null : i; if ((hot[page] ?? null) === n) return false; hot[page] = n; return true; },
    fontsLate: ready ? null : fonts,
    inspect: i => info[i],
  };
}
