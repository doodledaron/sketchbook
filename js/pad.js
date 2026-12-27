// The memo pad: a real <dialog>, so Escape, focus and screen readers work without extra code. Words come from content.js.
import { AWARDS } from './content.js';
import { awardList } from './pages-dom.js';

export function createPad() {
  const d = document.createElement('dialog'); d.id = 'pad'; d.setAttribute('aria-labelledby', 'pad-title');
  d.innerHTML = `<div class="block"><div class="sheet"><h2 id="pad-title">${AWARDS.title}</h2><div class="list" tabindex="0" role="group" aria-label="${AWARDS.title}">${awardList()}</div><button type="button">Put it back</button></div></div>`;
  document.body.append(d);
  let t = 0, at = 0; const close = () => { if (!d.open || t || performance.now() - at < 350) return; d.classList.add('bye'); t = setTimeout(() => { t = 0; d.classList.remove('bye'); d.close(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220); };
  d.querySelector('button').addEventListener('click', close);
  d.addEventListener('click', e => { if (e.target === d) close(); });
  d.addEventListener('cancel', e => { e.preventDefault(); close(); });
  return { get open() { return d.open; }, show() { if (!d.open) { at = performance.now(); d.showModal(); d.querySelector('.list').scrollTop = 0; d.querySelector('button').focus({ preventScroll: true }); } }, close };
}
