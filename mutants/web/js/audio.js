'use strict';
// Tiny synthesized sound effects (WebAudio, no files).
(function () {
  let ctx = null, master = null, noiseBuf = null;
  function init() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) { return false; }
  }
  function tone(type, f0, f1, dur, vol = 0.5, delay = 0) {
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.5, freq = 1200, q = 1, delay = 0, type = 'bandpass') {
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
  }
  const SFX = {
    click: () => tone('square', 660, 880, 0.05, 0.15),
    hit: () => { noise(0.12, 0.6, 900, 0.8); tone('square', 160, 60, 0.1, 0.25); },
    crit: () => { noise(0.18, 0.8, 1400, 0.6); tone('sawtooth', 320, 80, 0.18, 0.3); },
    slash: () => { noise(0.1, 0.5, 4000, 2, 0, 'highpass'); tone('sawtooth', 1400, 400, 0.08, 0.12); },
    beam: () => { tone('sawtooth', 220, 880, 0.3, 0.2); tone('square', 110, 440, 0.3, 0.1); },
    zap: () => { noise(0.25, 0.6, 3000, 0.5); tone('square', 1200, 200, 0.2, 0.15); },
    boom: () => { noise(0.5, 0.9, 200, 0.6, 0, 'lowpass'); tone('sine', 90, 30, 0.5, 0.5); },
    magic: () => { tone('sine', 440, 1320, 0.25, 0.2); tone('triangle', 660, 1760, 0.3, 0.12, 0.05); },
    heal: () => { tone('sine', 523, 784, 0.18, 0.2); tone('sine', 784, 1046, 0.22, 0.18, 0.1); },
    buff: () => { tone('triangle', 392, 784, 0.2, 0.2); },
    debuff: () => { tone('triangle', 500, 200, 0.25, 0.18); },
    death: () => { tone('sawtooth', 300, 40, 0.5, 0.25); noise(0.3, 0.3, 500, 1); },
    teleport: () => { noise(0.25, 0.6, 600, 2); tone('sine', 900, 120, 0.2, 0.2); },
    miss: () => tone('sine', 900, 600, 0.08, 0.1),
    summon: () => { for (let i = 0; i < 6; i++) tone('triangle', 300 + i * 120, 600 + i * 200, 0.25, 0.12, i * 0.08); },
    reveal: () => { tone('sine', 523, 523, 0.3, 0.2); tone('sine', 659, 659, 0.3, 0.2, 0.08); tone('sine', 784, 784, 0.5, 0.25, 0.16); tone('sine', 1046, 1046, 0.6, 0.25, 0.26); },
    victory: () => { [523, 659, 784, 1046].forEach((f, i) => tone('square', f, f, 0.18, 0.15, i * 0.12)); tone('square', 1046, 1046, 0.5, 0.15, 0.5); },
    defeat: () => { [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f, 0.3, 0.18, i * 0.18)); },
    levelup: () => { [659, 880, 1175].forEach((f, i) => tone('square', f, f, 0.12, 0.12, i * 0.08)); },
  };
  G.sfx = (name) => {
    if (!G.S || !G.S.settings.sound) return;
    if (!init()) return;
    if (ctx.state === 'suspended') ctx.resume();
    try { (SFX[name] || SFX.click)(); } catch (e) { /* ignore */ }
  };
})();
