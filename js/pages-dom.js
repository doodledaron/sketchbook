// The real, readable document behind the 3D book: always in the page for keyboards, screen readers and search,
// and the whole site when WebGL is missing. Built from content.js, so words live in one place.
import { PAGES, PHOTOS, FACTS, AWARDS, TABS, LINKS, STICKER } from './content.js';
import { glue } from './pages-paint.js';

const P = Object.fromEntries(PAGES.map(p => [p.id, p]));
const esc = s => glue(String(s)).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lines = s => esc(s).replace(/\n/g, '<br>'), flat = s => esc(s.replace(/\n/g, ' '));
const ext = (href, html, cls = '') => `<a${cls && ` class="${cls}"`} href="${esc(href)}" target="_blank" rel="noopener">${html}</a>`;
const art = (name, alt, cls = '') => `<img class="art ${cls}" data-src="assets/art/${name}.webp" alt="${esc(alt || '')}">`;
const photos = (id, only) => PHOTOS.filter(p => PAGES[p.page].id === id && (!only || only.includes(p.id))).map(p => `${p.cta ? '<div class="go">' : ''}<figure class="print" style="--r:${p.wide.rot}deg"><img data-src="assets/photos/${p.id}-albedo.webp" alt="${esc(p.alt)}"><figcaption>${esc(p.cap)}</figcaption><button type="button" data-photo="${p.id}">Pick up: ${esc(p.cap)}</button></figure>${p.cta ? `<p class="hand">${ext(LINKS[p.link], `${esc(p.cta)}<span class="sr">: ${esc(p.cap)}</span>`)}</p></div>` : ''}`).join('');
const themes = id => P[id].themes.map(t => `<h3 class="hand pink">${esc(t.h)}</h3><div class="prints">${photos(id, t.ids)}</div>`).join('');
const stat = (s, cls = '') => `<p class="stat ${cls}"><strong>${esc(s.n)}</strong> <span>${esc(s.t)}</span></p>`;
export const awardList = () => AWARDS.groups.map(g => `<h3 class="hand pink">${esc(g.h)}</h3><ul>${g.list.map(([a, b]) => `<li><b>${esc(a)}</b>${b ? ` <span>${esc(b)}</span>` : ''}</li>`).join('')}</ul>`).join('');
const page = (id, html) => `<div class="page p-${id}" data-page="${PAGES.findIndex(p => p.id === id)}">${html}</div>`;

function html() {
  const V = P.venn, ring = (c, x, y) => `<circle class="${c}" cx="${x}" cy="${y}" r="88"/>`, word = (c, x, y, t) => `<text class="${c}" x="${x}" y="${y}">${esc(t)}</text>`;
  const spreads = [
    page('flower', art(P.flower.art, P.flower.alt)) +
    page('hello', `<h1>${lines(P.hello.title)}</h1><p class="sub">${lines(P.hello.sub)}</p>${P.hello.hand.map(h => `<p class="hand">${esc(h)}</p>`).join('')}<p class="hand pink">${esc(P.hello.foot)}</p>${photos('hello')}`),
    page('about', `<h2>${lines(P.about.title)}</h2><p>${esc(P.about.body)}</p><p class="hand pink">${P.about.hand.map(esc).join(' ')}</p><p class="sticker">${STICKER.text.map(esc).join('<br>')}</p>`) +
    page('venn', `<div class="venn" role="img" aria-label="${esc(V.alt)}"><svg viewBox="0 0 300 290" aria-hidden="true">${ring('a', 150, 95)}${ring('b', 95, 190)}${ring('c', 205, 190)}${word('l', 150, 45, V.top)}${word('l', 55, 215, V.left)}${word('d', 244, 215, V.right)}</svg><img data-src="assets/face/face-albedo.webp" alt=""></div>`),
    page('day', `<h2>${lines(P.day.title)}</h2><p>${P.day.marks.reduce((t, m) => t.replace(m, `<mark>${m}</mark>`), esc(P.day.body))}</p>${stat(P.day.stats[0], 'big')}${stat(P.day.stats[1], 'pink')}<p>${esc(P.day.note)}</p>`) +
    page('legal', `<h2>${lines(P.legal.title)}</h2>${P.legal.items.map(i => `<div class="item"><h3>${esc(i.h)}</h3><p class="meta">${esc(i.m)}</p><p>${esc(i.t)}</p>${i.n ? `<p>${esc(i.n)}</p>` : ''}</div>`).join('')}<details class="awards"><summary>${esc(AWARDS.title)}</summary>${awardList()}</details>${photos('legal')}`),
    page('stage', `<p class="zh" lang="zh-Hans">${lines(P.stage.zh)}</p>${art(P.stage.art, P.stage.alt)}`) +
    page('story', `<h2>${lines(P.story.title)}</h2><p class="hand pink">${esc(P.story.sub)}</p>${P.story.body.split('\n\n').map(t => `<p>${esc(t)}</p>`).join('')}<p class="hand">${ext(LINKS[P.story.link], esc(P.story.cta))}</p>`),
    page('door', `<h2>${lines(P.door.title)}</h2><p class="hand pink">${esc(P.door.sub)}</p>${P.door.hand.map(h => `<p class="hand">${esc(h)}</p>`).join('')}<div class="prints">${photos('door')}</div>`) +
    page('play', P.play.items.map((i, n) => `<div class="item"><h2>${lines(i.h)}</h2><p>${esc(i.t)}</p>${i.link ? `<p class="hand">${ext(LINKS[i.link], `${esc(i.cta)}<span class="sr">: ${flat(i.h)}</span>`)}</p>` : ''}</div>${photos('play').split(/(?=<figure)/)[n] || ''}`).join('')),
    page('jams', `<h2>${lines(P.jams.title)}</h2><div class="prints">${photos('jams')}</div>`) +
    page('numbers', `${stat(P.numbers.stats[0], 'big')}${stat(P.numbers.stats[1], 'pink big')}<p class="hand">${ext(LINKS[P.numbers.link], esc(P.numbers.cta))}</p><div class="faces" role="img" aria-label="${esc(P.numbers.alt)}">${P.numbers.faces.map(n => art('face_' + n, '')).join('')}</div>`),
    page('content', `<h2>${lines(P.content.title)}</h2>${stat(P.content.stats[0], 'pink big')}<p class="hand">${ext(LINKS[P.content.link], esc(P.content.cta))}</p>${stat(P.content.stats[1])}<h2>${lines(P.content.make)}</h2><p class="hand pink">${P.content.motto.map(esc).join(' ')}</p>${themes('content')}`) +
    page('posts', themes('posts')),
    page('eyes', `${art(P.eyes.art, P.eyes.alt)}<h2>${lines(P.eyes.title)}</h2><p>${esc(P.eyes.intro)}</p><ul class="offers">${P.eyes.offers.map(o => `<li><b>${esc(o.h)}</b><br>${esc(o.t)}</li>`).join('')}</ul>`) +
    page('facts', `<details><summary>${esc(FACTS.title)}</summary><ul>${FACTS.list.map(f => `<li>${esc(f)}</li>`).join('')}</ul></details><h2>${lines(P.facts.title)}</h2><ul class="links">${P.facts.links.map(l => `<li>${ext(LINKS[l.link], `<b>${esc(l.t)}</b> <span class="hand pink">${esc(l.n)}</span>`)}</li>`).join('')}</ul>${art(P.facts.sign, P.facts.signAlt, 'sign')}`),
  ];
  return spreads.map((h, i) => `<section id="${TABS[i].label.toLowerCase().replace(/\W+/g, '-')}" data-spread="${i}" tabindex="0" aria-label="${esc(TABS[i].label)}">${h}</section>`).join('');
}

const send = (type, detail) => document.dispatchEvent(new CustomEvent('sketchbook:' + type, { detail }));
const plain = () => document.documentElement.classList.contains('is-plain');

export function mountMirror() {
  let m = document.getElementById('mirror');
  if (!m) { m = document.createElement('main'); m.id = 'mirror'; document.body.append(m); }
  if (m.childElementCount) return m;
  m.innerHTML = html();
  const name = document.getElementById('focus-name'); // shows sighted keyboard users what is focused, since the real element is off screen
  m.addEventListener('focusin', e => {
    if (plain()) return;
    const s = e.target.closest('[data-spread]'), p = e.target.closest('[data-page]');
    if (s) send('goto', p ? { spread: +s.dataset.spread, page: +p.dataset.page } : { spread: +s.dataset.spread });
    if (name && e.target.matches(':focus-visible')) { name.textContent = e.target.matches('section') ? e.target.getAttribute('aria-label') : e.target.textContent; name.hidden = false; }
  });
  m.addEventListener('focusout', () => { if (name) name.hidden = true; });
  m.addEventListener('click', e => { const b = e.target.closest('[data-photo]'); if (b && !plain()) send('photo', { id: b.dataset.photo }); });
  m.querySelector('.awards').addEventListener('toggle', e => { if (!plain() && e.target.open) { e.target.open = false; send('awards'); } });
  m.querySelector('.p-facts details').addEventListener('toggle', e => { if (!plain()) send('facts', { open: e.target.open }); });
  return m;
}

/** The same markup as a normal page. */
export function mountFallback() {
  document.documentElement.classList.add('is-plain');
  const m = mountMirror();
  m.querySelectorAll('section').forEach(s => s.removeAttribute('tabindex'));
  m.querySelectorAll('[data-photo]').forEach(b => b.remove());
  m.querySelectorAll('img[data-src]').forEach((i, n) => { if (n > 1) i.loading = 'lazy'; i.onerror = () => i.classList.add('gone'); i.src = i.dataset.src; });
}
