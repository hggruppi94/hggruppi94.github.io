/* Superhero Creator art: AI-painted heroes (3D animated film style) repainted in the page.
   Each pose × hairstyle × cape is one picture painted in fixed key colours, with masks for the suit, the accent
   (mask, gloves, boots, belt, cape), the hair and the skin. The page swaps those colours for the ones picked,
   keeping the picture's own light and shade, then adds the chosen emblem and gear. */
(function () {
  'use strict';
  const BASE = 'hero-art/';
  const POSES = ['stance', 'fly', 'crossed'], HAIRS = ['short', 'long', 'curly', 'buzz', 'ponytail', 'spiky'], CAPES = ['none', 'classic', 'short'];
  const GEAR = [null, 'glasses', 'visor', 'crown', 'headband', 'halo'];
  let index = null; const imgs = {};
  const load = src => imgs[src] || (imgs[src] = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(src); i.src = BASE + src; }));
  const ready = fetch(BASE + 'index.json').then(r => r.json()).then(j => { index = j; });
  const rgb = hex => { const c = hex.replace('#', ''); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); };
  const pixels = (im, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };

  // Swap a key colour for the target while keeping the picture's shading: darker than the key's middle tone
  // darkens the target, lighter lifts it towards white (highlights stay bright).
  function paint(d, i, w, T, ref) {
    if (w < 0.02) return;
    const L = (d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) / 255, k = L / Math.max(.05, ref);
    for (let c = 0; c < 3; c++) {
      const v = k <= 1 ? T[c] * k : T[c] + (255 - T[c]) * Math.min(1, (k - 1) * 1.1);
      d[i + c] = d[i + c] * (1 - w) + v * w;
    }
  }

  async function render(o) {
    await ready;
    const key = `${POSES[o.pose]}_${HAIRS[o.hair]}_${CAPES[o.cape]}`, meta = index[key];
    if (!meta) return null;
    const [base, mk, sk] = await Promise.all([load(key + '.webp'), load(key + '_m.png'), load(key + '_s.png')]);
    const W = meta.w, H = meta.h, work = document.createElement('canvas'); work.width = W; work.height = H;
    const ctx = work.getContext('2d', { willReadFrequently: true }); ctx.drawImage(base, 0, 0, W, H);
    const id = ctx.getImageData(0, 0, W, H), d = id.data, m = pixels(mk, W, H), s = pixels(sk, W, H);
    const suit = rgb(o.suit), acc = rgb(o.accent), hair = rgb(o.hairCol), skin = rgb(o.skin), r = meta.ref;
    const star = o.emblem !== 0 && meta.star;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      if (d[i + 3] < 8) continue;
      let ws = m[i] / 255;
      // a new emblem: the red star becomes part of the badge, then the new symbol is drawn on top
      if (star && ws > 0 && x >= star[0] - 2 && x <= star[2] + 2 && y >= star[1] - 2 && y <= star[3] + 2) { paint(d, i, ws, acc, r.suit); ws = 0; }
      paint(d, i, ws, suit, r.suit);
      paint(d, i, m[i + 1] / 255, acc, r.accent);
      paint(d, i, m[i + 2] / 255, hair, r.hair);
      paint(d, i, s[i] / 255, skin, r.skin);
    }
    ctx.putImageData(id, 0, 0);
    if (star) {
      const cx = (star[0] + star[2]) / 2, cy = (star[1] + star[3]) / 2 + 1, sz = (star[3] - star[1]) * 1.25;
      ctx.save(); ctx.font = `900 ${sz}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowOffsetY = sz * .05; ctx.shadowBlur = sz * .08;
      ctx.fillStyle = o.suitDark; ctx.fillText(o.emblemGlyph, cx, cy); ctx.restore();
    }
    // room above the head for a crown or halo
    const pad = Math.round(H * .14), cv = document.createElement('canvas'); cv.width = W; cv.height = H + pad;
    const out = cv.getContext('2d'); out.drawImage(work, 0, pad);
    const g = GEAR[o.gear];
    if (g && index.gear && index.gear[g]) {
      try {
        const gi = await load('gear/' + g + '.webp'), spec = index.gear[g];
        const face = meta.eyes || meta.face, top = meta.hair ? meta.hair[1] : (face ? face[1] - 40 : 0);
        const fw = face ? face[2] - face[0] : W * .3, fx = face ? (face[0] + face[2]) / 2 : W / 2;
        const gw = fw * spec.width, gh = gw * gi.height / gi.width;
        let gy = spec.anchor === 'eyes' && face ? (face[1] + face[3]) / 2 - gh / 2 : top - gh * spec.above;
        if (spec.anchor === 'brow' && face) gy = face[1] - gh * .9;
        out.drawImage(gi, fx - gw / 2, gy + pad, gw, gh);
      } catch (e) {}
    }
    return cv;
  }
  window.HeroArt = { render, ready };
})();
