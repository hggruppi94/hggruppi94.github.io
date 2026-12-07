/* The six rooms. Each one is a calm idle scene that keeps moving on its own,
   plus gentle answers to touch, mouse, camera motion or a controller. */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  function nearestPointer(S, x, y, max) {
    let best = null, bd = max;
    S.pointers.forEach(p => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } });
    return best;
  }
  function stepNote(S, frac, steps) { return Math.max(0, Math.min(steps - 1, Math.round(frac * (steps - 1)))); }

  /* ---------------------------------------------------------------- Glow Lagoon */
  Room.define('lagoon', {
    name: 'Glow Lagoon',
    blurb: 'Drift under a moonlit lagoon. Touch the water to send ripples and call the jellyfish closer.',
    setup(S) {
      const n = Math.round(4 + 6 * S.level);
      this.j = []; for (let i = 0; i < n; i++) this.j.push(this.jelly(S, true));
      this.motes = []; for (let i = 0; i < 110 * S.level; i++) this.motes.push({ x: S.rand(0, S.W), y: S.rand(0, S.H), r: S.rand(0.6, 2), ph: S.rand(0, TAU) });
      this.rip = []; this.bub = [];
    },
    jelly(S, anywhere) {
      const r = S.rand(0.028, 0.06) * Math.min(S.W, S.H) + 14;
      const hues = [178, 196, 276, 300, 326];
      return { x: S.rand(0, S.W), y: anywhere ? S.rand(0, S.H) : S.H + r * 4, r, h: hues[(Math.random() * hues.length) | 0], ph: S.rand(0, TAU), vx: 0, vy: -S.rand(10, 20) };
    },
    draw(S) {
      const { ctx, W, H, t, dt } = S;
      let g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0d4560'); g.addColorStop(0.45, '#082c48'); g.addColorStop(1, '#0a1232');
      if (!S.backdrop('lagoon', g, .5)) { ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      ctx.globalCompositeOperation = 'lighter';
      // light shafts from the surface
      for (let k = 0; k < 5; k++) {
        const x = W * (k + 0.5) / 5 + Math.sin(t * 0.09 + k * 1.7) * W * 0.06, w = W * 0.035, sway = Math.sin(t * 0.13 + k) * W * 0.05;
        const lg = ctx.createLinearGradient(0, 0, 0, H * 0.85);
        lg.addColorStop(0, 'rgba(160,240,255,' + (0.05 + 0.03 * Math.sin(t * 0.4 + k)) + ')'); lg.addColorStop(1, 'rgba(160,240,255,0)');
        ctx.fillStyle = lg; ctx.beginPath();
        ctx.moveTo(x - w, 0); ctx.lineTo(x + w, 0); ctx.lineTo(x + w * 2.6 + sway, H * 0.85); ctx.lineTo(x - w * 0.6 + sway, H * 0.85); ctx.fill();
      }
      for (const m of this.motes) {
        m.y -= dt * 4; m.x += Math.sin(t * 0.5 + m.ph) * dt * 5; if (m.y < -5) { m.y = H + 5; m.x = S.rand(0, W); }
        ctx.fillStyle = 'rgba(190,255,240,' + (0.25 + 0.25 * Math.sin(t + m.ph)) + ')';
        ctx.fillRect(m.x, m.y, m.r, m.r);
      }
      // jellyfish
      for (const j of this.j) {
        const pulse = Math.sin(t * 1.5 + j.ph);
        const p = nearestPointer(S, j.x, j.y, Math.max(W, H) * 0.45);
        if (p) { j.vx += (p.x - j.x) * 0.25 * dt; j.y += (p.y - j.y) * 0.12 * dt; }
        j.vx *= 0.985; j.x += (j.vx + Math.sin(t * 0.3 + j.ph) * 8) * dt;
        j.y += j.vy * (1 + 0.8 * Math.max(0, pulse)) * dt * (0.5 + 0.5 * S.level);
        if (j.y < -j.r * 4) Object.assign(j, this.jelly(S, false));
        const rx = j.r * (1 + 0.08 * pulse), ry = j.r * 0.8 * (1 - 0.07 * pulse);
        S.glow(j.x, j.y, j.r * 2.8, 'hsla(' + j.h + ',90%,65%,.32)');
        ctx.strokeStyle = 'hsla(' + j.h + ',90%,82%,.32)'; ctx.lineWidth = 1.5;
        for (let i = 0; i < 5; i++) {
          let tx = j.x + (i - 2) * rx * 0.32, ty = j.y + ry * 0.15;
          ctx.beginPath(); ctx.moveTo(tx, ty);
          for (let s = 1; s <= 8; s++) { ctx.lineTo(tx + Math.sin(t * 2 + i + s * 0.6) * j.r * 0.16 * (s / 8 + 0.3), ty + s * j.r * 0.4); }
          ctx.stroke();
        }
        const bg = ctx.createRadialGradient(j.x, j.y - ry * 0.4, 0, j.x, j.y, rx);
        bg.addColorStop(0, 'hsla(' + j.h + ',100%,92%,.85)'); bg.addColorStop(1, 'hsla(' + j.h + ',90%,62%,.35)');
        ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(j.x, j.y, rx, ry, 0, Math.PI, 0);
        ctx.quadraticCurveTo(j.x, j.y + ry * 0.35, j.x - rx, j.y); ctx.fill();
      }
      // ripples and bubbles
      for (const r of this.rip) {
        r.r += 140 * dt; r.a -= 0.45 * dt;
        ctx.strokeStyle = 'rgba(200,255,250,' + Math.max(0, r.a) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
      }
      this.rip = this.rip.filter(r => r.a > 0);
      for (const b of this.bub) {
        b.y -= (30 + b.r * 6) * dt; b.x += Math.sin(t * 3 + b.ph) * 12 * dt; b.a -= 0.18 * dt;
        ctx.strokeStyle = 'rgba(220,255,255,' + Math.max(0, b.a) + ')'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
      }
      this.bub = this.bub.filter(b => b.a > 0 && b.y > -20);
    },
    bubbles(S, x, y, n) { for (let i = 0; i < n; i++) this.bub.push({ x: x + S.rand(-18, 18), y: y + S.rand(-10, 10), r: S.rand(2, 8), ph: S.rand(0, TAU), a: 0.8 }); },
    down(S, p) {
      this.rip.push({ x: p.x, y: p.y, r: 4, a: 0.9 }); this.bubbles(S, p.x, p.y, 10); p.acc = 0;
      const f = S.note(stepNote(S, 1 - p.y / S.H, 10), 196);
      S.A.tone(f * 0.7, { slide: 1.43, slideT: 0.09, dur: 1.8, gain: 0.13, pan: S.pan(p.x) });
    },
    move(S, p) {
      p.acc = (p.acc || 0) + Math.hypot(p.vx, p.vy);
      if (p.acc > 45) { p.acc = 0; this.bubbles(S, p.x, p.y, 2); if (Math.random() < 0.3) this.rip.push({ x: p.x, y: p.y, r: 2, a: 0.4 }); }
    },
    sound(S) { S.A.bedNoise({ freq: 380, gain: 0.07, lfo: 0.08, lfoDepth: 200 }); S.A.pad([65.41, 98, 130.81, 196], { gain: 0.035, cutoff: 600 }); }
  });

  /* ---------------------------------------------------------------- Aurora Sky */
  Room.define('sky', {
    name: 'Aurora Sky',
    blurb: 'Lie back under slow northern lights. Touch the sky to place stars and draw your own constellations.',
    setup(S) {
      this.stars = []; for (let i = 0; i < 260 * S.level + 80; i++) this.stars.push({ x: S.rand(0, S.W), y: S.rand(0, S.H * 0.82), r: S.rand(0.5, 1.7), tw: S.rand(0, TAU), sp: S.rand(0.4, 1.8) });
      this.pts = []; this.shoot = [];
      this.hills = []; for (let x = 0; x <= S.W + 40; x += 40) this.hills.push(S.H * (0.86 + 0.04 * Math.sin(x * 0.004) + 0.02 * Math.sin(x * 0.013 + 1)));
    },
    draw(S) {
      const { ctx, W, H, t, dt, DPR } = S;
      let g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#060a2a'); g.addColorStop(1, '#1f1849'); if (!(this.painted = S.backdrop('aurora', g, .4, 0.85))) { ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      ctx.globalCompositeOperation = 'lighter';
      for (const s of this.stars) { ctx.fillStyle = 'rgba(235,240,255,' + (0.35 + 0.45 * Math.sin(t * s.sp + s.tw)) + ')'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill(); }
      // aurora ribbons: one gradient per ribbon, translated into thin vertical strips
      const hues = [150, 172, 290], h = H * 0.3, step = 5;
      for (let k = 0; k < 3; k++) {
        const ag = ctx.createLinearGradient(0, 0, 0, -h);
        ag.addColorStop(0, 'hsla(' + hues[k] + ',90%,60%,0)');
        ag.addColorStop(0.12, 'hsla(' + hues[k] + ',95%,62%,' + (0.22 + 0.16 * S.level) + ')');
        ag.addColorStop(1, 'hsla(' + (hues[k] + 30) + ',90%,60%,0)');
        ctx.fillStyle = ag; const base = H * (0.34 + 0.09 * k);
        for (let x = 0; x < W; x += step) {
          const y = base + Math.sin(x * 0.0032 + t * 0.11 + k * 2) * H * 0.07 + Math.sin(x * 0.009 - t * 0.19 + k) * H * 0.025;
          ctx.globalAlpha = 0.45 + 0.55 * Math.max(0, Math.sin(x * 0.005 + t * 0.23 + k * 1.3));
          ctx.setTransform(DPR, 0, 0, DPR, x * DPR, y * DPR); ctx.fillRect(0, 0, step, -h);
        }
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalAlpha = 1;
      }
      // constellations
      this.pts = this.pts.filter(p => t - p.t < 30);
      ctx.lineWidth = 1.4;
      for (let i = 1; i < this.pts.length; i++) {
        const a = this.pts[i - 1], b = this.pts[i], life = Math.min(1, (30 - (t - b.t)) / 6);
        if (Math.hypot(a.x - b.x, a.y - b.y) > Math.max(W, H) * 0.5) continue;
        ctx.strokeStyle = 'rgba(200,220,255,' + 0.35 * life + ')'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (const p of this.pts) {
        const life = Math.min(1, (30 - (t - p.t)) / 6), pop = Math.max(0, 1 - (t - p.t) * 2);
        S.glow(p.x, p.y, 22 + 30 * pop, 'rgba(255,245,215,.8)', life);
        ctx.fillStyle = 'rgba(255,255,255,' + life + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, TAU); ctx.fill();
      }
      for (const s of this.shoot) {
        s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 0.9;
        const lg = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.25, s.y - s.vy * 0.25);
        lg.addColorStop(0, 'rgba(255,255,255,' + Math.max(0, s.life) + ')'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = lg; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.25, s.y - s.vy * 0.25); ctx.stroke();
      }
      this.shoot = this.shoot.filter(s => s.life > 0);
      ctx.globalCompositeOperation = 'source-over';
      if (!this.painted) { ctx.fillStyle = '#0b0a24'; ctx.beginPath(); ctx.moveTo(0, H);
      this.hills.forEach((y, i) => ctx.lineTo(i * 40, y)); ctx.lineTo(W, H); ctx.fill(); }
    },
    star(S, p, soft) {
      this.pts.push({ x: p.x, y: p.y, t: S.t }); if (this.pts.length > 16) this.pts.shift();
      const f = S.note(stepNote(S, p.x / S.W, 11), 392);
      S.A.tone(f, { dur: 2.8, gain: soft ? 0.05 : 0.09, harm: 2.01, pan: S.pan(p.x) });
    },
    down(S, p) {
      this.star(S, p); p.lx = p.x; p.ly = p.y;
      if (Math.random() < 0.6) this.shoot.push({ x: p.x, y: p.y, vx: -S.rand(280, 460), vy: S.rand(110, 220), life: 1 });
    },
    move(S, p) { if (Math.hypot(p.x - p.lx, p.y - p.ly) > Math.min(S.W, S.H) * 0.14) { p.lx = p.x; p.ly = p.y; this.star(S, p, true); } },
    sound(S) { S.A.pad([130.81, 196, 246.94, 329.63], { gain: 0.03, cutoff: 1300, type: 'sine' }); S.A.bedNoise({ freq: 250, gain: 0.02 }); }
  });

  /* ---------------------------------------------------------------- Rain Canopy */
  Room.define('rain', {
    name: 'Rain Canopy',
    blurb: 'Shelter under big leaves while warm rain falls. Fireflies come to wherever you touch.',
    setup(S) {
      this.drops = []; for (let i = 0; i < 320 * S.level + 60; i++) this.drops.push({ x: S.rand(-50, S.W), y: S.rand(0, S.H), l: S.rand(10, 26), v: S.rand(520, 820) });
      this.flies = []; for (let i = 0; i < 16 + 30 * S.level; i++) this.flies.push({ x: S.rand(0, S.W), y: S.rand(S.H * 0.2, S.H), ph: S.rand(0, TAU), vx: 0, vy: 0 });
      this.leaves = [];
      const m = Math.min(S.W, S.H);
      for (let i = 0; i < 30; i++) {
        const side = i % 3, f = Math.random();
        const x = side === 0 ? f * S.W : side === 1 ? S.rand(-m * 0.05, m * 0.08) : S.W - S.rand(-m * 0.05, m * 0.08);
        const y = side === 0 ? S.rand(-m * 0.06, m * 0.06) : S.rand(0, S.H * 0.75);
        this.leaves.push({ x, y, rx: m * S.rand(0.08, 0.17), ry: m * S.rand(0.03, 0.055), rot: side === 0 ? S.rand(0.3, 2.8) : side === 1 ? S.rand(-0.6, 0.6) : Math.PI + S.rand(-0.6, 0.6), shade: Math.random() });
      }
      this.rip = []; this.chirpAt = S.t + 5;
    },
    draw(S) {
      const { ctx, W, H, t, dt } = S;
      let g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0b2822'); g.addColorStop(1, '#06141a'); if (!S.backdrop('canopy', g, .5)) { ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      ctx.strokeStyle = 'rgba(170,215,235,.22)'; ctx.lineWidth = 1; ctx.beginPath();
      const sp = 0.6 + 0.4 * S.level;
      for (const d of this.drops) {
        d.y += d.v * dt * sp; d.x += d.v * 0.1 * dt * sp;
        if (d.y > H) { d.y = -d.l; d.x = S.rand(-50, W); if (Math.random() < 0.04) this.rip.push({ x: d.x, y: S.rand(H * 0.7, H), r: 1, a: 0.25 }); }
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.1, d.y + d.l);
      }
      ctx.stroke();
      for (const r of this.rip) {
        r.r += 60 * dt; r.a -= 0.3 * dt;
        ctx.strokeStyle = 'rgba(190,235,230,' + Math.max(0, r.a) + ')'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.35, 0, 0, TAU); ctx.stroke();
      }
      this.rip = this.rip.filter(r => r.a > 0);
      ctx.globalCompositeOperation = 'lighter';
      for (const f of this.flies) {
        const p = nearestPointer(S, f.x, f.y, Math.max(W, H) * 0.35);
        if (p) { f.vx += (p.x + Math.cos(t + f.ph) * 50 - f.x) * 0.9 * dt; f.vy += (p.y + Math.sin(t * 1.3 + f.ph) * 50 - f.y) * 0.9 * dt; }
        f.vx += Math.sin(t * 0.7 + f.ph * 3) * 14 * dt; f.vy += Math.cos(t * 0.5 + f.ph * 2) * 14 * dt;
        f.vx *= 0.97; f.vy *= 0.97; f.x += f.vx * dt; f.y += f.vy * dt;
        if (f.x < -20) f.x = W + 20; if (f.x > W + 20) f.x = -20; if (f.y < H * 0.1) f.vy += 20 * dt; if (f.y > H + 10) f.y = H * 0.4;
        const on = 0.25 + 0.75 * Math.max(0, Math.sin(t * 1.7 + f.ph));
        S.glow(f.x, f.y, 18, 'rgba(255,214,110,.9)', on * 0.6);
        ctx.fillStyle = 'rgba(255,246,200,' + on + ')'; ctx.beginPath(); ctx.arc(f.x, f.y, 1.8, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      this.leaves.forEach((l, i) => {
        ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.rot + Math.sin(t * 0.7 + i) * 0.04);
        ctx.fillStyle = l.shade > 0.5 ? '#0f3527' : '#0b2a20';
        ctx.beginPath(); ctx.ellipse(l.rx, 0, l.rx, l.ry, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(60,120,90,.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(l.rx * 1.9, 0); ctx.stroke();
        ctx.restore();
      });
      if (S.A.ac && t > this.chirpAt) { // a far-off tree frog
        this.chirpAt = t + S.rand(6, 12); const f = S.rand(2600, 3400), pan = S.rand(-0.8, 0.8);
        for (let i = 0; i < 3; i++) S.A.tone(f, { type: 'triangle', when: i * 0.09, dur: 0.06, gain: 0.012, pan });
      }
    },
    pluck(S, p, soft) {
      const f = S.note(stepNote(S, p.x / S.W, 10), 261.63);
      S.A.tone(f, { type: 'triangle', dur: 1.3, gain: soft ? 0.05 : 0.11, attack: 0.003, harm: 4.02, pan: S.pan(p.x) });
    },
    down(S, p) { this.rip.push({ x: p.x, y: p.y, r: 3, a: 0.8 }); this.pluck(S, p); p.acc = 0; },
    move(S, p) {
      p.acc = (p.acc || 0) + Math.hypot(p.vx, p.vy);
      if (p.acc > 70) { p.acc = 0; this.rip.push({ x: p.x, y: p.y, r: 2, a: 0.5 }); if (Math.random() < 0.5) this.pluck(S, p, true); }
    },
    sound(S) { S.A.bedNoise({ filter: 'bandpass', freq: 2400, q: 0.5, gain: 0.08 }); S.A.bedNoise({ freq: 500, gain: 0.04, lfo: 0.05, lfoDepth: 150 }); }
  });

  /* ---------------------------------------------------------------- Bubble Tubes */
  Room.define('tubes', {
    name: 'Bubble Tubes',
    blurb: 'Tall glowing tubes of rising bubbles. Touch a tube to change its colour and hear its note.',
    setup(S) {
      const n = S.W < 600 ? 4 : S.W > 1100 && S.level > 0.8 ? 6 : 5;
      this.tw = Math.min(S.W / (n + 1) * 0.42, 96);
      this.top = S.H * 0.07; this.bot = S.H * 0.88;
      this.tubes = []; for (let i = 0; i < n; i++) this.tubes.push({ i, x: S.W * (i + 1) / (n + 1), hue: (i * 62 + 190) % 360, tgt: null, pulse: 0, b: [], acc: 0 });
    },
    tubeAt(x) { return this.tubes.find(t => Math.abs(t.x - x) < this.tw * 0.9); },
    burst(S, tb, n) { for (let k = 0; k < n; k++) tb.b.push({ y: this.bot - S.rand(5, 30), ox: S.rand(-0.3, 0.3), r: S.rand(3, this.tw * 0.16), ph: S.rand(0, TAU) }); },
    draw(S) {
      const { ctx, W, H, t, dt } = S, tw = this.tw, top = this.top, bot = this.bot;
      let g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0b0c2a'); g.addColorStop(1, '#17143c'); if (!S.backdrop('tubes', g, .5)) { ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      const held = new Set(); S.pointers.forEach(p => { const tb = this.tubeAt(p.x); if (tb && p.y > top - 20 && p.y < bot + 30) held.add(tb); });
      for (const tb of this.tubes) {
        if (tb.tgt != null) { const d = tb.tgt - tb.hue; tb.hue += d * Math.min(1, dt * 3); if (Math.abs(d) < 0.5) { tb.hue = tb.tgt % 360; tb.tgt = null; } }
        else tb.hue = (tb.hue + dt * (3 + 5 * S.level)) % 360;
        tb.pulse = Math.max(0, tb.pulse - dt * 0.6);
        tb.acc += dt * (1.5 + 3 * S.level) * (held.has(tb) ? 5 : 1);
        while (tb.acc > 1) { tb.acc -= 1; this.burst(S, tb, 1); }
        if (held.has(tb) && S.A.ac && Math.random() < dt * 6) S.A.tone(S.rand(500, 900), { slide: 1.6, slideT: 0.05, dur: 0.12, gain: 0.025, pan: S.pan(tb.x) });
        const h = tb.hue | 0, mid = (top + bot) / 2;
        ctx.globalCompositeOperation = 'lighter';
        S.glow(tb.x, mid, tw * 3.2, 'hsla(' + h + ',90%,55%,.22)', 0.7 + 0.3 * tb.pulse);
        ctx.save(); ctx.translate(tb.x, bot + 18); ctx.scale(1, 0.22); S.glow(0, 0, tw * 2.4, 'hsla(' + h + ',90%,60%,.5)', 0.8); ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
        const bg = ctx.createLinearGradient(tb.x - tw / 2, 0, tb.x + tw / 2, 0);
        bg.addColorStop(0, 'hsla(' + h + ',80%,38%,.45)'); bg.addColorStop(0.5, 'hsla(' + h + ',95%,64%,' + (0.6 + 0.3 * tb.pulse) + ')'); bg.addColorStop(1, 'hsla(' + h + ',80%,38%,.45)');
        ctx.fillStyle = bg; ctx.fillRect(tb.x - tw / 2, top, tw, bot - top);
        ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(tb.x - tw * 0.32, top, tw * 0.08, bot - top);
        ctx.fillStyle = '#2b2954'; ctx.fillRect(tb.x - tw * 0.6, top - 10, tw * 1.2, 12); ctx.fillRect(tb.x - tw * 0.6, bot, tw * 1.2, 16);
        ctx.globalCompositeOperation = 'lighter';
        for (const b of tb.b) {
          b.y -= (55 + b.r * 9) * dt; const x = tb.x + b.ox * tw + Math.sin(t * 3 + b.ph) * tw * 0.08;
          ctx.fillStyle = 'hsla(' + h + ',100%,92%,.18)'; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(x, b.y, b.r, 0, TAU); ctx.fill(); ctx.stroke();
        }
        tb.b = tb.b.filter(b => b.y > top + b.r);
      }
      ctx.globalCompositeOperation = 'source-over';
    },
    down(S, p) {
      let tb = this.tubeAt(p.x);
      if (!tb) { tb = this.tubes.reduce((a, b) => Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a); tb.pulse = Math.max(tb.pulse, 0.5); }
      else { tb.tgt = tb.hue + 70; tb.pulse = 1; this.burst(S, tb, 18); }
      const f = S.note(tb.i + 2, 196);
      S.A.tone(f, { dur: 3, gain: 0.1, harm: 2, pan: S.pan(tb.x) });
    },
    sound(S) { S.A.pad([55, 110, 164.81], { gain: 0.028, cutoff: 320 }); S.A.bedNoise({ filter: 'bandpass', freq: 900, q: 2, gain: 0.012, lfo: 0.3, lfoDepth: 300 }); }
  });

  /* ---------------------------------------------------------------- Light Strands */
  Room.define('strands', {
    name: 'Light Strands',
    blurb: 'A curtain of soft light strands with glowing tips. Sweep through them like running your hand through hair.',
    setup(S) {
      const n = Math.round(110 + 130 * S.level);
      this.s = []; for (let i = 0; i < n; i++) {
        const x = S.W * (0.03 + 0.94 * (i + Math.random()) / n);
        this.s.push({ x, ay: -8 + Math.sin(x / S.W * Math.PI) * S.H * 0.04, L: S.H * S.rand(0.5, 0.95), a: 0, v: 0, ho: S.rand(-25, 25), sp: 0 });
      }
      this.lastTick = 0;
    },
    draw(S) {
      const { ctx, W, H, t, dt } = S;
      let g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#120f33'); g.addColorStop(1, '#0a0a22'); if (!S.backdrop('strands', g, .5)) { ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      let touched = 0; const R = Math.min(W, H) * 0.09;
      const ptrs = []; S.pointers.forEach(p => ptrs.push(p));
      ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 1;
      for (const s of this.s) {
        for (const p of ptrs) {
          const f = (p.y - s.ay) / s.L; if (f < 0.05 || f > 1.05) continue;
          const sx = s.x + Math.sin(s.a) * s.L * f * f;
          const d = Math.abs(p.x - sx);
          if (d < R) { s.v += p.vx * 0.00035 * (1 - d / R) / Math.max(f, 0.3); s.sp = 1; touched++; }
        }
        s.v += -s.a * 2.4 * dt + Math.sin(t * 0.35 + s.x * 0.004) * 0.006 * dt; s.v *= Math.pow(0.35, dt); s.a += s.v;
        s.a = Math.max(-0.9, Math.min(0.9, s.a)); s.sp = Math.max(0, s.sp - dt * 0.8);
        const h = (t * 10 + s.x * 0.12 + s.ho + 360) % 360;
        const tx = s.x + Math.sin(s.a) * s.L, ty = s.ay + Math.cos(s.a) * s.L;
        ctx.strokeStyle = 'hsla(' + (h | 0) + ',70%,72%,' + (0.08 + 0.12 * s.sp) + ')';
        ctx.beginPath(); ctx.moveTo(s.x, s.ay); ctx.quadraticCurveTo(s.x + Math.sin(s.a) * s.L * 0.12, s.ay + s.L * 0.55, tx, ty); ctx.stroke();
        S.glow(tx, ty, 9 + 9 * s.sp, 'hsla(' + (h | 0) + ',100%,68%,1)', 0.55 + 0.45 * s.sp);
      }
      ctx.globalCompositeOperation = 'source-over';
      if (touched && S.A.ac && t - this.lastTick > 0.08) {
        this.lastTick = t; const p = ptrs[0];
        S.A.tone(S.note(10 + ((Math.random() * 7) | 0), 261.63), { dur: 1.4, gain: 0.02 + 0.03 * Math.min(1, touched / 30), pan: p ? S.pan(p.x) : 0 });
      }
    },
    down(S, p) { S.A.tone(S.note(stepNote(S, p.x / S.W, 8) + 5, 261.63), { dur: 2.4, gain: 0.07, harm: 3, pan: S.pan(p.x) }); },
    sound(S) { S.A.pad([261.63, 392, 523.25], { gain: 0.018, cutoff: 1800, type: 'sine' }); }
  });

  /* ---------------------------------------------------------------- Moon Tide */
  Room.define('tide', {
    name: 'Moon Tide',
    blurb: 'Waves roll in and out at a slow breathing pace. Draw glowing trails in the sand and watch the sea wash them away.',
    setup(S) {
      this.trail = []; this.spark = [];
      this.stars = []; for (let i = 0; i < 70; i++) this.stars.push({ x: S.rand(0, S.W), y: S.rand(0, S.H * 0.34), tw: S.rand(0, TAU) });
      this.hue = 190;
    },
    edge(S, x) { return this.shore + Math.sin(x * 0.018 + S.t * 1.2) * 5 + Math.sin(x * 0.006 - S.t * 0.5) * 11; },
    draw(S) {
      const { ctx, W, H, t, dt } = S, hz = H * 0.36;
      const w = S.breathOn ? S.breath :0.5 - 0.5 * Math.cos(t * TAU / 11);
      this.w = w; this.shore = H * (0.55 + 0.27 * w);
      const painted = W / H < 2.2 && S.backdrop('tide', '#0c1240', .3); // in the VR panorama the painted moon would repeat, so the drawn sky is used there
      let g = ctx.createLinearGradient(0, 0, 0, hz);
      g.addColorStop(0, '#0c1240'); g.addColorStop(1, '#2e2c66'); if (!painted) { ctx.fillStyle = g; ctx.fillRect(0, 0, W, hz + 1); }
      if (!painted) for (const s of this.stars) { ctx.fillStyle = 'rgba(235,240,255,' + (0.3 + 0.3 * Math.sin(t + s.tw)) + ')'; ctx.fillRect(s.x, s.y, 1.4, 1.4); }
      const mx = W * 0.72, my = H * 0.13, mr = Math.min(W, H) * 0.055;
      if (!painted) { ctx.globalCompositeOperation = 'lighter'; S.glow(mx, my, mr * 4, 'rgba(230,232,255,.35)'); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#f2f1ff'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill(); }
      // sand
      g = ctx.createLinearGradient(0, hz, 0, H); g.addColorStop(0, '#3b3253'); g.addColorStop(1, '#241d36'); if (!painted) { ctx.fillStyle = g; ctx.fillRect(0, hz, W, H - hz); }
      // wet sand band left behind by the last wave
      const wb = H * 0.12 * (1 - w) + 10, wg = ctx.createLinearGradient(0, this.shore, 0, this.shore + wb);
      wg.addColorStop(0, 'rgba(18,18,48,.45)'); wg.addColorStop(1, 'rgba(18,18,48,0)');
      ctx.fillStyle = wg; ctx.fillRect(0, this.shore, W, wb);
      // sea down to a wavy foam line
      g = ctx.createLinearGradient(0, hz, 0, this.shore); g.addColorStop(0, '#1a2763'); g.addColorStop(1, '#1f5a7c');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, hz);
      for (let x = 0; x <= W + 12; x += 12) ctx.lineTo(x, this.edge(S, x));
      ctx.lineTo(W, hz); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 34; k++) { // moon path on the water
        const y = hz + (this.shore - hz) * (k / 34), wd = mr * (0.6 + 2.2 * k / 34) * (0.6 + 0.4 * Math.sin(t * 1.4 + k * 1.7));
        ctx.fillStyle = 'rgba(225,232,255,' + (0.13 - 0.002 * k) + ')'; ctx.fillRect(mx - wd / 2 + Math.sin(t + k) * 6, y, wd, 2);
      }
      ctx.strokeStyle = 'rgba(235,248,255,.55)'; ctx.lineWidth = 3; ctx.beginPath();
      for (let x = 0; x <= W + 12; x += 12) { const y = this.edge(S, x); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
      ctx.strokeStyle = 'rgba(200,235,255,.12)'; ctx.lineWidth = 14; ctx.stroke();
      // trails in the sand and the sparkles when the sea takes them
      for (const p of this.trail) {
        if (!p.wash && p.y < this.edge(S, p.x) + 4) { p.wash = true; if (Math.random() < 0.35) this.spark.push({ x: p.x, y: p.y, a: 1, h: p.h }); }
        p.a -= dt * (p.wash ? 1.4 : 0.025);
        S.glow(p.x, p.y, 12, 'hsla(' + p.h + ',95%,70%,1)', Math.max(0, p.a) * 0.7);
      }
      this.trail = this.trail.filter(p => p.a > 0);
      for (const s of this.spark) { s.y -= 14 * dt; s.a -= dt * 0.8; ctx.fillStyle = 'hsla(' + s.h + ',100%,85%,' + Math.max(0, s.a) + ')'; ctx.fillRect(s.x, s.y, 2.2, 2.2); }
      this.spark = this.spark.filter(s => s.a > 0);
      ctx.globalCompositeOperation = 'source-over';
      if (this.surf && S.A.ac) {
        const ac = S.A.ac.currentTime;
        this.surf.gain.gain.setTargetAtTime(0.035 + 0.12 * w, ac, 0.3); this.surf.filter.frequency.setTargetAtTime(280 + 900 * w, ac, 0.3);
      }
    },
    mark(S, p) {
      this.hue = (this.hue + 2) % 360;
      if (p.y > this.edge(S, p.x)) { this.trail.push({ x: p.x, y: p.y, a: 1, h: this.hue }); if (this.trail.length > 700) this.trail.shift(); }
    },
    down(S, p) {
      this.mark(S, p); p.lx = p.x; p.ly = p.y;
      const inSea = p.y < this.edge(S, p.x);
      S.A.tone(S.note(stepNote(S, p.x / S.W, 9) + (inSea ? 0 : 3), 196), { dur: inSea ? 2.6 : 1.1, gain: 0.09, harm: inSea ? 2 : 3.98, pan: S.pan(p.x) });
      if (inSea) for (let i = 0; i < 10; i++) this.spark.push({ x: p.x + S.rand(-30, 30), y: p.y + S.rand(-8, 8), a: 1, h: 190 });
    },
    move(S, p) {
      const d = Math.hypot(p.x - p.lx, p.y - p.ly), n = Math.ceil(d / 8);
      for (let i = 1; i <= n; i++) this.mark(S, { x: p.lx + (p.x - p.lx) * i / n, y: p.ly + (p.y - p.ly) * i / n });
      p.lx = p.x; p.ly = p.y;
    },
    sound(S) { this.surf = S.A.bedNoise({ freq: 500, gain: 0.06 }); S.A.pad([98, 146.83, 196], { gain: 0.022, cutoff: 500, type: 'sine' }); }
  });
})();
