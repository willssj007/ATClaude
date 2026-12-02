'use strict';
// All menu screens (DOM). G.go(screen, params) navigates.
(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const app = () => $('#app');
  const stack = [];
  let current = null;

  // ---------- small components ----------
  const starsHtml = (n, aw) => `<span class="stars ${aw ? 'aw' : ''}">${'★'.repeat(n)}</span>`;
  const egem = (el) => G.elIcon(el, 'sm');
  const cur = (icon, n, cls = '') => `<span class="pill ${cls}"><i>${icon}</i><b>${G.fmt(n)}</b></span>`;
  G.ICON = { gold: G.svg('gold'), crystals: G.svg('crystal'), keys: G.svg('key'), signals: G.svg('signal'), ess: G.svg('dna'), xp: G.svg('xp') };

  function animCanvas(heroId, aw, scale = 2, cls = '') {
    const [, , cw, ch] = G.SPRITE.crop;
    return `<canvas class="anim ${cls}" data-hero="${heroId}" data-aw="${aw ? 1 : 0}" width="${cw * 2}" height="${ch * 2}" style="--sc:${scale}"></canvas>`;
  }
  let animFrame = 0;
  function drawAnims(root = document) {
    for (const c of $$('canvas.anim', root)) {
      const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
      const pose = c.dataset.pose || (animFrame % 2 ? 'idle1' : 'idle0');
      ctx.clearRect(0, 0, c.width, c.height);
      const [sx, sy, sw, sh] = G.SPRITE.crop;
      ctx.drawImage(G.sprite(c.dataset.hero, c.dataset.aw === '1', pose), sx, sy, sw, sh, 0, 0, c.width, c.height);
    }
  }
  setInterval(() => { animFrame++; drawAnims(); }, 480);

  function heroCard(h, opts = {}) {
    const def = G.HEROES[h.id];
    const inTeam = G.S.team.includes(h.uid);
    return `<div class="hcard r${h.stars} el-${def.element} ${opts.sel ? 'sel' : ''} ${opts.dim ? 'dim' : ''}" data-uid="${h.uid}">
      <img class="pix" src="${G.portraitURL(h.id, h.awakened)}" alt="">
      <div class="hc-top">${egem(def.element)}<span class="hc-lv">${h.level}</span></div>
      <div class="hc-tags">${h.isNew ? '<span class="newtag">NEW</span>' : ''}${inTeam && opts.showTeam !== false ? '<span class="teamtag">TEAM</span>' : ''}${h.locked ? `<span class="locktag">${G.svg('lock')}</span>` : ''}</div>
      <div class="hc-bot">${starsHtml(h.stars, h.awakened)}</div>
      ${opts.label ? `<div class="hc-label">${opts.label}</div>` : ''}
    </div>`;
  }
  G.heroCard = heroCard;

  function topbar(title, back = true) {
    const S = G.S;
    return `<header class="topbar">
      ${back ? `<button class="iconbtn back" data-act="back">${G.svg('back')}</button>` : '<div class="brand"><span class="brand-x">X</span><div><b>CEREBRO WARS</b><small>X-Men squad</small></div></div>'}
      ${title ? `<div class="title">${title}</div>` : ''}
      <div class="curs">${cur(G.ICON.gold, S.gold)}${cur(G.ICON.crystals, S.crystals)}${cur(G.ICON.keys, S.keys)}${cur(G.ICON.signals, S.signals)}</div>
    </header>`;
  }
  function toast(msg, cls = '') {
    const t = document.createElement('div'); t.className = 'toast ' + cls; t.innerHTML = msg;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('out'), 1800); setTimeout(() => t.remove(), 2300);
  }
  G.toast = toast;
  function modal(html, onClick) {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="panel">${html}</div>`;
    document.body.appendChild(m);
    m.addEventListener('click', (e) => {
      if (e.target === m) { m.remove(); return; }
      const a = e.target.closest('[data-m]');
      if (a && onClick) onClick(a.dataset.m, a, () => m.remove(), m);
    });
    drawAnims(m);
    return m;
  }
  function confirmBox(text, yes, onYes) {
    modal(`<p>${text}</p><div class="row"><button class="btn" data-m="no">Cancel</button><button class="btn primary" data-m="yes">${yes}</button></div>`,
      (a, el, close) => { close(); if (a === 'yes') onYes(); });
  }

  // ---------- navigation ----------
  G.go = (name, params = {}, opts = {}) => {
    if (current && !opts.replace && !opts.noPush) stack.push(current);
    current = { name, params };
    render();
  };
  G.back = () => {
    const prev = stack.pop();
    current = prev || { name: 'home', params: {} };
    render();
  };
  G.refresh = () => render();
  function render() {
    const fn = SCREENS[current.name];
    const root = app();
    root.className = 'screen-' + current.name;
    root.innerHTML = `<div class="screen">${fn.html(current.params)}</div>`;
    root.onclick = (e) => {
      const a = e.target.closest('[data-act]');
      if (!a) return;
      if (a.dataset.act === 'back') { G.sfx('click'); G.back(); return; }
      if (fn.act) fn.act(a.dataset.act, a, current.params, e);
    };
    if (fn.after) fn.after(current.params, root);
    drawAnims(root);
    G.save();
  }
  window.__back = () => {
    if ($('.modal')) { $('.modal').remove(); return true; }
    if (G.activeBattle) { G.activeBattle.showPause(); return true; }
    if (current && current.name !== 'home') { G.back(); return true; }
    return false;
  };

  // ---------- screens ----------
  const SCREENS = {};

  SCREENS.home = {
    html() {
      const team = G.teamHeroes();
      const S = G.S;
      const newCount = S.heroes.filter((h) => h.isNew).length;
      const ai = Math.max(0, G.AREAS.findIndex((a, i) => G.areaUnlocked(i) && !(i + 1 < G.AREAS.length && G.areaUnlocked(i + 1))));
      const A = G.AREAS[ai]; const prog = (S.progress.campaign[A.id] ?? -1) + 1;
      const power = team.reduce((s, h) => s + G.heroPower(h), 0);
      const order = [team[2], team[0], team[1], team[3]];
      return `${topbar('', false)}
      <div class="home">
        <section class="showcase" style="background-image:url(${homeBg()})">
          <div class="pads">${order.map((h, i) => h ? `<div class="pad ${h === team[0] ? 'lead' : ''}" style="--d:${i * 0.15}s">${animCanvas(h.id, h.awakened, 2)}<div class="pad-ring"></div>
            <div class="pad-name">${h === team[0] ? G.svg('crown', 'crown') : ''}${G.esc(G.heroDisplayName(G.HEROES[h.id], h.awakened))}</div></div>` : '<div class="pad empty"><div class="pad-ring"></div></div>').join('')}</div>
          <div class="team-power"><small>TEAM POWER</small><b>${G.fmt(power)}</b></div>
        </section>
        <section class="hub">
          <button class="card-play" data-act="campaign">
            <div class="cp-text"><small>CAMPAIGN · AREA ${ai + 1}</small><b>${A.name}</b>
              <div class="cp-bar"><div style="width:${prog / G.STAGES_PER_AREA * 100}%"></div></div><span>${prog}/${G.STAGES_PER_AREA} stages</span></div>
            <span class="cp-go">${G.svg('play')}</span>
          </button>
          <div class="hub-row">
            <button class="card-mode m-dungeon" data-act="dungeons">${G.svg('tower')}<b>Dungeons</b><small>Gear · X-Gene · Gold</small></button>
            <button class="card-mode m-arena" data-act="arena">${G.svg('trophy')}<b>Arena</b><small>Rating ${S.arena.rating}</small></button>
          </div>
          <button class="card-summon" data-act="summon"><span class="cs-orb">${G.svg('cerebro')}</span><div><b>Cerebro</b><small>Summon new mutants</small></div>
            <span class="cs-keys">${G.ICON.keys}${S.keys}</span></button>
        </section>
      </div>
      <nav class="dock">
        <button data-act="roster">${G.svg('users')}<span>Mutants</span>${newCount ? `<i class="dot">${newCount}</i>` : ''}</button>
        <button data-act="gear">${G.svg('shield')}<span>Gear</span></button>
        <button data-act="shop">${G.svg('bag')}<span>Shop</span></button>
        <button data-act="settings">${G.svg('cog')}<span>Settings</span></button>
      </nav>`;
    },
    act(a) { G.sfx('click'); G.go(a); },
    after() {
      if (G.S.tutorial) {
        G.S.tutorial = false; G.save();
        modal(`<h2>Welcome to the X-Men!</h2>
          <p>Professor X needs you to assemble a team of mutants.</p>
          <ul class="tut"><li><b>Cerebro</b>: summon new mutants with ${G.ICON.keys} Cerebro Keys or ${G.ICON.signals} Signals.</li>
          <li><b>Campaign</b>: fight in 4 vs 4 turn-based battles. The faster mutant (SPD) acts first.</li>
          <li><b>Elements</b>: <span style="color:${G.ELEMENTS.power.color}">Power</span> › <span style="color:${G.ELEMENTS.agility.color}">Agility</span> › <span style="color:${G.ELEMENTS.psionic.color}">Psionic</span> › <span style="color:${G.ELEMENTS.power.color}">Power</span>. <span style="color:${G.ELEMENTS.cosmic.color}">Cosmic</span> and <span style="color:${G.ELEMENTS.shadow.color}">Shadow</span> are strong against each other.</li>
          <li><b>AUTO</b> lets the AI fight for you. Use x2 / x3 to speed up battles.</li>
          <li>Equip <b>Gear</b>, level up, evolve and awaken your mutants to grow stronger.</li></ul>
          <p>You start with 10 Cerebro Keys. Go summon some mutants!</p>
          <button class="btn primary" data-m="ok">Let's go</button>`, (a, el, close) => close());
      }
    },
  };
  let homeBgUrl = null;
  function homeBg() {
    if (homeBgUrl) return homeBgUrl;
    const src = G.bgCanvas('mansion');
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    homeBgUrl = c.toDataURL();
    return homeBgUrl;
  }

  // ----- Campaign -----
  SCREENS.campaign = {
    html(p) {
      const sel = p.area ?? Math.max(0, G.AREAS.findIndex((a, i) => G.areaUnlocked(i) && !(G.areaUnlocked(i + 1) && i + 1 < G.AREAS.length)));
      p.area = sel;
      const A = G.AREAS[sel];
      const prog = G.S.progress.campaign[A.id] ?? -1;
      return `${topbar('Campaign')}
      <div class="split">
        <div class="side-list">${G.AREAS.map((a, i) => {
          const ok = G.areaUnlocked(i); const pr = G.S.progress.campaign[a.id] ?? -1;
          return `<button class="area ${i === sel ? 'sel' : ''} ${ok ? '' : 'locked'}" data-act="${ok ? 'area' : ''}" data-i="${i}">
            <b>${i + 1}. ${a.name}</b><small>${ok ? `${pr + 1}/${G.STAGES_PER_AREA} cleared` : `${G.svg('lock')} Clear the previous area`}</small>${ok ? `<i class="abar"><i style="width:${(pr + 1) / G.STAGES_PER_AREA * 100}%"></i></i>` : ''}</button>`;
        }).join('')}</div>
        <div class="area-main" style="background-image:url(${bgUrl(A.bg)})">
          <div class="area-head"><h2>${A.name}</h2><p>${A.sub}</p></div>
          <div class="stage-path">${Array.from({ length: G.STAGES_PER_AREA }, (_, s) => {
            const ok = G.stageUnlocked(sel, s); const done = prog >= s; const boss = s === G.STAGES_PER_AREA - 1;
            return `<button class="stage ${done ? 'done' : ''} ${ok ? '' : 'locked'} ${boss ? 'boss' : ''}" data-act="${ok ? 'stage' : ''}" data-s="${s}">
              ${boss ? `<img class="pix" src="${G.portraitURL(A.boss, sel >= 3)}">` : `<span>${s + 1}</span>`}${done ? `<i class="chk">${G.svg('check')}</i>` : ''}${ok ? '' : `<i class="lk">${G.svg('lock')}</i>`}</button>`;
          }).join('<span class="path-dot"></span>')}</div>
          <div class="area-foot"><span class="muted">Enemies</span> ${[...new Set(A.pool)].map((id) => `<img class="pix mini" title="${G.HEROES[id].name}" src="${G.portraitURL(id, false, true)}">`).join('')}
            · Boss: <b>${G.HEROES[A.boss].name}</b></div>
        </div>
      </div>`;
    },
    act(a, el, p) {
      G.sfx('click');
      if (a === 'area') { p.area = +el.dataset.i; G.refresh(); }
      if (a === 'stage') G.go('prep', { make: () => G.campaignStage(p.area, +el.dataset.s) });
    },
  };
  const bgUrls = {};
  function bgUrl(name) {
    if (!bgUrls[name]) { const src = G.bgCanvas(name); const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); bgUrls[name] = c.toDataURL(); }
    return bgUrls[name];
  }

  // ----- Battle preparation -----
  SCREENS.prep = {
    html(p) {
      if (!p.stage) p.stage = p.make();
      const st = p.stage;
      const team = G.teamHeroes();
      const leader = team[0] ? G.HEROES[team[0].id].leader : null;
      const enemyIds = [];
      st.waves.forEach((w) => w.forEach((s) => { if (!enemyIds.some((e) => e.heroId === s.heroId && e.boss === s.boss)) enemyIds.push(s); }));
      const sortBy = p.sort || 'power';
      const list = sortedHeroes(sortBy);
      return `${topbar(st.title)}
      <div class="prep">
        <div class="prep-top">
          <div class="enemies"><div class="lbl">Enemies · ${st.waves.length} wave${st.waves.length > 1 ? 's' : ''}</div>
            <div class="erow">${enemyIds.map((s) => `<div class="eprev ${s.boss ? 'boss' : ''}">${egem(G.HEROES[s.heroId].element)}<img class="pix" src="${G.portraitURL(s.heroId, s.awakened, true)}"><small>${s.boss ? 'BOSS' : 'Lv' + s.level}</small></div>`).join('')}</div>
          </div>
          <div class="teamslots">
            ${[0, 1, 2, 3].map((i) => { const h = team[i]; return `<div class="slot ${i === 0 ? 'leader' : ''}" data-act="${h ? 'unslot' : ''}" data-i="${i}">
              ${h ? `${animCanvas(h.id, h.awakened, 2)}<div class="slot-lv">${starsHtml(h.stars, h.awakened)} Lv${h.level}</div>` : '<span class="empty">+</span>'}
              ${i === 0 ? `<div class="crown-tag">${G.svg('crown')} LEADER</div>` : ''}</div>`; }).join('')}
          </div>
          <div class="prep-go">
            <div class="leader-skill">${leader ? `${G.svg('crown', 'crown')} Leader: <b>${G.STAT_NAMES[leader.stat]} +${leader.pct}%</b>` : '<span class="muted">No leader skill</span>'}</div>
            <div class="power">Team power <b>${G.fmt(team.reduce((s, h) => s + G.heroPower(h), 0))}</b></div>
            <button class="btn primary big" data-act="start" ${team.length ? '' : 'disabled'}>${G.svg('swords')} Battle</button>
          </div>
        </div>
        <div class="sortbar"><span>Tap a mutant to add or remove it. The first slot is the leader.</span>
          <span class="sorts">${['power', 'stars', 'level', 'element'].map((k) => `<button class="chip ${sortBy === k ? 'on' : ''}" data-act="sort" data-k="${k}">${k}</button>`).join('')}</span></div>
        <div class="grid">${list.map((h) => heroCard(h, { sel: G.S.team.includes(h.uid), showTeam: false })).join('')}</div>
      </div>`;
    },
    act(a, el, p) {
      if (a === 'sort') { p.sort = el.dataset.k; G.refresh(); return; }
      if (a === 'unslot') { G.S.team.splice(+el.dataset.i, 1); G.sfx('click'); G.refresh(); return; }
      if (a === 'start') { G.sfx('click'); startBattle(p.stage, p); return; }
    },
    after(p, root) {
      $$('.grid .hcard', root).forEach((c) => c.onclick = () => {
        const uid = c.dataset.uid;
        const i = G.S.team.indexOf(uid);
        if (i >= 0) G.S.team.splice(i, 1);
        else if (G.S.team.length < 4) G.S.team.push(uid);
        else { toast('Team is full (4 mutants)'); return; }
        G.sfx('click'); G.refresh();
      });
    },
  };
  function sortedHeroes(sortBy) {
    const arr = G.S.heroes.slice();
    const pw = new Map(arr.map((h) => [h.uid, G.heroPower(h)]));
    const cmp = {
      power: (a, b) => pw.get(b.uid) - pw.get(a.uid),
      stars: (a, b) => b.stars - a.stars || b.level - a.level || pw.get(b.uid) - pw.get(a.uid),
      level: (a, b) => b.level - a.level || b.stars - a.stars,
      element: (a, b) => G.ELEM_ORDER.indexOf(G.HEROES[a.id].element) - G.ELEM_ORDER.indexOf(G.HEROES[b.id].element) || b.stars - a.stars,
      new: (a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) || b.stars - a.stars || b.level - a.level,
    }[sortBy] || ((a, b) => 0);
    return arr.sort(cmp);
  }

  // ----- Battle -----
  function teamSpecs() {
    return G.teamHeroes().map((h) => {
      const f = G.heroFinalStats(h);
      return { heroId: h.id, stars: h.stars, level: h.level, awakened: h.awakened, stats: f.stats, gearSets: f.sets, instUid: h.uid };
    });
  }
  function startBattle(stage, prepParams) {
    const team = G.teamHeroes();
    if (!team.length) return;
    const root = app();
    root.className = 'screen-battle';
    root.onclick = null;
    root.innerHTML = '<div id="battle-root"></div>';
    const leader = G.HEROES[team[0].id].leader;
    const bv = new G.BattleView($('#battle-root'), stage, teamSpecs(), {
      leader,
      onEnd: (res) => { G.activeBattle = null; finishBattle(stage, res, prepParams); },
    });
    G.activeBattle = bv;
    bv.run();
  }
  function finishBattle(stage, res, prepParams) {
    if (res.aborted) { if (stage.onLose) stage.onLose(); G.save(); current = { name: 'prep', params: prepParams }; render(); return; }
    G.S.stats.battles++;
    const team = G.teamHeroes();
    let rewards = {};
    const xpInfo = [];
    if (res.won) {
      G.S.stats.wins++;
      rewards = stage.rewards();
      G.grantRewards(rewards);
      if (stage.onWin) stage.onWin();
      for (const h of team) {
        const before = h.level;
        const gained = G.giveXp(h, rewards.xp || 0);
        xpInfo.push({ h, before, gained });
      }
    } else if (stage.onLose) stage.onLose();
    G.save();
    const next = res.won && stage.next ? stage.next() : null;
    const repeat = G.S.settings.repeat && !stage.noRepeat;
    const root = app();
    root.className = 'screen-results';
    root.innerHTML = `<div class="results ${res.won ? 'win' : 'lose'}" style="background-image:url(${bgUrl(stage.bg)})">
      <div class="res-panel">
        <h1>${res.won ? 'VICTORY' : 'DEFEAT'}</h1>
        <div class="res-sub">${G.esc(stage.title)}</div>
        ${res.won ? `<div class="rewards">${rewardList(rewards)}</div>
        <div class="xprow">${xpInfo.map(({ h, gained }) => `<div class="xph">${animCanvas(h.id, h.awakened, 1.2)}<small>Lv${h.level}${gained ? ' <b class="up">▲' + gained + '</b>' : ''}</small>
          <div class="xpbar"><div style="width:${h.level >= G.maxLevel(h.stars) ? 100 : Math.round(h.xp / G.xpNeed(h.level) * 100)}%"></div></div>${h.level >= G.maxLevel(h.stars) ? '<small class="max">MAX</small>' : ''}</div>`).join('')}</div>`
          : `<p class="muted">Tips: level up and evolve your mutants, equip better gear, and use element advantages.</p>`}
        <div class="row">
          <button class="btn" data-act="exit">Exit</button>
          ${stage.noRepeat ? '' : `<button class="btn" data-act="replay">${G.svg('refresh')} Replay</button>`}
          ${next ? `<button class="btn primary" data-act="next">Next ${G.svg('play')}</button>` : ''}
        </div>
        ${stage.noRepeat ? '' : `<label class="repeat"><input type="checkbox" ${repeat ? 'checked' : ''} data-act="repeat"> Auto-repeat (uses AUTO)</label>`}
        <div class="repeat-count"></div>
      </div></div>`;
    if (xpInfo.some((x) => x.gained)) setTimeout(() => G.sfx('levelup'), 400);
    drawAnims(root);
    let timer = null;
    const replay = () => { const st = stage.kind === 'campaign' ? G.campaignStage(stage.area, stage.stage) : stage.kind === 'dungeon' ? G.dungeonStage(stage.dungeon, stage.floor, stage.element) : stage; prepParams.stage = st; startBattle(st, prepParams); };
    root.onclick = (e) => {
      const a = e.target.closest('[data-act]'); if (!a) return;
      const act = a.dataset.act;
      if (act === 'repeat') { G.S.settings.repeat = a.checked; if (a.checked) { G.S.settings.auto = true; } G.save(); if (!a.checked && timer) { clearInterval(timer); $('.repeat-count').textContent = ''; } return; }
      if (timer) clearInterval(timer);
      G.sfx('click');
      if (act === 'exit') { current = { name: 'prep', params: prepParams }; prepParams.stage = null; if (stage.kind === 'arena') { current = { name: 'arena', params: {} }; } render(); }
      if (act === 'replay') replay();
      if (act === 'next') { prepParams.stage = next; prepParams.make = () => next; current = { name: 'prep', params: prepParams }; render(); }
    };
    if (repeat && res.won) {
      let n = 3; const rc = $('.repeat-count'); rc.textContent = `Replaying in ${n}…`;
      timer = setInterval(() => { n--; if (n <= 0) { clearInterval(timer); G.S.settings.auto = true; replay(); } else rc.textContent = `Replaying in ${n}…`; }, 1000);
    }
  }
  function rewardList(r) {
    const items = [];
    if (r.gold) items.push(`<div class="rw">${G.ICON.gold}<b>${G.fmt(r.gold)}</b><small>Gold</small></div>`);
    if (r.xp) items.push(`<div class="rw">${G.ICON.xp}<b>${G.fmt(r.xp)}</b><small>XP</small></div>`);
    if (r.crystals) items.push(`<div class="rw">${G.ICON.crystals}<b>${r.crystals}</b><small>${r.firstClear ? 'First clear!' : 'Crystals'}</small></div>`);
    if (r.keys) items.push(`<div class="rw">${G.ICON.keys}<b>${r.keys}</b><small>Cerebro Key</small></div>`);
    if (r.signals) items.push(`<div class="rw">${G.ICON.signals}<b>${r.signals}</b><small>Signal</small></div>`);
    if (r.essences) for (const k in r.essences) items.push(`<div class="rw">${G.ICON.ess}<b>${r.essences[k]}</b><small style="color:${G.ELEMENTS[k].color}">${G.ELEMENTS[k].name} X-Gene</small></div>`);
    if (r.gear) for (const g of r.gear) items.push(`<div class="rw gearrw">${gearIcon(g)}<small style="color:${G.RARITIES[g.rarity].color}">${G.GEAR_SETS[g.set].name} (${g.slot})</small></div>`);
    return items.join('');
  }

  // ----- Roster -----
  SCREENS.roster = {
    html(p) {
      const tab = p.tab || 'mine';
      const sortBy = p.sort || 'new';
      let body;
      if (tab === 'mine') {
        let list = sortedHeroes(sortBy);
        if (p.el) list = list.filter((h) => G.HEROES[h.id].element === p.el);
        body = `<div class="sortbar"><span class="sorts">${['new', 'power', 'stars', 'level', 'element'].map((k) => `<button class="chip ${sortBy === k ? 'on' : ''}" data-act="sort" data-k="${k}">${k}</button>`).join('')}</span>
          <span class="sorts">${G.ELEM_ORDER.map((e) => `<button class="chip ${p.el === e ? 'on' : ''}" data-act="el" data-k="${e}">${egem(e)}</button>`).join('')}</span></div>
          <div class="grid">${list.map((h) => heroCard(h)).join('')}</div>`;
      } else {
        const ids = G.SUMMONABLE.slice().sort((a, b) => G.HEROES[b].stars - G.HEROES[a].stars);
        body = `<div class="grid index">${ids.map((id) => {
          const d = G.HEROES[id]; const known = G.S.index[id];
          return `<div class="hcard r${d.stars} el-${d.element} ${known ? '' : 'unknown'}" data-act="${known ? 'info' : ''}" data-id="${id}"><img class="pix" src="${G.portraitURL(id, false)}">
            <div class="hc-top">${egem(d.element)}</div><div class="hc-bot">${starsHtml(d.stars)}</div><div class="hc-label">${known ? d.name : '???'}</div></div>`;
        }).join('')}</div>`;
      }
      const known = Object.keys(G.S.index).filter((k) => G.SUMMONABLE.includes(k)).length;
      return `${topbar('Mutants')}
        <div class="tabs"><button class="tab ${tab === 'mine' ? 'on' : ''}" data-act="tab" data-k="mine">My Mutants (${G.S.heroes.length})</button>
        <button class="tab ${tab === 'index' ? 'on' : ''}" data-act="tab" data-k="index">Mutant Index (${known}/${G.SUMMONABLE.length})</button></div>
        <div class="scroll">${body}</div>`;
    },
    act(a, el, p) {
      if (a === 'tab') { p.tab = el.dataset.k; G.refresh(); }
      if (a === 'sort') { p.sort = el.dataset.k; G.refresh(); }
      if (a === 'el') { p.el = p.el === el.dataset.k ? null : el.dataset.k; G.refresh(); }
      if (a === 'info') showHeroInfo(el.dataset.id);
    },
    after(p, root) {
      $$('.grid:not(.index) .hcard', root).forEach((c) => c.onclick = () => { G.sfx('click'); G.go('hero', { uid: c.dataset.uid }); });
    },
  };
  function showHeroInfo(id) {
    const d = G.HEROES[id];
    modal(`<div class="info-head">${animCanvas(id, false, 2)}${d.awakeLook ? animCanvas(id, true, 2) : ''}<div><h2>${d.name}</h2>${starsHtml(d.stars)} ${egem(d.element)} ${G.ELEMENTS[d.element].name} · ${G.ROLES[d.role].name}
      ${d.awakenName ? `<div class="muted">Awakens into: <b>${d.awakenName}</b></div>` : ''}</div></div>
      <p class="bio">${G.esc(d.bio || '')}</p>${skillsHtml(d)}<button class="btn" data-m="close">Close</button>`, (a, el, close) => close());
  }
  function skillsHtml(d) {
    return `<div class="skills">${d.skills.map((s) => `<div class="skill"><div class="sk-h"><span class="sk-ico" style="--c:${G.ELEMENTS[d.element].color}">${s.passive ? 'P' : ['I', 'II', 'III'][s.idx]}</span><b>${G.esc(s.name)}</b>${s.passive ? ' <span class="muted">(Passive)</span>' : s.cd ? ` <span class="muted">(Cooldown ${s.cd})</span>` : ''}</div><div class="sk-d">${G.esc(s.desc)}</div></div>`).join('')}
      ${d.leader ? `<div class="skill leader"><b>${G.svg('crown', 'crown')} Leader Skill</b> — ${G.STAT_NAMES[d.leader.stat]} +${d.leader.pct}% for all allies</div>` : ''}</div>`;
  }

  // ----- Hero detail -----
  SCREENS.hero = {
    html(p) {
      const h = G.hero(p.uid);
      if (!h) return `${topbar('Mutant')}<p>Not found</p>`;
      if (h.isNew) { h.isNew = false; }
      const d = G.HEROES[h.id];
      const f = G.heroFinalStats(h);
      const tab = p.tab || 'stats';
      const max = G.maxLevel(h.stars);
      const xpPct = h.level >= max ? 100 : Math.round(h.xp / G.xpNeed(h.level) * 100);
      const statRow = (k) => { const b = f.base[k], v = f.stats[k]; const pct = G.PCT_STATS[k] ? '%' : ''; return `<div class="st"><span>${G.STAT_NAMES[k]}</span><b>${G.fmt(b)}${pct}</b>${v - b > 0 ? `<i>+${G.fmt(v - b)}${pct}</i>` : '<i></i>'}</div>`; };
      let body = '';
      if (tab === 'stats') {
        body = `<div class="stats">${['hp', 'atk', 'def', 'spd', 'crt', 'cdmg', 'res', 'acc'].map(statRow).join('')}</div>
          ${f.activeSets.length ? `<div class="sets">Sets: ${f.activeSets.map((s) => `<span class="setchip" style="--c:${G.GEAR_SETS[s].color}">${G.GEAR_SETS[s].name}</span>`).join('')}</div>` : ''}
          <p class="bio">${G.esc(d.bio || '')}</p>`;
      } else if (tab === 'skills') body = skillsHtml(d);
      else if (tab === 'gear') {
        const eq = G.equippedGear(h);
        body = `<div class="gearslots">${[1, 2, 3, 4, 5, 6].map((s) => { const g = eq[s - 1]; return `<button class="gslot" data-act="gslot" data-s="${s}">${g ? gearIcon(g) : `<span class="gempty">${s}</span>`}</button>`; }).join('')}</div>
          <div class="gear-actions"><button class="btn" data-act="autogear">Auto-equip best</button><button class="btn" data-act="ungear">Unequip all</button></div>
          <div class="muted small">Tap a slot to choose gear. Sets: 2 pieces (Vigor, Guard, Blade, Focus, Endure) or 4 pieces (Fury, Swift, Rage, Vampire, Shock).</div>`;
      } else if (tab === 'upgrade') {
        const cost = G.AWAKEN_COST[d.stars];
        const have = G.S.essences[d.element];
        body = `<div class="upg">
          <div class="upg-box"><h3>Power Up</h3><p>Feed other mutants to gain XP.</p><button class="btn" data-act="feed" ${h.level >= max ? 'disabled' : ''}>Select food</button></div>
          <div class="upg-box"><h3>Evolve ${starsHtml(Math.min(6, h.stars + 1))}</h3><p>${h.stars >= 6 ? 'Max stars reached.' : `Needs max level (${max}) and ${h.stars} mutants of ${h.stars}★ or more. Cost ${G.ICON.gold} ${G.fmt(h.stars * 2500)}.`}</p>
            <button class="btn" data-act="evolve" ${G.canEvolve(h) ? '' : 'disabled'}>Evolve</button></div>
          <div class="upg-box"><h3>Awaken${d.awakenName ? ` → ${d.awakenName}` : ''}</h3><p>${h.awakened ? 'Already awakened.' : `Costs ${G.ICON.ess} ${cost} <span style="color:${G.ELEMENTS[d.element].color}">${G.ELEMENTS[d.element].name}</span> X-Gene (you have ${have}). +12% HP/ATK/DEF, +8 SPD, new look.`}</p>
            <button class="btn" data-act="awaken" ${G.canAwaken(h) ? '' : 'disabled'}>Awaken</button></div>
          <div class="upg-box"><h3>Other</h3><button class="btn" data-act="lock">${G.svg('lock')} ${h.locked ? 'Unlock' : 'Lock'}</button>
            <button class="btn danger" data-act="release" ${h.locked ? 'disabled' : ''}>Release (+${G.fmt(releaseValue(h))} ${G.ICON.gold})</button></div></div>`;
      }
      return `${topbar(G.esc(G.heroDisplayName(d, h.awakened)))}
      <div class="hero-detail el-${d.element}">
        <div class="hd-left">
          <div class="hd-sprite" data-act="pose">${animCanvas(h.id, h.awakened, 4, 'big')}</div>
          <div class="hd-name"><b>${G.esc(G.heroDisplayName(d, h.awakened))}</b>${h.awakened ? `<small>${d.name}</small>` : ''}</div>
          <div>${starsHtml(h.stars, h.awakened)} ${egem(d.element)} <span class="muted">${G.ELEMENTS[d.element].name} · ${G.ROLES[d.role].name}</span></div>
          <div class="lvl">Lv ${h.level}/${max}<div class="xpbar"><div style="width:${xpPct}%"></div></div></div>
          <div class="power">Power <b>${G.fmt(G.power(f.stats))}</b></div>
        </div>
        <div class="hd-right">
          <div class="tabs">${['stats', 'skills', 'gear', 'upgrade'].map((t) => `<button class="tab ${tab === t ? 'on' : ''}" data-act="tab" data-k="${t}">${t}</button>`).join('')}</div>
          <div class="scroll">${body}</div>
        </div>
      </div>`;
    },
    act(a, el, p) {
      const h = G.hero(p.uid); if (!h) return;
      G.sfx('click');
      if (a === 'tab') { p.tab = el.dataset.k; G.refresh(); }
      if (a === 'pose') { const c = $('canvas.big'); const poses = ['attack', 'cast', 'hit', 'idle0']; c.dataset.pose = poses[(poses.indexOf(c.dataset.pose) + 1) % poses.length]; drawAnims(); setTimeout(() => { delete c.dataset.pose; }, 900); }
      if (a === 'gslot') pickGear(h, +el.dataset.s);
      if (a === 'autogear') { autoEquip(h); G.refresh(); }
      if (a === 'ungear') { for (let i = 0; i < 6; i++) G.unequip(h, i); G.refresh(); }
      if (a === 'feed') pickFood(h);
      if (a === 'evolve') pickEvolve(h);
      if (a === 'awaken') {
        const d = G.HEROES[h.id];
        confirmBox(`Awaken ${d.name}${d.awakenName ? ` into <b>${d.awakenName}</b>` : ''} for ${G.AWAKEN_COST[d.stars]} X-Gene?`, 'Awaken', () => {
          G.S.essences[d.element] -= G.AWAKEN_COST[d.stars]; h.awakened = true; G.save();
          revealAnim([h], 'AWAKENED!').then(() => G.refresh());
        });
      }
      if (a === 'lock') { h.locked = !h.locked; G.refresh(); }
      if (a === 'release') confirmBox(`Release ${G.HEROES[h.id].name}? Its gear goes back to your inventory.`, 'Release', () => { G.S.gold += releaseValue(h); G.removeHero(h.uid); G.save(); G.back(); });
    },
  };
  const releaseValue = (h) => 150 * h.stars * h.stars + h.level * 20;

  function autoEquip(h) {
    const role = G.HEROES[h.id].role;
    const w = {
      attack: { 'atk%': 3, atk: 1, crt: 3, cdmg: 2.5, spd: 3, 'hp%': 0.8, 'def%': 0.4, hp: 0.02, def: 0.2, acc: 0.6, res: 0.4 },
      defense: { 'def%': 3, def: 1, spd: 3, 'hp%': 1.5, hp: 0.04, res: 1, acc: 0.6, 'atk%': 0.5, atk: 0.2, crt: 0.5, cdmg: 0.4 },
      hp: { 'hp%': 3, hp: 0.06, spd: 3, 'def%': 1.5, def: 0.5, res: 1, acc: 0.8, 'atk%': 0.6, crt: 0.6, cdmg: 0.4, atk: 0.2 },
      support: { spd: 4, 'hp%': 2, 'def%': 1.6, res: 1.5, acc: 1.5, hp: 0.04, def: 0.5, 'atk%': 0.6, atk: 0.2, crt: 0.4, cdmg: 0.3 },
    }[role];
    const score = (g) => w[g.main.stat] * G.gearMainValue(g) + g.subs.reduce((s, x) => s + w[x.stat] * x.value, 0) + g.grade * 2;
    for (let slot = 1; slot <= 6; slot++) {
      const cands = G.S.gear.filter((g) => g.slot === slot && (!g.equipped || g.equipped === h.uid));
      if (!cands.length) continue;
      cands.sort((a, b) => score(b) - score(a));
      G.equip(h, cands[0]);
    }
    G.save(); toast('Best available gear equipped');
  }

  function gearIcon(g) {
    const set = G.GEAR_SETS[g.set];
    return `<span class="gicon r${g.rarity}" style="--c:${set.color}"><span class="gslotn">${g.slot}</span><span class="gset">${set.name.slice(0, 2)}</span>${g.level ? `<span class="glvl">+${g.level}</span>` : ''}<span class="gstars">${'★'.repeat(g.grade)}</span></span>`;
  }
  function gearDetail(g) {
    const set = G.GEAR_SETS[g.set];
    const owner = g.equipped ? G.hero(g.equipped) : null;
    return `<div class="gdetail"><div class="gd-head">${gearIcon(g)}<div><b style="color:${G.RARITIES[g.rarity].color}">${G.RARITIES[g.rarity].name} ${set.name} Gear (${g.slot})</b>
      <div class="muted">${'★'.repeat(g.grade)} · +${g.level}${owner ? ` · on ${G.esc(G.heroDisplayName(G.HEROES[owner.id], owner.awakened))}` : ''}</div></div></div>
      <div class="gmain">${G.statLabel(g.main.stat)} <b>${G.statValue(g.main.stat, G.gearMainValue(g))}</b></div>
      ${g.subs.map((s) => `<div class="gsub">${G.statLabel(s.stat)} <b>${G.statValue(s.stat, s.value)}</b></div>`).join('')}
      <div class="gsetdesc" style="color:${set.color}">${set.desc}</div></div>`;
  }
  G.gearIcon = gearIcon;

  function pickGear(h, slot) {
    const eqUid = h.gear[slot - 1];
    const list = G.S.gear.filter((g) => g.slot === slot).sort((a, b) => (b.uid === eqUid) - (a.uid === eqUid) || G.gearScore(b) - G.gearScore(a));
    const m = modal(`<h2>Slot ${slot}</h2><div class="gpick">${list.length ? list.map((g) => `<div class="gpick-item ${g.uid === eqUid ? 'cur' : ''}" data-m="pick" data-g="${g.uid}">${gearDetail(g)}</div>`).join('') : '<p class="muted">No gear for this slot yet. Clear the Danger Room!</p>'}</div>
      <div class="row">${eqUid ? '<button class="btn" data-m="unequip">Unequip</button>' : ''}<button class="btn" data-m="close">Close</button></div>`,
    (a, el, close) => {
      if (a === 'close') close();
      if (a === 'unequip') { G.unequip(h, slot - 1); close(); G.refresh(); }
      if (a === 'pick') { const g = G.gearById(el.dataset.g); if (g.uid !== eqUid) { G.equip(h, g); G.sfx('buff'); } close(); G.refresh(); }
    });
    m.classList.add('wide');
  }

  function pickFood(h) {
    const cands = G.S.heroes.filter((x) => x.uid !== h.uid && !x.locked && !G.S.team.includes(x.uid)).sort((a, b) => a.stars - b.stars || a.level - b.level);
    const sel = new Set();
    const xp = () => [...sel].reduce((s, u) => s + G.fodderXp(G.hero(u)), 0);
    const cost = () => [...sel].reduce((s, u) => s + 200 * G.hero(u).stars, 0);
    const m = modal(`<h2>Power Up ${G.esc(G.HEROES[h.id].name)}</h2><p class="muted">Locked mutants and team members are not shown.</p>
      <div class="grid small">${cands.map((x) => heroCard(x, { showTeam: false })).join('') || '<p class="muted">No available mutants.</p>'}</div>
      <div class="feedinfo"></div><div class="row"><button class="btn" data-m="close">Cancel</button><button class="btn primary" data-m="go">Power Up</button></div>`,
    (a, el, close) => {
      if (a === 'close') close();
      if (a === 'go') {
        if (!sel.size) return;
        if (G.S.gold < cost()) { toast('Not enough gold'); return; }
        G.S.gold -= cost();
        const gained = G.giveXp(h, xp());
        for (const u of sel) G.removeHero(u);
        close(); G.save(); G.sfx('levelup'); toast(`+${G.fmt(xp())} XP${gained ? ` · Level ${h.level}!` : ''}`); G.refresh();
      }
    });
    m.classList.add('wide');
    const upd = () => { $('.feedinfo', m).innerHTML = `Selected ${sel.size} · XP <b>+${G.fmt(xp())}</b> · Cost ${G.ICON.gold} ${G.fmt(cost())}`; };
    $$('.hcard', m).forEach((c) => c.onclick = () => { const u = c.dataset.uid; if (sel.has(u)) sel.delete(u); else sel.add(u); c.classList.toggle('sel'); upd(); });
    upd();
  }

  function pickEvolve(h) {
    const need = h.stars;
    const cands = G.S.heroes.filter((x) => x.uid !== h.uid && !x.locked && !G.S.team.includes(x.uid) && x.stars >= h.stars).sort((a, b) => a.stars - b.stars || a.level - b.level);
    const sel = new Set();
    const gold = h.stars * 2500;
    const m = modal(`<h2>Evolve to ${h.stars + 1}★</h2><p>Select ${need} mutant${need > 1 ? 's' : ''} of ${h.stars}★ or more. Cost ${G.ICON.gold} ${G.fmt(gold)}.</p>
      <div class="grid small">${cands.map((x) => heroCard(x, { showTeam: false })).join('') || '<p class="muted">Not enough mutants. Summon more with Signals (Recruit Scan).</p>'}</div>
      <div class="row"><button class="btn" data-m="close">Cancel</button><button class="btn primary" data-m="go">Evolve</button></div>`,
    (a, el, close) => {
      if (a === 'close') close();
      if (a === 'go') {
        if (sel.size !== need) { toast(`Select exactly ${need}`); return; }
        if (G.S.gold < gold) { toast('Not enough gold'); return; }
        G.S.gold -= gold;
        for (const u of sel) G.removeHero(u);
        h.stars++; h.level = 1; h.xp = 0;
        close(); G.save();
        revealAnim([h], 'EVOLVED!').then(() => G.refresh());
      }
    });
    m.classList.add('wide');
    $$('.hcard', m).forEach((c) => c.onclick = () => { const u = c.dataset.uid; if (sel.has(u)) { sel.delete(u); c.classList.remove('sel'); } else if (sel.size < need) { sel.add(u); c.classList.add('sel'); } });
  }

  // ----- Summon (Cerebro) -----
  const RECRUIT_RATES = [[1, 48], [2, 36], [3, 15], [4, 1]];
  const CEREBRO_RATES = [[3, 72], [4, 23.5], [5, 4.5]];
  const PITY = 40;
  function rollSummon(kind) {
    let stars;
    if (kind === 'cerebro') {
      G.S.pity++;
      stars = G.S.pity >= PITY ? 5 : G.weighted(CEREBRO_RATES);
      if (stars === 5) G.S.pity = 0;
    } else stars = G.weighted(RECRUIT_RATES);
    const pool = G.heroesByStars(stars);
    const id = G.pick(pool);
    G.S.summons++;
    return G.addHero(id, stars);
  }
  SCREENS.summon = {
    html() {
      const S = G.S;
      return `${topbar('Cerebro')}
      <div class="summon">
        <canvas class="cerebro-canvas"></canvas>
        <div class="summon-panel">
          <div class="scard recruit"><h3>${G.ICON.signals} Recruit Scan</h3><p>1★ – 3★ mutants (1% chance of 4★). Great food for evolving.</p>
            <div class="row"><button class="btn" data-act="s" data-k="recruit" data-n="1" ${S.signals >= 1 ? '' : 'disabled'}>x1 · ${G.ICON.signals}1</button>
            <button class="btn" data-act="s" data-k="recruit" data-n="10" ${S.signals >= 10 ? '' : 'disabled'}>x10 · ${G.ICON.signals}10</button></div></div>
          <div class="scard cerebro"><h3>${G.svg('cerebro')} Cerebro Scan</h3><p>3★ – 5★ mutants. 5★ rate 4.5%. Guaranteed 5★ in <b>${PITY - S.pity}</b> scans.</p>
            <div class="row"><button class="btn primary" data-act="s" data-k="cerebro" data-n="1" ${S.keys >= 1 || S.crystals >= 100 ? '' : 'disabled'}>x1 · ${S.keys >= 1 ? G.ICON.keys + '1' : G.ICON.crystals + '100'}</button>
            <button class="btn primary" data-act="s" data-k="cerebro" data-n="10" ${S.keys >= 10 || S.crystals >= 1000 ? '' : 'disabled'}>x10 · ${S.keys >= 10 ? G.ICON.keys + '10' : G.ICON.crystals + '1000'}</button></div></div>
          <div class="rates muted">Rates — Recruit: 1★ 48% · 2★ 36% · 3★ 15% · 4★ 1% &nbsp;|&nbsp; Cerebro: 3★ 72% · 4★ 23.5% · 5★ 4.5%</div>
        </div>
      </div>`;
    },
    after(p, root) { cerebroIdle($('.cerebro-canvas', root)); },
    act(a, el) {
      if (a !== 's') return;
      const kind = el.dataset.k, n = +el.dataset.n;
      const S = G.S;
      if (kind === 'recruit') { if (S.signals < n) return; S.signals -= n; }
      else { if (S.keys >= n) S.keys -= n; else if (S.crystals >= 100 * n) S.crystals -= 100 * n; else return; }
      const res = [];
      for (let i = 0; i < n; i++) res.push(rollSummon(kind));
      G.save();
      summonAnim(res, kind).then(() => G.refresh());
    },
  };
  let cerebroRaf = null;
  function cerebroIdle(c) {
    cancelAnimationFrame(cerebroRaf);
    const draw = (t) => {
      if (!document.body.contains(c)) return;
      const r = c.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
      drawCerebro(c.getContext('2d'), c.width, c.height, t / 1000, 0);
      cerebroRaf = requestAnimationFrame(draw);
    };
    cerebroRaf = requestAnimationFrame(draw);
  }
  function drawCerebro(x, w, h, t, intensity, color = '#5ab8ff') {
    x.setTransform(1, 0, 0, 1, 0, 0);
    const g = x.createRadialGradient(w / 2, h * 0.55, 10, w / 2, h * 0.55, Math.max(w, h) * 0.7);
    g.addColorStop(0, '#0a2a4a'); g.addColorStop(1, '#02060e');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.55, R = Math.min(w, h) * 0.42;
    x.strokeStyle = '#1a4a7a'; x.lineWidth = 1;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI; x.beginPath(); x.ellipse(cx, cy, R * Math.abs(Math.cos(a + t * 0.1)), R, 0, Math.PI, Math.PI * 2); x.stroke(); }
    for (let j = 1; j < 6; j++) { x.beginPath(); x.ellipse(cx, cy, R * Math.sin(j / 6 * Math.PI / 2 + 0.1), R * 0.15, 0, 0, Math.PI * 2); }
    for (let j = 1; j < 6; j++) { const yy = cy - R * j / 6; const rr = Math.sqrt(Math.max(0, R * R - (cy - yy) * (cy - yy))); x.beginPath(); x.ellipse(cx, yy, rr, rr * 0.12, 0, 0, Math.PI * 2); x.stroke(); }
    x.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4 + intensity * 6; k++) {
      const ph = ((t * (0.5 + intensity) + k / 4) % 1);
      x.strokeStyle = color; x.globalAlpha = (1 - ph) * (0.5 + intensity * 0.5); x.lineWidth = 2 + intensity * 3;
      x.beginPath(); x.ellipse(cx, cy + 20, ph * R * 1.4, ph * R * 0.35, 0, 0, Math.PI * 2); x.stroke();
    }
    x.globalAlpha = 1;
    const cg = x.createRadialGradient(cx, cy - R * 0.2, 2, cx, cy - R * 0.2, R * (0.25 + intensity * 0.6));
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.3, color); cg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = cg; x.beginPath(); x.arc(cx, cy - R * 0.2, R * (0.25 + intensity * 0.6), 0, 7); x.fill();
    x.globalCompositeOperation = 'source-over';
    // helmet silhouette
    x.fillStyle = '#0a1420'; x.fillRect(cx - 40, cy + R * 0.55, 80, 14); x.fillRect(cx - 12, cy + R * 0.45, 24, 14);
  }

  function summonAnim(heroes, kind) {
    return new Promise((resolve) => {
      const ov = document.createElement('div'); ov.className = 'summon-ov';
      ov.innerHTML = '<canvas></canvas><div class="sres"></div><div class="tapcont hidden">Tap to continue</div>';
      document.body.appendChild(ov);
      const c = $('canvas', ov); const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = innerWidth * dpr; c.height = innerHeight * dpr;
      const best = Math.max(...heroes.map((h) => h.stars));
      const col = best >= 5 ? '#ffd23f' : best >= 4 ? '#c85aff' : '#5ab8ff';
      const t0 = performance.now();
      G.sfx('summon');
      let done = false;
      const frame = (now) => {
        if (done) return;
        const t = (now - t0) / 1000;
        const inten = Math.min(1, t / 1.4);
        drawCerebro(c.getContext('2d'), c.width, c.height, t * 2, inten, t > 0.9 ? col : '#5ab8ff');
        if (t < 1.6) requestAnimationFrame(frame);
        else { done = true; reveal(); }
      };
      requestAnimationFrame(frame);
      const reveal = () => {
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        setTimeout(() => drawCerebro(x, c.width, c.height, 3, 0.2, col), 120);
        const box = $('.sres', ov);
        if (heroes.length === 1) {
          const h = heroes[0], d = G.HEROES[h.id];
          box.innerHTML = `<div class="reveal one el-${d.element}"><div class="pillar" style="--c:${G.ELEMENTS[d.element].color}"></div>${animCanvas(h.id, false, 5, 'rv')}
            <div class="rv-name">${d.name}</div><div class="rv-stars">${starsHtml(h.stars)}</div><div class="rv-el">${egem(d.element)} ${G.ELEMENTS[d.element].name} · ${G.ROLES[d.role].name}</div></div>`;
        } else {
          box.innerHTML = `<div class="reveal many">${heroes.map((h, i) => `<div class="rcard el-${G.HEROES[h.id].element} s${h.stars}" style="animation-delay:${i * 0.12}s"><img class="pix" src="${G.portraitURL(h.id, false)}">${starsHtml(h.stars)}<small>${G.HEROES[h.id].name}</small></div>`).join('')}</div>`;
        }
        drawAnims(ov);
        G.sfx(best >= 5 ? 'reveal' : best >= 4 ? 'victory' : 'levelup');
        setTimeout(() => { $('.tapcont', ov).classList.remove('hidden'); ov.onclick = () => { ov.remove(); resolve(); }; }, 600);
      };
    });
  }
  function revealAnim(heroes, label) {
    return new Promise((resolve) => {
      const ov = document.createElement('div'); ov.className = 'summon-ov';
      const h = heroes[0], d = G.HEROES[h.id];
      ov.innerHTML = `<div class="sres"><div class="reveal one el-${d.element}"><div class="pillar" style="--c:${G.ELEMENTS[d.element].color}"></div>${animCanvas(h.id, h.awakened, 5, 'rv')}
        <div class="rv-label">${label}</div><div class="rv-name">${G.esc(G.heroDisplayName(d, h.awakened))}</div><div class="rv-stars">${starsHtml(h.stars, h.awakened)}</div></div></div><div class="tapcont">Tap to continue</div>`;
      document.body.appendChild(ov); drawAnims(ov); G.sfx('reveal');
      setTimeout(() => { ov.onclick = () => { ov.remove(); resolve(); }; }, 500);
    });
  }

  // ----- Gear inventory -----
  SCREENS.gear = {
    html(p) {
      let list = G.S.gear.slice();
      if (p.slot) list = list.filter((g) => g.slot === p.slot);
      if (p.set) list = list.filter((g) => g.set === p.set);
      if (p.free) list = list.filter((g) => !g.equipped);
      list.sort((a, b) => b.grade - a.grade || b.level - a.level || b.rarity - a.rarity);
      const sel = p.sel ? G.gearById(p.sel) : null;
      return `${topbar('Gear')}
      <div class="split gearscr">
        <div class="gear-main">
          <div class="sortbar"><span class="sorts">${[1, 2, 3, 4, 5, 6].map((s) => `<button class="chip ${p.slot === s ? 'on' : ''}" data-act="slot" data-k="${s}">${s}</button>`).join('')}
            <button class="chip ${p.free ? 'on' : ''}" data-act="free">Unequipped</button></span>
            <span class="sorts">${G.GEAR_SET_IDS.map((s) => `<button class="chip ${p.set === s ? 'on' : ''}" data-act="set" data-k="${s}" style="color:${G.GEAR_SETS[s].color}">${G.GEAR_SETS[s].name}</button>`).join('')}</span></div>
          <div class="ggrid">${list.map((g) => `<button class="gcell ${sel && sel.uid === g.uid ? 'sel' : ''} ${g.equipped ? 'eq' : ''}" data-act="sel" data-g="${g.uid}">${gearIcon(g)}</button>`).join('') || '<p class="muted">No gear. Clear the Danger Room to find some.</p>'}</div>
          <div class="muted small">${G.S.gear.length} pieces · <button class="link" data-act="sellbulk">Sell all unequipped 1-2★ normal/magic</button></div>
        </div>
        <div class="gear-side">${sel ? `${gearDetail(sel)}
          <div class="row"><button class="btn primary" data-act="up" ${sel.level >= 15 ? 'disabled' : ''}>Upgrade +${sel.level + 1} · ${G.ICON.gold}${G.fmt(G.upgradeCost(sel))} (${G.UPGRADE_CHANCE[Math.min(14, sel.level)]}%)</button></div>
          <div class="row"><button class="btn danger" data-act="sell" ${sel.equipped ? 'disabled' : ''}>Sell · ${G.ICON.gold}${G.fmt(G.gearSellValue(sel))}</button></div>`
          : '<p class="muted">Select a piece of gear to see details, upgrade or sell it.<br><br>Upgrading adds a sub-stat or boosts one every 3 levels (+3, +6, +9, +12).</p>'}</div>
      </div>`;
    },
    act(a, el, p) {
      G.sfx('click');
      if (a === 'slot') { p.slot = p.slot === +el.dataset.k ? null : +el.dataset.k; G.refresh(); }
      if (a === 'set') { p.set = p.set === el.dataset.k ? null : el.dataset.k; G.refresh(); }
      if (a === 'free') { p.free = !p.free; G.refresh(); }
      if (a === 'sel') { p.sel = el.dataset.g; G.refresh(); }
      if (a === 'up') {
        const g = G.gearById(p.sel); const cost = G.upgradeCost(g);
        if (G.S.gold < cost) { toast('Not enough gold'); return; }
        G.S.gold -= cost;
        const r = G.upgradeGear(g);
        if (r.ok) { G.sfx('buff'); toast(`Success! +${g.level}${r.sub ? ` · ${G.statLabel(r.sub)} ${r.boost ? 'boosted' : 'added'}` : ''}`, 'good'); }
        else { G.sfx('debuff'); toast('Upgrade failed', 'bad'); }
        G.refresh();
      }
      if (a === 'sell') { const g = G.gearById(p.sel); if (g.equipped) return; G.S.gold += G.gearSellValue(g); G.S.gear = G.S.gear.filter((x) => x !== g); p.sel = null; G.refresh(); }
      if (a === 'sellbulk') {
        const junk = G.S.gear.filter((g) => !g.equipped && g.grade <= 2 && g.rarity <= 1 && g.level === 0);
        if (!junk.length) { toast('Nothing to sell'); return; }
        confirmBox(`Sell ${junk.length} pieces for ${G.fmt(junk.reduce((s, g) => s + G.gearSellValue(g), 0))} gold?`, 'Sell', () => {
          G.S.gold += junk.reduce((s, g) => s + G.gearSellValue(g), 0); G.S.gear = G.S.gear.filter((g) => !junk.includes(g)); G.refresh();
        });
      }
    },
  };

  // ----- Dungeons -----
  SCREENS.dungeons = {
    html(p) {
      const sel = p.d ?? 0; p.d = sel;
      const D = G.DUNGEONS[sel];
      const el = p.el || 'power';
      const best = G.S.progress.dungeons[D.id] || 0;
      return `${topbar('Dungeons')}
      <div class="split">
        <div class="side-list">${G.DUNGEONS.map((d, i) => `<button class="area ${i === sel ? 'sel' : ''}" data-act="d" data-i="${i}"><b>${d.name}</b><small>${d.sub}</small></button>`).join('')}
          <div class="ess">${G.ELEM_ORDER.map((e) => `<span>${egem(e)} ${G.S.essences[e]}</span>`).join('')}<div class="muted small">X-Gene essences</div></div></div>
        <div class="area-main" style="background-image:url(${bgUrl(D.bg)})">
          <div class="area-head"><h2>${D.name}</h2><p>${D.sub} Boss: <b>${G.HEROES[D.boss].name}</b>.</p>
          ${D.id === 'genelab' ? `<div class="sorts">${G.ELEM_ORDER.map((e) => `<button class="chip ${el === e ? 'on' : ''}" data-act="el" data-k="${e}">${egem(e)} ${G.ELEMENTS[e].name}</button>`).join('')}</div>` : ''}</div>
          <div class="floors">${Array.from({ length: D.floors }, (_, i) => { const f = i + 1; const ok = G.floorUnlocked(sel, f); return `<button class="floor ${f <= best ? 'done' : ''} ${ok ? '' : 'locked'}" data-act="${ok ? 'floor' : ''}" data-f="${f}"><b>B${f}</b>${f <= best ? `<i class="chk">${G.svg('check')}</i>` : ok ? '' : `<i class="lk">${G.svg('lock')}</i>`}</button>`; }).join('')}</div>
        </div>
      </div>`;
    },
    act(a, el, p) {
      G.sfx('click');
      if (a === 'd') { p.d = +el.dataset.i; G.refresh(); }
      if (a === 'el') { p.el = el.dataset.k; G.refresh(); }
      if (a === 'floor') { const f = +el.dataset.f, d = p.d, e = p.el || 'power'; G.go('prep', { make: () => G.dungeonStage(d, f, G.DUNGEONS[d].id === 'genelab' ? e : null) }); }
    },
  };

  // ----- Arena -----
  SCREENS.arena = {
    html() {
      const A = G.S.arena;
      if (!A.opponents) { A.opponents = G.makeArenaOpponents(); G.save(); }
      return `${topbar('Arena')}
      <div class="arena">
        <div class="arena-head"><div>Rating <b>${A.rating}</b></div><div class="muted">${A.wins} wins · ${A.losses} losses</div><button class="btn" data-act="refresh">${G.svg('refresh')} New opponents</button></div>
        <div class="opps">${A.opponents.map((o, i) => `<div class="opp"><div class="opp-h"><b>${G.esc(o.name)}</b><span class="muted">${['Easy', 'Normal', 'Hard'][i]}</span></div>
          <div class="opp-team">${o.specs.map((s) => `<div class="eprev">${egem(G.HEROES[s.heroId].element)}<img class="pix" src="${G.portraitURL(s.heroId, false, true)}"><small>${'★'.repeat(s.stars)}</small></div>`).join('')}</div>
          <div class="muted small">Reward: ${G.ICON.crystals}${o.reward.crystals} · ${G.ICON.gold}${G.fmt(o.reward.gold)} · +${o.reward.rating} rating</div>
          <button class="btn primary" data-act="fight" data-i="${i}">Fight</button></div>`).join('')}</div>
      </div>`;
    },
    act(a, el) {
      G.sfx('click');
      if (a === 'refresh') { G.S.arena.opponents = G.makeArenaOpponents(); G.refresh(); }
      if (a === 'fight') { const o = G.S.arena.opponents[+el.dataset.i]; G.go('prep', { make: () => G.arenaStage(o) }); }
    },
  };

  // ----- Shop -----
  const SHOP = [
    { id: 'key', name: 'Cerebro Key', icon: G.ICON.keys, price: 90, give: { keys: 1 } },
    { id: 'key10', name: '10 Cerebro Keys', icon: G.ICON.keys, price: 850, give: { keys: 10 } },
    { id: 'sig', name: '5 Signals', icon: G.ICON.signals, price: 40, give: { signals: 5 } },
    { id: 'sig30', name: '30 Signals', icon: G.ICON.signals, price: 200, give: { signals: 30 } },
    { id: 'gold', name: '20,000 Gold', icon: G.ICON.gold, price: 60, give: { gold: 20000 } },
    { id: 'gold2', name: '120,000 Gold', icon: G.ICON.gold, price: 300, give: { gold: 120000 } },
    { id: 'ess', name: '20 X-Gene (random element)', icon: G.ICON.ess, price: 80, give: { essRandom: 20 } },
    { id: 'gearbox', name: 'Gear Box (5★, Hero+)', icon: G.svg('gift'), price: 150, give: { gearBox: true } },
  ];
  SCREENS.shop = {
    html() {
      return `${topbar('Shop')}
      <div class="shop">${SHOP.map((s) => `<div class="shopitem"><i class="shop-ic">${s.icon}</i><b>${s.name}</b><button class="btn primary" data-act="buy" data-id="${s.id}" ${G.S.crystals >= s.price ? '' : 'disabled'}>${G.ICON.crystals} ${s.price}</button></div>`).join('')}</div>
      <p class="muted center">Earn crystals by clearing stages for the first time, climbing dungeons and winning in the Arena.</p>`;
    },
    act(a, el) {
      if (a !== 'buy') return;
      const s = SHOP.find((x) => x.id === el.dataset.id);
      if (G.S.crystals < s.price) return;
      G.S.crystals -= s.price;
      const r = Object.assign({}, s.give);
      if (r.essRandom) { r.essences = { [G.pick(G.ELEM_ORDER)]: r.essRandom }; delete r.essRandom; }
      if (r.gearBox) { r.gear = [G.makeGear({ grade: 5, rarity: G.ri(3, 4) })]; delete r.gearBox; }
      G.grantRewards(r); G.sfx('buff');
      toast(`Bought ${s.name}${r.essences ? ` (${G.ELEMENTS[Object.keys(r.essences)[0]].name})` : ''}`, 'good');
      G.refresh();
    },
  };

  // ----- Settings -----
  SCREENS.settings = {
    html() {
      const S = G.S;
      return `${topbar('Settings')}
      <div class="settings">
        <div class="setrow"><span>Sound effects</span><button class="btn" data-act="sound">${S.settings.sound ? 'On' : 'Off'}</button></div>
        <div class="setrow"><span>Backup your progress</span><button class="btn" data-act="export">Export save</button><button class="btn" data-act="import">Import save</button></div>
        <div class="setrow"><span>Start over</span><button class="btn danger" data-act="reset">Reset game</button></div>
        <div class="setrow muted">Battles: ${S.stats.battles} · Wins: ${S.stats.wins} · Summons: ${S.summons}</div>
        <p class="muted small">X-Men: Cerebro Wars — a personal fan game. X-Men characters belong to Marvel. Not for distribution.</p>
      </div>`;
    },
    act(a) {
      G.sfx('click');
      if (a === 'sound') { G.S.settings.sound = !G.S.settings.sound; G.refresh(); }
      if (a === 'export') {
        const code = G.exportSave();
        const m = modal(`<h2>Export save</h2><p class="muted">Copy this code somewhere safe.</p><textarea class="savecode" readonly>${code}</textarea>
          <div class="row"><button class="btn" data-m="copy">Copy</button><button class="btn" data-m="close">Close</button></div>`, (x, el, close) => {
          if (x === 'close') close();
          if (x === 'copy') { const ta = $('.savecode', m); ta.select(); try { navigator.clipboard.writeText(code); } catch (e) { document.execCommand('copy'); } toast('Copied'); }
        });
      }
      if (a === 'import') {
        const m = modal(`<h2>Import save</h2><textarea class="savecode" placeholder="Paste your save code"></textarea><div class="row"><button class="btn" data-m="close">Cancel</button><button class="btn primary" data-m="go">Import</button></div>`,
          (x, el, close) => {
            if (x === 'close') close();
            if (x === 'go') { try { G.importSave($('.savecode', m).value); close(); toast('Save imported', 'good'); G.go('home', {}, { replace: true }); } catch (e) { toast('Invalid code', 'bad'); } }
          });
      }
      if (a === 'reset') confirmBox('Erase all progress and start over?', 'Reset', () => { G.resetSave(); stack.length = 0; G.go('home', {}, { noPush: true }); });
    },
  };
})();
