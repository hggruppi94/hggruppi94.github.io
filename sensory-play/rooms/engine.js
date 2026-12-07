/* Sensory Rooms engine: full-screen canvas, synthesized audio, touch / mouse /
   camera-motion / game-controller input, breathing guide, session timer.
   Everything runs on the device. Camera frames are never stored or sent anywhere. */
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const PREVIEW = params.has('preview');
  const ORDER = ['lagoon', 'sky', 'rain', 'tubes', 'strands', 'tide'];
  const scenes = {};
  const store = {
    get(k, d) { try { const v = localStorage.getItem('rooms.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('rooms.' + k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------------- Audio ---------------- */
  const PENT = [0, 2, 4, 7, 9];
  function noteFreq(i, base) { // pentatonic step i above base (default C3)
    base = base || 130.81;
    const oct = Math.floor(i / 5), st = PENT[((i % 5) + 5) % 5] + oct * 12;
    return base * Math.pow(2, st / 12);
  }
  const A = {
    ac: null, master: null, out: null, wet: null, muted: store.get('muted', false), vol: 0.8,
    noiseBuf: null,
    unlock() {
      if (PREVIEW) return false;
      if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return false; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      const ac = this.ac = new AC();
      this.master = ac.createGain(); this.master.gain.value = this.muted ? 0 : this.vol;
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
      this.master.connect(comp); comp.connect(ac.destination);
      // generated reverb tail so tones feel like they're in a soft room
      const len = ac.sampleRate * 3.4, ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      const conv = ac.createConvolver(); conv.buffer = ir;
      this.wet = ac.createGain(); this.wet.gain.value = 0.5; this.wet.connect(conv); conv.connect(this.master);
      this.out = ac.createGain(); this.out.connect(this.master); this.out.connect(this.wet);
      this.bed = ac.createGain(); this.bed.connect(this.master);
      const nb = this.noiseBuf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
      const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      return true;
    },
    setMuted(m) { this.muted = m; store.set('muted', m); if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.vol * fadeVol, this.ac.currentTime, 0.3); },
    tone(f, o) {
      if (!this.ac) return; o = o || {};
      const ac = this.ac, t = ac.currentTime + (o.when || 0), dur = o.dur || 1.4;
      const osc = ac.createOscillator(); osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
      if (o.slide) osc.frequency.exponentialRampToValueAtTime(f * o.slide, t + (o.slideT || 0.15));
      const g = ac.createGain(); const peak = (o.gain || 0.12);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + (o.attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = g;
      if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan || 0)); g.connect(p); node = p; }
      osc.connect(g); node.connect(o.dry ? this.master : this.out); osc.start(t); osc.stop(t + dur + 0.05);
      if (o.harm) { this.tone(f * o.harm, Object.assign({}, o, { harm: 0, gain: peak * 0.3, dur: dur * 0.6 })); }
    },
    noise(o) { // short filtered noise burst
      if (!this.ac) return; o = o || {};
      const ac = this.ac, t = ac.currentTime, dur = o.dur || 0.3;
      const s = ac.createBufferSource(); s.buffer = this.noiseBuf; s.loopStart = 0;
      const f = ac.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.frequency.value = o.freq || 1200; f.Q.value = o.q || 1;
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.gain || 0.1, t + (o.attack || 0.01));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 3); s.stop(t + dur + 0.05);
    },
    bedNoise(o) { // continuous ambient noise layer; returns {gain, filter}
      const ac = this.ac; o = o || {};
      const s = ac.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.frequency.value = o.freq || 500; f.Q.value = o.q || 0.7;
      const g = ac.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(o.gain || 0.05, ac.currentTime + 3);
      s.connect(f); f.connect(g); g.connect(this.bed); s.start();
      if (o.lfo) { const l = ac.createOscillator(); l.frequency.value = o.lfo; const lg = ac.createGain(); lg.gain.value = o.lfoDepth || (o.freq || 500) * 0.4; l.connect(lg); lg.connect(f.frequency); l.start(); }
      return { gain: g, filter: f };
    },
    pad(freqs, o) { // slow evolving drone chord
      const ac = this.ac; o = o || {};
      const g = ac.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(o.gain || 0.03, ac.currentTime + 4);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.cutoff || 900;
      lp.connect(g); g.connect(this.bed); g.connect(this.wet);
      const oscs = freqs.map((f, i) => {
        const osc = ac.createOscillator(); osc.type = o.type || 'triangle'; osc.frequency.value = f; osc.detune.value = (i % 2 ? 6 : -6);
        const v = ac.createOscillator(); v.frequency.value = 0.07 + i * 0.03; const vg = ac.createGain(); vg.gain.value = 4; v.connect(vg); vg.connect(osc.detune); v.start();
        const og = ac.createGain(); og.gain.value = 1 / freqs.length; osc.connect(og); og.connect(lp); osc.start(); return osc;
      });
      const pad = { gain: g, oscs, filter: lp }; (this.pads = this.pads || []).push(pad); return pad;
    }
  };

  /* ---------------- Canvas / state ---------------- */
  const canvas = document.getElementById('room');
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const S = {
    ctx, W: 0, H: 0, DPR: 1, t: 0, dt: 0.016, A, PREVIEW, reduced,
    level: store.get('level', 'calm') === 'lively' ? 1 : 0.6,
    breathOn: false, breath: 0, breathPhase: '',
    pointers: new Map(),
    rand: (a, b) => a + Math.random() * (b - a),
    note: noteFreq,
    /* painted backdrop for a room: covers the screen with a very slow drift, then the room's own colour wash on top
       so the glowing animation still stands out. Returns false until the picture has loaded. */
    backdrop(id, wash, washAlpha, anchorY) {
      let im = BACK[id];
      if (im === undefined) { im = BACK[id] = new Image(); im.src = 'art/' + id + '.webp'; }
      if (!im.complete || !im.naturalWidth) return false;
      const { W, H, t } = S;
      if (W / H > 2.2) { // VR panorama: four mirrored tiles so the picture keeps its shape and wraps round with no seam
        const tw = W / 4, th = Math.max(H, tw) * 1.04, y = (H - th) * (anchorY == null ? 0.5 : anchorY) + Math.sin(t * 0.017 + 1) * (th - H) * 0.15;
        for (let i = 0; i < 4; i++) { ctx.save(); if (i % 2) { ctx.translate((i + 1) * tw, 0); ctx.scale(-1, 1); } else ctx.translate(i * tw, 0); ctx.drawImage(im, 0, y, tw + 0.5, th); ctx.restore(); }
      } else {
      const sc = Math.max(W / im.naturalWidth, H / im.naturalHeight) * 1.06;
      const w = im.naturalWidth * sc, h = im.naturalHeight * sc;
      const x = (W - w) / 2 + Math.sin(t * 0.021) * (w - W) * 0.4, y = (H - h) * (anchorY == null ? 0.5 : anchorY) + Math.sin(t * 0.017 + 1) * (h - H) * 0.15;
      ctx.drawImage(im, x, y, w, h);
      }
      if (wash) { ctx.globalAlpha = washAlpha == null ? 0.45 : washAlpha; ctx.fillStyle = wash; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      return true;
    },
    glow(x, y, r, color, alpha) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = alpha == null ? 1 : alpha; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    },
    pan(x) { return (x / S.W) * 1.6 - 0.8; }
  };
  let scene = null, sceneId = null, xrSize = null, xrOn = false;
  const BACK = {};

  function resize() {
    if (xrSize) { S.DPR = 1; S.W = xrSize.w; S.H = xrSize.h; canvas.width = S.W; canvas.height = S.H; }
    else {
    S.DPR = PREVIEW ? 0.75 : Math.min(window.devicePixelRatio || 1, 2);
    S.W = window.innerWidth; S.H = window.innerHeight;
    canvas.width = Math.round(S.W * S.DPR); canvas.height = Math.round(S.H * S.DPR);
    canvas.style.width = S.W + 'px'; canvas.style.height = S.H + 'px';
    }
    ctx.setTransform(S.DPR, 0, 0, S.DPR, 0, 0);
    if (scene) scene.setup(S);
  }

  /* ---------------- Input: touch / mouse / pen ---------------- */
  let lastInput = performance.now();
  function ptrDown(id, x, y, kind) {
    const p = { id, x, y, px: x, py: y, vx: 0, vy: 0, kind, born: S.t };
    S.pointers.set(id, p); if (kind !== 'auto') lastInput = performance.now();
    if (scene && scene.down) scene.down(S, p);
    return p;
  }
  function ptrMove(id, x, y) {
    const p = S.pointers.get(id); if (!p) return;
    p.px = p.x; p.py = p.y; p.x = x; p.y = y; p.vx = x - p.px; p.vy = y - p.py;
    if (p.kind !== 'auto') lastInput = performance.now();
    if (scene && scene.move) scene.move(S, p);
  }
  function ptrUp(id) {
    const p = S.pointers.get(id); if (!p) return;
    S.pointers.delete(id); if (scene && scene.up) scene.up(S, p);
  }
  if (!PREVIEW) {
    canvas.addEventListener('pointerdown', e => { begin(); canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); ptrDown('p' + e.pointerId, e.clientX, e.clientY, e.pointerType); e.preventDefault(); });
    canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') showUI(); ptrMove('p' + e.pointerId, e.clientX, e.clientY); });
    ['pointerup', 'pointercancel'].forEach(ev => canvas.addEventListener(ev, e => ptrUp('p' + e.pointerId)));
  }

  /* ---------------- Input: auto-play (gentle demo touches when nobody is playing) ---------------- */
  let autoOn = PREVIEW || store.get('auto', true), auto = null, nextAuto = 0;
  function runAuto(now) {
    if (!autoOn || !scene) return;
    const idleFor = now - lastInput;
    if (!auto && idleFor > (PREVIEW ? 0 : 7000) && now > nextAuto) {
      const x0 = S.rand(0.15, 0.85) * S.W, y0 = S.rand(0.25, 0.85) * S.H;
      const a = Math.random() * Math.PI * 2, d = S.rand(60, 220);
      auto = { x0, y0, x1: x0 + Math.cos(a) * d, y1: y0 + Math.sin(a) * d, t0: now, dur: S.rand(900, 2200) };
      ptrDown('auto', x0, y0, 'auto');
    }
    if (auto) {
      const k = Math.min(1, (now - auto.t0) / auto.dur), e = 0.5 - 0.5 * Math.cos(k * Math.PI);
      ptrMove('auto', auto.x0 + (auto.x1 - auto.x0) * e, auto.y0 + (auto.y1 - auto.y0) * e);
      if (k >= 1 || idleFor < 7000 && !PREVIEW) { ptrUp('auto'); auto = null; nextAuto = now + S.rand(2500, 6000) / (S.level > 0.8 ? 1.6 : 1); }
    }
  }

  /* ---------------- Input: game controller (Joy-Con, Wii remote via adapter, Xbox, PlayStation) ---------------- */
  const pads = {}; // index -> {x,y,down}
  function runGamepads(dt) {
    if (!navigator.getGamepads) return;
    const list = navigator.getGamepads();
    for (let i = 0; i < list.length; i++) {
      const gp = list[i]; if (!gp) { if (pads[i]) { if (pads[i].down) ptrUp('gp' + i); delete pads[i]; } continue; }
      const c = pads[i] || (pads[i] = { x: S.W / 2, y: S.H / 2, down: false, seen: 0 });
      let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      if (Math.hypot(ax, ay) < 0.15) { ax = 0; ay = 0; }
      // d-pad (buttons 12-15 on standard mapping)
      const b = n => gp.buttons[n] && gp.buttons[n].pressed;
      if (b(14)) ax = -1; if (b(15)) ax = 1; if (b(12)) ay = -1; if (b(13)) ay = 1;
      const sp = S.W * 0.7 * dt;
      c.x = Math.max(0, Math.min(S.W, c.x + ax * sp)); c.y = Math.max(0, Math.min(S.H, c.y + ay * sp));
      if (ax || ay) { c.seen = S.t; lastInput = performance.now(); }
      const press = b(0) || b(1) || b(7) || b(6);
      if (press && !c.down) { begin(); ptrDown('gp' + i, c.x, c.y, 'pad'); c.down = true; c.seen = S.t; }
      else if (!press && c.down) { ptrUp('gp' + i); c.down = false; }
      else if (c.down) ptrMove('gp' + i, c.x, c.y);
      if (b(9) && !c.startHeld) { c.startHeld = true; toggleBreath(); } else if (!b(9)) c.startHeld = false;
    }
  }
  function drawPadCursors() {
    for (const i in pads) {
      const c = pads[i]; if (S.t - c.seen > 6) continue;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      S.glow(c.x, c.y, 46, 'rgba(255,240,200,.55)', c.down ? 0.9 : 0.5);
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c.x, c.y, c.down ? 16 : 22, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }

  /* ---------------- Input: camera motion (wave your arms / walk in front of the projector) ---------------- */
  const Cam = {
    on: false, video: null, small: null, sctx: null, prev: null, gw: 32, gh: 24, motion: null, blobs: [],
    async start() {
      if (this.on) return true;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('This browser cannot use a camera.'); return false; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' }, audio: false });
        const v = this.video = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = stream; await v.play();
        const c = this.small = document.createElement('canvas'); c.width = this.gw * 4; c.height = this.gh * 4;
        this.sctx = c.getContext('2d', { willReadFrequently: true });
        this.motion = new Float32Array(this.gw * this.gh); this.prev = null; this.on = true;
        toast('Camera motion is on. Wave your hands to play.'); return true;
      } catch (e) { toast('Camera was not allowed, so motion play is off.'); return false; }
    },
    stop() {
      if (!this.on) return; this.on = false;
      try { this.video.srcObject.getTracks().forEach(t => t.stop()); } catch (e) {}
      this.blobs.forEach((b, i) => ptrUp('cam' + i)); this.blobs = []; this.video = null;
    },
    tick() {
      if (!this.on || !this.video || this.video.readyState < 2) return;
      const w = this.small.width, h = this.small.height, sc = this.sctx;
      sc.save(); sc.translate(w, 0); sc.scale(-1, 1); sc.drawImage(this.video, 0, 0, w, h); sc.restore(); // mirror like a mirror
      const data = sc.getImageData(0, 0, w, h).data;
      const lum = new Float32Array(w * h);
      for (let i = 0, j = 0; i < data.length; i += 4, j++) lum[j] = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
      const gw = this.gw, gh = this.gh, m = this.motion;
      if (this.prev) {
        for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
          let sum = 0;
          for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) { const k = (gy * 4 + yy) * w + gx * 4 + xx; sum += Math.abs(lum[k] - this.prev[k]); }
          const v = sum / 16, idx = gy * gw + gx;
          m[idx] = m[idx] * 0.6 + (v > 18 ? Math.min(1, (v - 18) / 40) : 0) * 0.4;
        }
      }
      this.prev = lum;
      // find up to 3 strongest motion areas, far enough apart, and drive them as touches
      const picks = [];
      for (let n = 0; n < 3; n++) {
        let best = -1, bv = 0.22;
        for (let i = 0; i < m.length; i++) {
          if (m[i] <= bv) continue;
          const x = i % gw, y = (i / gw) | 0;
          if (picks.some(p => Math.abs(p.gx - x) < 6 && Math.abs(p.gy - y) < 6)) continue;
          bv = m[i]; best = i;
        }
        if (best < 0) break;
        picks.push({ gx: best % gw, gy: (best / gw) | 0, v: bv });
      }
      for (let i = 0; i < 3; i++) {
        const id = 'cam' + i, pk = picks[i], b = this.blobs[i];
        if (pk) {
          const tx = (pk.gx + 0.5) / gw * S.W, ty = (pk.gy + 0.5) / gh * S.H;
          if (!b || !b.active) { this.blobs[i] = { x: tx, y: ty, active: true, last: S.t }; begin(); ptrDown(id, tx, ty, 'camera'); }
          else { b.x += (tx - b.x) * 0.35; b.y += (ty - b.y) * 0.35; b.last = S.t; ptrMove(id, b.x, b.y); }
        } else if (b && b.active && S.t - b.last > 0.35) { b.active = false; ptrUp(id); }
      }
    },
    draw() { // faint glow where movement is seen, so players can find themselves
      if (!this.on) return;
      const m = this.motion, gw = this.gw, gh = this.gh, cw = S.W / gw, ch = S.H / gh;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(190,220,255,1)';
      for (let i = 0; i < m.length; i++) if (m[i] > 0.08) { ctx.globalAlpha = m[i] * 0.12; ctx.fillRect((i % gw) * cw, ((i / gw) | 0) * ch, cw + 1, ch + 1); }
      ctx.restore();
    }
  };

  /* ---------------- Breathing guide ---------------- */
  const BREATH = [['Breathe in', 4], ['Hold', 1.5], ['Breathe out', 6], ['Rest', 1]];
  const BTOTAL = BREATH.reduce((a, b) => a + b[1], 0);
  let breathT0 = 0;
  function updateBreath() {
    let t = ((S.t - breathT0) % BTOTAL + BTOTAL) % BTOTAL, v = 0, label = '';
    for (const [name, d] of BREATH) {
      if (t < d) {
        label = name; const k = t / d, e = 0.5 - 0.5 * Math.cos(k * Math.PI);
        v = name === 'Breathe in' ? e : name === 'Hold' ? 1 : name === 'Breathe out' ? 1 - e : 0; break;
      }
      t -= d;
    }
    S.breath = v; S.breathPhase = label;
  }
  function drawBreath() {
    if (!S.breathOn) return;
    const cx = S.W / 2, cy = S.H / 2, base = Math.min(S.W, S.H) * 0.13, r = base * (1 + S.breath * 1.1);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    S.glow(cx, cy, r * 1.6, 'rgba(200,215,255,.18)', 1);
    ctx.strokeStyle = 'rgba(235,240,255,.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(240,244,255,.85)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 ' + Math.round(base * 0.26) + 'px ui-rounded, "Nunito", "Segoe UI", system-ui, sans-serif';
    ctx.fillText(S.breathPhase, cx, cy);
    ctx.restore();
  }
  function toggleBreath() { S.breathOn = !S.breathOn; breathT0 = S.t; syncUI(); }

  /* ---------------- Session timer: gentle fade to rest ---------------- */
  const TIMERS = [0, 5, 10, 20, 30];
  let timerIdx = 0, timerEnd = 0, fade = 0, fadeVol = 1;
  function runTimer() {
    if (!timerEnd) { fade = Math.max(0, fade - S.dt * 0.5); }
    else {
      const left = (timerEnd - performance.now()) / 1000;
      fade = left > 0 ? 0 : Math.min(1, -left / 45); // 45 second fade-out
      const el = document.getElementById('timerLeft');
      if (el) el.textContent = left > 0 ? Math.ceil(left / 60) + ' min' : 'Resting';
    }
    const v = 1 - fade * 0.95;
    if (A.master && Math.abs(v - fadeVol) > 0.01) { fadeVol = v; if (!A.muted) A.master.gain.setTargetAtTime(A.vol * v, A.ac.currentTime, 0.5); }
  }
  function drawFade() {
    if (fade <= 0) return;
    ctx.fillStyle = 'rgba(4,4,14,' + (fade * 0.9) + ')'; ctx.fillRect(0, 0, S.W, S.H);
    if (fade > 0.6) {
      ctx.fillStyle = 'rgba(230,234,255,' + ((fade - 0.6) * 1.5) + ')';
      ctx.textAlign = 'center'; ctx.font = '600 28px ui-rounded, "Nunito", "Segoe UI", system-ui, sans-serif';
      ctx.fillText('Time to rest', S.W / 2, S.H / 2);
    }
  }

  /* ---------------- Main loop ---------------- */
  let last = performance.now(), acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!xrOn) step(now);
  }
  function step(now) {
    let dt = (now - last) / 1000;
    if (PREVIEW) { acc += dt; if (acc < 1 / 24) return; dt = acc; acc = 0; }
    last = now; dt = Math.min(dt, 0.05);
    S.dt = reduced ? dt * 0.6 : dt; S.t += S.dt;
    updateBreath(); runAuto(now); runGamepads(dt); Cam.tick(); runTimer();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    scene.draw(S);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    Cam.draw(); drawPadCursors(); drawBreath(); drawFade();
    if (uiShown && performance.now() - uiAt > 4500) hideUI();
  }

  /* ---------------- UI ---------------- */
  let uiShown = false, uiAt = 0, began = false;
  const $ = id => document.getElementById(id);
  function showUI() { if (PREVIEW || !began) return; uiShown = true; uiAt = performance.now(); document.body.classList.add('ui'); }
  function hideUI() { uiShown = false; document.body.classList.remove('ui'); }
  function toast(msg) {
    const t = $('toast'); if (!t) return; t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._h); toast._h = setTimeout(() => t.classList.remove('on'), 3200);
  }
  let wakeLock = null;
  async function keepAwake() { try { if (navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => wakeLock = null); } } catch (e) {} }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && began) keepAwake(); });

  function begin() {
    if (began || PREVIEW) return; began = true;
    document.body.classList.add('began');
    if (A.unlock() && scene.sound) scene.sound(S);
    keepAwake(); showUI();
  }
  function fullscreen() {
    const d = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) (d.requestFullscreen || d.webkitRequestFullscreen || function () {}).call(d);
    else (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
  }
  function go(step) {
    const i = (ORDER.indexOf(sceneId) + step + ORDER.length) % ORDER.length;
    const q = new URLSearchParams(location.search); q.set('r', ORDER[i]);
    if (Cam.on) q.set('cam', '1'); else q.delete('cam');
    location.search = q.toString();
  }
  function syncUI() {
    if (PREVIEW) return;
    $('bSound').setAttribute('aria-pressed', String(!A.muted)); $('bSound').querySelector('span:not(.i)').textContent = A.muted ? 'Sound off' : 'Sound on';
    $('bLevel').querySelector('span:not(.i)').textContent = S.level > 0.8 ? 'Lively' : 'Calm';
    $('bBreath').setAttribute('aria-pressed', String(S.breathOn));
    $('bAuto').setAttribute('aria-pressed', String(autoOn));
    $('bCam').setAttribute('aria-pressed', String(Cam.on));
    $('bTimer').querySelector('span:not(.i)').textContent = TIMERS[timerIdx] ? 'Ends in ' : 'Timer off';
    $('timerLeft').textContent = TIMERS[timerIdx] ? TIMERS[timerIdx] + ' min' : '';
  }
  function bindUI() {
    $('start').addEventListener('click', e => { begin(); e.stopPropagation(); if (params.get('cam') === '1') Cam.start().then(syncUI); });
    $('handle').addEventListener('click', () => uiShown ? hideUI() : showUI());
    $('ui').addEventListener('pointermove', () => { uiAt = performance.now(); });
    $('bPrev').onclick = () => go(-1); $('bNext').onclick = () => go(1);
    $('bSound').onclick = () => { A.unlock(); A.setMuted(!A.muted); syncUI(); };
    $('bLevel').onclick = () => { S.level = S.level > 0.8 ? 0.6 : 1; store.set('level', S.level > 0.8 ? 'lively' : 'calm'); scene.setup(S); syncUI(); };
    $('bBreath').onclick = toggleBreath;
    $('bAuto').onclick = () => { autoOn = !autoOn; store.set('auto', autoOn); if (!autoOn && auto) { ptrUp('auto'); auto = null; } syncUI(); };
    $('bCam').onclick = async () => { if (Cam.on) Cam.stop(); else await Cam.start(); syncUI(); };
    $('bTimer').onclick = () => { timerIdx = (timerIdx + 1) % TIMERS.length; timerEnd = TIMERS[timerIdx] ? performance.now() + TIMERS[timerIdx] * 60000 : 0; syncUI(); };
    $('bFull').onclick = fullscreen;
    window.addEventListener('keydown', e => {
      if (e.target && e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (!began && (k === ' ' || k === 'enter')) { begin(); e.preventDefault(); return; }
      if (k === 'f') fullscreen();
      else if (k === 'm') $('bSound').click();
      else if (k === 'b') toggleBreath();
      else if (k === 'c') $('bCam').click();
      else if (k === 'l') $('bLevel').click();
      else if (k === 'a') $('bAuto').click();
      else if (k === 't') $('bTimer').click();
      else if (k === 'h') uiShown ? hideUI() : showUI();
      else if (k === 'arrowright') go(1);
      else if (k === 'arrowleft') go(-1);
      else if (k === 'escape' && !document.fullscreenElement) location.href = 'index.html';
    });
    window.addEventListener('gamepadconnected', () => toast('Controller connected. Move with the stick, press A to touch.'));
  }

  /* ---------------- VR: the VR page drives the room into a wide panorama canvas ---------------- */
  const xr = {
    canvas, S,
    get id() { return sceneId; }, get name() { return scene.name; },
    enter(w, h) { xrOn = true; xrSize = { w, h }; begin(); resize(); },
    exit() { xrOn = false; xrSize = null; resize(); },
    step, down: ptrDown, move: ptrMove, up: ptrUp,
    go(stepBy) { // change room in place (a page load would end the VR session); old room sounds fade out
      const i = (ORDER.indexOf(sceneId) + stepBy + ORDER.length) % ORDER.length;
      S.pointers.forEach((p, id) => ptrUp(id));
      if (A.ac && A.bed) { const old = A.bed; old.gain.setTargetAtTime(0, A.ac.currentTime, 0.8); setTimeout(() => old.disconnect(), 5000); A.bed = A.ac.createGain(); A.bed.connect(A.master); }
      if (A.pads) { for (const p of A.pads) { p.gain.gain.setTargetAtTime(0, A.ac.currentTime, 0.8); setTimeout(() => p.oscs.forEach(o => o.stop()), 5000); } A.pads = []; }
      sceneId = ORDER[i]; scene = scenes[sceneId]; document.title = scene.name + ' · Sensory Rooms';
      scene.setup(S); if (A.ac && scene.sound) scene.sound(S);
      const q = new URLSearchParams(location.search); q.set('r', sceneId); history.replaceState(null, '', '?' + q);
      return scene.name;
    }
  };
  window.Room = {
    ORDER, PREVIEW, xr,
    define(id, def) { scenes[id] = def; },
    start() {
      sceneId = scenes[params.get('r')] ? params.get('r') : ORDER[0];
      scene = scenes[sceneId];
      document.title = scene.name + ' · Sensory Rooms';
      document.body.dataset.room = sceneId;
      if (PREVIEW) document.body.classList.add('preview');
      else {
        $('roomName').textContent = scene.name;
        $('startName').textContent = scene.name;
        $('startBlurb').textContent = scene.blurb;
        bindUI(); syncUI();
      }
      window.addEventListener('resize', () => { if (!xrOn) resize(); }); resize();
      requestAnimationFrame(t => { last = t; frame(t); });
    }
  };
})();
