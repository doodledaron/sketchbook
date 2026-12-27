// One way to fetch a picture. A mobile connection drops files now and then, so a failed one is asked for again,
// and one that hangs gets a second request beside it. Resolves with the image, or null when every try failed.
export const getImage = url => new Promise(res => {
  let tries = 0, open = 0, done = false, hang = 0;
  const end = im => { if (done) return; done = true; clearTimeout(hang); if (!im) console.warn('missing', url); res(im); };
  const ask = () => {
    if (done || tries >= 4) return; const n = tries++, im = new Image(); im.decoding = 'async'; open++;
    im.onload = () => end(im); im.onerror = () => { open--; if (tries < 4) setTimeout(ask, 500 * tries); else if (!open) end(null); };
    im.src = n ? `${url}?try=${n}` : url;
    clearTimeout(hang); if (tries < 4) hang = setTimeout(ask, 25000);
  };
  ask();
});
