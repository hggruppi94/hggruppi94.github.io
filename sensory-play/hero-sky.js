/* Hero Sky: fly the hero you just designed. Touch, a controller or moving in front of the
   camera steers. Holding sends out your powers, which turn storm clouds into happy rainbow clouds.
   Nothing to lose: stars and kind deeds only. */
(function () {
  'use strict';
  const A = Kit.Audio, TAU = Math.PI * 2, rand = (a, b) => a + Math.random() * (b - a);
  const css = document.createElement('style');
  css.textContent = `
    #sky{position:fixed;inset:0;z-index:10000;display:none;background:#2b2a6b;touch-action:none}
    #sky.on{display:block}
    #skyC{position:absolute;inset:0;width:100%;height:100%;display:block}
    #sky .bar{position:absolute;top:12px;left:12px;right:12px;display:flex;gap:8px;align-items:center;pointer-events:none}
    #sky .bar>*{pointer-events:auto}
    #sky button,#sky .pill{appearance:none;border:0;height:44px;padding:0 14px;border-radius:22px;background:rgba(28,26,58,.7);color:#eef0ff;
      font:700 14px ui-rounded,"Nunito","Segoe UI",system-ui,sans-serif;display:inline-flex;align-items:center;gap:6px;cursor:pointer;backdrop-filter:blur(6px)}
    #sky button[aria-pressed="true"]{background:#eef0ff;color:#2b2a6b}
    #sky button:focus-visible{outline:3px solid #ffd23f;outline-offset:2px}
    #sky .pill{cursor:default;font-variant-numeric:tabular-nums;margin-left:auto;margin-right:auto}
    #skyMsg{position:absolute;top:34%;left:50%;transform:translate(-50%,-50%);font:800 clamp(24px,5vw,44px) ui-rounded,"Nunito",sans-serif;color:#fff;
      text-shadow:0 3px 18px rgba(40,20,90,.6);opacity:0;transition:opacity .5s;pointer-events:none;text-align:center}
    #skyMsg.on{opacity:1}
    #skyHint{position:absolute;bottom:18px;left:50%;transform:translateX(-50%);background:rgba(28,26,58,.7);color:#eef0ff;padding:10px 16px;border-radius:16px;
      font:600 14px ui-rounded,"Nunito",sans-serif;transition:opacity .6s;pointer-events:none;text-align:center;max-width:90vw}
    #flyBtn{background:linear-gradient(90deg,#ff5d73,#ffd23f)!important;color:#2a1640!important;font-weight:800!important}`;
  document.head.appendChild(css);
  const root = document.createElement('div'); root.id = 'sky';
  root.innerHTML = '<canvas id="skyC" aria-label="Your hero flying through the sky"></canvas>' +
    '<div class="bar"><button id="skyBack">‹ Back to design</button><span class="pill" aria-live="polite">⭐ <span id="skyStars">0</span> &nbsp; ☁️ <span id="skyClouds">0</span></span>' +
    '<button id="skyCam" aria-pressed="false">🎥 Camera</button></div><div id="skyMsg" aria-live="polite"></div>' +
    '<div id="skyHint">Touch and hold where you want to fly. Your powers turn storm clouds into rainbows.</div>';
  document.body.appendChild(root);

  const tools = document.getElementById('tools');
  const fly = document.createElement('button'); fly.id = 'flyBtn'; fly.textContent = '🦸 Fly!'; tools.insertBefore(fly, tools.firstChild);

  const cv = root.querySelector('#skyC'), ctx = cv.getContext('2d');
  let W, H, DPR, on = false, img = null, hx, hy, vx = 0, vy = 0, tx, ty, stars = [], storms = [], clouds = [], shots = [], sparks = [], city = [];
  let starCount = 0, cloudCount = 0, nextSuper = 12, scroll = 0, holding = 0, shotT = 0, superT = 0;

  function resize() {
    DPR = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    city = []; let x = 0; while (x < W * 2 + 200) { const w = rand(30, 80); city.push({ x, w, h: rand(H * .05, H * .18), win: Math.random() }); x += w + rand(2, 10); }
  }
  addEventListener('resize', () => { if (on) resize(); });

  function heroImage(cb) { // the flying picture of the hero as designed
    HeroArt.render(heroOpts({ pose: 1 })).then(cv => cb(cv)).catch(() => cb(null));
  }
  const elems = () => (hero.elems && hero.elems.length ? hero.elems : ['light']);
  const colours = () => elems().map(elemColor);
  function comboName() {
    const e = elems().slice().sort();
    if (e.length >= 2 && COMBOS[e.slice(0, 2).join('+')]) return COMBOS[e.slice(0, 2).join('+')];
    const ic = (ELEMENTS.find(x => x[0] === e[0]) || ['', '✨'])[1];
    return ic + ' Super ' + e[0];
  }
  function msg(t) { const m = root.querySelector('#skyMsg'); m.textContent = t; m.classList.add('on'); clearTimeout(msg._h); msg._h = setTimeout(() => m.classList.remove('on'), 2200); }

  function open() {
    Sound.ensure(); A.unlock(); A.setMuted(document.getElementById('mute').textContent.indexOf('🔇') >= 0);
    heroImage(im => {
      img = im; on = true; root.classList.add('on'); resize();
      hx = W * .3; hy = H * .5; tx = hx; ty = hy; stars = []; storms = []; shots = []; sparks = [];
      clouds = []; for (let i = 0; i < 10; i++) clouds.push({ x: rand(0, W), y: rand(H * .05, H * .7), s: rand(.5, 1.4), z: rand(.3, 1) });
      root.querySelector('#skyHint').style.opacity = 1; setTimeout(() => root.querySelector('#skyHint').style.opacity = 0, 5000);
      [0, 2, 4, 7, 9].forEach((s, k) => A.tone(A.note(s + 5, 261.63), { when: k * .07, dur: .7, gain: .08, type: 'triangle' }));
    });
  }
  function close() { on = false; root.classList.remove('on'); if (Kit.Cam.on) Kit.Cam.stop(); root.querySelector('#skyCam').setAttribute('aria-pressed', 'false'); }
  fly.addEventListener('click', open);
  root.querySelector('#skyBack').addEventListener('click', close);
  root.querySelector('#skyCam').addEventListener('click', async e => { const b = e.currentTarget; if (Kit.Cam.on) Kit.Cam.stop(); else await Kit.Cam.start(); b.setAttribute('aria-pressed', String(Kit.Cam.on)); });
  addEventListener('keydown', e => { if (on && e.key === 'Escape') close(); });

  Kit.onPointer(cv, {
    down(p) { tx = p.x; ty = p.y; holding++; p.sky = true; },
    move(p) { tx = p.x; ty = p.y; },
    up(p) { if (p.sky) holding = Math.max(0, holding - 1); }
  });

  function shoot() {
    const cs = colours(), dir = Math.atan2(vy * .3, 6), s = Math.min(W, H) * .012;
    for (let i = 0; i < 3; i++) {
      const a = dir + rand(-.12, .12), sp = rand(9, 13);
      shots.push({ x: hx + 40, y: hy + rand(-12, 12), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rand(s, s * 1.8), c: cs[(Math.random() * cs.length) | 0], a: 1 });
    }
    A.noise({ filter: 'bandpass', freq: 900, sweep: 2600, q: 1.5, dur: .18, gain: .04 });
  }
  function superMove() {
    msg(comboName() + '!'); superT = 1;
    for (const s of storms) heal(s, true);
    for (let i = 0; i < 160; i++) { const a = rand(0, TAU), sp = rand(3, 14); sparks.push({ x: hx, y: hy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: colours()[i % colours().length], a: 1, r: rand(2, 5) }); }
    [0, 2, 4, 5, 7, 9, 10].forEach((s, k) => A.tone(A.note(s + 5, 261.63), { when: k * .06, dur: 1, gain: .09 }));
  }
  function heal(s, quiet) {
    if (s.happy) return; s.happy = 1; cloudCount++; root.querySelector('#skyClouds').textContent = cloudCount;
    if (!quiet) [0, 4, 7].forEach((st, k) => A.tone(A.note(st + 3, 261.63), { when: k * .05, dur: 1.4, gain: .07 }));
    for (let i = 0; i < 20; i++) sparks.push({ x: s.x + rand(-s.w * .4, s.w * .4), y: s.y + rand(-20, 20), vx: rand(-2, 2), vy: rand(-3, 1), c: `hsl(${rand(0, 360)},90%,75%)`, a: 1, r: rand(2, 4) });
  }

  function drawCloud(x, y, s, col) {
    ctx.fillStyle = col;
    for (const [dx, dy, r] of [[0, 0, 1], [.9, .2, .75], [-.85, .25, .7], [.35, -.35, .75], [-.3, -.25, .6]]) { ctx.beginPath(); ctx.ellipse(x + dx * s, y + dy * s, s * r * 1.2, s * r * .85, 0, 0, TAU); ctx.fill(); }
  }
  // painted sunset sky and a far city skyline (3D film style); the drawn versions show until they load
  const ART = {}; for (const n of ['fly-sky', 'fly-city']) { const im = new Image(); im.onload = () => ART[n] = im; im.src = 'hero-art/' + n + '.webp'; }
  let last = performance.now(), T = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - last) / 1000); last = now; if (!on) return; T += dt;
    const sp = 90 + starCount * .8; scroll += sp * dt;
    // sky
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2f2c78'); g.addColorStop(.55, '#a463b8'); g.addColorStop(1, '#ffb38a');
    const sky = ART['fly-sky'];
    if (sky) { const sc = Math.max(W / sky.width, H / sky.height) * 1.04, w = sky.width * sc, h = sky.height * sc; ctx.drawImage(sky, (W - w) / 2 + Math.sin(T * .03) * (w - W) * .4, H - h, w, h); }
    else { ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (!sky) { const sx = W * .78, sy = H * .78; const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * .5); sg.addColorStop(0, 'rgba(255,230,170,.75)'); sg.addColorStop(1, 'rgba(255,230,170,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H); }
    for (const c of clouds) { c.x -= sp * c.z * .5 * dt; if (c.x < -200) { c.x = W + 200; c.y = rand(H * .05, H * .7); } drawCloud(c.x, c.y, Math.min(W, H) * .06 * c.s, `rgba(255,240,250,${sky ? .08 + .12 * c.z : .25 + .3 * c.z})`); }
    // far city
    const cityImg = ART['fly-city'];
    if (cityImg) {
      const ch = Math.min(H * .3, 260), cw = cityImg.width * ch / cityImg.height, gap = cw * .15, step = cw + gap, o = (scroll * .25) % step;
      ctx.globalAlpha = .9; for (let x = -o; x < W; x += step) ctx.drawImage(cityImg, x, H - ch, cw, ch); ctx.globalAlpha = 1;
    } else {
    ctx.fillStyle = '#4a3473';
    const off = (scroll * .25) % (W + 200);
    for (const b of city) { const x = b.x - off; const xx = x < -100 ? x + W * 2 + 200 : x; ctx.fillRect(xx, H - b.h, b.w, b.h); }
    ctx.fillStyle = 'rgba(255,220,140,.5)';
    for (const b of city) { if (b.win < .5) continue; const x = b.x - off, xx = x < -100 ? x + W * 2 + 200 : x; for (let wy = H - b.h + 8; wy < H - 8; wy += 14) ctx.fillRect(xx + 6, wy, 4, 5); }
    }
    // spawn stars and storm clouds
    if (Math.random() < dt * 1.6) stars.push({ x: W + 30, y: rand(H * .1, H * .85), ph: rand(0, TAU) });
    if (Math.random() < dt * .35 && storms.filter(s => !s.happy).length < 3) storms.push({ x: W + 160, y: rand(H * .12, H * .6), w: Math.min(W, H) * rand(.16, .24), hp: 6, happy: 0, hit: 0 });
    // hero flight: ease toward the target like swimming through air
    const ax = (tx - hx) * 4, ay = (ty - hy) * 4; vx += (ax - vx) * dt * 3; vy += (ay - vy) * dt * 3;
    hx += vx * dt; hy += vy * dt + Math.sin(T * 2) * .3;
    hx = Math.max(40, Math.min(W - 40, hx)); hy = Math.max(60, Math.min(H - 40, hy));
    if (holding > 0 || Kit.Cam.on && Kit.pointers.size) { shotT -= dt; if (shotT <= 0) { shotT = .12; shoot(); } }
    // storms
    for (const s of storms) {
      s.x -= sp * .7 * dt; s.hit = Math.max(0, s.hit - dt * 1.2);
      if (s.happy) {
        s.happy = Math.min(2, s.happy + dt);
        ctx.save(); ctx.globalAlpha = Math.min(1, s.happy - .9); ctx.lineWidth = s.w * .05;
        ['#ff6b6b', '#ffb347', '#ffe66d', '#6bd37e', '#5aa9ff', '#a77bff'].forEach((c, k) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(s.x, s.y + s.w * .5, s.w * (.9 - k * .06), Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); });
        ctx.restore();
        { const m = Math.min(1, (s.happy - 1) / .9); drawCloud(s.x, s.y, s.w * .4, `rgb(${141 + 114 * m | 0},${133 + 111 * m | 0},${166 + 85 * m | 0})`); } // fade grey to white over ~1s
        ctx.fillStyle = '#5a3d6b'; ctx.beginPath(); ctx.arc(s.x - s.w * .12, s.y, 3, 0, TAU); ctx.arc(s.x + s.w * .12, s.y, 3, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#5a3d6b'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(s.x, s.y + 5, 9, .2, Math.PI - .2); ctx.stroke();
      } else {
        drawCloud(s.x + Math.sin(T * 9) * 2 * s.hit, s.y, s.w * .4, `rgb(${111 + 30 * s.hit | 0},${103 + 30 * s.hit | 0},${136 + 30 * s.hit | 0})`);
        ctx.strokeStyle = 'rgba(190,210,255,.6)'; ctx.lineWidth = 2;
        for (let i = 0; i < 7; i++) { const rx = s.x - s.w * .4 + i * s.w * .13, ry = s.y + s.w * .3 + ((T * 220 + i * 37) % (s.w * .6)); ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 10); ctx.stroke(); }
      }
    }
    storms = storms.filter(s => s.x > -s.w * 1.5);
    // stars to collect
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const hs = Math.min(W, H) * .3;
    for (const st of stars) {
      st.x -= sp * dt; const yy = st.y + Math.sin(T * 2 + st.ph) * 8;
      if (Math.hypot(st.x - hx, yy - hy) < hs * .3) {
        st.got = true; starCount++; root.querySelector('#skyStars').textContent = starCount;
        A.tone(A.note(5 + (starCount % 8), 261.63), { dur: .6, gain: .08, harm: 2 });
        for (let i = 0; i < 8; i++) sparks.push({ x: st.x, y: yy, vx: rand(-2.5, 2.5), vy: rand(-2.5, 2.5), c: '#ffe680', a: 1, r: rand(1.5, 3) });
        if (starCount >= nextSuper) { nextSuper += 12; superMove(); }
        continue;
      }
      const gl = ctx.createRadialGradient(st.x, yy, 0, st.x, yy, 26); gl.addColorStop(0, 'rgba(255,240,160,.8)'); gl.addColorStop(1, 'rgba(255,240,160,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(st.x, yy, 26, 0, TAU); ctx.fill();
      ctx.font = '26px serif'; ctx.fillText('⭐', st.x, yy);
    }
    stars = stars.filter(s => !s.got && s.x > -40);
    // power shots
    ctx.globalCompositeOperation = 'lighter';
    for (const s of shots) {
      s.x += s.vx; s.y += s.vy; s.a -= dt * .9;
      for (const c of storms) if (!c.happy && Math.abs(s.x - c.x) < c.w * .5 && Math.abs(s.y - c.y) < c.w * .3) { s.a = 0; c.hit = Math.min(1, c.hit + .35); c.hp--; if (c.hp <= 0) heal(c); }
      const gr = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 3); gr.addColorStop(0, s.c); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = Math.max(0, s.a); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 3, 0, TAU); ctx.fill();
    }
    shots = shots.filter(s => s.a > 0 && s.x < W + 50);
    for (const p of sparks) { p.x += p.vx; p.y += p.vy; p.vy += .05; p.a -= dt * 1.1; ctx.globalAlpha = Math.max(0, p.a); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); }
    sparks = sparks.filter(p => p.a > 0);
    ctx.globalAlpha = 1;
    // hero with an aura in their power colours
    const cs = colours(), aura = ctx.createRadialGradient(hx, hy, 0, hx, hy, hs * .6);
    aura.addColorStop(0, cs[0] + '88'); aura.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(hx, hy, hs * .6, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    // speed lines
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { const ly = hy - hs * .2 + i * hs * .13, lx = hx - hs * .45 - ((T * 400 + i * 60) % 80); ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - 50, ly); ctx.stroke(); }
    if (img) { ctx.save(); ctx.translate(hx, hy); ctx.rotate(Math.max(-.25, Math.min(.25, vx * .0009 + vy * .0007))); const iw = hs * 1.15 * img.width / img.height; ctx.drawImage(img, -iw / 2, -hs * .55, iw, hs * 1.15); ctx.restore(); }
    else { ctx.font = `${hs * .6}px serif`; ctx.fillText('🦸', hx, hy); }
    if (superT > 0) { // soft, slow warm glow around the hero (no full-screen white flash)
      superT -= dt * .45; const k = Math.max(0, superT), e = k * k * (3 - 2 * k), R = Math.max(W, H) * .55;
      const sg2 = ctx.createRadialGradient(hx, hy, 0, hx, hy, R); sg2.addColorStop(0, `rgba(255,236,190,${e * .22})`); sg2.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = sg2; ctx.fillRect(0, 0, W, H); }
  }
  requestAnimationFrame(t => { last = t; loop(t); });
})();
