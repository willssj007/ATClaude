'use strict';
// Player profile, save/load (localStorage), hero instances, rewards.
(function () {
  const KEY = 'cerebro_wars_save_v1';

  function newHero(id, stars, level = 1) {
    const def = G.HEROES[id];
    return { uid: G.uid(), id, stars: stars || def.stars, level, xp: 0, awakened: false, gear: [null, null, null, null, null, null], locked: false, isNew: true };
  }
  G.newHero = newHero;

  function freshState() {
    const st = {
      v: 1, created: Date.now(),
      gold: 20000, crystals: 300, keys: 10, signals: 15,
      essences: { power: 0, agility: 0, psionic: 0, cosmic: 0, shadow: 0 },
      heroes: [], gear: [], team: [],
      progress: { campaign: {}, dungeons: {} },
      arena: { rating: 1000, wins: 0, losses: 0, opponents: null },
      pity: 0, summons: 0,
      index: {},
      settings: { sound: true, speed: 1, auto: false, repeat: false },
      stats: { battles: 0, wins: 0 },
      tutorial: true,
    };
    const starters = [['cyclops', 4], ['colossus', 3], ['iceman', 3], ['angel', 3]];
    for (const [id, s] of starters) { const h = newHero(id, s, 1); h.isNew = false; st.heroes.push(h); st.index[id] = true; }
    st.team = st.heroes.map((h) => h.uid);
    // a few starter gear pieces
    for (let slot = 1; slot <= 6; slot++) st.gear.push(G.makeGear({ slot, grade: 2, rarity: 1, set: slot <= 4 ? 'fury' : 'vigor' }));
    return st;
  }

  G.load = () => {
    let st = null;
    try { const raw = localStorage.getItem(KEY); if (raw) st = JSON.parse(raw); } catch (e) { st = null; }
    G.S = st && st.v === 1 ? migrate(st) : freshState();
    G.save();
  };
  function migrate(st) {
    const f = freshState();
    for (const k in f) if (st[k] === undefined) st[k] = f[k];
    st.settings = Object.assign(f.settings, st.settings || {});
    st.heroes = st.heroes.filter((h) => G.HEROES[h.id]);
    return st;
  }
  G.save = () => { try { localStorage.setItem(KEY, JSON.stringify(G.S)); } catch (e) { /* storage full or unavailable */ } };
  G.exportSave = () => btoa(unescape(encodeURIComponent(JSON.stringify(G.S))));
  G.importSave = (code) => { const st = JSON.parse(decodeURIComponent(escape(atob(code.trim())))); if (st.v !== 1) throw new Error('bad save'); G.S = migrate(st); G.save(); };
  G.resetSave = () => { G.S = freshState(); G.save(); };

  G.hero = (uid) => G.S.heroes.find((h) => h.uid === uid);
  G.gearById = (uid) => G.S.gear.find((g) => g.uid === uid);
  G.equippedGear = (inst) => inst.gear.map((u) => (u ? G.gearById(u) : null));
  G.heroPower = (inst) => G.power(G.heroFinalStats(inst).stats);
  G.teamHeroes = () => G.S.team.map(G.hero).filter(Boolean);

  G.addHero = (id, stars) => {
    const h = newHero(id, stars);
    G.S.heroes.push(h);
    G.S.index[id] = true;
    return h;
  };
  G.removeHero = (uid) => {
    const h = G.hero(uid);
    if (!h) return;
    for (const gu of h.gear) if (gu) { const g = G.gearById(gu); if (g) g.equipped = null; }
    G.S.heroes = G.S.heroes.filter((x) => x.uid !== uid);
    G.S.team = G.S.team.filter((x) => x !== uid);
  };

  // Give XP to a hero; returns levels gained
  G.giveXp = (inst, xp) => {
    const max = G.maxLevel(inst.stars);
    let gained = 0;
    inst.xpTotal = (inst.xpTotal || 0) + xp;
    if (inst.level >= max) return 0;
    inst.xp += xp;
    while (inst.level < max && inst.xp >= G.xpNeed(inst.level)) { inst.xp -= G.xpNeed(inst.level); inst.level++; gained++; }
    if (inst.level >= max) inst.xp = 0;
    return gained;
  };

  G.equip = (inst, gear) => {
    const slot = gear.slot - 1;
    if (gear.equipped) { const prev = G.hero(gear.equipped); if (prev) prev.gear[gear.slot - 1] = null; }
    const old = inst.gear[slot];
    if (old) { const og = G.gearById(old); if (og) og.equipped = null; }
    inst.gear[slot] = gear.uid; gear.equipped = inst.uid;
  };
  G.unequip = (inst, slot) => {
    const u = inst.gear[slot];
    if (!u) return;
    const g = G.gearById(u); if (g) g.equipped = null;
    inst.gear[slot] = null;
  };

  G.canEvolve = (inst) => inst.stars < 6 && inst.level >= G.maxLevel(inst.stars);
  G.canAwaken = (inst) => !inst.awakened && G.S.essences[G.HEROES[inst.id].element] >= G.AWAKEN_COST[G.HEROES[inst.id].stars];

  G.grantRewards = (r) => {
    if (r.gold) G.S.gold += r.gold;
    if (r.crystals) G.S.crystals += r.crystals;
    if (r.keys) G.S.keys += r.keys;
    if (r.signals) G.S.signals += r.signals;
    if (r.essences) for (const k in r.essences) G.S.essences[k] += r.essences[k];
    if (r.gear) for (const g of r.gear) G.S.gear.push(g);
    if (r.heroes) for (const h of r.heroes) { G.S.heroes.push(h); G.S.index[h.id] = true; }
  };
})();
