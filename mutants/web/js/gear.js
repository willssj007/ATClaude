'use strict';
// Gear (6 slots, sets, main stat + substats, upgrade +0..+15) and final hero stat computation.
(function () {
  G.GEAR_SETS = {
    vigor:   { name: 'Vigor',   pieces: 2, stat: 'hp%',  value: 15, color: '#5aff8a', desc: '2-set: HP +15%' },
    guard:   { name: 'Guard',   pieces: 2, stat: 'def%', value: 15, color: '#4ab0ff', desc: '2-set: DEF +15%' },
    blade:   { name: 'Blade',   pieces: 2, stat: 'crt',  value: 12, color: '#ff5a5a', desc: '2-set: Crit Rate +12%' },
    focus:   { name: 'Focus',   pieces: 2, stat: 'acc',  value: 20, color: '#c8a8ff', desc: '2-set: Accuracy +20%' },
    endure:  { name: 'Endure',  pieces: 2, stat: 'res',  value: 20, color: '#e8e8f0', desc: '2-set: Resistance +20%' },
    fury:    { name: 'Fury',    pieces: 4, stat: 'atk%', value: 35, color: '#ff8a1c', desc: '4-set: ATK +35%' },
    swift:   { name: 'Swift',   pieces: 4, stat: 'spd%', value: 25, color: '#ffe23a', desc: '4-set: SPD +25%' },
    rage:    { name: 'Rage',    pieces: 4, stat: 'cdmg', value: 40, color: '#d42a1e', desc: '4-set: Crit Damage +40%' },
    vampire: { name: 'Vampire', pieces: 4, flag: 'vampire', color: '#8a1a3a', desc: '4-set: heals 35% of damage dealt' },
    shock:   { name: 'Shock',   pieces: 4, flag: 'shock', color: '#3ac8ff', desc: '4-set: 25% chance to Stun on each hit' },
  };
  G.GEAR_SET_IDS = Object.keys(G.GEAR_SETS);
  G.RARITIES = [
    { name: 'Normal', color: '#c8c8c8' }, { name: 'Magic', color: '#5aff8a' }, { name: 'Rare', color: '#4ab0ff' },
    { name: 'Hero', color: '#c85aff' }, { name: 'Legend', color: '#ffaa2a' },
  ];
  const MAIN = {
    'atk': [15, 105], 'def': [15, 105], 'hp': [230, 1590],
    'atk%': [11, 63], 'def%': [11, 63], 'hp%': [11, 63],
    'spd': [7, 42], 'crt': [7, 58], 'cdmg': [11, 80], 'res': [12, 64], 'acc': [12, 64],
  };
  const SUB = {
    'atk': [7, 13], 'def': [7, 13], 'hp': [90, 245], 'atk%': [5, 8], 'def%': [5, 8], 'hp%': [5, 8],
    'spd': [4, 6], 'crt': [4, 6], 'cdmg': [4, 7], 'res': [4, 8], 'acc': [4, 8],
  };
  const GRADE = [0, 0.35, 0.45, 0.6, 0.72, 0.85, 1.0];
  const SLOT_MAINS = {
    1: ['atk'], 3: ['def'], 5: ['hp'],
    2: ['spd', 'atk%', 'hp%', 'def%', 'atk', 'hp', 'def'],
    4: ['crt', 'cdmg', 'atk%', 'hp%', 'def%', 'atk', 'hp', 'def'],
    6: ['acc', 'res', 'atk%', 'hp%', 'def%', 'atk', 'hp', 'def'],
  };
  const SUB_KEYS = Object.keys(SUB);
  G.UPGRADE_CHANCE = [100, 100, 95, 90, 85, 80, 70, 60, 50, 45, 40, 35, 30, 25, 20];

  G.statLabel = (k) => {
    const base = k.replace('%', '');
    return (G.STAT_NAMES[base] || base) + (k.endsWith('%') ? ' %' : '');
  };
  G.statValue = (k, v) => (k.endsWith('%') || G.PCT_STATS[k] ? `+${Math.round(v)}%` : `+${Math.round(v)}`);

  function rollSub(key, grade) { const r = SUB[key]; return Math.max(1, Math.round((r[0] + Math.random() * (r[1] - r[0])) * GRADE[grade] / (key === 'spd' ? 1 : 1))); }
  G.gearMainValue = (g) => { const r = MAIN[g.main.stat]; return Math.round((r[0] + (r[1] - r[0]) * g.level / 15) * GRADE[g.grade]); };

  G.makeGear = (opts = {}) => {
    const slot = opts.slot || G.ri(1, 6);
    const grade = opts.grade || 3;
    const rarity = opts.rarity ?? G.weighted([[0, 40], [1, 30], [2, 18], [3, 9], [4, 3]]);
    const set = opts.set || G.pick(G.GEAR_SET_IDS);
    const mainStat = opts.main || G.pick(SLOT_MAINS[slot]);
    const g = { uid: G.uid(), slot, grade, rarity, set, level: 0, main: { stat: mainStat }, subs: [], equipped: null };
    const pool = SUB_KEYS.filter((k) => k !== mainStat);
    G.shuffle(pool);
    for (let i = 0; i < rarity; i++) g.subs.push({ stat: pool[i], value: rollSub(pool[i], grade) });
    return g;
  };

  G.upgradeCost = (g) => Math.round((g.level + 1) * 90 * g.grade);
  G.upgradeGear = (g) => { // returns {ok, newSub?}
    if (g.level >= 15) return { ok: false, max: true };
    const ok = Math.random() * 100 < G.UPGRADE_CHANCE[g.level];
    if (!ok) return { ok: false };
    g.level++;
    let info = { ok: true };
    if (g.level % 3 === 0 && g.level <= 12) {
      if (g.subs.length < 4) {
        const pool = SUB_KEYS.filter((k) => k !== g.main.stat && !g.subs.some((s) => s.stat === k));
        const k = G.pick(pool);
        g.subs.push({ stat: k, value: rollSub(k, g.grade) });
        info.sub = k;
      } else {
        const s = G.pick(g.subs);
        s.value += rollSub(s.stat, g.grade);
        info.sub = s.stat; info.boost = true;
      }
      if (g.rarity < g.subs.length) g.rarity = Math.min(4, g.subs.length);
    }
    return info;
  };
  G.gearSellValue = (g) => Math.round(g.grade * g.grade * 120 + g.level * g.grade * 60 + g.rarity * 150);

  G.gearScore = (g) => {
    const w = { 'atk': 0.5, 'def': 0.5, 'hp': 0.04, 'atk%': 1, 'def%': 1, 'hp%': 1, 'spd': 1.6, 'crt': 1.2, 'cdmg': 0.9, 'res': 0.8, 'acc': 0.8 };
    let s = G.gearMainValue(g) * w[g.main.stat];
    for (const sub of g.subs) s += sub.value * w[sub.stat] * 1.5;
    return Math.round(s);
  };

  // Final stats of an owned hero instance (with gear). Returns { stats, sets: {flag:true} }
  G.heroFinalStats = (inst, gearList) => {
    const def = G.HEROES[inst.id];
    const b = G.baseStats(def, inst.stars, inst.level, inst.awakened);
    const s = Object.assign({}, b);
    const gear = gearList || G.equippedGear(inst);
    const pct = { hp: 0, atk: 0, def: 0, spd: 0 };
    const addStat = (k, v) => {
      if (k.endsWith('%')) pct[k.slice(0, -1)] += v;
      else s[k] += v;
    };
    const counts = {};
    for (const g of gear) {
      if (!g) continue;
      addStat(g.main.stat, G.gearMainValue(g));
      for (const sub of g.subs) addStat(sub.stat, sub.value);
      counts[g.set] = (counts[g.set] || 0) + 1;
    }
    const flags = {};
    const activeSets = [];
    for (const id in counts) {
      const set = G.GEAR_SETS[id];
      const n = Math.floor(counts[id] / set.pieces);
      for (let i = 0; i < n; i++) {
        activeSets.push(id);
        if (set.flag) flags[set.flag] = true;
        else addStat(set.stat, set.value);
      }
    }
    s.hp += Math.round(b.hp * pct.hp / 100);
    s.atk += Math.round(b.atk * pct.atk / 100);
    s.def += Math.round(b.def * pct.def / 100);
    s.spd += Math.round(b.spd * pct.spd / 100);
    s.crt = Math.min(100, s.crt);
    return { stats: s, base: b, sets: flags, activeSets };
  };

  G.power = (stats) => Math.round(stats.hp / 8 + stats.atk * 2.2 + stats.def * 1.8 + stats.spd * 6 + stats.crt * 4 + stats.cdmg * 2 + stats.res * 1.5 + stats.acc * 1.5);
})();
