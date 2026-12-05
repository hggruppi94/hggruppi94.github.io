/* Sensory Play kit: shared sound, input (touch, mouse, game controller, camera motion),
   and a small control cluster for every game. Runs fully on the device. Camera frames
   are analysed in memory only and are never stored or sent anywhere. */
(function () {
  'use strict';
  const store = {
    get(k, d) { try { const v = localStorage.getItem('sp.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('sp.' + k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------------- Sound ---------------- */
  const PENT = [0, 2, 4, 7, 9];
  const Audio = {
    ac: null, master: null, out: null, wet: null, bed: null, noiseBuf: null, muted: store.get('muted', false), vol: 0.85,
    onUnlock: [],
    unlock() {
      if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ac = this.ac = new AC();
      this.master = ac.createGain(); this.master.gain.value = this.muted ? 0 : this.vol;
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
      this.master.connect(comp); comp.connect(ac.destination);
      const len = ac.sampleRate * 2.6, ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8); }
      const conv = ac.createConvolver(); conv.buffer = ir;
      this.wet = ac.createGain(); this.wet.gain.value = 0.38; this.wet.connect(conv); conv.connect(this.master);
      this.out = ac.createGain(); this.out.connect(this.master); this.out.connect(this.wet);
      this.bed = ac.createGain(); this.bed.connect(this.master);
      const nb = this.noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.onUnlock.forEach(f => { try { f(); } catch (e) {} });
    },
    setMuted(m) { this.muted = m; store.set('muted', m); if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.vol, this.ac.currentTime, 0.15); },
    note(i, base) { base = base || 261.63; const o = Math.floor(i / 5); return base * Math.pow(2, (PENT[((i % 5) + 5) % 5] + o * 12) / 12); },
    scale(steps, i, base) { base = base || 261.63; const n = steps.length, o = Math.floor(i / n); return base * Math.pow(2, (steps[((i % n) + n) % n] + o * 12) / 12); },
    tone(f, o) {
      if (!this.ac || this.muted) return; o = o || {};
      const ac = this.ac, t = ac.currentTime + (o.when || 0), dur = o.dur || 1;
      const osc = ac.createOscillator(); osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
      if (o.slide) osc.frequency.exponentialRampToValueAtTime(f * o.slide, t + (o.slideT || 0.12));
      const g = ac.createGain(), peak = o.gain || 0.12;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + (o.attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = g;
      if (ac.createStereoPanner && o.pan) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); node = p; }
      osc.connect(g); node.connect(o.dry ? this.master : this.out); osc.start(t); osc.stop(t + dur + 0.05);
      if (o.harm) this.tone(f * o.harm, Object.assign({}, o, { harm: 0, gain: peak * (o.harmGain || 0.3), dur: dur * 0.6 }));
    },
    noise(o) {
      if (!this.ac || this.muted) return; o = o || {};
      const ac = this.ac, t = ac.currentTime + (o.when || 0), dur = o.dur || 0.25;
      const s = ac.createBufferSource(); s.buffer = this.noiseBuf;
      const f = ac.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.frequency.value = o.freq || 1500; f.Q.value = o.q || 1;
      if (o.sweep) f.frequency.exponentialRampToValueAtTime(o.sweep, t + dur);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.gain || 0.1, t + (o.attack || 0.01));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(o.dry ? this.master : this.out); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
    },
    loopNoise(o) { // continuous layer you can steer: returns {gain, filter}
      if (!this.ac) return null; o = o || {};
      const ac = this.ac, s = ac.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.frequency.value = o.freq || 600; f.Q.value = o.q || 0.7;
      const g = ac.createGain(); g.gain.value = o.gain || 0;
      s.connect(f); f.connect(g); g.connect(this.bed); s.start();
      return { gain: g, filter: f, set(v, fr) { const t = ac.currentTime; g.gain.setTargetAtTime(v, t, 0.08); if (fr) f.frequency.setTargetAtTime(fr, t, 0.08); } };
    },
    pad(freqs, o) {
      if (!this.ac) return null; o = o || {};
      const ac = this.ac, g = ac.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(o.gain || 0.03, ac.currentTime + 3);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.cutoff || 900;
      lp.connect(g); g.connect(this.bed); g.connect(this.wet);
      freqs.forEach((f, i) => {
        const osc = ac.createOscillator(); osc.type = o.type || 'sine'; osc.frequency.value = f; osc.detune.value = i % 2 ? 5 : -5;
        const og = ac.createGain(); og.gain.value = 1 / freqs.length; osc.connect(og); og.connect(lp); osc.start();
      });
      return g;
    }
  };

  /* ---------------- Overlay for controller cursors and camera glow ---------------- */
  let ov = null, octx = null, DPR = 1;
  function ensureOverlay() {
    if (ov) return;
    ov = document.createElement('canvas'); ov.id = 'kitOverlay';
    ov.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:20000';
    document.body.appendChild(ov); octx = ov.getContext('2d');
    const rs = () => { DPR = Math.min(window.devicePixelRatio || 1, 2); ov.width = innerWidth * DPR; ov.height = innerHeight * DPR; };
    rs(); addEventListener('resize', rs);
  }

  /* ---------------- Unified input ---------------- */
  const handlers = [];
  const ptrs = new Map();
  function emit(type, id, x, y, kind) {
    let p = ptrs.get(id);
    if (type === 'down') { p = { id, x, y, px: x, py: y, vx: 0, vy: 0, kind, t0: performance.now() }; ptrs.set(id, p); }
    if (!p) return;
    if (type === 'move') { p.px = p.x; p.py = p.y; p.x = x; p.y = y; p.vx = x - p.px; p.vy = y - p.py; }
    if (type === 'up') ptrs.delete(id);
    Audio.unlock(); Kit.lastInput = performance.now();
    for (const h of handlers) { if (h.when && !h.when(p, type)) continue; const f = h[type]; if (f) f(p); }
  }
  function onPointer(el, h, opts) {
    opts = opts || {};
    handlers.push(h);
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', e => { if (e.button > 0) return; el.setPointerCapture && el.setPointerCapture(e.pointerId); emit('down', 'p' + e.pointerId, e.clientX, e.clientY, e.pointerType); if (!opts.allowDefault) e.preventDefault(); });
    el.addEventListener('pointermove', e => { if (ptrs.has('p' + e.pointerId)) emit('move', 'p' + e.pointerId, e.clientX, e.clientY); else if (h.hover) h.hover({ x: e.clientX, y: e.clientY, kind: e.pointerType }); });
    ['pointerup', 'pointercancel'].forEach(ev => el.addEventListener(ev, e => emit('up', 'p' + e.pointerId)));
  }

  /* game controllers: stick or d-pad moves a glow, A (or any face button / trigger) touches */
  const pads = {};
  function padTick(dt) {
    if (!navigator.getGamepads) return;
    const list = navigator.getGamepads();
    for (let i = 0; i < list.length; i++) {
      const gp = list[i];
      if (!gp) { if (pads[i]) { if (pads[i].down) emit('up', 'gp' + i); delete pads[i]; } continue; }
      const c = pads[i] || (pads[i] = { x: innerWidth / 2, y: innerHeight / 2, down: false, seen: -1e9 });
      const b = n => gp.buttons[n] && gp.buttons[n].pressed;
      let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      if (Math.hypot(ax, ay) < 0.18) { ax = 0; ay = 0; }
      if (b(14)) ax = -1; if (b(15)) ax = 1; if (b(12)) ay = -1; if (b(13)) ay = 1;
      const sp = Math.max(innerWidth, innerHeight) * 0.6 * dt;
      c.x = Math.max(0, Math.min(innerWidth, c.x + ax * sp)); c.y = Math.max(0, Math.min(innerHeight, c.y + ay * sp));
      if (ax || ay) c.seen = performance.now();
      const press = b(0) || b(1) || b(2) || b(3) || b(6) || b(7);
      if (press && !c.down) {
        c.down = true; c.seen = performance.now();
        const el = document.elementFromPoint(c.x, c.y);
        if (el && el.closest && el.closest('button,a,[data-pad-click],.tool,.swatch,.chip,.opt,input')) { c.clickOnly = true; const t = el.closest('button,a,[data-pad-click],.tool,.swatch,.chip,.opt,input'); t.click(); }
        else { c.clickOnly = false; emit('down', 'gp' + i, c.x, c.y, 'pad'); }
      } else if (!press && c.down) { c.down = false; if (!c.clickOnly) emit('up', 'gp' + i); }
      else if (c.down && !c.clickOnly) emit('move', 'gp' + i, c.x, c.y);
    }
  }

  /* camera motion: frame differencing on a tiny mirrored image, strongest areas become touches */
  const Cam = {
    on: false, video: null, sc: null, sctx: null, prev: null, gw: 32, gh: 24, m: null, blobs: [],
    async start() {
      if (this.on) return true;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('This browser cannot use a camera.'); return false; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' }, audio: false });
        const v = this.video = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = stream; await v.play();
        this.sc = document.createElement('canvas'); this.sc.width = this.gw * 4; this.sc.height = this.gh * 4;
        this.sctx = this.sc.getContext('2d', { willReadFrequently: true });
        this.m = new Float32Array(this.gw * this.gh); this.prev = null; this.on = true; ensureOverlay();
        toast('Camera play is on. Wave your hands to play.'); return true;
      } catch (e) { toast('The camera was not allowed, so camera play is off.'); return false; }
    },
    stop() {
      if (!this.on) return; this.on = false;
      try { this.video.srcObject.getTracks().forEach(t => t.stop()); } catch (e) {}
      this.blobs.forEach((b, i) => { if (b && b.active) emit('up', 'cam' + i); }); this.blobs = [];
    },
    tick() {
      if (!this.on || !this.video || this.video.readyState < 2) return;
      const w = this.sc.width, h = this.sc.height, s = this.sctx;
      s.save(); s.translate(w, 0); s.scale(-1, 1); s.drawImage(this.video, 0, 0, w, h); s.restore();
      const d = s.getImageData(0, 0, w, h).data, lum = new Float32Array(w * h);
      for (let i = 0, j = 0; i < d.length; i += 4, j++) lum[j] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      const gw = this.gw, gh = this.gh, m = this.m;
      if (this.prev) for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
        let sum = 0;
        for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) { const k = (gy * 4 + yy) * w + gx * 4 + xx; sum += Math.abs(lum[k] - this.prev[k]); }
        const v = sum / 16, idx = gy * gw + gx; m[idx] = m[idx] * 0.6 + (v > 18 ? Math.min(1, (v - 18) / 40) : 0) * 0.4;
      }
      this.prev = lum;
      const picks = [];
      for (let n = 0; n < 3; n++) {
        let best = -1, bv = 0.22;
        for (let i = 0; i < m.length; i++) {
          if (m[i] <= bv) continue; const x = i % gw, y = (i / gw) | 0;
          if (picks.some(p => Math.abs(p.gx - x) < 6 && Math.abs(p.gy - y) < 6)) continue; bv = m[i]; best = i;
        }
        if (best < 0) break; picks.push({ gx: best % gw, gy: (best / gw) | 0 });
      }
      const now = performance.now();
      for (let i = 0; i < 3; i++) {
        const id = 'cam' + i, pk = picks[i], b = this.blobs[i];
        if (pk) {
          const tx = (pk.gx + 0.5) / gw * innerWidth, ty = (pk.gy + 0.5) / gh * innerHeight;
          if (!b || !b.active) { this.blobs[i] = { x: tx, y: ty, active: true, last: now }; emit('down', id, tx, ty, 'camera'); }
          else { b.x += (tx - b.x) * 0.35; b.y += (ty - b.y) * 0.35; b.last = now; emit('move', id, b.x, b.y); }
        } else if (b && b.active && now - b.last > 350) { b.active = false; emit('up', id); }
      }
    }
  };

  function drawOverlay() {
    if (!ov) return;
    octx.setTransform(DPR, 0, 0, DPR, 0, 0); octx.clearRect(0, 0, innerWidth, innerHeight);
    if (Cam.on && Cam.m) {
      const cw = innerWidth / Cam.gw, ch = innerHeight / Cam.gh;
      octx.fillStyle = Kit.camColor || 'rgba(140,170,255,1)';
      for (let i = 0; i < Cam.m.length; i++) if (Cam.m[i] > 0.08) { octx.globalAlpha = Cam.m[i] * 0.16; octx.fillRect((i % Cam.gw) * cw, ((i / Cam.gw) | 0) * ch, cw + 1, ch + 1); }
      octx.globalAlpha = 1;
    }
    const now = performance.now();
    for (const i in pads) {
      const c = pads[i]; if (now - c.seen > 6000) continue;
      const g = octx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 40);
      g.addColorStop(0, 'rgba(255,215,120,.55)'); g.addColorStop(1, 'rgba(255,215,120,0)');
      octx.fillStyle = g; octx.beginPath(); octx.arc(c.x, c.y, 40, 0, Math.PI * 2); octx.fill();
      octx.strokeStyle = 'rgba(90,60,140,.85)'; octx.lineWidth = 3; octx.beginPath(); octx.arc(c.x, c.y, c.down ? 13 : 18, 0, Math.PI * 2); octx.stroke();
      octx.strokeStyle = '#fff'; octx.lineWidth = 1.5; octx.stroke();
    }
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    padTick(dt); Cam.tick(); drawOverlay();
    requestAnimationFrame(loop);
  }

  /* ---------------- Controls cluster ---------------- */
  function toast(msg) {
    let t = document.getElementById('kitToast');
    if (!t) { t = document.createElement('div'); t.id = 'kitToast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(toast._h); toast._h = setTimeout(() => t.classList.remove('on'), 3400);
  }
  let wake = null;
  async function keepAwake() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } } catch (e) {} }
  function fullscreen() {
    const d = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) (d.requestFullscreen || d.webkitRequestFullscreen || function () {}).call(d);
    else (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
  }
  function controls(opts) {
    opts = opts || {};
    const css = document.createElement('style');
    css.textContent = `
      #kit{position:fixed;top:12px;right:12px;display:flex;gap:6px;z-index:60;align-items:center}
      #kit button,#kit a{appearance:none;border:0;height:42px;min-width:42px;padding:0 12px;border-radius:21px;cursor:pointer;
        background:${opts.panel || 'rgba(255,255,255,.78)'};color:${opts.ink || '#3d3650'};font:600 13px ui-rounded,"Nunito","Segoe UI",system-ui,sans-serif;
        box-shadow:0 3px 12px rgba(40,30,70,.16);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:inline-flex;align-items:center;gap:6px;text-decoration:none}
      #kit button[aria-pressed="true"]{background:${opts.ink || '#3d3650'};color:${opts.onInk || '#fff'}}
      #kit button:focus-visible,#kit a:focus-visible{outline:3px solid #f2b84b;outline-offset:2px}
      #kit .lbl{display:none}
      @media (min-width:760px){ #kit .lbl{display:inline} }
      #kitToast{position:fixed;top:66px;left:50%;transform:translate(-50%,-8px);z-index:20001;background:rgba(40,34,62,.9);color:#fff;
        padding:10px 16px;border-radius:14px;font:600 14px ui-rounded,"Nunito","Segoe UI",system-ui,sans-serif;opacity:0;pointer-events:none;
        transition:opacity .35s,transform .35s;max-width:90vw;text-align:center}
      #kitToast.on{opacity:1;transform:translate(-50%,0)}
      #fsBtn,#mute{display:none!important}`;
    document.head.appendChild(css);
    const box = document.createElement('div'); box.id = 'kit'; box.setAttribute('role', 'toolbar'); box.setAttribute('aria-label', 'Play options');
    box.innerHTML =
      '<button id="kitCam" aria-pressed="false" title="Camera play: move in front of the camera to play (C)">🎥<span class="lbl">Camera</span></button>' +
      '<button id="kitSound" aria-pressed="false" title="Sound on or off (M)">🔊</button>' +
      '<button id="kitFull" title="Full screen (F)">⛶</button>';
    document.body.appendChild(box);
    const cam = box.querySelector('#kitCam'), snd = box.querySelector('#kitSound');
    const sync = () => { cam.setAttribute('aria-pressed', String(Cam.on)); snd.textContent = Audio.muted ? '🔇' : '🔊'; snd.setAttribute('aria-label', Audio.muted ? 'Sound off' : 'Sound on'); };
    cam.onclick = async () => { Audio.unlock(); if (Cam.on) Cam.stop(); else await Cam.start(); sync(); };
    snd.onclick = () => { Audio.unlock(); Audio.setMuted(!Audio.muted); sync(); };
    box.querySelector('#kitFull').onclick = fullscreen;
    addEventListener('keydown', e => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'f') fullscreen(); else if (k === 'm') snd.click(); else if (k === 'c') cam.click();
    });
    addEventListener('gamepadconnected', () => { ensureOverlay(); toast('Controller connected. Move with the stick, press A to touch.'); });
    const first = () => { Audio.unlock(); keepAwake(); };
    addEventListener('pointerdown', first, { capture: true });
    addEventListener('keydown', first, { capture: true });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });
    sync();
  }

  const Kit = window.Kit = { store, Audio, Cam, onPointer, controls, toast, lastInput: performance.now(), pointers: ptrs, camColor: null };
  if (navigator.getGamepads) ensureOverlay.call(null);
  requestAnimationFrame(t => { last = t; loop(t); });
})();
