'use strict';
// Core helpers, constants and stat formulas shared by every module.
const G = (window.G = window.G || {});

G.rnd = () => Math.random();
G.ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
G.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
G.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
G.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
G.shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
G.fmt = (n) => {
  n = Math.floor(n);
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
  if (n >= 1e5) return Math.floor(n / 1e3) + 'K';
  return n.toLocaleString('en-US');
};
G.weighted = (entries) => { // [[value, weight], ...]
  const total = entries.reduce((s, e) => s + e[1], 0);
  let r = Math.random() * total;
  for (const e of entries) { if ((r -= e[1]) < 0) return e[0]; }
  return entries[entries.length - 1][0];
};
G.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Colors ----------
G.hex2rgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
G.rgb2hex = (r, g, b) => '#' + [r, g, b].map((v) => G.clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
G.shade = (h, f) => { // f<0 darker, f>0 lighter
  const [r, g, b] = G.hex2rgb(h);
  if (f < 0) return G.rgb2hex(r * (1 + f), g * (1 + f), b * (1 + f));
  return G.rgb2hex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f);
};
G.mix = (a, b, t) => { const A = G.hex2rgb(a), B = G.hex2rgb(b); return G.rgb2hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };

// ---------- Elements & roles ----------
G.ELEMENTS = {
  power:   { name: 'Power',   color: '#ff5b3a', dark: '#8a1f0e', icon: '✊' },
  agility: { name: 'Agility', color: '#3fd46a', dark: '#14652d', icon: '🌀' },
  psionic: { name: 'Psionic', color: '#3f9bff', dark: '#163f8a', icon: '🧠' },
  cosmic:  { name: 'Cosmic',  color: '#ffd23f', dark: '#8a6a0e', icon: '✴️' },
  shadow:  { name: 'Shadow',  color: '#b45cff', dark: '#4a1a7a', icon: '🌑' },
};
G.ELEM_ORDER = ['power', 'agility', 'psionic', 'cosmic', 'shadow'];
// Power > Agility > Psionic > Power ; Cosmic <-> Shadow
G.advantage = (a, d) => {
  const beats = { power: 'agility', agility: 'psionic', psionic: 'power', cosmic: 'shadow', shadow: 'cosmic' };
  if (beats[a] === d) return 1;
  if (beats[d] === a && a !== 'cosmic' && a !== 'shadow') return -1;
  return 0;
};
G.ROLES = {
  attack:  { name: 'Attack',  icon: '⚔️' },
  defense: { name: 'Defense', icon: '🛡️' },
  hp:      { name: 'HP',      icon: '❤️' },
  support: { name: 'Support', icon: '✚' },
};
G.STAT_NAMES = { hp: 'HP', atk: 'ATK', def: 'DEF', spd: 'SPD', crt: 'Crit Rate', cdmg: 'Crit Dmg', res: 'Resistance', acc: 'Accuracy' };
G.PCT_STATS = { crt: 1, cdmg: 1, res: 1, acc: 1 };

// ---------- Progression formulas ----------
G.STAR_FACTOR = [0, 0.55, 0.68, 0.83, 1.0, 1.2, 1.45];
G.maxLevel = (stars) => 10 + stars * 5;
G.xpNeed = (level) => Math.floor(30 + level * level * 6);
G.levelFactor = (level) => 1 + 0.055 * (level - 1);
G.AWAKEN_COST = [0, 15, 25, 40, 60, 90]; // X-Gene essences of the hero element, by natural stars
G.fodderXp = (inst) => Math.floor(60 * inst.stars * inst.stars + inst.level * 25 + (inst.xpTotal || 0) * 0.5);

// Base stats of a hero at a given star / level / awakening (no gear, no leader)
G.baseStats = (def, stars, level, awakened) => {
  const f = G.STAR_FACTOR[stars] * G.levelFactor(level);
  const aw = awakened ? 1.12 : 1;
  const s = {
    hp: Math.round(def.base.hp * f * aw),
    atk: Math.round(def.base.atk * f * aw),
    def: Math.round(def.base.def * f * aw),
    spd: def.base.spd + (awakened ? 8 : 0) + Math.max(0, stars - def.stars) * 2,
    crt: def.base.crt ?? 15,
    cdmg: def.base.cdmg ?? 50,
    res: def.base.res ?? 15,
    acc: def.base.acc ?? 0,
  };
  if (awakened && def.awakenBonus) for (const k in def.awakenBonus) s[k] += def.awakenBonus[k];
  return s;
};
