// Follower and view counts live in data/stats.json, so they can change without touching the site's code.
// If the file is missing, slow or odd, the numbers written in content.js stay.
import { PAGES } from './content.js';
// Rounded down, the way Instagram shows it: 25,582 is 25.5K.
const cut = (n, d) => (Math.floor(n * 10 ** d) / 10 ** d).toFixed(d).replace(/\.0$/, '');
const short = n => n < 1e4 ? n.toLocaleString('en') : n < 1e6 ? cut(n / 1e3, n < 1e5 ? 1 : 0) + 'K' : cut(n / 1e6, 1) + 'M';
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen'];
function period(a, b) {
  const A = new Date(a + 'T00:00Z'), B = new Date(b + 'T00:00Z'), days = Math.round((B - A) / 864e5) + 1; if (!(days > 0)) return null;
  const f = (d, o) => d.toLocaleDateString('en-GB', { timeZone: 'UTC', ...o }), Y = { day: 'numeric', month: 'long', year: 'numeric' }, same = a.slice(0, 7) === b.slice(0, 7), year = a.slice(0, 4) === b.slice(0, 4);
  return `views in ${WORDS[days] || days} days, ${f(A, same ? { day: 'numeric' } : year ? { day: 'numeric', month: 'long' } : Y)} to ${f(B, Y)}`;
}
let once;
export const loadStats = () => once ||= (async () => {
  try {
    const r = await fetch('data/stats.json', { cache: 'no-cache', signal: AbortSignal.timeout(2500) }); if (!r.ok) return; const s = await r.json(), [f, v] = PAGES.find(p => p.id === 'content').stats;
    if (s.followers > 0) f.n = short(s.followers);
    const t = s.viewsFrom && s.viewsTo && period(s.viewsFrom, s.viewsTo); if (s.views > 0 && t) { v.n = short(s.views); v.t = t; }
  } catch { /* keep the written numbers */ }
})();
