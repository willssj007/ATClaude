'use strict';
// Every mutant: stats, skills, passive, leader skill. Costume designs are in data-looks.js.
// Skill fields: tgt (enemy|enemies|rand|ally|allies|self), mult (x ATK), hpMult (x own max HP), defMult (x DEF),
// hits, fx [{k, ch (%), t (turns), to}], heal, shield, cleanse, strip, atb, revive, ignoreDef, bonusIf, anim, vfx.
(function () {
  const ROLE_BASE = {
    attack:  { hp: 1300, atk: 120, def: 78,  spd: 104 },
    defense: { hp: 1380, atk: 84,  def: 122, spd: 98 },
    hp:      { hp: 1850, atk: 86,  def: 88,  spd: 100 },
    support: { hp: 1500, atk: 96,  def: 98,  spd: 106 },
  };
  const STAR_ADJ = [0, 0.85, 0.9, 0.95, 1.0, 1.08];
  function base(role, stars, t = {}) {
    const b = ROLE_BASE[role], a = STAR_ADJ[stars];
    return {
      hp: Math.round(b.hp * a * (t.hp || 1)), atk: Math.round(b.atk * a * (t.atk || 1)),
      def: Math.round(b.def * a * (t.def || 1)), spd: b.spd + (t.spd || 0),
      crt: t.crt, cdmg: t.cdmg, res: t.res, acc: t.acc,
    };
  }
  const SKIN = { light: '#f3c7a0', fair: '#f6d2b5', tan: '#d9a273', brown: '#9c6644', dark: '#6b4226' };

  const H = [
    // ===================== 5 stars =====================
    {
      id: 'wolverine', name: 'Wolverine', awakenName: 'Weapon X', element: 'power', role: 'attack', stars: 5,
      base: base('attack', 5, { hp: 1.08, spd: 2, crt: 25 }),
      bio: 'The best there is at what he does. Adamantium claws and a healing factor that keeps him in every fight.',
      skills: [
        { name: 'Adamantium Slash', tgt: 'enemy', hits: 3, mult: 3.7, fx: [{ k: 'bleed', ch: 25, t: 2 }], anim: 'melee', vfx: 'claws',
          desc: 'Slashes the target 3 times. Each hit has a 25% chance to inflict Bleed for 2 turns.' },
        { name: 'Berserker Rage', tgt: 'enemy', cd: 4, hits: 4, mult: 6.4, selfFx: [{ k: 'atkUp', t: 2 }], bonusIf: { hpBelow: 50, mult: 1.3 }, anim: 'melee', vfx: 'claws',
          desc: 'Gains Attack Up for 2 turns, then strikes 4 times. Deals 30% more damage to targets under 50% HP.' },
        { name: 'Healing Factor', passive: true, regenPct: 12, immune: ['bleed', 'burn'],
          desc: 'Recovers 12% of his max HP at the start of every turn. Immune to Bleed and Burn.' },
      ],
      leader: { stat: 'atk', pct: 25 },
    },
    {
      id: 'jean', name: 'Jean Grey', awakenName: 'Phoenix', element: 'cosmic', role: 'attack', stars: 5,
      base: base('attack', 5, { hp: 1.05, spd: 4 }),
      bio: 'An Omega-level telepath and telekinetic. When the Phoenix Force awakens, nothing can stand before her.',
      skills: [
        { name: 'Telekinetic Push', tgt: 'enemy', mult: 3.8, atb: { target: -25, ch: 40 }, anim: 'cast', vfx: 'tk',
          desc: 'Crushes the target with telekinesis. 40% chance to decrease its Attack Bar by 25%.' },
        { name: 'Phoenix Force', tgt: 'enemies', cd: 5, mult: 3.3, fx: [{ k: 'burn', ch: 75, t: 2 }], anim: 'cast', vfx: 'phoenix',
          desc: 'Unleashes cosmic fire on all enemies. 75% chance to inflict Burn for 2 turns.' },
        { name: 'Rebirth', passive: true, rebirth: { hp: 50 },
          desc: 'Once per battle, rises from the ashes with 50% HP and Attack Up for 2 turns when defeated.' },
      ],
      leader: { stat: 'crt', pct: 18 },
    },
    {
      id: 'magneto', name: 'Magneto', awakenName: 'Master of Magnetism', element: 'shadow', role: 'attack', stars: 5,
      base: base('attack', 5, { hp: 1.06, def: 1.1, spd: 0 }),
      bio: 'Master of magnetism. He bends metal, machines and armies to his will for the survival of mutantkind.',
      skills: [
        { name: 'Magnetic Shards', tgt: 'enemy', hits: 2, mult: 3.6, fx: [{ k: 'defDown', ch: 30, t: 2 }], anim: 'ranged', vfx: 'shards',
          desc: 'Hurls razor shards of metal twice. Each hit has a 30% chance to decrease Defense for 2 turns.' },
        { name: 'Polarity Crush', tgt: 'enemies', cd: 4, mult: 2.9, fx: [{ k: 'spdDown', ch: 60, t: 2 }], atb: { target: -20 }, anim: 'cast', vfx: 'magnet',
          desc: 'Crushes all enemies, decreasing their Attack Bar by 20%. 60% chance to apply Slow for 2 turns.' },
        { name: 'Asteroid Strike', tgt: 'enemy', cd: 5, mult: 6.2, strip: 99, fx: [{ k: 'stun', ch: 50, t: 1 }], anim: 'cast', vfx: 'meteor',
          desc: 'Removes all beneficial effects from the target, then drops a mass of metal on it. 50% chance to Stun.' },
      ],
      leader: { stat: 'spd', pct: 15 },
    },
    {
      id: 'profx', name: 'Professor X', awakenName: 'Cerebro Prime', element: 'psionic', role: 'support', stars: 5,
      base: base('support', 5, { hp: 1.05, spd: 6, res: 30 }),
      bio: 'Founder of the X-Men and the most powerful telepath on Earth. His mind reaches every mutant through Cerebro.',
      skills: [
        { name: 'Psychic Probe', tgt: 'enemy', mult: 3.4, fx: [{ k: 'silence', ch: 50, t: 1 }], anim: 'cast', vfx: 'psy',
          desc: 'Invades the target\'s mind. 50% chance to Silence it for 1 turn.' },
        { name: 'Psionic Restoration', tgt: 'allies', cd: 4, heal: { pct: 25, to: 'allies' }, cleanse: { n: 99, to: 'allies' }, anim: 'cast', vfx: 'heal',
          desc: 'Recovers 25% HP of all allies and removes all their harmful effects.' },
        { name: 'Cerebro Link', tgt: 'allies', cd: 5, atb: { allies: 30 }, allyFx: [{ k: 'spdUp', t: 2 }, { k: 'immunity', t: 1 }], anim: 'cast', vfx: 'cerebro',
          desc: 'Links all allies through Cerebro: +30% Attack Bar, Speed Up for 2 turns and Immunity for 1 turn.' },
      ],
      leader: { stat: 'hp', pct: 25 },
    },
    {
      id: 'storm', name: 'Storm', awakenName: 'Goddess Storm', element: 'agility', role: 'attack', stars: 5,
      base: base('attack', 5, { spd: 6, hp: 1.02 }),
      bio: 'Ororo Munroe commands the skies. Lightning, wind and hail answer her call.',
      skills: [
        { name: 'Lightning Strike', tgt: 'enemy', hits: 2, mult: 3.7, fx: [{ k: 'spdDown', ch: 25, t: 2 }], anim: 'cast', vfx: 'lightning',
          desc: 'Calls lightning twice. Each strike has a 25% chance to Slow the target for 2 turns.' },
        { name: 'Hurricane', tgt: 'enemies', cd: 4, mult: 2.7, atb: { target: -30, ch: 60 }, anim: 'cast', vfx: 'wind',
          desc: 'Whips up a hurricane on all enemies. 60% chance to decrease their Attack Bar by 30%.' },
        { name: 'Goddess of Thunder', tgt: 'enemies', cd: 5, hits: 3, mult: 3.6, fx: [{ k: 'stun', ch: 20, t: 1 }], anim: 'cast', vfx: 'thunder',
          desc: 'Strikes all enemies 3 times with thunderbolts. Each bolt has a 20% chance to Stun.' },
      ],
      leader: { stat: 'res', pct: 30 },
    },
    {
      id: 'apocalypse', name: 'Apocalypse', awakenName: 'En Sabah Nur', element: 'shadow', role: 'hp', stars: 5,
      base: base('hp', 5, { hp: 1.08, atk: 1.05 }),
      bio: 'The first mutant. Only the strong survive, and he intends to prove it to the entire world.',
      skills: [
        { name: 'Survival of the Fittest', tgt: 'enemy', mult: 2.4, hpMult: 0.13, fx: [{ k: 'defDown', ch: 40, t: 2 }], anim: 'melee', vfx: 'smash',
          desc: 'Damage scales with his max HP. 40% chance to decrease the target\'s Defense for 2 turns.' },
        { name: 'Celestial Might', tgt: 'self', cd: 4, heal: { pct: 25, to: 'self' }, selfFx: [{ k: 'defUp', t: 2 }, { k: 'immunity', t: 2 }], fx: [{ k: 'provoke', ch: 60, t: 1, to: 'enemies' }], anim: 'cast', vfx: 'darkpower',
          desc: 'Recovers 25% HP, gains Defense Up and Immunity for 2 turns. 60% chance to Provoke all enemies.' },
        { name: 'Extinction', tgt: 'enemies', cd: 6, mult: 1.9, hpMult: 0.11, strip: 1, fx: [{ k: 'healBlock', ch: 60, t: 2 }], anim: 'cast', vfx: 'darkpower',
          desc: 'Removes 1 beneficial effect from all enemies and blasts them. 60% chance to block healing for 2 turns.' },
      ],
      leader: { stat: 'def', pct: 30 },
    },

    // ===================== 4 stars =====================
    {
      id: 'cyclops', name: 'Cyclops', awakenName: 'Field Leader', element: 'power', role: 'attack', stars: 4,
      base: base('attack', 4, { spd: 2 }),
      bio: 'Scott Summers, field leader of the X-Men. His optic blasts can level buildings.',
      skills: [
        { name: 'Optic Blast', tgt: 'enemy', mult: 3.8, fx: [{ k: 'defDown', ch: 30, t: 2 }], anim: 'ranged', vfx: 'optic',
          desc: 'Fires a concussive beam. 30% chance to decrease the target\'s Defense for 2 turns.' },
        { name: 'Ricochet Beam', tgt: 'rand', cd: 3, hits: 3, mult: 2.5, anim: 'ranged', vfx: 'optic',
          desc: 'Bounces a beam between 3 random enemies, 2.5x damage per hit.' },
        { name: 'Full Power Blast', tgt: 'enemy', cd: 5, mult: 6.6, extraTurnOnKill: true, anim: 'ranged', vfx: 'opticBig',
          desc: 'Removes the visor and fires at full power. Grants an extra turn if the target dies.' },
      ],
      leader: { stat: 'atk', pct: 18 },
    },
    {
      id: 'rogue', name: 'Rogue', awakenName: 'Ms. Marvel Rogue', element: 'agility', role: 'hp', stars: 4,
      base: base('hp', 4, { atk: 1.1, spd: 2 }),
      bio: 'One touch and your powers are hers. She can fly, punch through walls and shrug off bullets.',
      skills: [
        { name: 'Power Absorption', tgt: 'enemy', mult: 2.4, hpMult: 0.12, stealBuff: 1, anim: 'melee', vfx: 'absorb',
          desc: 'Damage scales with her max HP. Steals 1 beneficial effect from the target.' },
        { name: 'Flying Tackle', tgt: 'enemy', cd: 3, mult: 2.6, hpMult: 0.16, fx: [{ k: 'stun', ch: 45, t: 1 }], anim: 'melee', vfx: 'smash',
          desc: 'Slams into the target at full speed. 45% chance to Stun for 1 turn.' },
        { name: 'Absorbed Powers', passive: true, lifesteal: 25, immune: ['stun'],
          desc: 'Recovers 25% of the damage she deals. Immune to Stun.' },
      ],
    },
    {
      id: 'gambit', name: 'Gambit', awakenName: 'Ragin\' Cajun', element: 'shadow', role: 'attack', stars: 4,
      base: base('attack', 4, { spd: 4, crt: 25 }),
      bio: 'Remy LeBeau charges any object with kinetic energy. A deck of cards is all he needs.',
      skills: [
        { name: 'Kinetic Card', tgt: 'enemy', mult: 3.7, fx: [{ k: 'burn', ch: 30, t: 2 }], anim: 'ranged', vfx: 'card',
          desc: 'Throws an explosive card. 30% chance to inflict Burn for 2 turns.' },
        { name: 'Royal Flush', tgt: 'rand', cd: 4, hits: 5, mult: 1.7, fx: [{ k: 'burn', ch: 25, t: 2 }], anim: 'ranged', vfx: 'card',
          desc: 'Throws 5 charged cards at random enemies. Each has a 25% chance to inflict Burn.' },
        { name: 'Bo Staff Combo', tgt: 'enemy', cd: 3, hits: 3, mult: 4.6, fx: [{ k: 'defDown', ch: 50, t: 2 }], atb: { self: 25 }, anim: 'melee', vfx: 'staff',
          desc: 'Strikes 3 times with his staff. 50% chance to decrease Defense. Gains 25% Attack Bar.' },
      ],
    },
    {
      id: 'nightcrawler', name: 'Nightcrawler', awakenName: 'Amazing Nightcrawler', element: 'shadow', role: 'attack', stars: 4,
      base: base('attack', 4, { spd: 14, hp: 0.95 }),
      bio: 'Kurt Wagner teleports with a BAMF and a cloud of brimstone. Swashbuckler at heart.',
      skills: [
        { name: 'BAMF Strike', tgt: 'enemy', mult: 3.5, atb: { self: 15 }, anim: 'teleport', vfx: 'bamf',
          desc: 'Teleports behind the target and strikes. Gains 15% Attack Bar.' },
        { name: 'Teleport Flurry', tgt: 'rand', cd: 3, hits: 3, mult: 2.0, atb: { target: -15 }, anim: 'teleport', vfx: 'bamf',
          desc: 'Teleports between 3 random enemies, decreasing each one\'s Attack Bar by 15%.' },
        { name: 'Swashbuckler', passive: true, critAtb: 25, dodge: 15,
          desc: 'Critical hits grant 25% Attack Bar. 15% chance to dodge enemy attacks.' },
      ],
    },
    {
      id: 'psylocke', name: 'Psylocke', awakenName: 'Kwannon', element: 'psionic', role: 'attack', stars: 4,
      base: base('attack', 4, { spd: 6, crt: 30, cdmg: 60 }),
      bio: 'A telepathic ninja who focuses her mind into a blade of pure psychic energy.',
      skills: [
        { name: 'Psi-Blade', tgt: 'enemy', mult: 3.9, ignoreDef: 20, anim: 'melee', vfx: 'psiblade',
          desc: 'Cuts through the mind, ignoring 20% of the target\'s Defense.' },
        { name: 'Psychic Katana', tgt: 'enemy', cd: 4, mult: 5.8, ignoreDef: 50, fx: [{ k: 'stun', ch: 30, t: 1 }], anim: 'melee', vfx: 'psiblade',
          desc: 'A focused strike ignoring 50% of Defense. 30% chance to Stun for 1 turn.' },
        { name: 'Ninja Reflexes', passive: true, critAtb: 15, dodge: 10,
          desc: 'Critical hits grant 15% Attack Bar. 10% chance to dodge enemy attacks.' },
      ],
    },
    {
      id: 'emma', name: 'Emma Frost', awakenName: 'Diamond Queen', element: 'cosmic', role: 'support', stars: 4,
      base: base('support', 4, { def: 1.12 }),
      bio: 'The White Queen. A ruthless telepath who can turn her skin into living diamond.',
      skills: [
        { name: 'Psychic Lash', tgt: 'enemy', mult: 3.3, fx: [{ k: 'atkDown', ch: 40, t: 2 }], anim: 'cast', vfx: 'psy',
          desc: '40% chance to decrease the target\'s Attack Power for 2 turns.' },
        { name: 'Diamond Form', tgt: 'allies', cd: 4, allyFx: [{ k: 'defUp', t: 2 }], selfFx: [{ k: 'immunity', t: 2 }], anim: 'cast', vfx: 'diamond',
          desc: 'Grants Defense Up to all allies for 2 turns and Immunity to herself.' },
        { name: 'Telepathic Command', tgt: 'enemies', cd: 5, mult: 2.4, fx: [{ k: 'sleep', ch: 50, t: 1 }], anim: 'cast', vfx: 'psy',
          desc: 'Attacks all enemies. 50% chance to put them to Sleep for 1 turn.' },
      ],
      leader: { stat: 'def', pct: 25 },
    },
    {
      id: 'mystique', name: 'Mystique', awakenName: 'Raven Darkholme', element: 'shadow', role: 'support', stars: 4,
      base: base('support', 4, { spd: 8 }),
      bio: 'A shapeshifter who can become anyone. You never know who you are really talking to.',
      skills: [
        { name: 'Deceptive Strike', tgt: 'enemy', mult: 3.5, fx: [{ k: 'mark', ch: 50, t: 2 }], anim: 'melee', vfx: 'kick',
          desc: '50% chance to Mark the target for 2 turns (it takes 25% more damage).' },
        { name: 'Infiltration', tgt: 'enemies', cd: 4, mult: 1.8, fx: [{ k: 'mark', ch: 75, t: 2 }, { k: 'atkDown', ch: 50, t: 2 }], anim: 'cast', vfx: 'shapeshift',
          desc: 'Attacks all enemies. 75% chance to Mark and 50% chance to decrease Attack for 2 turns.' },
        { name: 'Shapeshifter', passive: true, startAtb: 30, immune: ['provoke', 'sleep'],
          desc: 'Starts each wave with 30% Attack Bar. Immune to Provoke and Sleep.' },
      ],
    },
    {
      id: 'sabretooth', name: 'Sabretooth', awakenName: 'Victor Creed', element: 'agility', role: 'attack', stars: 4,
      base: base('attack', 4, { hp: 1.08, crt: 20 }),
      bio: 'A feral killer with a healing factor and a long, bloody grudge against Wolverine.',
      skills: [
        { name: 'Savage Claws', tgt: 'enemy', hits: 2, mult: 3.6, fx: [{ k: 'bleed', ch: 40, t: 2 }], anim: 'melee', vfx: 'claws',
          desc: 'Rakes the target twice. Each hit has a 40% chance to inflict Bleed.' },
        { name: 'The Hunt', tgt: 'enemy', cd: 4, mult: 5.2, bonusIf: { debuff: 'bleed', mult: 1.5 }, lifesteal: 30, anim: 'melee', vfx: 'claws',
          desc: 'Pounces on the target. 50% more damage if it is Bleeding. Recovers 30% of the damage dealt.' },
        { name: 'Feral Regeneration', passive: true, regenPct: 8,
          desc: 'Recovers 8% of his max HP at the start of every turn.' },
      ],
    },
    {
      id: 'beast', name: 'Beast', awakenName: 'Dr. McCoy', element: 'psionic', role: 'hp', stars: 4,
      base: base('hp', 4, { spd: 4 }),
      bio: 'Hank McCoy: genius scientist, acrobat and a very big blue furball.',
      skills: [
        { name: 'Acrobatic Kick', tgt: 'enemy', mult: 2.4, hpMult: 0.12, fx: [{ k: 'atkDown', ch: 30, t: 2 }], anim: 'melee', vfx: 'kick',
          desc: 'Damage scales with max HP. 30% chance to decrease Attack for 2 turns.' },
        { name: 'Lab Concoction', tgt: 'allies', cd: 3, heal: { pct: 15, to: 'allies' }, cleanse: { n: 1, to: 'allies' }, anim: 'cast', vfx: 'heal',
          desc: 'Recovers 15% HP of all allies and removes 1 harmful effect from each.' },
        { name: 'Primal Fury', tgt: 'enemy', cd: 4, hits: 3, mult: 2.0, hpMult: 0.2, fx: [{ k: 'stun', ch: 20, t: 1 }], anim: 'melee', vfx: 'smash',
          desc: 'Attacks 3 times with damage scaling on max HP. Each hit has a 20% chance to Stun.' },
      ],
    },
    {
      id: 'juggernaut', name: 'Juggernaut', awakenName: 'Unstoppable', element: 'power', role: 'defense', stars: 4,
      base: base('defense', 4, { hp: 1.15, spd: -4 }),
      bio: 'Empowered by the Crimson Gem of Cyttorak. Once he starts moving, nothing can stop him.',
      skills: [
        { name: 'Unstoppable Charge', tgt: 'enemy', mult: 1.4, defMult: 2.6, fx: [{ k: 'stun', ch: 25, t: 1 }], anim: 'melee', vfx: 'smash',
          desc: 'Damage scales with Defense. 25% chance to Stun for 1 turn.' },
        { name: 'Crimson Gem', tgt: 'self', cd: 4, selfFx: [{ k: 'defUp', t: 2 }, { k: 'counter', t: 2 }], fx: [{ k: 'provoke', ch: 65, t: 1, to: 'enemies' }], anim: 'cast', vfx: 'gem',
          desc: 'Gains Defense Up and Counter for 2 turns. 65% chance to Provoke all enemies for 1 turn.' },
        { name: 'Nothing Stops the Juggernaut', passive: true, immune: ['stun', 'freeze', 'sleep', 'spdDown'], noAtbLoss: true,
          desc: 'Immune to Stun, Freeze, Sleep and Slow. His Attack Bar can\'t be decreased.' },
      ],
      leader: { stat: 'hp', pct: 20 },
    },
    {
      id: 'sinister', name: 'Mister Sinister', awakenName: 'Nathaniel Essex', element: 'shadow', role: 'support', stars: 4,
      base: base('support', 4, { atk: 1.08 }),
      bio: 'A geneticist obsessed with mutant DNA. Every X-Gene is a specimen in his collection.',
      skills: [
        { name: 'Genetic Sample', tgt: 'enemy', mult: 3.4, lifesteal: 30, fx: [{ k: 'healBlock', ch: 35, t: 2 }], anim: 'cast', vfx: 'darkpower',
          desc: 'Drains life (30% of damage). 35% chance to block the target\'s healing for 2 turns.' },
        { name: 'Cloned Body', tgt: 'ally', cd: 5, revive: 40, heal: { pct: 30, to: 'target' }, anim: 'cast', vfx: 'heal',
          desc: 'Revives a fallen ally with 40% HP, or recovers 30% HP of a living ally.' },
        { name: 'Essex Experiment', tgt: 'enemies', cd: 4, mult: 2.2, fx: [{ k: 'defDown', ch: 60, t: 2 }], anim: 'cast', vfx: 'darkpower',
          desc: 'Attacks all enemies. 60% chance to decrease their Defense for 2 turns.' },
      ],
    },

    // ===================== 3 stars =====================
    {
      id: 'colossus', name: 'Colossus', awakenName: 'Organic Steel', element: 'power', role: 'defense', stars: 3,
      base: base('defense', 3, { hp: 1.08 }),
      bio: 'Piotr Rasputin turns his body into organic steel. Gentle giant, devastating punch.',
      skills: [
        { name: 'Steel Fist', tgt: 'enemy', mult: 1.5, defMult: 2.5, anim: 'melee', vfx: 'smash',
          desc: 'A punch whose damage scales with Defense.' },
        { name: 'Organic Steel', tgt: 'allies', cd: 4, allyFx: [{ k: 'defUp', t: 2 }], selfFx: [{ k: 'counter', t: 2 }], anim: 'cast', vfx: 'metal',
          desc: 'Grants Defense Up to all allies for 2 turns and Counter to himself.' },
        { name: 'Fastball Special', tgt: 'enemy', cd: 4, mult: 1.8, defMult: 2.8, atb: { allies: 25 }, anim: 'melee', vfx: 'smash',
          desc: 'Hurls a teammate at the enemy! Increases the Attack Bar of all allies by 25%.' },
      ],
    },
    {
      id: 'iceman', name: 'Iceman', awakenName: 'Omega Iceman', element: 'psionic', role: 'attack', stars: 3,
      base: base('attack', 3, { spd: 2 }),
      bio: 'Bobby Drake covers himself in ice and freezes everything in sight.',
      skills: [
        { name: 'Ice Shard', tgt: 'enemy', mult: 3.6, fx: [{ k: 'freeze', ch: 15, t: 1 }], anim: 'ranged', vfx: 'ice',
          desc: '15% chance to Freeze the target for 1 turn.' },
        { name: 'Ice Slide', tgt: 'enemies', cd: 3, mult: 2.1, fx: [{ k: 'spdDown', ch: 50, t: 2 }], anim: 'cast', vfx: 'iceAll',
          desc: 'Attacks all enemies. 50% chance to Slow them for 2 turns.' },
        { name: 'Absolute Zero', tgt: 'enemy', cd: 5, mult: 5.5, fx: [{ k: 'freeze', ch: 60, t: 1 }], anim: 'cast', vfx: 'iceBig',
          desc: 'Encases the target in ice. 60% chance to Freeze for 1 turn.' },
      ],
    },
    {
      id: 'kitty', name: 'Shadowcat', awakenName: 'Kate Pryde', element: 'agility', role: 'support', stars: 3,
      base: base('support', 3, { spd: 6 }),
      bio: 'Kitty Pryde phases through walls, attacks and anything else that gets in her way.',
      skills: [
        { name: 'Phase Strike', tgt: 'enemy', mult: 3.3, ignoreDef: 40, anim: 'melee', vfx: 'phase',
          desc: 'Strikes from inside the target, ignoring 40% of its Defense.' },
        { name: 'Phase Shift', tgt: 'ally', cd: 4, allyFx: [{ k: 'invincible', t: 1 }], cleanse: { n: 99, to: 'target' }, anim: 'cast', vfx: 'phase',
          desc: 'Makes an ally Invincible for 1 turn and removes all its harmful effects.' },
        { name: 'Intangible', passive: true, dodge: 25,
          desc: '25% chance to phase through enemy attacks.' },
      ],
    },
    {
      id: 'jubilee', name: 'Jubilee', awakenName: 'Firework Queen', element: 'cosmic', role: 'attack', stars: 3,
      base: base('attack', 3, { spd: 4 }),
      bio: 'A mall rat with an attitude who fires plasma fireworks from her fingertips.',
      skills: [
        { name: 'Fireworks', tgt: 'enemy', hits: 3, mult: 3.5, fx: [{ k: 'atkDown', ch: 15, t: 2 }], anim: 'ranged', vfx: 'fireworks',
          desc: 'Fires 3 bursts. Each has a 15% chance to decrease Attack.' },
        { name: 'Blinding Flash', tgt: 'enemies', cd: 4, mult: 2.3, fx: [{ k: 'atkDown', ch: 50, t: 2 }], anim: 'cast', vfx: 'flash',
          desc: 'Attacks all enemies. 50% chance to decrease their Attack for 2 turns.' },
        { name: 'Mall Rat Rush', tgt: 'enemy', cd: 3, mult: 4.2, atb: { self: 30 }, anim: 'ranged', vfx: 'fireworks',
          desc: 'A big blast. Gains 30% Attack Bar.' },
      ],
    },
    {
      id: 'angel', name: 'Angel', awakenName: 'Archangel', element: 'cosmic', role: 'support', stars: 3,
      base: base('support', 3, { spd: 8 }),
      bio: 'Warren Worthington III. His wings carry him high, and his blood can heal.',
      skills: [
        { name: 'Wing Slash', tgt: 'enemy', mult: 3.4, anim: 'melee', vfx: 'feathers', atb: { self: 10 },
          desc: 'Dives at the target. Gains 10% Attack Bar.' },
        { name: 'Healing Blood', tgt: 'ally', cd: 3, heal: { pct: 35, to: 'target' }, cleanse: { n: 99, to: 'target' }, anim: 'cast', vfx: 'heal',
          desc: 'Recovers 35% HP of an ally and removes all its harmful effects.' },
        { name: 'Feather Storm', tgt: 'rand', cd: 4, hits: 4, mult: 1.7, fx: [{ k: 'bleed', ch: 30, t: 2 }], anim: 'ranged', vfx: 'feathers',
          desc: 'Launches 4 razor feathers at random enemies. 30% chance each to inflict Bleed.' },
      ],
    },
    {
      id: 'bishop', name: 'Bishop', awakenName: 'Lucas Bishop', element: 'psionic', role: 'hp', stars: 3,
      base: base('hp', 3, {}),
      bio: 'A time-displaced soldier who absorbs energy and throws it back twice as hard.',
      skills: [
        { name: 'Plasma Rifle', tgt: 'enemy', mult: 2.4, hpMult: 0.1, anim: 'ranged', vfx: 'plasma',
          desc: 'A plasma shot whose damage scales with max HP.' },
        { name: 'Energy Absorption', tgt: 'self', cd: 4, shield: { pct: 30, to: 'self', t: 2 }, selfFx: [{ k: 'counter', t: 2 }], anim: 'cast', vfx: 'absorb',
          desc: 'Gains a Shield worth 30% of his max HP and Counter for 2 turns.' },
        { name: 'Energy Release', tgt: 'enemies', cd: 4, mult: 1.6, hpMult: 0.12, anim: 'cast', vfx: 'plasmaAll',
          desc: 'Releases absorbed energy at all enemies, damage scaling with max HP.' },
      ],
    },
    {
      id: 'havok', name: 'Havok', awakenName: 'Alex Summers', element: 'cosmic', role: 'attack', stars: 3,
      base: base('attack', 3, {}),
      bio: 'Cyclops\' brother absorbs cosmic radiation and releases it as plasma waves.',
      skills: [
        { name: 'Plasma Wave', tgt: 'enemy', mult: 3.7, anim: 'ranged', vfx: 'plasma',
          desc: 'Fires a concentric wave of plasma.' },
        { name: 'Cosmic Plasma', tgt: 'enemies', cd: 4, mult: 2.9, fx: [{ k: 'defDown', ch: 40, t: 2 }], anim: 'cast', vfx: 'plasmaAll',
          desc: 'Blasts all enemies. 40% chance to decrease their Defense for 2 turns.' },
      ],
    },
    {
      id: 'banshee', name: 'Banshee', awakenName: 'Sean Cassidy', element: 'agility', role: 'support', stars: 3,
      base: base('support', 3, { spd: 4 }),
      bio: 'His sonic scream can shatter steel and let him soar on sound waves.',
      skills: [
        { name: 'Sonic Scream', tgt: 'enemy', mult: 3.3, fx: [{ k: 'stun', ch: 20, t: 1 }], anim: 'cast', vfx: 'sonic',
          desc: '20% chance to Stun the target for 1 turn.' },
        { name: 'Sonic Wave', tgt: 'enemies', cd: 4, mult: 1.9, atb: { target: -25, ch: 70 }, anim: 'cast', vfx: 'sonic',
          desc: 'Attacks all enemies. 70% chance to decrease their Attack Bar by 25%.' },
        { name: 'Sonic Flight', tgt: 'allies', cd: 4, atb: { allies: 25 }, allyFx: [{ k: 'spdUp', t: 2 }], anim: 'cast', vfx: 'buff',
          desc: 'Increases the Attack Bar of all allies by 25% and grants Speed Up for 2 turns.' },
      ],
    },
    {
      id: 'pyro', name: 'Pyro', awakenName: 'St. John Allerdyce', element: 'power', role: 'attack', stars: 3,
      base: base('attack', 3, {}),
      bio: 'A Brotherhood firestarter. He can\'t make flames, but give him a spark and watch it burn.',
      skills: [
        { name: 'Flame Jet', tgt: 'enemy', mult: 3.5, fx: [{ k: 'burn', ch: 50, t: 2 }], anim: 'ranged', vfx: 'flame',
          desc: '50% chance to inflict Burn for 2 turns.' },
        { name: 'Inferno', tgt: 'enemies', cd: 4, mult: 2.4, fx: [{ k: 'burn', ch: 60, t: 2 }], anim: 'cast', vfx: 'inferno',
          desc: 'Attacks all enemies. 60% chance to inflict Burn for 2 turns.' },
        { name: 'Pyromaniac', passive: true, bonusVs: { debuff: 'burn', mult: 1.3 },
          desc: 'Deals 30% more damage to Burning enemies.' },
      ],
    },
    {
      id: 'blob', name: 'Blob', awakenName: 'Fred Dukes', element: 'agility', role: 'hp', stars: 3,
      base: base('hp', 3, { hp: 1.1, spd: -6 }),
      bio: 'An immovable object. Bullets bounce off his belly and he never budges an inch.',
      skills: [
        { name: 'Belly Bounce', tgt: 'enemy', mult: 2.2, hpMult: 0.11, anim: 'melee', vfx: 'smash',
          desc: 'Damage scales with max HP.' },
        { name: 'Immovable', tgt: 'self', cd: 4, selfFx: [{ k: 'defUp', t: 2 }], fx: [{ k: 'provoke', ch: 70, t: 1, to: 'enemies' }], anim: 'cast', vfx: 'buff',
          desc: 'Gains Defense Up for 2 turns. 70% chance to Provoke all enemies for 1 turn.' },
        { name: 'Blubber', passive: true, dmgTaken: 0.8,
          desc: 'Takes 20% less damage from every attack.' },
      ],
    },
    {
      id: 'avalanche', name: 'Avalanche', awakenName: 'Dominikos', element: 'agility', role: 'attack', stars: 3,
      base: base('attack', 3, {}),
      bio: 'A Brotherhood member who creates earthquakes with a touch.',
      skills: [
        { name: 'Tremor', tgt: 'enemy', mult: 3.5, atb: { target: -10 }, anim: 'cast', vfx: 'quake',
          desc: 'Shakes the ground under the target, decreasing its Attack Bar by 10%.' },
        { name: 'Earthquake', tgt: 'enemies', cd: 4, mult: 2.4, fx: [{ k: 'stun', ch: 25, t: 1 }], anim: 'cast', vfx: 'quakeAll',
          desc: 'Attacks all enemies. 25% chance to Stun them for 1 turn.' },
      ],
    },

    // ===================== 1-2 stars (recruits) =====================
    {
      id: 'toad', name: 'Toad', element: 'agility', role: 'attack', stars: 2,
      base: base('attack', 2, { spd: 6 }),
      bio: 'A leaping Brotherhood lackey with a very long tongue.',
      skills: [
        { name: 'Tongue Lash', tgt: 'enemy', mult: 3.2, fx: [{ k: 'spdDown', ch: 25, t: 2 }], anim: 'melee', vfx: 'kick',
          desc: '25% chance to Slow the target for 2 turns.' },
        { name: 'Slime Spit', tgt: 'enemy', cd: 3, mult: 2.8, fx: [{ k: 'defDown', ch: 60, t: 2 }], anim: 'ranged', vfx: 'slime',
          desc: '60% chance to decrease the target\'s Defense for 2 turns.' },
      ],
    },
    {
      id: 'acolyte', name: 'Acolyte', element: 'shadow', role: 'attack', stars: 2,
      base: base('attack', 2, {}),
      bio: 'A fanatical follower of Magneto in red armor.',
      skills: [
        { name: 'Energy Bolt', tgt: 'enemy', mult: 3.3, anim: 'ranged', vfx: 'plasma', desc: 'A blast of mutant energy.' },
        { name: 'Zealot Strike', tgt: 'enemy', cd: 3, mult: 4.2, fx: [{ k: 'atkDown', ch: 40, t: 2 }], anim: 'melee', vfx: 'kick',
          desc: '40% chance to decrease the target\'s Attack.' },
      ],
    },
    {
      id: 'purifier', name: 'Purifier', element: 'cosmic', role: 'defense', stars: 2,
      base: base('defense', 2, {}),
      bio: 'An anti-mutant zealot in white armor.',
      skills: [
        { name: 'Rifle Burst', tgt: 'enemy', hits: 2, mult: 1.4, defMult: 2.0, anim: 'ranged', vfx: 'bullets', desc: 'Two shots scaling with Defense.' },
        { name: 'Riot Shield', tgt: 'self', cd: 4, selfFx: [{ k: 'defUp', t: 2 }], fx: [{ k: 'provoke', ch: 50, t: 1, to: 'enemies' }], anim: 'cast', vfx: 'buff',
          desc: 'Gains Defense Up. 50% chance to Provoke all enemies.' },
      ],
    },
    {
      id: 'morlock', name: 'Morlock', element: 'agility', role: 'hp', stars: 1,
      base: base('hp', 1, {}),
      bio: 'A mutant from the tunnels beneath New York.',
      skills: [
        { name: 'Tunnel Ambush', tgt: 'enemy', mult: 2.2, hpMult: 0.1, anim: 'melee', vfx: 'kick', desc: 'Damage scales with max HP.' },
        { name: 'Patch Up', tgt: 'self', cd: 3, heal: { pct: 25, to: 'self' }, anim: 'cast', vfx: 'heal', desc: 'Recovers 25% of own HP.' },
      ],
    },
    {
      id: 'hellfire', name: 'Hellfire Guard', element: 'power', role: 'attack', stars: 1,
      base: base('attack', 1, {}),
      bio: 'A masked guard of the Hellfire Club.',
      skills: [
        { name: 'Pistol Shot', tgt: 'enemy', mult: 3.2, anim: 'ranged', vfx: 'bullets', desc: 'A single shot.' },
        { name: 'Grenade', tgt: 'enemies', cd: 4, mult: 1.8, anim: 'ranged', vfx: 'explosion', desc: 'Damages all enemies.' },
      ],
    },
  ];

  // Enemy-only units (not summonable)
  const E = [
    {
      id: 'sentinel', name: 'Sentinel', element: 'psionic', role: 'defense', stars: 4, enemyOnly: true,
      base: base('defense', 4, { hp: 1.6, atk: 1.15, spd: -8 }),
      skills: [
        { name: 'Eye Beam', tgt: 'enemy', mult: 1.8, defMult: 2.4, fx: [{ k: 'defDown', ch: 30, t: 2 }], anim: 'ranged', vfx: 'optic', desc: 'A focused beam.' },
        { name: 'Mutant Capture', tgt: 'enemy', cd: 4, mult: 1.6, defMult: 2.6, fx: [{ k: 'stun', ch: 60, t: 1 }], anim: 'ranged', vfx: 'net', desc: '60% chance to Stun.' },
        { name: 'Purge Protocol', tgt: 'enemies', cd: 5, mult: 1.2, defMult: 1.8, fx: [{ k: 'burn', ch: 50, t: 2 }], anim: 'cast', vfx: 'inferno', desc: 'Burns all mutants.' },
      ],
    },
    {
      id: 'drone', name: 'Sentinel Drone', element: 'psionic', role: 'attack', stars: 2, enemyOnly: true,
      base: base('attack', 2, { spd: 4 }),
      skills: [
        { name: 'Laser', tgt: 'enemy', mult: 3.3, anim: 'ranged', vfx: 'laser', desc: 'A laser shot.' },
        { name: 'Overload', tgt: 'enemy', cd: 3, mult: 4.0, anim: 'ranged', vfx: 'explosion', desc: 'A big blast.' },
      ],
    },
  ];

  G.HEROES = {};
  for (const h of H.concat(E)) {
    h.skills.forEach((s, i) => { s.idx = i; s.cd = s.cd || 0; s.hits = s.hits || 1; });
    G.HEROES[h.id] = h;
  }
  G.SUMMONABLE = H.map((h) => h.id);
  G.heroesByStars = (st) => H.filter((h) => h.stars === st).map((h) => h.id);
  G.heroDisplayName = (def, awakened) => (awakened && def.awakenName ? def.awakenName : def.name);
})();
