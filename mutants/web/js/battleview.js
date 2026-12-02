'use strict';
// Battle rendering & animation: canvas scene, VFX, HUD, player input, auto mode.
(function () {
  const LW = 800, LH = 420;
  const ALLY_POS = [{ x: 305, y: 262 }, { x: 250, y: 350 }, { x: 180, y: 236 }, { x: 128, y: 326 }];
  const BOSS_POS = { x: 600, y: 318 };
  const ease = { out: (t) => 1 - (1 - t) * (1 - t), in: (t) => t * t, io: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), lin: (t) => t };
  const silCache = new Map();
  function silhouette(src, color) {
    const k = src; let m = silCache.get(k);
    if (!m) { m = new Map(); silCache.set(k, m); }
    if (m.has(color)) return m.get(color);
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    m.set(color, c); return c;
  }

  function skillGlyph(sk) {
    const t = sk.tgt;
    if (sk.heal || sk.revive) return G.svg('dna');
    if (t === 'allies' || t === 'ally' || t === 'self') return G.svg('shield');
    if (t === 'enemies') return G.svg('cosmic');
    if (t === 'rand') return G.svg('fast');
    return G.svg('swords');
  }
  class BattleView {
    constructor(root, stage, allySpecs, opts) {
      this.root = root; this.stage = stage; this.opts = opts;
      this.B = new G.Battle(allySpecs, stage.waves, { leader: opts.leader, enemyLeader: stage.enemyLeader });
      this.time = 0; this.speed = G.S.settings.speed || 1; this.paused = false;
      this.tweens = []; this.parts = []; this.texts = []; this.waiters = [];
      this.views = new Map();
      this.shakeMag = 0; this.flashA = 0; this.flashC = '#fff';
      this.auto = G.S.settings.auto; this.aborted = false;
      this.buildDom();
      this.layoutUnits(this.B.allies, 0);
      this.layoutUnits(this.B.enemies, 1);
      this.bg = G.bgCanvas(stage.bg);
      this.last = performance.now();
      this.raf = requestAnimationFrame((t) => this.frame(t));
      this.onResize = () => this.resize();
      window.addEventListener('resize', this.onResize);
      this.resize();
    }

    // ---------------- DOM ----------------
    buildDom() {
      const r = this.root;
      r.innerHTML = `
        <div class="battle">
          <canvas class="bcanvas"></canvas>
          <div class="btop">
            <div class="binfo"><div class="bstage">${G.esc(this.stage.title)}</div><div class="bwave"></div></div>
            <div class="bmid"><div class="torder"></div><div class="bboss"></div></div>
            <div class="bctrl">
              <button class="bbtn bauto">${G.svg('auto')}<span>AUTO</span></button>
              <button class="bbtn bspd">${G.svg('fast')}<span>x1</span></button>
              <button class="bbtn bpause">${G.svg('pause')}</button>
            </div>
          </div>
          <div class="bbottom">
            <div class="bturn"></div>
            <div class="bskills"></div>
          </div>
          <div class="btip hidden"></div>
          <div class="bbanner hidden"></div>
          <div class="bmodal hidden"></div>
        </div>`;
      this.el = {
        canvas: r.querySelector('.bcanvas'), wave: r.querySelector('.bwave'), boss: r.querySelector('.bboss'),
        auto: r.querySelector('.bauto'), spd: r.querySelector('.bspd'), pause: r.querySelector('.bpause'),
        turn: r.querySelector('.bturn'), order: r.querySelector('.torder'), skills: r.querySelector('.bskills'), tip: r.querySelector('.btip'),
        banner: r.querySelector('.bbanner'), modal: r.querySelector('.bmodal'),
      };
      this.ctx = this.el.canvas.getContext('2d');
      this.el.auto.onclick = () => { this.setAuto(!this.auto); G.sfx('click'); };
      this.el.spd.onclick = () => { this.speed = this.speed >= 3 ? 1 : this.speed + 1; G.S.settings.speed = this.speed; G.save(); this.updateCtrl(); G.sfx('click'); };
      this.el.pause.onclick = () => this.showPause();
      this.el.canvas.addEventListener('pointerdown', (e) => this.onTap(e));
      this.updateCtrl();
    }
    setAuto(v) {
      this.auto = v; G.S.settings.auto = v; G.save(); this.updateCtrl();
      if (v && this.inputResolve) { const u = this.inputUnit; const a = this.B.chooseAction(u); this.finishInput(a); }
    }
    updateCtrl() {
      this.el.auto.classList.toggle('on', this.auto);
      this.el.spd.querySelector('span').textContent = 'x' + this.speed;
      this.el.wave.textContent = `Wave ${this.B.waveIdx + 1}/${this.B.waves.length}`;
    }
    showPause() {
      G.sfx('click');
      this.paused = true;
      const m = this.el.modal;
      m.classList.remove('hidden');
      m.innerHTML = `<div class="panel small"><h2>Paused</h2>
        <button class="btn primary" data-a="resume">Resume</button>
        <button class="btn" data-a="sound">Sound: ${G.S.settings.sound ? 'On' : 'Off'}</button>
        <button class="btn danger" data-a="quit">Give Up</button></div>`;
      m.onclick = (e) => {
        const a = e.target.dataset.a;
        if (a === 'resume') { m.classList.add('hidden'); this.paused = false; }
        if (a === 'sound') { G.S.settings.sound = !G.S.settings.sound; G.save(); e.target.textContent = `Sound: ${G.S.settings.sound ? 'On' : 'Off'}`; }
        if (a === 'quit') { m.classList.add('hidden'); this.paused = false; this.abort(); }
      };
    }
    abort() {
      this.aborted = true;
      if (this.inputResolve) this.finishInput(null);
      this.destroy();
      this.opts.onEnd({ won: false, aborted: true });
    }
    destroy() {
      cancelAnimationFrame(this.raf);
      window.removeEventListener('resize', this.onResize);
      this.dead = true;
    }

    resize() {
      const c = this.el.canvas, rect = c.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      c.width = Math.max(1, Math.round(rect.width * dpr)); c.height = Math.max(1, Math.round(rect.height * dpr));
      const s = Math.min(c.width / LW, c.height / LH);
      this.scale = s; this.ox = (c.width - LW * s) / 2; this.oy = (c.height - LH * s) / 2;
      this.dpr = dpr;
    }

    layoutUnits(units, side) {
      const bossIdx = units.findIndex((u) => u.boss);
      units.forEach((u, i) => {
        let p;
        if (u.boss) p = BOSS_POS;
        else {
          let slot = i;
          if (bossIdx >= 0) slot = [1, 2][i - (i > bossIdx ? 1 : 0)] ?? i;
          if (bossIdx >= 0) { const extra = [{ x: 305, y: 220 }, { x: 160, y: 250 }, { x: 160, y: 360 }][i - (i > bossIdx ? 1 : 0)] || ALLY_POS[slot]; p = extra; }
          else p = ALLY_POS[slot] || ALLY_POS[0];
        }
        const x = side === 0 ? p.x : LW - p.x;
        const s = u.boss ? 1.45 : 0.98;
        this.views.set(u, { u, hx: x, hy: p.y, x: side ? x + 120 : x - 120, y: p.y, s, face: side === 0 ? 1 : -1, alpha: side ? 0 : 1, flash: 0, flashC: '#fff',
          pose: null, poseUntil: 0, hp: u.hp, lag: u.hp, dead: !u.alive, deadT: 0, fx: [], phase: Math.random() * 1000, faceFlip: 1, glow: 0, glowC: '#fff' });
        if (side) { const v = this.views.get(u); this.tween(v, { x, alpha: 1 }, 450, 'out'); }
        else if (this.B.waveIdx === 0) { const v = this.views.get(u); this.tween(v, { x }, 450, 'out'); }
        else { const v = this.views.get(u); v.x = x; }
      });
    }
    v(u) { return this.views.get(u); }

    // ---------------- timing ----------------
    wait(ms) { return new Promise((res) => this.waiters.push({ at: this.time + ms, res })); }
    tween(obj, to, ms, e = 'out') {
      return new Promise((res) => {
        const from = {}; for (const k in to) from[k] = obj[k];
        this.tweens.push({ obj, from, to, t0: this.time, ms: Math.max(1, ms), e: ease[e], res });
      });
    }
    frame(now) {
      if (this.dead) return;
      const dt = Math.min(50, now - this.last); this.last = now;
      if (!this.paused) {
        const gdt = dt * this.speed;
        this.time += gdt;
        for (let i = this.tweens.length - 1; i >= 0; i--) {
          const tw = this.tweens[i]; let t = (this.time - tw.t0) / tw.ms; if (t > 1) t = 1;
          const k = tw.e(t);
          for (const p in tw.to) tw.obj[p] = tw.from[p] + (tw.to[p] - tw.from[p]) * k;
          if (t >= 1) { this.tweens.splice(i, 1); tw.res(); }
        }
        for (let i = this.waiters.length - 1; i >= 0; i--) if (this.time >= this.waiters[i].at) { const w = this.waiters.splice(i, 1)[0]; w.res(); }
        this.updateParts(gdt);
      }
      this.draw();
      this.raf = requestAnimationFrame((t) => this.frame(t));
    }

    // ---------------- particles ----------------
    add(p) { p.age = 0; p.life = p.life || 500; this.parts.push(p); return p; }
    updateParts(dt) {
      const s = dt / 1000;
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.age += dt;
        if (p.vx !== undefined) { p.x += p.vx * s; p.y += p.vy * s; if (p.g) p.vy += p.g * s; if (p.drag) { p.vx *= 1 - p.drag * s; p.vy *= 1 - p.drag * s; } }
        if (p.update) p.update(p, dt);
        if (p.age >= p.life) { this.parts.splice(i, 1); continue; }
      }
      for (let i = this.texts.length - 1; i >= 0; i--) { const t = this.texts[i]; t.age += dt; t.y += t.vy * s; t.vy *= 1 - 3 * s; if (t.age > t.life) this.texts.splice(i, 1); }
      for (const v of this.views.values()) {
        if (v.flash > 0) v.flash = Math.max(0, v.flash - dt / 250);
        if (v.glow > 0) v.glow = Math.max(0, v.glow - dt / 600);
        if (v.dead && v.deadT < 1) v.deadT = Math.min(1, v.deadT + dt / 600);
        v.lag += (v.hp - v.lag) * Math.min(1, dt / 400);
      }
      if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 0.03);
      if (this.flashA > 0) this.flashA = Math.max(0, this.flashA - dt / 300);
    }
    burst(x, y, color, n = 14, speed = 160, size = 3, life = 450, g = 200) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random() * 0.7);
        this.add({ type: 'sq', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g, drag: 2, size: size * (0.6 + Math.random() * 0.8), color, life: life * (0.6 + Math.random() * 0.6), glow: true });
      }
    }
    ring(x, y, color, r0 = 6, r1 = 50, life = 400, w = 3) { this.add({ type: 'ring', x, y, r0, r1, color, life, w }); }
    glowAt(x, y, color, r = 40, life = 400) { this.add({ type: 'glow', x, y, r, color, life }); }
    text(x, y, str, color, size = 18, opts = {}) { this.texts.push(Object.assign({ x, y, str, color, size, vy: -70, age: 0, life: 1000 }, opts)); }
    shake(m) { this.shakeMag = Math.max(this.shakeMag, m); }
    screenFlash(c, a = 0.6) { this.flashC = c; this.flashA = a; }

    // anchor points on a unit view (sprite pixel coords -> logical)
    pt(v, px, py) { return { x: v.x + v.face * v.faceFlip * (px - G.SPRITE.AX) * v.s, y: v.y - (G.SPRITE.AY - py) * v.s }; }
    center(v) { return this.pt(v, ...G.SPRITE.center); }
    head(v) { return this.pt(v, ...G.SPRITE.head); }
    hand(v) { return this.pt(v, ...G.SPRITE.hand); }
    top(v) { return this.pt(v, ...G.SPRITE.top); }

    projectile(from, to, ms, draw, trail) {
      return new Promise((res) => {
        const p = this.add({ type: 'proj', x: from.x, y: from.y, fx: from.x, fy: from.y, tx: to.x, ty: to.y, life: 1e9, draw, rot: 0,
          update: (q, dt) => {
            const t = Math.min(1, q.age / ms); q.x = q.fx + (q.tx - q.fx) * t; q.y = q.fy + (q.ty - q.fy) * t - Math.sin(t * Math.PI) * (q.arc || 0); q.rot += dt * 0.02;
            if (trail && Math.random() < 0.7) trail(q);
            if (t >= 1 && !q.done) { q.done = true; q.life = 0; res(); }
          } });
        p.arc = draw.arc || 0;
      });
    }
    beam(from, to, color, w, life) { this.add({ type: 'beam', x: from.x, y: from.y, x2: to.x, y2: to.y, color, w, life }); }
    bolt(from, to, color, life = 260, w = 3) { this.add({ type: 'bolt', x: from.x, y: from.y, x2: to.x, y2: to.y, color, life, w, seed: Math.random() }); }
    slash(c, color, n = 3, len = 46, w = 3) {
      for (let k = 0; k < n; k++) {
        const off = (k - (n - 1) / 2) * 10;
        this.add({ type: 'line', x: c.x - len / 2 + off, y: c.y - len / 2, x2: c.x + len / 2 + off, y2: c.y + len / 2, color, w, life: 260 + k * 40, grow: true });
      }
    }
    smoke(x, y, color = '#2a1a3a', n = 12) {
      for (let i = 0; i < n; i++) { const a = Math.random() * 7; this.add({ type: 'smoke', x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 14, vx: Math.cos(a) * 60, vy: Math.sin(a) * 40 - 20, drag: 3, r: 8 + Math.random() * 10, color, life: 600 }); }
    }
    rise(x, y, color, n = 10, sym) {
      for (let i = 0; i < n; i++) this.add({ type: sym ? 'sym' : 'sq', sym, x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.3) * 40, vx: 0, vy: -50 - Math.random() * 60, size: 3, color, life: 600 + Math.random() * 300, glow: true });
    }

    // ---------------- drawing ----------------
    draw() {
      const c = this.ctx, cv = this.el.canvas;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.imageSmoothingEnabled = false;
      c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
      const sx = (Math.random() - 0.5) * this.shakeMag, sy = (Math.random() - 0.5) * this.shakeMag;
      // background fills the whole canvas (cover), scene is letterboxed
      const bs = Math.max(cv.width / LW, cv.height / LH);
      c.drawImage(this.bg, (cv.width - LW * bs) / 2 + sx * this.scale, (cv.height - LH * bs) / 2 + sy * this.scale, LW * bs, LH * bs);
      c.setTransform(this.scale, 0, 0, this.scale, this.ox + sx * this.scale, this.oy + sy * this.scale);
      const views = [...this.views.values()].filter((v) => !(v.dead && v.deadT >= 1));
      // selection rings
      if (this.inputResolve && this.selSkill) {
        const valid = this.B.validTargets(this.inputUnit, this.selSkill);
        const pulse = 0.5 + 0.5 * Math.sin(this.time / 150);
        for (const u of valid) { const v = this.v(u); if (!v) continue; c.strokeStyle = u.side === 0 ? `rgba(90,255,140,${0.5 + pulse * 0.5})` : `rgba(255,90,90,${0.5 + pulse * 0.5})`; c.lineWidth = 2; c.beginPath(); c.ellipse(v.x, v.y + 1, 22 * v.s, 6 * v.s, 0, 0, 7); c.stroke(); }
      }
      // shadows
      for (const v of views) { c.fillStyle = `rgba(0,0,0,${0.35 * v.alpha * (1 - v.deadT)})`; c.beginPath(); c.ellipse(v.x, v.y + 1, 20 * v.s, 5 * v.s, 0, 0, 7); c.fill(); }
      views.sort((a, b) => a.y - b.y + (a.front ? 1000 : 0) - (b.front ? 1000 : 0));
      for (const v of views) this.drawUnit(c, v);
      // particles
      for (const p of this.parts) this.drawPart(c, p);
      for (const v of views) if (!v.dead) this.drawBars(c, v);
      // active marker
      if (this.activeUnit) {
        const v = this.v(this.activeUnit);
        if (v && !v.dead) { const t = this.top(v); const b = Math.sin(this.time / 120) * 3; c.fillStyle = '#ffe23a'; c.beginPath(); c.moveTo(t.x - 7, t.y - 30 + b); c.lineTo(t.x + 7, t.y - 30 + b); c.lineTo(t.x, t.y - 21 + b); c.fill(); c.strokeStyle = '#3a2a00'; c.lineWidth = 1.5; c.stroke(); }
      }
      // texts
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const t of this.texts) {
        const a = t.age < t.life * 0.7 ? 1 : 1 - (t.age - t.life * 0.7) / (t.life * 0.3);
        const sc = t.age < 120 ? 1.6 - (t.age / 120) * 0.6 : 1;
        c.globalAlpha = Math.max(0, a);
        c.font = `${t.bold === false ? '' : 'bold '}${Math.round(t.size * sc)}px "Trebuchet MS", Verdana, sans-serif`;
        c.lineWidth = 4; c.strokeStyle = '#120a1a'; c.strokeText(t.str, t.x, t.y); c.fillStyle = t.color; c.fillText(t.str, t.x, t.y);
        if (t.sub) { c.font = `bold ${Math.round(t.size * 0.55)}px "Trebuchet MS", Verdana, sans-serif`; c.lineWidth = 3; c.strokeText(t.sub, t.x, t.y - t.size * 0.85); c.fillStyle = t.subColor || t.color; c.fillText(t.sub, t.x, t.y - t.size * 0.85); }
      }
      c.globalAlpha = 1;
      if (this.flashA > 0) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = this.flashA; c.fillStyle = this.flashC; c.fillRect(0, 0, cv.width, cv.height); c.globalAlpha = 1; }
    }
    drawUnit(c, v) {
      const u = v.u;
      let pose = v.pose && this.time < v.poseUntil ? v.pose : (Math.floor((this.time + v.phase) / 480) % 2 ? 'idle1' : 'idle0');
      if (!u.alive && !v.dead) pose = 'hit';
      if (v.dead) pose = 'hit';
      const spr = G.sprite(u.heroId, u.awakened, pose);
      const alpha = v.alpha * (1 - v.deadT);
      if (alpha <= 0.01) return;
      c.save();
      c.translate(v.x, v.y);
      if (v.dead) c.rotate(-v.face * v.deadT * 0.5);
      c.globalAlpha = alpha;
      // awakened aura / boss aura
      const aura = G.spriteAura(u.heroId, u.awakened) || (u.boss ? '#ff3a5a' : null);
      if (aura) {
        const r = 46 * v.s * (1 + 0.06 * Math.sin(this.time / 200));
        const g = c.createRadialGradient(0, -46 * v.s, 2, 0, -46 * v.s, r);
        g.addColorStop(0, aura + '66'); g.addColorStop(1, aura + '00');
        c.fillStyle = g; c.beginPath(); c.arc(0, -46 * v.s, r, 0, 7); c.fill();
      }
      if (v.glow > 0) {
        const g = c.createRadialGradient(0, -46 * v.s, 2, 0, -46 * v.s, 52 * v.s);
        g.addColorStop(0, v.glowC); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.globalAlpha = alpha * v.glow; c.fillStyle = g; c.beginPath(); c.arc(0, -46 * v.s, 52 * v.s, 0, 7); c.fill(); c.globalAlpha = alpha;
      }
      c.scale(v.face * v.faceFlip * v.s, v.s);
      // stun/freeze tint
      c.drawImage(spr, -G.SPRITE.AX, -G.SPRITE.AY);
      const frozen = v.fx.includes('freeze');
      if (frozen) { c.globalAlpha = alpha * 0.55; c.drawImage(silhouette(spr, '#9ad8ff'), -G.SPRITE.AX, -G.SPRITE.AY); c.globalAlpha = alpha; }
      if (v.flash > 0) { c.globalAlpha = alpha * v.flash; c.drawImage(silhouette(spr, v.flashC), -G.SPRITE.AX, -G.SPRITE.AY); }
      c.restore();
      // status bubbles over head
      if (!v.dead && (v.fx.includes('stun') || v.fx.includes('sleep'))) {
        const t = this.top(v); c.fillStyle = v.fx.includes('sleep') ? '#c8a8ff' : '#ffe23a'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center';
        for (let k = 0; k < 3; k++) { const a = this.time / 300 + k * 2.1; c.fillText(v.fx.includes('sleep') ? 'z' : '★', t.x + Math.cos(a) * 14, t.y - 2 + Math.sin(a) * 4); }
      }
    }
    drawBars(c, v) {
      const u = v.u;
      if (u.boss) return;
      const t = this.top(v);
      const w = 58, h = 6, x = Math.round(t.x - w / 2), y = Math.round(t.y - 16);
      const a = v.alpha;
      if (a < 0.05) return;
      c.globalAlpha = a;
      c.fillStyle = '#0c0816'; c.fillRect(x - 1, y - 1, w + 2, h + 6);
      c.fillStyle = '#3a2a3a'; c.fillRect(x, y, w, h);
      c.fillStyle = '#ffffff'; c.fillRect(x, y, Math.round(w * Math.max(0, v.lag) / u.maxHp), h);
      const pct = Math.max(0, v.hp) / u.maxHp;
      c.fillStyle = u.side === 0 ? (pct > 0.3 ? '#3ad85a' : '#e8c83a') : '#e83a3a';
      c.fillRect(x, y, Math.round(w * pct), h);
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(x, y, Math.round(w * pct), 2);
      const sh = u.effects.find((e) => e.k === 'shield');
      if (sh) { c.fillStyle = '#9ad8ff'; c.fillRect(x, y + h - 2, Math.min(w, Math.round(w * sh.value / u.maxHp)), 2); }
      c.fillStyle = '#1a2a3a'; c.fillRect(x, y + h + 1, w, 3);
      c.fillStyle = '#4ad8ff'; c.fillRect(x, y + h + 1, Math.round(w * Math.min(100, u.atb) / 100), 3);
      // element gem
      const E = G.ELEMENTS[u.element];
      c.fillStyle = '#0c0816'; c.beginPath(); c.arc(x - 6, y + 4, 6, 0, 7); c.fill();
      c.fillStyle = E.color; c.beginPath(); c.arc(x - 6, y + 4, 4.5, 0, 7); c.fill();
      // effects icons
      this.drawFxIcons(c, v.fx, x, y - 12, 10);
      c.globalAlpha = 1;
    }
    drawFxIcons(c, list, x, y, sz) {
      const seen = {};
      let i = 0;
      for (const k of list) {
        if (seen[k]) { seen[k].n++; continue; }
        seen[k] = { n: 1, i };
        i++;
      }
      c.font = `bold ${sz - 2}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const k in seen) {
        const E = G.EFFECTS[k]; const ix = x + seen[k].i * (sz + 1);
        c.fillStyle = E.buff ? '#1a4a8a' : '#6a1a2a'; c.fillRect(ix, y, sz, sz);
        c.fillStyle = E.color; c.fillText(E.icon, ix + sz / 2, y + sz / 2 + 0.5);
        if (seen[k].n > 1) { c.fillStyle = '#fff'; c.font = 'bold 7px sans-serif'; c.fillText(seen[k].n, ix + sz - 1, y + sz - 1); c.font = `bold ${sz - 2}px sans-serif`; }
      }
    }
    drawPart(c, p) {
      const k = 1 - p.age / p.life;
      c.save();
      if (p.glow || p.type === 'glow' || p.type === 'beam' || p.type === 'bolt' || p.type === 'line') c.globalCompositeOperation = 'lighter';
      switch (p.type) {
        case 'sq': c.globalAlpha = Math.min(1, k * 1.5); c.fillStyle = p.color; c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); break;
        case 'sym': c.globalAlpha = Math.min(1, k * 1.5); c.fillStyle = p.color; c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.fillText(p.sym, p.x, p.y); break;
        case 'glow': { const r = p.r * (0.6 + 0.4 * (1 - k)); const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, p.color); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = k; c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); break; }
        case 'ring': { const r = p.r0 + (p.r1 - p.r0) * ease.out(1 - k); c.globalAlpha = k; c.strokeStyle = p.color; c.lineWidth = p.w * k + 1; c.beginPath(); c.ellipse(p.x, p.y, r, r * (p.flat || 1), 0, 0, 7); c.stroke(); break; }
        case 'line': { const t = p.grow ? Math.min(1, p.age / 80) : 1; c.globalAlpha = k; c.strokeStyle = p.color; c.lineWidth = p.w; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + (p.x2 - p.x) * t, p.y + (p.y2 - p.y) * t); c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1, p.w / 3); c.stroke(); break; }
        case 'beam': { c.globalAlpha = k; c.lineCap = 'round'; c.strokeStyle = p.color; c.lineWidth = p.w * (0.6 + 0.4 * Math.sin(p.age / 20)); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x2, p.y2); c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = p.w * 0.35; c.stroke(); break; }
        case 'bolt': {
          c.globalAlpha = k; c.strokeStyle = p.color; c.lineWidth = p.w; c.lineJoin = 'round';
          c.beginPath(); c.moveTo(p.x, p.y); const n = 8;
          for (let i = 1; i < n; i++) { const t = i / n; c.lineTo(p.x + (p.x2 - p.x) * t + (Math.random() - 0.5) * 22, p.y + (p.y2 - p.y) * t + (Math.random() - 0.5) * 10); }
          c.lineTo(p.x2, p.y2); c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.stroke(); break;
        }
        case 'smoke': c.globalAlpha = k * 0.8; c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.r * (1.6 - k * 0.6), 0, 7); c.fill(); break;
        case 'proj': c.translate(p.x, p.y); p.draw(c, p); break;
        case 'custom': p.render(c, p, k); break;
      }
      c.restore();
    }

    // ---------------- HUD ----------------
    updateBossBar() {
      const boss = this.B.enemies.find((u) => u.boss && u.alive);
      const el = this.el.boss;
      if (!boss) { el.innerHTML = ''; return; }
      const v = this.v(boss);
      const pct = Math.max(0, (v ? v.hp : boss.hp) / boss.maxHp) * 100;
      el.innerHTML = `<div class="bossname">${G.elIcon(boss.element, 'sm')}${G.esc(boss.name)}</div>
        <div class="bossbar"><div style="width:${pct}%"></div></div>`;
    }
    setTurnLabel(u) {
      if (!u) { this.el.turn.textContent = ''; return; }
      this.el.turn.innerHTML = `${G.elIcon(u.element, 'sm')}${G.esc(u.name)}'s turn`;
      this.el.turn.className = 'bturn ' + (u.side === 0 ? 'ally' : 'enemy');
    }
    renderOrder(cur) {
      const next = [cur].concat(this.B.predictOrder(6));
      this.el.order.innerHTML = next.map((u, i) => `<div class="to ${u.side ? 'foe' : 'ally'} ${i === 0 ? 'now' : ''}"><img class="pix" src="${G.portraitURL(u.heroId, u.awakened, true)}"></div>`).join('');
    }
    renderSkills(u) {
      const box = this.el.skills;
      if (!u) { box.innerHTML = ''; return; }
      const av = this.B.availableSkills(u);
      box.innerHTML = av.map((a, i) => `<button class="skillbtn ${a.ok ? '' : 'off'} ${this.selSkill === a.skill ? 'sel' : ''}" data-i="${i}">
          <span class="sk-ico" style="--c:${G.ELEMENTS[u.element].color}">${skillGlyph(a.skill)}<i class="sk-n">${a.skill.idx + 1}</i></span>
          <span class="sk-name">${G.esc(a.skill.name)}</span>${a.cd > 0 ? `<span class="sk-cd" style="--p:${Math.round(a.cd / a.skill.cd * 100)}%"><b>${a.cd}</b></span>` : ''}</button>`).join('');
      box.querySelectorAll('.skillbtn').forEach((b) => {
        b.onclick = () => {
          const a = av[+b.dataset.i];
          if (!a.ok) { this.showTip(a.skill, true); return; }
          G.sfx('click');
          if (this.selSkill === a.skill && !this.B.needsTarget(a.skill)) { this.finishInput({ skill: a.skill, target: null }); return; }
          this.selSkill = a.skill; this.renderSkills(u); this.showTip(a.skill);
        };
      });
    }
    showTip(skill, cd) {
      const t = this.el.tip;
      t.classList.remove('hidden');
      const needs = this.B.needsTarget(skill);
      t.innerHTML = `<b>${G.esc(skill.name)}</b>${skill.cd ? ` <span class="muted">(Cooldown ${skill.cd})</span>` : ''}<br>${G.esc(skill.desc)}
        <div class="tiphint">${cd ? 'On cooldown' : needs ? (skill.tgt === 'ally' ? 'Tap an ally' : 'Tap an enemy') : 'Tap the skill again or the field to use'}</div>`;
    }
    hideTip() { this.el.tip.classList.add('hidden'); }

    // ---------------- input ----------------
    waitInput(u) {
      return new Promise((res) => {
        this.inputUnit = u; this.inputResolve = res;
        const av = this.B.availableSkills(u).filter((a) => a.ok);
        this.selSkill = av.length ? av[0].skill : u.skills[0];
        this.renderSkills(u); this.showTip(this.selSkill);
      });
    }
    finishInput(action) {
      const r = this.inputResolve;
      this.inputResolve = null; this.inputUnit = null; this.selSkill = null;
      this.el.skills.innerHTML = ''; this.hideTip();
      if (r) r(action);
    }
    onTap(e) {
      if (!this.inputResolve || !this.selSkill) return;
      const rect = this.el.canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) * this.dpr - this.ox) / this.scale;
      const py = ((e.clientY - rect.top) * this.dpr - this.oy) / this.scale;
      const skill = this.selSkill;
      if (!this.B.needsTarget(skill)) { this.finishInput({ skill, target: null }); return; }
      const valid = this.B.validTargets(this.inputUnit, skill);
      let best = null, bd = Infinity;
      for (const u of valid) {
        const v = this.v(u); if (!v) continue;
        const cx = v.x, cy = v.y - 46 * v.s;
        const dx = Math.abs(px - cx), dy = Math.abs(py - cy);
        if (dx < 20 * v.s + 10 && dy < 46 * v.s + 10) { const d = dx + dy; if (d < bd) { bd = d; best = u; } }
      }
      if (best) { G.sfx('click'); this.finishInput({ skill, target: best }); }
    }

    // ---------------- main loop ----------------
    async run() {
      await this.wait(500);
      this.updateBossBar();
      const B = this.B;
      while (!B.over && !this.aborted) {
        if (B.waveCleared()) {
          await this.wait(400);
          await this.banner(`Wave ${B.waveIdx + 2}`);
          for (const u of B.enemies) this.views.delete(u);
          B.nextWave();
          for (const u of B.allies) { const v = this.v(u); if (v) v.fx = u.effects.map((e) => e.k); }
          this.layoutUnits(B.enemies, 1);
          this.updateCtrl(); this.updateBossBar();
          await this.wait(500);
          if (B.enemies.some((u) => u.boss)) { G.sfx('boom'); this.shake(8); await this.banner('BOSS', '#ff3a5a'); }
        }
        const u = B.nextActor();
        this.activeUnit = u; this.setTurnLabel(u); this.renderOrder(u);
        const { events, skip } = B.beginTurn(u);
        await this.play(events);
        if (this.aborted) return;
        let ev = [];
        if (!skip && u.alive) {
          let action;
          if (u.side === 0 && !this.auto) action = await this.waitInput(u);
          else { await this.wait(220); action = B.chooseAction(u); }
          if (this.aborted || !action) return;
          ev = B.useSkill(u, action.skill, action.target);
        }
        B.endTurn(u, ev);
        await this.play(ev);
        this.activeUnit = null; this.setTurnLabel(null);
        this.updateBossBar();
      }
      if (this.aborted) return;
      await this.wait(300);
      if (B.won) { G.sfx('victory'); await this.banner('VICTORY', '#ffe23a', 1100); }
      else { G.sfx('defeat'); await this.banner('DEFEAT', '#ff5a5a', 1100); }
      this.destroy();
      this.opts.onEnd({ won: B.won, battle: B });
    }
    async banner(text, color = '#fff', ms = 700) {
      const b = this.el.banner;
      b.textContent = text; b.style.color = color;
      b.classList.remove('hidden'); b.classList.remove('anim'); void b.offsetWidth; b.classList.add('anim');
      await this.wait(ms);
      b.classList.add('hidden');
    }

    // ---------------- event playback ----------------
    async play(events) {
      let ctx = null;
      for (let i = 0; i < events.length; i++) {
        if (this.aborted) return;
        const e = events[i], nx = events[i + 1];
        const v = e.u ? this.v(e.u) : null;
        switch (e.t) {
          case 'turn': break;
          case 'skill': {
            ctx = { u: e.u, skill: e.skill, sv: v };
            this.skillCaption(e.u, e.skill);
            const tg = e.targets.map((t) => this.v(t)).filter(Boolean);
            if (nx && nx.t === 'hitfx') await this.windup(ctx, null);
            else await this.perform(ctx, tg, 0);
            break;
          }
          case 'hitfx': if (ctx) await this.perform(ctx, [this.v(e.target)].filter(Boolean), e.hit); break;
          case 'dmg': {
            if (!v) break;
            v.hp = e.hp; v.flash = 1; v.flashC = '#ffffff';
            if (!e.dot) { v.pose = 'hit'; v.poseUntil = this.time + 220; }
            const c = this.center(v);
            if (e.dot) this.text(c.x, c.y - 10, '-' + G.fmt(e.amount), e.dot === 'burn' ? '#ff9a3a' : '#ff4a5a', 15);
            else if (e.crit) { this.text(c.x + (Math.random() - 0.5) * 20, c.y - 14, G.fmt(e.amount), '#ffe23a', 24, { sub: 'CRITICAL', subColor: '#ff8a3a' }); this.shake(5); G.sfx('crit'); }
            else this.text(c.x + (Math.random() - 0.5) * 20, c.y - 10, G.fmt(e.amount), e.glancing ? '#c8c8c8' : '#ffffff', e.glancing ? 15 : 18, e.glancing ? { sub: 'Glancing' } : e.adv > 0 ? { sub: '▲', subColor: '#5aff8a' } : {});
            if (!e.crit) G.sfx('hit');
            if (e.u.boss) this.updateBossBar();
            await this.wait(e.dot ? 260 : 90);
            break;
          }
          case 'heal': { if (!v) break; v.hp = e.hp; const c = this.center(v); this.text(c.x, c.y - 6, '+' + G.fmt(e.amount), '#5aff8a', 16); this.rise(c.x, c.y + 10, '#5aff8a', 5, '+'); await this.wait(60); break; }
          case 'miss': { if (!v) break; const c = this.center(v); this.text(c.x, c.y - 10, e.text || 'Miss', '#c8c8ff', 15); G.sfx('miss'); if (e.text === 'Dodge') { this.tween(v, { x: v.x - v.face * 14 }, 90).then(() => this.tween(v, { x: v.hx }, 160)); } await this.wait(120); break; }
          case 'effect': {
            if (!v) break;
            v.fx = e.u.effects.map((x) => x.k);
            const E = G.EFFECTS[e.k]; const c = this.center(v);
            this.text(c.x, c.y - 34, E.name, E.buff ? '#8ad8ff' : '#ff8a9a', 12, { life: 800, vy: -40 });
            if (E.buff) { this.rise(c.x, c.y + 10, E.color, 6); G.sfx('buff'); } else { G.sfx('debuff'); }
            if (e.k === 'freeze') this.burst(c.x, c.y, '#c8f0ff', 10, 90, 4);
            await this.wait(80);
            break;
          }
          case 'effects': if (v) v.fx = e.u.effects.map((x) => x.k); break;
          case 'text': { if (!v) break; const c = this.center(v); this.text(c.x, c.y - 30, e.text, e.color || '#fff', 13, { life: 800, vy: -40 }); await this.wait(100); break; }
          case 'atb': { if (!v) break; const c = this.center(v); this.text(c.x + 22, c.y + 10, (e.d > 0 ? '+' : '') + e.d + '% ATB', e.d > 0 ? '#5ad8ff' : '#ff9a5a', 11, { life: 700, vy: -30 }); break; }
          case 'death': {
            if (!v) break;
            v.dead = true; v.deadT = 0; v.fx = [];
            const c = this.center(v); this.burst(c.x, c.y, G.ELEMENTS[e.u.element].color, 18, 140, 3, 600);
            G.sfx('death');
            await this.wait(350);
            break;
          }
          case 'rebirth': case 'revive': {
            if (!v) break;
            v.dead = false; v.deadT = 0; v.hp = e.hp; v.lag = e.hp; v.fx = [];
            const c = this.center(v);
            this.glowAt(c.x, c.y, e.t === 'rebirth' ? '#ff8a1caa' : '#ffffffaa', 70, 800);
            this.burst(c.x, c.y, e.t === 'rebirth' ? '#ffb03a' : '#ffffff', 26, 180, 4, 800, -50);
            this.text(c.x, c.y - 40, e.t === 'rebirth' ? 'REBIRTH!' : 'Revived', '#ffd23f', 18);
            G.sfx('reveal');
            await this.wait(500);
            break;
          }
          case 'counter': { const cv = this.v(e.u), tv = this.v(e.target); if (cv && tv) { this.text(this.center(cv).x, this.center(cv).y - 40, 'Counter!', '#ffaa3a', 13); cv.pose = 'attack'; cv.poseUntil = this.time + 300; await this.tween(cv, { x: cv.hx + cv.face * 22 }, 100); this.slash(this.center(tv), '#ffaa3a', 1); G.sfx('slash'); this.tween(cv, { x: cv.hx }, 200); } break; }
          case 'waveClear': case 'end': break;
        }
      }
      if (ctx) await this.recover(ctx);
    }
    skillCaption(u, skill) {
      const v = this.v(u); if (!v) return;
      if (skill.idx === 0 && u.side === 1) return;
      const t = this.top(v);
      this.text(t.x, t.y - 34, skill.name, u.side === 0 ? '#ffe9a0' : '#ffb0b0', 13, { life: 1100, vy: -12 });
    }

    // Move / pose before the effect
    async windup(ctx, tv) {
      const sv = ctx.sv, anim = ctx.skill.anim;
      if (!sv) return;
      ctx.wound = true;
      if (anim === 'melee' && tv) {
        sv.front = true;
        const dx = tv.x - sv.face * (20 * (tv.s + sv.s) + 4);
        if (Math.abs(sv.x - dx) > 4) await this.tween(sv, { x: dx, y: tv.y + 1 }, 200, 'io');
        sv.pose = 'attack'; sv.poseUntil = this.time + 320;
        ctx.moved = true;
      } else if (anim === 'teleport' && tv) {
        G.sfx('teleport');
        const c0 = this.center(sv); this.smoke(c0.x, c0.y); this.text(c0.x, c0.y - 30, 'BAMF!', '#c8a8ff', 16, { life: 700 });
        sv.alpha = 0;
        await this.wait(120);
        sv.faceFlip = -1; sv.x = tv.x + sv.face * (20 * (tv.s + sv.s) + 2); sv.y = tv.y + 1; sv.front = true;
        const c1 = this.center(sv); this.smoke(c1.x, c1.y);
        sv.alpha = 1; sv.pose = 'attack'; sv.poseUntil = this.time + 320;
        ctx.moved = true;
        await this.wait(80);
      } else if (anim === 'cast') {
        sv.pose = 'cast'; sv.poseUntil = this.time + 600;
        const c = this.center(sv); sv.glow = 1; sv.glowC = (G.ELEMENTS[ctx.u.element].color) + 'aa';
        this.ring(c.x, c.y + 20, G.ELEMENTS[ctx.u.element].color, 4, 40, 400, 3);
        G.sfx('magic');
        await this.wait(260);
      } else {
        sv.pose = 'attack'; sv.poseUntil = this.time + 420;
        await this.wait(120);
      }
    }
    async perform(ctx, targets, hit) {
      const sv = ctx.sv; if (!sv) return;
      const skill = ctx.skill;
      const off = ['enemy', 'enemies', 'rand'].includes(skill.tgt);
      const first = targets[0];
      if (!ctx.wound || ['melee', 'teleport'].includes(skill.anim)) await this.windup(ctx, off ? first : null);
      else { sv.pose = skill.anim === 'cast' ? 'cast' : 'attack'; sv.poseUntil = this.time + 260; }
      const fx = VFX[skill.vfx] || VFX.generic;
      // safety net: an effect can never hold the battle for more than 2.5s
      await Promise.race([fx(this, sv, targets, { hit, skill, off, element: ctx.u.element }), this.wait(2500)]);
    }
    async recover(ctx) {
      const sv = ctx.sv; if (!sv || !ctx.moved) return;
      if (ctx.skill.anim === 'teleport') {
        const c = this.center(sv); this.smoke(c.x, c.y); sv.alpha = 0; await this.wait(100);
        sv.x = sv.hx; sv.y = sv.hy; sv.faceFlip = 1; const c2 = this.center(sv); this.smoke(c2.x, c2.y); sv.alpha = sv.dead ? 0 : 1;
      } else await this.tween(sv, { x: sv.hx, y: sv.hy }, 200, 'io');
      sv.front = false; sv.faceFlip = 1;
    }
  }

  // ---------------- VFX library ----------------
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const VFX = {
    async generic(V, s, ts, o) {
      if (!o.off) { for (const t of ts) { const c = V.center(t); V.rise(c.x, c.y + 10, '#ffffff', 8); } G.sfx('buff'); await V.wait(200); return; }
      for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#ffffff', 10); } G.sfx('hit'); await V.wait(60);
    },
    async claws(V, s, ts) {
      for (const t of ts) { const c = V.center(t); V.slash({ x: c.x, y: c.y - 6 }, '#dfe8ff', 3, 40, 3); V.burst(c.x, c.y, '#ffffff', 8, 120, 2); }
      G.sfx('slash'); await V.wait(110);
    },
    async staff(V, s, ts) { for (const t of ts) { const c = V.center(t); V.add({ type: 'ring', x: c.x, y: c.y, r0: 10, r1: 30, color: '#ff5aa0', life: 250, w: 3, flat: 0.4 }); V.burst(c.x, c.y, '#ff8ad0', 8); } G.sfx('hit'); await V.wait(100); },
    async smash(V, s, ts) {
      for (const t of ts) { const c = V.center(t); V.ring(c.x, c.y, '#ffd86a', 6, 44, 350, 4); V.burst(c.x, c.y, '#ffe8a0', 14, 200, 3); V.smoke(c.x, t.y, '#5a4a3a', 6); }
      V.shake(7); G.sfx('boom'); await V.wait(120);
    },
    async kick(V, s, ts) { for (const t of ts) { const c = V.center(t); V.ring(c.x, c.y, '#ffffff', 4, 26, 250, 3); V.burst(c.x, c.y, '#ffffff', 8, 120, 2); } G.sfx('hit'); await V.wait(80); },
    async psiblade(V, s, ts) { for (const t of ts) { const c = V.center(t); V.slash(c, '#ff6ad5', 2, 52, 4); V.burst(c.x, c.y, '#ff9ae5', 12, 150, 3); } G.sfx('slash'); await V.wait(120); },
    async phase(V, s, ts, o) {
      for (const t of ts) { const c = V.center(t); V.ring(c.x, c.y, '#e8c8ff', 30, 6, 400, 3); V.glowAt(c.x, c.y, '#c8a8ff88', 40, 400); if (o.off) V.burst(c.x, c.y, '#e8c8ff', 8); }
      G.sfx(o.off ? 'slash' : 'magic'); await V.wait(150);
    },
    async absorb(V, s, ts, o) {
      const sc = V.center(s);
      for (const t of ts) { const c = V.center(t); if (o.off) V.burst(c.x, c.y, '#5aff8a', 8); for (let i = 0; i < 10; i++) V.add({ type: 'sq', x: c.x + (Math.random() - 0.5) * 30, y: c.y + (Math.random() - 0.5) * 30, vx: (sc.x - c.x) * 2.2, vy: (sc.y - c.y) * 2.2, size: 3, color: '#8affb0', life: 450, glow: true }); }
      G.sfx('magic'); await V.wait(140);
    },
    async optic(V, s, ts, o) {
      const h = V.head(s);
      for (const t of ts) { const c = V.center(t); V.beam(h, c, '#ff2a2a', 7, 260); V.burst(c.x, c.y, '#ff6a4a', 12, 160, 3); }
      G.sfx('beam'); await V.wait(140);
    },
    async opticBig(V, s, ts) {
      const h = V.head(s);
      for (const t of ts) { const c = V.center(t); V.beam(h, c, '#ff2a2a', 18, 520); V.glowAt(c.x, c.y, '#ff4a2aaa', 60, 500); V.burst(c.x, c.y, '#ffaa6a', 26, 260, 4, 700); }
      V.shake(10); V.screenFlash('#ff2a2a', 0.25); G.sfx('beam'); G.sfx('boom'); await V.wait(300);
    },
    async laser(V, s, ts) { const h = V.head(s); for (const t of ts) { const c = V.center(t); V.beam(h, c, '#ff3030', 3, 200); V.burst(c.x, c.y, '#ff5050', 6); } G.sfx('beam'); await V.wait(100); },
    async tk(V, s, ts) {
      for (const t of ts) { const c = V.center(t); for (let k = 0; k < 3; k++) V.add({ type: 'ring', x: c.x, y: c.y, r0: 46 - k * 8, r1: 4, color: '#ff8ad8', life: 300 + k * 60, w: 3 }); V.glowAt(c.x, c.y, '#ff8ad888', 40, 400); }
      await V.wait(260); for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#ffb0e8', 12, 160, 3); } G.sfx('hit'); await V.wait(60);
    },
    async phoenix(V, s, ts) {
      V.screenFlash('#ff7a1a', 0.35); G.sfx('boom');
      const sc = V.center(s);
      const xs = ts.map((t) => V.center(t));
      const y = xs.length ? xs.reduce((a, c) => a + c.y, 0) / xs.length : sc.y;
      V.add({ type: 'custom', life: 700, render: (c, p, k) => {
        const t = 1 - k; const x = sc.x + (xs.length ? (xs[0].x - sc.x) * 1.4 : 300) * t;
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI; const r = 70 * Math.sin(a); c.fillStyle = i % 2 ? '#ff8a1c' : '#ffd23f'; c.globalAlpha = k; c.fillRect(x - Math.cos(a) * 60 - 4, y - r * 0.8, 8, 8); }
        const g = c.createRadialGradient(x, y, 0, x, y, 70); g.addColorStop(0, '#ffe08aaa'); g.addColorStop(1, 'rgba(255,100,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, 70, 0, 7); c.fill();
      } });
      await V.wait(380);
      for (const c of xs) { V.glowAt(c.x, c.y, '#ff6a1aaa', 50, 500); V.burst(c.x, c.y, '#ffb03a', 16, 200, 4, 600, -80); }
      V.shake(8); await V.wait(120);
    },
    async shards(V, s, ts, o) {
      const h = V.hand(s);
      await Promise.all(ts.map((t) => V.projectile(h, V.center(t), 220, (c) => { c.rotate(0.8); c.fillStyle = '#c8d0e0'; c.fillRect(-6, -2, 12, 4); c.fillStyle = '#fff'; c.fillRect(-6, -2, 12, 1); })));
      for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#c8d0e0', 10, 140, 3); } G.sfx('hit');
    },
    async magnet(V, s, ts) {
      for (const t of ts) { const c = V.center(t); for (let k = 0; k < 3; k++) V.add({ type: 'ring', x: c.x, y: c.y, r0: 50, r1: 6, color: '#d050ff', life: 350 + k * 80, w: 2, flat: 0.6 }); }
      G.sfx('magic'); await V.wait(300);
      for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#c8d0e0', 10, 120, 3); }
      V.shake(5); G.sfx('hit'); await V.wait(60);
    },
    async meteor(V, s, ts) {
      for (const t of ts) {
        const c = V.center(t);
        await V.projectile({ x: c.x - 80, y: -40 }, c, 380, (x) => { x.fillStyle = '#6a6a7a'; x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fill(); x.fillStyle = '#9a9aaa'; x.fillRect(-10, -10, 8, 6); x.fillStyle = '#d050ff55'; x.beginPath(); x.arc(0, 0, 26, 0, 7); x.fill(); },
          (q) => V.add({ type: 'smoke', x: q.x, y: q.y, vx: 0, vy: 0, r: 8, color: '#4a3a5a', life: 300 }));
        V.ring(c.x, c.y, '#d050ff', 10, 70, 450, 5); V.burst(c.x, c.y, '#9a9aaa', 22, 240, 4, 700); V.smoke(c.x, t.y, '#5a4a5a', 10);
      }
      V.shake(14); G.sfx('boom'); await V.wait(120);
    },
    async psy(V, s, ts, o) {
      const h = V.head(s);
      await Promise.all(ts.map((t) => V.projectile(h, V.center(t), 260, (c, p) => { c.strokeStyle = '#ff7ae0'; c.lineWidth = 3; c.globalCompositeOperation = 'lighter'; const r = 6 + (p.age / 30) % 8; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, r / 2, 0, 7); c.stroke(); })));
      for (const t of ts) { const c = V.center(t); V.ring(c.x, c.y, '#ff7ae0', 4, 36, 300, 3); V.burst(c.x, c.y, '#ffb0f0', 8); }
      G.sfx('magic');
    },
    async heal(V, s, ts) {
      for (const t of ts) { const c = V.center(t); V.glowAt(c.x, c.y, '#5aff8a77', 40, 600); V.rise(c.x, c.y + 20, '#8affb0', 10, '+'); }
      G.sfx('heal'); await V.wait(280);
    },
    async cerebro(V, s, ts) {
      const c0 = V.center(s);
      for (let k = 0; k < 4; k++) V.add({ type: 'ring', x: c0.x, y: c0.y, r0: 10, r1: 160, color: '#7ac8ff', life: 600 + k * 120, w: 3, flat: 0.5 });
      G.sfx('magic'); await V.wait(250);
      for (const t of ts) { const c = V.center(t); V.glowAt(c.x, c.y, '#7ac8ff88', 40, 500); V.rise(c.x, c.y, '#bfe6ff', 8); }
      await V.wait(150);
    },
    async lightning(V, s, ts) {
      for (const t of ts) { const c = V.center(t); V.bolt({ x: c.x + (Math.random() - 0.5) * 40, y: -10 }, c, '#bfe6ff', 260, 4); V.glowAt(c.x, c.y, '#bfe6ffaa', 50, 300); V.burst(c.x, c.y, '#ffffff', 10, 160, 2); }
      V.screenFlash('#ffffff', 0.22); G.sfx('zap'); await V.wait(140);
    },
    async thunder(V, s, ts) { await VFX.lightning(V, s, ts); V.shake(5); },
    async wind(V, s, ts) {
      for (const t of ts) { const c = V.center(t); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; V.add({ type: 'sq', x: c.x + Math.cos(a) * 30, y: c.y + Math.sin(a) * 12, vx: -Math.sin(a) * 160, vy: Math.cos(a) * 60 - 30, size: 3, color: '#d8f0e8', life: 500, glow: true }); } }
      G.sfx('zap'); await V.wait(280);
    },
    async darkpower(V, s, ts, o) {
      const c0 = V.center(s); V.glowAt(c0.x, c0.y, '#7a3affaa', 50, 500);
      await V.wait(150);
      for (const t of ts) { const c = V.center(t); V.glowAt(c.x, c.y, o.off ? '#5a1a9aaa' : '#7a3aff77', 46, 500); V.burst(c.x, c.y, '#b45cff', 14, 160, 3, 600, o.off ? 200 : -60); V.smoke(c.x, c.y, '#1a0a2a', 6); }
      if (o.off) V.shake(6); G.sfx(o.off ? 'boom' : 'magic'); await V.wait(150);
    },
    async card(V, s, ts) {
      const h = V.hand(s);
      await Promise.all(ts.map((t) => V.projectile(h, V.center(t), 240, (c, p) => { c.rotate(p.rot); c.globalCompositeOperation = 'lighter'; c.fillStyle = '#ff4ab0'; c.fillRect(-7, -9, 14, 18); c.fillStyle = '#fff'; c.fillRect(-4, -6, 8, 12); c.fillStyle = '#ff4ab0'; c.fillRect(-2, -2, 4, 4); },
        (q) => V.add({ type: 'sq', x: q.x, y: q.y, vx: 0, vy: 0, size: 3, color: '#ff4ab0', life: 220, glow: true }))));
      for (const t of ts) { const c = V.center(t); V.glowAt(c.x, c.y, '#ff4ab0aa', 36, 350); V.burst(c.x, c.y, '#ff8ad0', 14, 180, 3); }
      G.sfx('boom');
    },
    async bamf(V, s, ts) { for (const t of ts) { const c = V.center(t); V.slash(c, '#c8a8ff', 2, 36, 3); V.burst(c.x, c.y, '#ffffff', 8, 120, 2); } G.sfx('slash'); await V.wait(110); },
    async diamond(V, s, ts) { for (const t of ts) { const c = V.center(t); V.glowAt(c.x, c.y, '#e8f4ffaa', 40, 500); for (let i = 0; i < 8; i++) V.add({ type: 'sym', sym: '◆', x: c.x + (Math.random() - 0.5) * 40, y: c.y + (Math.random() - 0.5) * 40, vx: 0, vy: -30, color: '#e8f4ff', life: 600, glow: true }); } G.sfx('buff'); await V.wait(250); },
    async shapeshift(V, s, ts) { const c0 = V.center(s); V.smoke(c0.x, c0.y, '#3d5fd6', 10); await V.wait(150); for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#5a8aff', 10, 120, 3); } G.sfx('magic'); await V.wait(100); },
    async gem(V, s, ts) { const c = V.center(s); V.glowAt(c.x, c.y, '#ff2a2aaa', 60, 600); V.ring(c.x, c.y, '#ff3a3a', 10, 80, 500, 4); V.shake(5); G.sfx('buff'); await V.wait(280); },
    async metal(V, s, ts) { for (const t of ts) { const c = V.center(t); V.glowAt(c.x, c.y, '#d8e8ffaa', 40, 500); V.rise(c.x, c.y, '#d8e8ff', 8); } G.sfx('buff'); await V.wait(250); },
    async buff(V, s, ts) { for (const t of ts) { const c = V.center(t); V.rise(c.x, c.y + 10, '#ffe23a', 8, '▲'); } G.sfx('buff'); await V.wait(250); },
    async ice(V, s, ts) {
      const h = V.hand(s);
      await Promise.all(ts.map((t) => V.projectile(h, V.center(t), 230, (c) => { c.fillStyle = '#c8f0ff'; c.beginPath(); c.moveTo(10, 0); c.lineTo(-6, -5); c.lineTo(-6, 5); c.fill(); c.fillStyle = '#fff'; c.fillRect(-4, -1, 10, 2); },
        (q) => V.add({ type: 'sq', x: q.x, y: q.y, vx: 0, vy: 20, size: 2, color: '#c8f0ff', life: 250, glow: true }))));
      for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#c8f0ff', 14, 160, 3); } G.sfx('hit');
    },
    async iceAll(V, s, ts) {
      for (const t of ts) { for (let k = 0; k < 4; k++) { const x = t.x - 24 + k * 16; V.add({ type: 'custom', life: 500, render: (c, p, kk) => { const h = 34 * Math.min(1, p.age / 120); c.globalAlpha = kk; c.fillStyle = '#9ad8ff'; c.beginPath(); c.moveTo(x - 6, t.y); c.lineTo(x, t.y - h); c.lineTo(x + 6, t.y); c.fill(); c.fillStyle = '#e8ffff'; c.fillRect(x - 1, t.y - h * 0.8, 2, h * 0.6); } }); } }
      G.sfx('zap'); await V.wait(200);
      for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#c8f0ff', 10, 140, 3); }
    },
    async iceBig(V, s, ts) {
      for (const t of ts) { const c = V.center(t); V.add({ type: 'custom', life: 700, render: (x, p, k) => { x.globalAlpha = Math.min(1, k * 2) * 0.75; x.fillStyle = '#9ad8ff'; x.fillRect(c.x - 26, c.y - 44, 52, 80); x.fillStyle = '#e8ffff'; x.fillRect(c.x - 20, c.y - 40, 6, 70); x.fillRect(c.x + 4, c.y - 36, 3, 50); } }); }
      V.screenFlash('#c8f0ff', 0.3); G.sfx('zap'); await V.wait(350);
      for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#e8ffff', 24, 220, 4, 700); }
      V.shake(6);
    },
    async fireworks(V, s, ts) {
      const h = V.hand(s);
      const cols = ['#ff5aa0', '#ffe23a', '#5ad8ff', '#8aff5a'];
      await Promise.all(ts.map((t) => { const col = pick(cols); return V.projectile(h, V.center(t), 260, Object.assign((c) => { c.globalCompositeOperation = 'lighter'; c.fillStyle = col; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); }, { arc: 30 }),
        (q) => V.add({ type: 'sq', x: q.x, y: q.y, vx: (Math.random() - 0.5) * 30, vy: 20, size: 2, color: col, life: 300, glow: true })); }));
      for (const t of ts) { const c = V.center(t); for (const col of cols) V.burst(c.x, c.y, col, 5, 200, 3, 500, 60); }
      G.sfx('boom');
    },
    async flash(V, s, ts) { V.screenFlash('#ffffff', 0.6); G.sfx('zap'); await V.wait(200); for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#ffe23a', 12, 180, 3); } },
    async feathers(V, s, ts, o) {
      const h = V.center(s);
      if (s.u.awakened || o.hit > 0 || ts.length === 1 && o.skill.tgt === 'rand') {
        await Promise.all(ts.map((t) => V.projectile(h, V.center(t), 220, (c) => { c.rotate(Math.atan2(1, 2)); c.fillStyle = s.u.awakened ? '#9ab0c8' : '#f4f4fa'; c.fillRect(-9, -2, 18, 4); c.fillStyle = '#c8c8d8'; c.fillRect(-9, 0, 18, 1); })));
      }
      for (const t of ts) { const c = V.center(t); V.slash(c, '#f4f4fa', 1, 40, 3); V.burst(c.x, c.y, '#ffffff', 8); }
      G.sfx('slash'); await V.wait(80);
    },
    async plasma(V, s, ts) {
      const h = V.hand(s);
      await Promise.all(ts.map((t) => V.projectile(h, V.center(t), 230, (c) => { c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(0, 0, 0, 0, 0, 12); g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#ffd23f'); g.addColorStop(1, 'rgba(255,120,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 12, 0, 7); c.fill(); })));
      for (const t of ts) { const c = V.center(t); V.glowAt(c.x, c.y, '#ffd23faa', 36, 300); V.burst(c.x, c.y, '#ffe28a', 12, 160, 3); }
      G.sfx('boom');
    },
    async plasmaAll(V, s, ts) {
      const c0 = V.center(s);
      for (let k = 0; k < 3; k++) V.add({ type: 'ring', x: c0.x, y: c0.y, r0: 10, r1: 420, color: k % 2 ? '#ff8a1c' : '#ffd23f', life: 600 + k * 100, w: 6, flat: 0.45 });
      G.sfx('beam'); await V.wait(300);
      for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#ffe28a', 12, 160, 3); }
      V.shake(6); G.sfx('boom'); await V.wait(80);
    },
    async sonic(V, s, ts) {
      const h = V.head(s);
      for (const t of ts) { const c = V.center(t); for (let k = 0; k < 4; k++) { const fx = h.x + (c.x - h.x) * k / 4, fy = h.y + (c.y - h.y) * k / 4; V.add({ type: 'ring', x: fx, y: fy, r0: 6, r1: 26, color: '#c8ffd8', life: 300 + k * 60, w: 2 }); } V.burst(c.x, c.y, '#e8ffe8', 8); }
      G.sfx('zap'); await V.wait(200);
    },
    async flame(V, s, ts) {
      const h = V.hand(s);
      for (const t of ts) { const c = V.center(t); for (let i = 0; i < 22; i++) { const f = i / 22; V.add({ type: 'glow', x: h.x + (c.x - h.x) * f + (Math.random() - 0.5) * 8, y: h.y + (c.y - h.y) * f + (Math.random() - 0.5) * 8, r: 10 + f * 10, color: Math.random() < 0.5 ? '#ff8a1caa' : '#ffd23faa', life: 250 + i * 12 }); } }
      G.sfx('beam'); await V.wait(250);
      for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#ffb03a', 12, 140, 3, 500, -60); }
    },
    async inferno(V, s, ts) {
      for (const t of ts) { for (let i = 0; i < 14; i++) V.add({ type: 'glow', x: t.x + (Math.random() - 0.5) * 40, y: t.y - Math.random() * 30, vx: 0, vy: -90 - Math.random() * 60, r: 14 + Math.random() * 10, color: Math.random() < 0.5 ? '#ff6a1aaa' : '#ffd23faa', life: 500 + Math.random() * 300 }); }
      V.screenFlash('#ff6a1a', 0.2); G.sfx('boom'); await V.wait(300);
    },
    async quake(V, s, ts) {
      for (const t of ts) { V.smoke(t.x, t.y, '#6a5a3a', 10); for (let i = 0; i < 8; i++) V.add({ type: 'sq', x: t.x + (Math.random() - 0.5) * 40, y: t.y, vx: (Math.random() - 0.5) * 80, vy: -120 - Math.random() * 120, g: 500, size: 4, color: '#8a6a3a', life: 600 }); }
      V.shake(10); G.sfx('boom'); await V.wait(200);
    },
    async quakeAll(V, s, ts) { await VFX.quake(V, s, ts); },
    async slime(V, s, ts) {
      const h = V.head(s);
      await Promise.all(ts.map((t) => V.projectile(h, V.center(t), 260, Object.assign((c) => { c.fillStyle = '#8ad83a'; c.beginPath(); c.arc(0, 0, 6, 0, 7); c.fill(); }, { arc: 25 }))));
      for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#8ad83a', 12, 120, 3, 500, 300); }
      G.sfx('hit');
    },
    async bullets(V, s, ts) {
      const h = V.hand(s);
      for (let k = 0; k < 3; k++) { for (const t of ts) { const c = V.center(t); V.add({ type: 'line', x: h.x, y: h.y, x2: c.x + (Math.random() - 0.5) * 10, y2: c.y + (Math.random() - 0.5) * 10, color: '#ffe28a', w: 2, life: 90 }); V.burst(c.x, c.y, '#ffe28a', 3, 100, 2); } G.sfx('hit'); await V.wait(60); }
    },
    async explosion(V, s, ts) {
      const h = V.hand(s);
      await Promise.all(ts.map((t) => V.projectile(h, V.center(t), 260, Object.assign((c) => { c.fillStyle = '#3a3a2a'; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); }, { arc: 40 }))));
      for (const t of ts) { const c = V.center(t); V.glowAt(c.x, c.y, '#ff8a1caa', 50, 400); V.burst(c.x, c.y, '#ffb03a', 18, 220, 4); V.smoke(c.x, c.y, '#3a3a3a', 6); }
      V.shake(8); G.sfx('boom');
    },
    async net(V, s, ts) {
      const h = V.hand(s);
      await Promise.all(ts.map((t) => V.projectile(h, V.center(t), 280, (c) => { c.strokeStyle = '#ff5ad8'; c.lineWidth = 1.5; for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(k * 5, -12); c.lineTo(k * 5, 12); c.stroke(); c.beginPath(); c.moveTo(-12, k * 5); c.lineTo(12, k * 5); c.stroke(); } })));
      for (const t of ts) { const c = V.center(t); V.burst(c.x, c.y, '#ff5ad8', 10); }
      G.sfx('zap');
    },
  };
  G.BattleView = BattleView;
  G.VFX = VFX;
})();
