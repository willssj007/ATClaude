'use strict';
// Campaign areas, dungeons, arena opponents: enemy generation and rewards.
(function () {
  G.AREAS = [
    { id: 'westchester', name: 'Westchester', sub: 'The Brotherhood attacks the X-Mansion', bg: 'mansion',
      pool: ['toad', 'blob', 'avalanche', 'pyro', 'morlock', 'hellfire'], boss: 'juggernaut', stars: 2, lv: [1, 12], gearF: 1.0 },
    { id: 'genosha', name: 'Genosha', sub: 'Sentinels over the mutant island', bg: 'ruins',
      pool: ['drone', 'acolyte', 'purifier', 'morlock', 'drone'], boss: 'sentinel', stars: 3, lv: [6, 22], gearF: 1.1 },
    { id: 'weaponx', name: 'Weapon X Facility', sub: 'Escape the secret laboratory', bg: 'lab',
      pool: ['purifier', 'hellfire', 'drone', 'acolyte', 'toad'], boss: 'sabretooth', stars: 4, lv: [8, 24], gearF: 1.2 },
    { id: 'hellfire', name: 'Hellfire Club', sub: 'The Inner Circle plays its hand', bg: 'hellfire',
      pool: ['hellfire', 'mystique', 'pyro', 'acolyte', 'avalanche', 'blob'], boss: 'emma', stars: 4, lv: [20, 30], gearF: 1.35 },
    { id: 'asteroid', name: 'Asteroid M', sub: 'Magneto\'s orbital fortress', bg: 'space',
      pool: ['acolyte', 'pyro', 'avalanche', 'toad', 'mystique', 'blob', 'sabretooth'], boss: 'magneto', stars: 5, lv: [15, 35], gearF: 1.5 },
    { id: 'aoa', name: 'Age of Apocalypse', sub: 'Only the strong survive', bg: 'apocalypse',
      pool: ['sinister', 'sabretooth', 'drone', 'acolyte', 'mystique', 'juggernaut'], boss: 'apocalypse', stars: 6, lv: [20, 40], gearF: 1.7 },
  ];
  G.STAGES_PER_AREA = 7;

  // Build a unit spec for an enemy
  G.enemySpec = (heroId, stars, level, opts = {}) => {
    const def = G.HEROES[heroId];
    const awakened = !!opts.awakened;
    const s = G.baseStats(def, stars, level, awakened);
    const f = opts.gearF || 1;
    const mob = opts.boss || opts.arena ? 1 : 0.8;
    s.hp = Math.round(s.hp * f * mob * (opts.hpMul || 1));
    s.atk = Math.round(s.atk * (1 + (f - 1) * 0.8) * mob * (opts.atkMul || 1));
    s.def = Math.round(s.def * (1 + (f - 1) * 0.8));
    s.spd = Math.round(s.spd + (f - 1) * 20);
    s.res += Math.round((f - 1) * 30); s.acc += Math.round((f - 1) * 30);
    return { heroId, stars, level, awakened, stats: s, boss: !!opts.boss, name: opts.boss ? G.heroDisplayName(def, awakened) : undefined };
  };

  G.campaignStage = (areaIdx, stageIdx) => {
    const A = G.AREAS[areaIdx];
    const t = stageIdx / (G.STAGES_PER_AREA - 1);
    const lv = Math.round(A.lv[0] + (A.lv[1] - A.lv[0]) * t);
    const stars = A.stars;
    const waves = [];
    for (let w = 0; w < 3; w++) {
      const lvW = Math.max(1, Math.min(G.maxLevel(stars), lv + w - 1));
      const isBoss = stageIdx === G.STAGES_PER_AREA - 1 && w === 2;
      const n = isBoss ? 2 : Math.min(4, 2 + Math.floor((stageIdx + w) / 3));
      const wave = [];
      for (let i = 0; i < n; i++) wave.push(G.enemySpec(G.pick(A.pool), stars, lvW, { gearF: A.gearF }));
      if (isBoss) wave.unshift(G.enemySpec(A.boss, stars, Math.min(G.maxLevel(stars), lv + 2),
        { gearF: A.gearF, boss: true, hpMul: 2.4, atkMul: 0.9, awakened: areaIdx >= 3 }));
      waves.push(wave);
    }
    const g = areaIdx * G.STAGES_PER_AREA + stageIdx;
    return {
      kind: 'campaign', area: areaIdx, stage: stageIdx, bg: A.bg,
      title: `${A.name} ${areaIdx + 1}-${stageIdx + 1}`,
      waves,
      rewards: () => {
        const r = { gold: Math.round(400 + g * 140 + Math.random() * 200), xp: Math.round(90 + g * 55) };
        if (Math.random() < 0.55) r.gear = [G.makeGear({ grade: G.clamp(1 + Math.floor(g / 7) + (Math.random() < 0.3 ? 1 : 0), 1, 6) })];
        if (Math.random() < 0.2) r.signals = 1;
        if (Math.random() < 0.08) r.keys = 1;
        if (Math.random() < 0.3) r.essences = { [G.pick(G.ELEM_ORDER)]: G.ri(1, 2 + Math.floor(g / 10)) };
        const prog = G.S.progress.campaign[A.id] ?? -1;
        if (stageIdx > prog) { r.crystals = (r.crystals || 0) + (stageIdx === G.STAGES_PER_AREA - 1 ? 100 : 30); r.firstClear = true; if (stageIdx === G.STAGES_PER_AREA - 1) r.keys = (r.keys || 0) + 1; }
        return r;
      },
      onWin: () => { const p = G.S.progress.campaign[A.id] ?? -1; if (stageIdx > p) G.S.progress.campaign[A.id] = stageIdx; },
      next: () => (stageIdx + 1 < G.STAGES_PER_AREA ? G.campaignStage(areaIdx, stageIdx + 1)
        : areaIdx + 1 < G.AREAS.length ? G.campaignStage(areaIdx + 1, 0) : null),
    };
  };
  G.areaUnlocked = (i) => i === 0 || (G.S.progress.campaign[G.AREAS[i - 1].id] ?? -1) >= G.STAGES_PER_AREA - 1;
  G.stageUnlocked = (a, s) => G.areaUnlocked(a) && (s === 0 || (G.S.progress.campaign[G.AREAS[a].id] ?? -1) >= s - 1);

  // ---------------- Dungeons ----------------
  G.DUNGEONS = [
    { id: 'danger', name: 'Danger Room', sub: 'Drops gear. Higher floors give better gear.', bg: 'danger', floors: 10, boss: 'sentinel', pool: ['drone', 'drone', 'purifier'] },
    { id: 'genelab', name: 'X-Gene Lab', sub: 'Drops X-Gene essences used to awaken mutants.', bg: 'genelab', floors: 10, boss: 'sinister', pool: null },
    { id: 'vault', name: 'Hellfire Vault', sub: 'Lots of gold and XP for your team.', bg: 'vault', floors: 10, boss: 'emma', pool: ['hellfire', 'hellfire', 'mystique'] },
  ];
  G.dungeonStage = (dIdx, floor, element) => {
    const D = G.DUNGEONS[dIdx];
    const stars = G.clamp(2 + Math.floor(floor / 2), 2, 6);
    const lv = Math.min(G.maxLevel(stars), 5 + floor * 4);
    const gearF = 1 + floor * 0.09;
    let pool = D.pool;
    if (!pool) pool = G.SUMMONABLE.filter((id) => G.HEROES[id].element === element && G.HEROES[id].stars <= 4);
    const waves = [];
    for (let w = 0; w < 3; w++) {
      const wave = [];
      const boss = w === 2;
      const n = boss ? 2 : 3 + (floor >= 6 ? 1 : 0);
      for (let i = 0; i < n; i++) wave.push(G.enemySpec(G.pick(pool), stars, lv, { gearF }));
      if (boss) wave.unshift(G.enemySpec(D.boss, stars, Math.min(G.maxLevel(stars), lv + 2), { gearF, boss: true, hpMul: 2.5, atkMul: 0.9, awakened: floor >= 7 }));
      waves.push(wave);
    }
    return {
      kind: 'dungeon', dungeon: dIdx, floor, element, bg: D.bg,
      title: `${D.name} B${floor}` + (element ? ` (${G.ELEMENTS[element].name})` : ''),
      waves,
      rewards: () => {
        const r = { gold: Math.round(500 + floor * 250), xp: Math.round(120 + floor * 110) };
        if (D.id === 'danger') {
          const n = Math.random() < 0.4 ? 2 : 1;
          r.gear = [];
          for (let i = 0; i < n; i++) {
            const grade = G.clamp(Math.floor(2 + floor * 0.42 + Math.random() * 1.2), 1, 6);
            const rarity = G.weighted([[0, Math.max(5, 40 - floor * 4)], [1, 30], [2, 18 + floor], [3, 8 + floor * 1.5], [4, 2 + floor * 1.2]]);
            r.gear.push(G.makeGear({ grade, rarity }));
          }
        } else if (D.id === 'genelab') {
          r.essences = { [element]: G.ri(3, 6) + floor * 2 };
          if (Math.random() < 0.25) r.essences[G.pick(G.ELEM_ORDER)] = (r.essences[G.pick(G.ELEM_ORDER)] || 0) + G.ri(1, 3);
        } else if (D.id === 'vault') {
          r.gold = Math.round(r.gold * 3.5); r.xp = Math.round(r.xp * 2.2);
          if (Math.random() < 0.25) r.signals = G.ri(1, 2);
        }
        if (Math.random() < 0.05 + floor * 0.01) r.keys = 1;
        const best = G.S.progress.dungeons[D.id] || 0;
        if (floor > best) { r.crystals = 20 + floor * 5; r.firstClear = true; }
        return r;
      },
      onWin: () => { const b = G.S.progress.dungeons[D.id] || 0; if (floor > b) G.S.progress.dungeons[D.id] = floor; },
      next: () => (floor < D.floors ? G.dungeonStage(dIdx, floor + 1, element) : null),
    };
  };
  G.floorUnlocked = (dIdx, floor) => floor <= (G.S.progress.dungeons[G.DUNGEONS[dIdx].id] || 0) + 1;

  // ---------------- Arena ----------------
  const ARENA_NAMES = ['Cerebro Sim #', 'Danger Room Bot #', 'Hologram Squad #', 'Shi\'ar Champion #', 'Morlock Crew #', 'Hellfire Team #', 'Acolyte Cell #', 'Mojoverse Show #'];
  G.makeArenaOpponents = () => {
    const team = G.teamHeroes();
    const avgPower = team.length ? team.reduce((s, h) => s + G.heroPower(h), 0) / team.length : 800;
    const avgStars = team.length ? Math.round(team.reduce((s, h) => s + h.stars, 0) / team.length) : 3;
    const res = [];
    for (let i = 0; i < 3; i++) {
      const diff = [0.8, 1.0, 1.2][i];
      const stars = G.clamp(avgStars + (i === 2 ? 1 : 0) - (i === 0 ? 1 : 0), 1, 6);
      const ids = G.shuffle(G.SUMMONABLE.filter((id) => G.HEROES[id].stars >= 3).slice()).slice(0, 4);
      const level = G.maxLevel(stars) - G.ri(0, 5);
      const specs = ids.map((id) => G.enemySpec(id, stars, level, { gearF: 1, arena: true }));
      // scale to the power target
      const p = specs.reduce((s, sp) => s + G.power(sp.stats), 0) / specs.length;
      const k = (avgPower * diff) / p;
      for (const sp of specs) { sp.stats.hp = Math.round(sp.stats.hp * k); sp.stats.atk = Math.round(sp.stats.atk * Math.sqrt(k)); sp.stats.def = Math.round(sp.stats.def * Math.sqrt(k)); }
      const leaderDef = G.HEROES[ids.find((id) => G.HEROES[id].leader) || ids[0]];
      res.push({ name: G.pick(ARENA_NAMES) + G.ri(10, 99), diff, specs, power: Math.round(avgPower * diff * 4), leader: leaderDef.leader || null,
        reward: { crystals: [10, 15, 25][i], gold: [800, 1200, 1800][i], rating: [8, 14, 22][i] } });
    }
    return res;
  };
  G.arenaStage = (opp) => ({
    kind: 'arena', bg: 'danger', title: `Arena vs ${opp.name}`, waves: [opp.specs], enemyLeader: opp.leader,
    rewards: () => ({ crystals: opp.reward.crystals, gold: opp.reward.gold, xp: 0 }),
    onWin: () => { G.S.arena.rating += opp.reward.rating; G.S.arena.wins++; G.S.arena.opponents = null; },
    onLose: () => { G.S.arena.rating = Math.max(0, G.S.arena.rating - 10); G.S.arena.losses++; },
    next: () => null, noRepeat: true,
  });
})();
