'use strict';
// Battle engine: pure logic, no drawing. Each action returns a list of events that the view animates.
(function () {
  const EFFECTS = {
    atkUp:      { name: 'Attack Up',   buff: true,  icon: '⚔', color: '#ff6a3a' },
    defUp:      { name: 'Defense Up',  buff: true,  icon: '⛨', color: '#4ab0ff' },
    spdUp:      { name: 'Speed Up',    buff: true,  icon: '»', color: '#5aff8a' },
    critUp:     { name: 'Crit Up',     buff: true,  icon: '✦', color: '#ffd23f' },
    immunity:   { name: 'Immunity',    buff: true,  icon: '◎', color: '#ffffff' },
    shield:     { name: 'Shield',      buff: true,  icon: '◈', color: '#9ad8ff' },
    regen:      { name: 'Recovery',    buff: true,  icon: '+', color: '#5aff8a' },
    counter:    { name: 'Counter',     buff: true,  icon: '↺', color: '#ffaa3a' },
    invincible: { name: 'Invincible',  buff: true,  icon: '★', color: '#ffe23a' },
    atkDown:    { name: 'Attack Down', buff: false, icon: '⚔', color: '#a04a4a' },
    defDown:    { name: 'Defense Down',buff: false, icon: '⛨', color: '#a04a4a' },
    spdDown:    { name: 'Slow',        buff: false, icon: '«', color: '#a04a4a' },
    stun:       { name: 'Stun',        buff: false, icon: '✶', color: '#ffe23a', cc: true },
    freeze:     { name: 'Freeze',      buff: false, icon: '❄', color: '#9ad8ff', cc: true },
    sleep:      { name: 'Sleep',       buff: false, icon: 'z', color: '#c8a8ff', cc: true },
    silence:    { name: 'Silence',     buff: false, icon: '∅', color: '#c84aff' },
    burn:       { name: 'Burn',        buff: false, icon: '♨', color: '#ff7a1a', stack: true },
    bleed:      { name: 'Bleed',       buff: false, icon: '♦', color: '#e02a3a', stack: true },
    healBlock:  { name: 'No Heal',     buff: false, icon: '✚', color: '#6a2a6a' },
    provoke:    { name: 'Provoke',     buff: false, icon: '!', color: '#ff3a3a' },
    mark:       { name: 'Marked',      buff: false, icon: '◉', color: '#ff5aa0' },
  };
  G.EFFECTS = EFFECTS;

  // ---------------- Unit ----------------
  class Unit {
    constructor(spec, side, slot) {
      // spec: { heroId, stars, level, awakened, stats (final, incl. gear), boss, scale, name }
      const def = G.HEROES[spec.heroId];
      this.def = def; this.heroId = spec.heroId; this.side = side; this.slot = slot;
      this.awakened = !!spec.awakened; this.stars = spec.stars; this.level = spec.level;
      this.name = spec.name || G.heroDisplayName(def, this.awakened);
      this.element = def.element; this.boss = !!spec.boss;
      this.base = Object.assign({}, spec.stats);
      this.maxHp = this.base.hp; this.hp = this.maxHp;
      this.atb = 0; this.alive = true;
      this.cds = def.skills.map(() => 0);
      this.effects = [];
      this.passive = def.skills.find((s) => s.passive) || {};
      this.skills = def.skills.filter((s) => !s.passive);
      this.rebirthUsed = false;
      this.instUid = spec.instUid || null;
      this.id = side + ':' + slot + ':' + Math.random().toString(36).slice(2, 6);
      this.gearSets = spec.gearSets || {};
    }
    has(k) { return this.effects.some((e) => e.k === k); }
    count(k) { return this.effects.filter((e) => e.k === k).length; }
    stat(k) {
      let v = this.base[k];
      if (k === 'atk') { if (this.has('atkUp')) v *= 1.5; if (this.has('atkDown')) v *= 0.5; }
      if (k === 'def') { if (this.has('defUp')) v *= 1.7; if (this.has('defDown')) v *= 0.3; }
      if (k === 'spd') { if (this.has('spdUp')) v *= 1.3; if (this.has('spdDown')) v *= 0.7; }
      if (k === 'crt') { if (this.has('critUp')) v += 30; }
      return v;
    }
    immuneTo(k) { return (this.passive.immune || []).includes(k); }
    canAct() { return !this.effects.some((e) => EFFECTS[e.k].cc); }
    hpPct() { return this.hp / this.maxHp; }
    buffs() { return this.effects.filter((e) => EFFECTS[e.k].buff); }
    debuffs() { return this.effects.filter((e) => !EFFECTS[e.k].buff); }
  }
  G.Unit = Unit;

  // ---------------- Battle ----------------
  class Battle {
    // allies: unit specs; waves: [[unit specs], ...]; opts: { leader (skill obj), enemyLeader }
    constructor(allySpecs, waves, opts = {}) {
      this.opts = opts;
      this.allies = allySpecs.map((s, i) => new Unit(s, 0, i));
      this.waves = waves;
      this.waveIdx = -1;
      this.enemies = [];
      this.turn = 0;
      this.log = [];
      this.over = false; this.won = false;
      this.applyLeader(this.allies, opts.leader);
      this.nextWave();
    }
    applyLeader(units, leader) {
      if (!leader) return;
      for (const u of units) {
        if (['hp', 'atk', 'def', 'spd'].includes(leader.stat)) u.base[leader.stat] = Math.round(u.base[leader.stat] * (1 + leader.pct / 100));
        else u.base[leader.stat] += leader.pct;
        if (leader.stat === 'hp') { u.maxHp = u.base.hp; u.hp = u.maxHp; }
      }
    }
    nextWave() {
      this.waveIdx++;
      this.enemies = this.waves[this.waveIdx].map((s, i) => new Unit(s, 1, i));
      this.applyLeader(this.enemies, this.opts.enemyLeader);
      for (const u of this.allies) { u.atb = Math.random() * 15; if (u.passive.startAtb) u.atb += u.passive.startAtb; }
      for (const u of this.enemies) { u.atb = Math.random() * 15; if (u.passive.startAtb) u.atb += u.passive.startAtb; }
      if (this.waveIdx > 0) for (const u of this.allies) u.effects = u.effects.filter((e) => false);
    }
    all() { return this.allies.concat(this.enemies); }
    living(side) { return (side === 0 ? this.allies : this.enemies).filter((u) => u.alive); }
    foesOf(u) { return this.living(1 - u.side); }
    friendsOf(u) { return this.living(u.side); }
    teamOf(u) { return u.side === 0 ? this.allies : this.enemies; }

    // Advance attack bars until someone reaches 100. Returns that unit.
    nextActor() {
      const units = this.all().filter((u) => u.alive);
      let guard = 0;
      while (guard++ < 10000) {
        const ready = units.filter((u) => u.atb >= 100);
        if (ready.length) {
          ready.sort((a, b) => b.atb - a.atb || b.stat('spd') - a.stat('spd'));
          return ready[0];
        }
        let minTicks = Infinity;
        for (const u of units) minTicks = Math.min(minTicks, (100 - u.atb) / (u.stat('spd') * 0.07));
        const t = Math.max(1, Math.ceil(minTicks));
        for (const u of units) u.atb += u.stat('spd') * 0.07 * t;
      }
      return units[0];
    }

    // Upcoming turns (simulated on copies, no side effects)
    predictOrder(n) {
      const us = this.all().filter((u) => u.alive).map((u) => ({ u, atb: u.atb, spd: u.stat('spd') }));
      const res = [];
      let guard = 0;
      while (res.length < n && guard++ < 400 && us.length) {
        const ready = us.filter((x) => x.atb >= 100);
        if (ready.length) { ready.sort((a, b) => b.atb - a.atb || b.spd - a.spd); res.push(ready[0].u); ready[0].atb = 0; continue; }
        let m = Infinity; for (const x of us) m = Math.min(m, (100 - x.atb) / (x.spd * 0.07));
        const t = Math.max(1, Math.ceil(m)); for (const x of us) x.atb += x.spd * 0.07 * t;
      }
      return res;
    }

    // Start of a unit's turn: dots, regen, cc skip. Returns {events, skip}
    beginTurn(u) {
      const ev = [];
      this.turn++;
      u.atb = 0;
      ev.push({ t: 'turn', u });
      for (let i = 0; i < u.cds.length; i++) if (u.cds[i] > 0) u.cds[i]--;
      // damage over time
      const dots = u.effects.filter((e) => e.k === 'burn' || e.k === 'bleed');
      if (dots.length && !u.has('invincible')) {
        const dmg = Math.round(u.maxHp * 0.05 * dots.length);
        this.applyRawDamage(u, dmg, ev, { dot: dots[0].k });
      }
      if (u.alive) {
        const heal = (u.passive.regenPct || 0) + (u.has('regen') ? 15 : 0);
        if (heal) this.doHeal(u, u, Math.round(u.maxHp * heal / 100), ev);
      }
      let skip = !u.alive;
      if (u.alive && !u.canAct()) { skip = true; ev.push({ t: 'text', u, text: EFFECTS[u.effects.find((e) => EFFECTS[e.k].cc).k].name, color: '#ffe23a' }); }
      return { events: ev, skip };
    }

    endTurn(u, ev) {
      for (const e of u.effects) if (!e.fresh) e.turns--; else e.fresh = false;
      const expired = u.effects.filter((e) => e.turns <= 0);
      if (expired.length) {
        u.effects = u.effects.filter((e) => e.turns > 0);
        ev.push({ t: 'effects', u });
      }
      this.checkEnd(ev);
    }

    availableSkills(u) {
      return u.skills.map((s) => {
        const i = u.def.skills.indexOf(s);
        let ok = u.cds[i] === 0;
        if (s.idx > 0 && u.has('silence')) ok = false;
        if (u.has('provoke') && s.idx > 0) ok = false;
        return { skill: s, ok, cd: u.cds[i] };
      });
    }

    validTargets(u, skill) {
      if (skill.tgt === 'ally') return skill.revive ? this.teamOf(u).slice() : this.friendsOf(u);
      if (skill.tgt === 'enemy') {
        const prov = u.effects.find((e) => e.k === 'provoke');
        if (prov && prov.src && prov.src.alive) return [prov.src];
        return this.foesOf(u);
      }
      return [];
    }
    needsTarget(skill) { return skill.tgt === 'enemy' || skill.tgt === 'ally'; }

    // --------------- AI ---------------
    chooseAction(u) {
      const avail = this.availableSkills(u).filter((a) => a.ok);
      const foes = this.foesOf(u), friends = this.friendsOf(u);
      const dead = this.teamOf(u).filter((x) => !x.alive);
      let best = null, bestScore = -Infinity;
      for (const { skill } of avail) {
        let score = skill.idx * 10 + (skill.cd || 0) * 3 + Math.random() * 2;
        const healing = skill.heal || skill.revive || skill.cleanse;
        if (healing) {
          const lowest = Math.min(...friends.map((f) => f.hpPct()));
          const debuffed = friends.some((f) => f.debuffs().length > 1);
          if (skill.revive && dead.length) score += 60;
          else if (lowest < 0.5) score += 45;
          else if (lowest < 0.75 || debuffed) score += 15;
          else score -= 40;
        }
        if (skill.tgt === 'self' || skill.tgt === 'allies') {
          const fx = (skill.selfFx || []).concat(skill.allyFx || []);
          if (fx.length && fx.every((f) => (skill.tgt === 'self' ? u : friends[0]).has(f.k))) score -= 30;
        }
        if (score > bestScore) { bestScore = score; best = skill; }
      }
      if (!best) best = u.skills[0];
      let target = null;
      if (best.tgt === 'enemy') {
        const opts = this.validTargets(u, best);
        target = opts.slice().sort((a, b) => this.targetScore(u, b) - this.targetScore(u, a))[0];
      } else if (best.tgt === 'ally') {
        if (best.revive && dead.length) target = dead[0];
        else target = friends.slice().sort((a, b) => a.hpPct() - b.hpPct())[0];
      }
      return { skill: best, target };
    }
    targetScore(u, t) {
      let s = (1 - t.hpPct()) * 60;
      const adv = G.advantage(u.element, t.element);
      s += adv * 25;
      if (t.boss) s += 10;
      if (t.has('mark')) s += 10;
      if (t.def.role === 'support') s += 8;
      return s;
    }

    // --------------- Skills ---------------
    useSkill(u, skill, target) {
      const ev = [];
      const si = u.def.skills.indexOf(skill);
      u.cds[si] = skill.cd || 0;
      let targets = [];
      const foes = this.foesOf(u), friends = this.friendsOf(u);
      if (skill.tgt === 'enemy') {
        const valid = this.validTargets(u, skill);
        targets = [target && target.alive && valid.includes(target) ? target : valid.slice().sort((a, b) => this.targetScore(u, b) - this.targetScore(u, a))[0]];
      }
      else if (skill.tgt === 'enemies') targets = foes.slice();
      else if (skill.tgt === 'rand') targets = [];
      else if (skill.tgt === 'ally') targets = [target || friends[0]];
      else if (skill.tgt === 'allies') targets = friends.slice();
      else if (skill.tgt === 'self') targets = [u];
      ev.push({ t: 'skill', u, skill, targets: skill.tgt === 'rand' ? foes.slice() : targets });

      for (const f of skill.selfFx || []) this.applyEffect(u, u, f.k, f.t, 100, ev, true);
      const hasDamage = (skill.mult || skill.hpMult || skill.defMult) && skill.tgt !== 'ally' && skill.tgt !== 'allies' && skill.tgt !== 'self';

      let killed = false;
      if (hasDamage) {
        if (skill.tgt === 'rand') {
          for (let h = 0; h < skill.hits; h++) {
            const live = this.foesOf(u);
            if (!live.length) break;
            const t = G.pick(live);
            ev.push({ t: 'hitfx', u, target: t, skill, hit: h });
            if (this.strike(u, t, skill, 1 / 1, ev)) killed = true;
            this.applyAtbFx(u, t, skill, ev);
          }
        } else {
          for (const t of targets) {
            if (!t.alive) continue;
            if (skill.strip) this.stripBuffs(t, skill.strip, ev);
            if (skill.stealBuff) this.stealBuffs(u, t, skill.stealBuff, ev);
            for (let h = 0; h < skill.hits; h++) {
              if (!t.alive) break;
              if (skill.hits > 1) ev.push({ t: 'hitfx', u, target: t, skill, hit: h });
              if (this.strike(u, t, skill, 1 / skill.hits, ev)) killed = true;
            }
            if (t.alive) this.applyAtbFx(u, t, skill, ev);
          }
        }
      }
      // effects to enemies-at-large (provoke etc.) from non-damage skills
      for (const f of skill.fx || []) {
        if (f.to === 'enemies') for (const t of this.foesOf(u)) this.applyEffect(u, t, f.k, f.t, f.ch, ev);
      }
      if (!hasDamage) for (const t of targets) for (const f of skill.fx || []) if (!f.to) this.applyEffect(u, t, f.k, f.t, f.ch, ev);
      // ally-side benefits
      const allyTargets = skill.tgt === 'ally' ? targets : this.friendsOf(u);
      if (skill.revive && skill.tgt === 'ally' && targets[0] && !targets[0].alive) {
        const t = targets[0];
        t.alive = true; t.hp = Math.round(t.maxHp * skill.revive / 100); t.effects = []; t.atb = 0;
        ev.push({ t: 'revive', u: t, hp: t.hp });
      } else if (skill.heal) {
        const hs = skill.heal.to === 'self' ? [u] : skill.heal.to === 'target' ? targets.filter((x) => x.alive) : this.friendsOf(u);
        for (const t of hs) this.doHeal(u, t, Math.round(t.maxHp * skill.heal.pct / 100), ev);
      }
      if (skill.cleanse) {
        const cs = skill.cleanse.to === 'target' ? targets : this.friendsOf(u);
        for (const t of cs) {
          const db = t.debuffs();
          if (!db.length) continue;
          const rm = db.slice(0, skill.cleanse.n);
          t.effects = t.effects.filter((e) => !rm.includes(e));
          ev.push({ t: 'effects', u: t }); ev.push({ t: 'text', u: t, text: 'Cleansed', color: '#9affc8' });
        }
      }
      if (skill.shield) {
        const ss = skill.shield.to === 'self' ? [u] : this.friendsOf(u);
        for (const t of ss) {
          t.effects = t.effects.filter((e) => e.k !== 'shield');
          t.effects.push({ k: 'shield', turns: skill.shield.t, value: Math.round(u.maxHp * skill.shield.pct / 100), fresh: t === u });
          ev.push({ t: 'effects', u: t }); ev.push({ t: 'text', u: t, text: 'Shield', color: '#9ad8ff' });
        }
      }
      if (skill.allyFx) for (const t of allyTargets) if (t.alive) for (const f of skill.allyFx) this.applyEffect(u, t, f.k, f.t, 100, ev, true);
      if (skill.atb) {
        if (skill.atb.self && u.alive) { u.atb += skill.atb.self; ev.push({ t: 'atb', u, d: skill.atb.self }); }
        if (skill.atb.allies) for (const t of this.friendsOf(u)) if (t !== u) { t.atb += skill.atb.allies; ev.push({ t: 'atb', u: t, d: skill.atb.allies }); }
      }
      let extra = false;
      if (skill.extraTurnOnKill && killed) extra = true;
      if (extra && u.alive) { u.atb = 100; ev.push({ t: 'text', u, text: 'Extra Turn!', color: '#ffe23a' }); }
      return ev;
    }

    applyAtbFx(u, t, skill, ev) {
      if (!skill.atb || !skill.atb.target || !t.alive) return;
      if (t.passive.noAtbLoss) return;
      const ch = skill.atb.ch ?? 100;
      if (Math.random() * 100 >= ch) return;
      if (this.resisted(u, t)) { ev.push({ t: 'text', u: t, text: 'Resisted', color: '#c8c8c8' }); return; }
      t.atb = Math.max(0, t.atb + skill.atb.target);
      ev.push({ t: 'atb', u: t, d: skill.atb.target });
    }

    // One hit. share = fraction of the skill multiplier. Returns true if it killed.
    strike(u, t, skill, share, ev, isCounter) {
      if (!u.alive || !t.alive) return false;
      // dodge
      if (t.passive.dodge && Math.random() * 100 < t.passive.dodge && !isCounter) {
        ev.push({ t: 'miss', u: t, text: 'Dodge' });
        return false;
      }
      let raw = (skill.mult || 0) * u.stat('atk') + (skill.hpMult || 0) * u.maxHp + (skill.defMult || 0) * u.stat('def');
      raw *= share;
      const ign = (skill.ignoreDef || 0) / 100;
      const def = t.stat('def') * (1 - ign);
      let dmg = raw * 1350 / (1140 + 3.5 * def);
      const adv = G.advantage(u.element, t.element);
      let crt = u.stat('crt') + (adv > 0 ? 15 : 0);
      let glancing = adv < 0 && Math.random() < 0.3;
      let crit = !glancing && Math.random() * 100 < crt;
      if (adv > 0) dmg *= 1.25; else if (adv < 0) dmg *= 0.85;
      if (glancing) dmg *= 0.7;
      if (crit) dmg *= 1 + u.stat('cdmg') / 100;
      if (t.has('mark')) dmg *= 1.25;
      const bonus = skill.bonusIf;
      if (bonus) {
        if (bonus.hpBelow && t.hpPct() * 100 < bonus.hpBelow) dmg *= bonus.mult;
        if (bonus.debuff && t.has(bonus.debuff)) dmg *= bonus.mult;
      }
      const pb = u.passive.bonusVs;
      if (pb && t.has(pb.debuff)) dmg *= pb.mult;
      if (t.passive.dmgTaken) dmg *= t.passive.dmgTaken;
      dmg *= 0.95 + Math.random() * 0.1;
      dmg = Math.max(1, Math.round(dmg));
      const dealt = this.applyRawDamage(t, dmg, ev, { crit, adv, glancing, from: u });
      // lifesteal
      const ls = (skill.lifesteal || 0) + (u.passive.lifesteal || 0) + (u.gearSets.vampire ? 35 : 0);
      if (ls && dealt > 0 && u.alive) this.doHeal(u, u, Math.round(dealt * ls / 100), ev, true);
      if (crit && u.passive.critAtb && u.alive) { u.atb += u.passive.critAtb; ev.push({ t: 'atb', u, d: u.passive.critAtb }); }
      // effects
      if (t.alive && !glancing) {
        const per = skill.hits > 1 ? true : true;
        if (per) for (const f of skill.fx || []) if (!f.to) this.applyEffect(u, t, f.k, f.t, f.ch, ev);
        if (u.gearSets.shock && Math.random() < 0.25) this.applyEffect(u, t, 'stun', 1, 100, ev);
      }
      if (t.alive && t.has('sleep')) { t.effects = t.effects.filter((e) => e.k !== 'sleep'); ev.push({ t: 'effects', u: t }); }
      const killed = !t.alive;
      // counter
      if (!isCounter && t.alive && t.has('counter') && t.canAct()) {
        ev.push({ t: 'counter', u: t, target: u });
        this.strike(t, u, t.skills[0], 0.75 / t.skills[0].hits * t.skills[0].hits / 1, ev, true);
      }
      return killed;
    }

    applyRawDamage(t, dmg, ev, info = {}) {
      if (t.has('invincible')) { ev.push({ t: 'miss', u: t, text: 'Invincible' }); return 0; }
      let left = dmg;
      const sh = t.effects.find((e) => e.k === 'shield');
      if (sh) {
        const ab = Math.min(sh.value, left);
        sh.value -= ab; left -= ab;
        if (sh.value <= 0) { t.effects = t.effects.filter((e) => e !== sh); ev.push({ t: 'effects', u: t }); }
        if (ab > 0 && left === 0) { ev.push({ t: 'text', u: t, text: 'Absorbed', color: '#9ad8ff' }); return 0; }
      }
      t.hp -= left;
      ev.push({ t: 'dmg', u: t, amount: left, hp: Math.max(0, t.hp), crit: info.crit, adv: info.adv, glancing: info.glancing, dot: info.dot });
      if (t.hp <= 0) {
        t.hp = 0;
        if (t.passive.rebirth && !t.rebirthUsed) {
          t.rebirthUsed = true; t.hp = Math.round(t.maxHp * t.passive.rebirth.hp / 100); t.effects = [];
          ev.push({ t: 'rebirth', u: t, hp: t.hp });
          this.applyEffect(t, t, 'atkUp', 2, 100, ev, true);
        } else {
          t.alive = false; t.effects = []; t.atb = 0;
          ev.push({ t: 'death', u: t });
        }
      }
      return left;
    }

    doHeal(src, t, amount, ev, quiet) {
      if (!t.alive || amount <= 0) return;
      if (t.has('healBlock')) { if (!quiet) ev.push({ t: 'text', u: t, text: 'No Heal', color: '#c84aff' }); return; }
      const before = t.hp;
      t.hp = Math.min(t.maxHp, t.hp + amount);
      if (t.hp > before) ev.push({ t: 'heal', u: t, amount: t.hp - before, hp: t.hp });
    }

    resisted(u, t) {
      const res = Math.max(15, Math.min(100, t.stat('res') - u.stat('acc')));
      return Math.random() * 100 < Math.min(85, res);
    }

    applyEffect(src, t, k, turns, chance, ev, friendly) {
      if (!t.alive) return false;
      const E = EFFECTS[k];
      if (Math.random() * 100 >= (chance ?? 100)) return false;
      if (!E.buff) {
        if (t.has('immunity') || t.immuneTo(k)) { ev.push({ t: 'text', u: t, text: 'Immune', color: '#ffffff' }); return false; }
        if (!friendly && this.resisted(src, t)) { ev.push({ t: 'text', u: t, text: 'Resisted', color: '#c8c8c8' }); return false; }
      }
      const fresh = t === src;
      if (E.stack) {
        if (t.count(k) < 5) t.effects.push({ k, turns, fresh });
      } else {
        const ex = t.effects.find((e) => e.k === k);
        if (ex) { ex.turns = Math.max(ex.turns, turns); if (k === 'provoke') ex.src = src; }
        else t.effects.push({ k, turns, fresh, src: k === 'provoke' ? src : undefined });
      }
      if (E.cc) t.effects = t.effects.filter((e) => !(EFFECTS[e.k].cc && e.k !== k));
      ev.push({ t: 'effect', u: t, k, buff: E.buff });
      return true;
    }

    stripBuffs(t, n, ev) {
      const bs = t.buffs().slice(0, n);
      if (!bs.length) return;
      t.effects = t.effects.filter((e) => !bs.includes(e));
      ev.push({ t: 'effects', u: t }); ev.push({ t: 'text', u: t, text: 'Buffs removed', color: '#c8c8c8' });
    }
    stealBuffs(u, t, n, ev) {
      const bs = t.buffs().slice(0, n);
      if (!bs.length) return;
      t.effects = t.effects.filter((e) => !bs.includes(e));
      for (const b of bs) if (!u.has(b.k)) u.effects.push(Object.assign({}, b, { fresh: true }));
      ev.push({ t: 'effects', u: t }); ev.push({ t: 'effects', u }); ev.push({ t: 'text', u, text: 'Stolen!', color: '#5aff8a' });
    }

    checkEnd(ev) {
      if (this.over) return;
      if (!this.living(0).length) { this.over = true; this.won = false; ev.push({ t: 'end', won: false }); return; }
      if (!this.living(1).length) {
        if (this.waveIdx + 1 < this.waves.length) { ev.push({ t: 'waveClear' }); }
        else { this.over = true; this.won = true; ev.push({ t: 'end', won: true }); }
      }
    }
    waveCleared() { return !this.over && !this.living(1).length && this.waveIdx + 1 < this.waves.length; }

    // Headless full simulation (used for testing / balancing)
    simulate(maxTurns = 600) {
      for (let i = 0; i < maxTurns && !this.over; i++) {
        if (this.waveCleared()) this.nextWave();
        const u = this.nextActor();
        const { skip } = this.beginTurn(u);
        const ev = [];
        if (!skip && u.alive) { const a = this.chooseAction(u); ev.push(...this.useSkill(u, a.skill, a.target)); }
        this.endTurn(u, ev);
      }
      return this.won;
    }
  }
  G.Battle = Battle;
})();
