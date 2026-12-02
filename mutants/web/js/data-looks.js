'use strict';
// Original costume designs for every mutant (art direction: graphite field suits with a personal accent
// color and glowing seams for the team, distinct faction looks for the villains). Read by sprites.js.
(function () {
  const SK = { fair: '#f6d6c0', light: '#f0c29a', tan: '#d9a273', brown: '#9c6644', dark: '#6b4226' };
  G.LOOKS = {
    wolverine: {
      look: { skin: SK.light, hair: '#2a2230', hairStyle: 'wild', extras: ['sideburns', 'stubble'], eyes: '#7a5a2a', bulk: 1,
        suit: '#4f6e2a', chest: '#62853a', accent: '#ffa522', trim: '#ffd27a', arms: '#4f6e2a', gloves: '#5a3a22', legs: '#3a4a2a', boots: '#4a2e18',
        belt: '#4a3022', buckle: '#e8902a', shoulderPads: '#e8902a', emblem: 'chevron', emblemColor: '#e8902a', weapon: 'claws' },
      awake: { jacket: '#5a3a24', chest: '#d8d2c4', suit: '#d8d2c4', accent: '#5a3a24', arms: '#5a3a24', legs: '#2a3550', shoulderPads: null, emblem: null, trim: '#e8c890' },
    },
    jean: {
      look: { skin: SK.fair, hair: '#d8481e', hairStyle: 'long', eyes: '#1f9e8a', blush: true,
        suit: '#1d4f5c', chest: '#23697a', accent: '#f0708a', trim: '#ffc0d0', gloves: '#f0708a', boots: '#f0708a', belt: '#f0708a', emblem: 'flame', emblemColor: '#ffc0d0' },
      awake: { hairStyle: 'flame', hair: '#ff5a1c', suit: '#7a1018', chest: '#a8161e', accent: '#ffb030', trim: '#fff0a0', gloves: '#ffb030', boots: '#ffb030', belt: '#ffb030',
        emblemColor: '#ffe080', aura: '#ff8a1c', eyes: '#ffcf3a', eyeGlow: true },
    },
    magneto: {
      look: { skin: SK.fair, hair: '#e8e8f0', hairStyle: 'short', mask: 'helm', maskColor: '#5a6478', maskColor2: '#2a2f48', eyes: '#5a6a8a', bulk: 1,
        suit: '#5a34b0', chest: '#b8c2dc', accent: '#9a7aff', trim: '#d8c8ff', gloves: '#b8c2dc', boots: '#b8c2dc', belt: '#2a1a60',
        cape: '#3a1a8a', capeIn: '#b8a0ff', collar: '#b8c2dc' },
      awake: { suit: '#e4e4ee', chest: '#b8b8c8', accent: '#3a2a6a', cape: '#1a1d30', capeIn: '#c8b8ff', maskColor: '#e4e4ee', maskColor2: '#8a7ad8', trim: '#a070ff', aura: '#b070ff' },
    },
    profx: {
      look: { skin: SK.fair, hairStyle: 'bald', eyes: '#3a6ab0', suit: '#e8e8f0', jacket: '#3a3550', arms: '#3a3550', chest: '#e8e8f0', tie: '#2a8a9a',
        gloves: SK.fair, legs: '#3a3550', boots: '#15151c', chair: true },
      awake: { jacket: '#e8dcb0', arms: '#e8dcb0', legs: '#e8dcb0', tie: '#3a6ab0', aura: '#7ac8ff', eyeGlow: true, eyes: '#9ad8ff' },
    },
    storm: {
      look: { skin: SK.dark, hair: '#f4f4fa', hairStyle: 'long', eyes: '#e8f4ff', eyeGlow: true, extras: ['tiara'],
        suit: '#2e5ab8', chest: '#3a6cd0', accent: '#e8f0ff', trim: '#bff0ff', bareArms: true, gloves: '#d8e4f4', boots: '#d8e4f4', belt: '#d8e4f4',
        cape: '#e8f0ff', capeIn: '#2e5ab8', emblem: 'bolt', emblemColor: '#9ae0ff' },
      awake: { hairStyle: 'mohawk', suit: '#16161c', chest: '#22222c', cape: '#16161c', capeIn: '#7a2a2a', bareArms: false, arms: '#16161c', aura: '#bfe6ff' },
    },
    apocalypse: {
      look: { skin: '#8c8ca2', hairStyle: 'bald', mask: 'crown', maskColor: '#8a6a2a', maskColor2: '#2a2014', eyes: '#ff3a3a', eyeGlow: true, extras: ['lips'], bulk: 2,
        suit: '#2a2014', chest: '#8a6a2a', accent: '#5a4418', trim: '#ffcf5a', armor: true, gloves: '#2a2014', legs: '#1a140c', boots: '#8a6a2a', cape: '#1a140c', capeIn: '#8a6a2a' },
      awake: { chest: '#5a2a8a', maskColor: '#5a2a8a', boots: '#5a2a8a', capeIn: '#5a2a8a', trim: '#d07aff', aura: '#7a3aff' },
    },
    cyclops: {
      look: { skin: SK.fair, hair: '#6a4424', hairStyle: 'swept', mask: 'goggles', maskColor: '#ff2a3a', maskColor2: '#2a2d3a',
        suit: '#2a48a8', chest: '#3458c0', accent: '#2ad8e0', trim: '#aaf6ff', gloves: '#2ad8e0', boots: '#1e2e70', belt: '#2ad8e0', buckle: '#ff2a3a',
        shoulderPads: '#2ab8c8', emblem: 'hex', emblemColor: '#2ab8c8' },
      awake: { suit: '#14161c', chest: '#1e2129', accent: '#ff2a3a', gloves: '#1e2129', shoulderPads: '#ff2a3a', trim: '#ff8a8a', emblemColor: '#ff2a3a', belt: '#ff2a3a' },
    },
    rogue: {
      look: { skin: SK.fair, hair: '#8a3a1e', hairStyle: 'longFront', extras: ['streak'], eyes: '#2f8a6a',
        suit: '#7a2a9a', chest: '#9a3abf', accent: '#2ae0a8', jacket: '#3a3a4a', gloves: '#2ac8a0', boots: '#2a2a34', belt: '#2ac8a0', trim: '#8affe0' },
      awake: { suit: '#1a1d24', chest: '#262a34', jacket: '#6a2a2a', accent: '#ff6a5a', gloves: '#ff6a5a', trim: '#ffb0a0' },
    },
    gambit: {
      look: { skin: SK.fair, hair: '#6a4424', hairStyle: 'long', eyes: '#ff2a2a', sclera: '#1a1010', extras: ['stubble'], mask: 'hood', maskColor: '#2a2a38',
        suit: '#5a2a9a', chest: '#7a3ac0', accent: '#d07aff', coat: '#3a2a4a', gloves: '#1a1a22', legs: '#22222c', boots: '#1a1a22', belt: '#1a1a22', trim: '#d8a0ff', weapon: 'staff' },
      awake: { coat: '#5a3a24', suit: '#1a1a24', accent: '#ff4ab0', trim: '#ff9ad8', aura: '#ff4ab0' },
    },
    nightcrawler: {
      look: { skin: '#3a2a8a', hair: '#141030', hairStyle: 'wild', eyes: '#ffe23a', sclera: '#ffe23a', eyeGlow: true, extras: ['ears', 'fangs'],
        suit: '#1e2a5a', chest: '#18c0b0', accent: '#18c0b0', gloves: '#e8e8f0', boots: '#1aa0a0', belt: '#1c2430', tail: '#3a2a8a', trim: '#8affff' },
      awake: { suit: '#2a1a3a', chest: '#c050ff', accent: '#c050ff', boots: '#2a1a3a', aura: '#6a4aff', trim: '#e8c8ff' },
    },
    psylocke: {
      look: { skin: SK.fair, hair: '#2a1a4a', hairStyle: 'long', eyes: '#ff50c0',
        suit: '#0e7a7a', chest: '#12969a', accent: '#ff3ab0', trim: '#ff9ae0', bareArms: true, gloves: '#123a40', boots: '#123a40', belt: '#ff3ab0', weapon: 'psiblade' },
      awake: { suit: '#14141e', chest: '#1e1e2c', accent: '#ff3a5a', aura: '#ff50d0' },
    },
    emma: {
      look: { skin: '#f8e0d0', hair: '#fff0c0', hairStyle: 'bob', eyes: '#5a6ad0',
        suit: '#d8d0f0', chest: '#ece6fa', accent: '#9a8ae0', trim: '#c8c0ff', gloves: '#d8d0f0', boots: '#d8d0f0', belt: '#9a8ae0',
        cape: '#ece6fa', capeIn: '#9a8ae0', collar: '#d8d0f0' },
      awake: { skin: '#d4ecff', suit: '#e8f4ff', chest: '#ffffff', aura: '#bfe6ff', trim: '#9ae0ff' },
    },
    mystique: {
      look: { skin: '#2a7ab8', hair: '#d42a1e', hairStyle: 'slick', eyes: '#ffe23a', sclera: '#ffe23a',
        suit: '#1a1a22', chest: '#24242e', accent: '#d4a42a', trim: '#ffe08a', bareArms: true, legs: '#1a1a22', gloves: '#2a7ab8', boots: '#d4a42a', belt: '#d4a42a' },
      awake: { suit: '#e8e8f0', chest: '#ffffff', legs: '#2a7ab8', aura: '#ffcf3a' },
    },
    sabretooth: {
      look: { skin: SK.light, hair: '#e8c060', hairStyle: 'wild', eyes: '#c8a020', extras: ['fangs', 'stubble'], bulk: 1,
        suit: '#3a3a30', chest: '#4a4a3c', coat: '#2a3a2a', collar: '#c8b890', fur: true, gloves: SK.light, legs: '#2a2418', boots: '#1e140c', belt: '#1e140c', weapon: 'talons' },
      awake: { coat: '#1e1e1e', suit: '#5a1a1a', chest: '#6a2222' },
    },
    beast: {
      look: { skin: '#4a4aa8', hair: '#34348a', hairStyle: 'wild', eyes: '#1a1a1a', extras: ['ears', 'fangs', 'glasses'], bulk: 2,
        suit: '#4a4aa8', chest: '#5a5ab8', bareArms: true, gloves: '#4a4aa8', legs: '#3a3a44', boots: '#4a4aa8', belt: '#8a6a3a' },
      awake: { coat: '#f0f0f4', legs: '#2a2a3a', aura: '#5ad8ff' },
    },
    juggernaut: {
      look: { skin: SK.light, hairStyle: 'bald', mask: 'dome', maskColor: '#8a4a22', maskColor2: '#ffb02a', bulk: 2,
        suit: '#8a4a22', chest: '#d43a2a', accent: '#ffb02a', trim: '#ffd07a', armor: true, gloves: '#5a3018', legs: '#6a3a1a', boots: '#4a2812', belt: '#2a1608' },
      awake: { maskColor: '#c03030', chest: '#ff5a3a', suit: '#5a1a1a', aura: '#ff3030' },
    },
    sinister: {
      look: { skin: '#ecebf2', hair: '#121216', hairStyle: 'slick', eyes: '#ff2a2a', eyeGlow: true, extras: ['gem'],
        suit: '#16161e', chest: '#22222c', coat: '#16161e', collar: '#7a1a2a', accent: '#3a3a4a', trim: '#ff3a4a', gloves: '#16161e', boots: '#16161e', belt: '#7a1a2a' },
      awake: { trim: '#a050ff', collar: '#4a1a8a', aura: '#ff2a50' },
    },
    colossus: {
      look: { skin: '#b8c4d8', hair: '#1a1a24', hairStyle: 'short', eyes: '#3a4a6a', extras: ['metal'], bulk: 2,
        suit: '#4a5068', chest: '#ff7a2a', accent: '#ff7a2a', trim: '#ffb07a', bareArms: true, gloves: '#b8c4d8', legs: '#3a3f4c', boots: '#e8702a', belt: '#1e2028' },
      awake: { suit: '#1a1a24', chest: '#2a8ad8', accent: '#2a8ad8', boots: '#2a8ad8', trim: '#8ad0ff', aura: '#d8e8ff' },
    },
    iceman: {
      look: { skin: '#9ad8ff', hair: '#d8f4ff', hairStyle: 'spiky', eyes: '#e8ffff', sclera: '#e8ffff', extras: ['ice'],
        suit: '#9ad8ff', chest: '#b8e8ff', accent: '#d8f4ff', gloves: '#d8f4ff', boots: '#d8f4ff', belt: '#d8f4ff' },
      awake: { skin: '#4ab0ff', suit: '#4ab0ff', chest: '#7ac8ff', aura: '#c8f0ff' },
    },
    kitty: {
      look: { skin: SK.fair, hair: '#6a4424', hairStyle: 'ponytail', eyes: '#5a3a2a', blush: true,
        suit: '#4a2a9a', chest: '#c8b0ff', accent: '#c8b0ff', trim: '#e8d8ff', gloves: '#2a2440', boots: '#b8a0ff', belt: '#2a2440' },
      awake: { chest: '#2a2440', accent: '#ff8ad0', boots: '#ff8ad0', aura: '#e8c8ff' },
    },
    jubilee: {
      look: { skin: SK.light, hair: '#1a1a2a', hairStyle: 'bob', eyes: '#3a2a1a', extras: ['shades'], blush: true,
        suit: '#ff5aa0', jacket: '#3ad8a0', legs: '#3a4ad8', gloves: '#ff5aa0', boots: '#f0f0f4', belt: '#3a4ad8' },
      awake: { jacket: '#ffd23a', suit: '#3ad8a0', aura: '#ffe23a' },
    },
    angel: {
      look: { skin: SK.fair, hair: '#ffd86a', hairStyle: 'swept', eyes: '#3a7ad8',
        suit: '#f0f0f6', chest: '#ffffff', accent: '#e0b040', trim: '#ffe08a', gloves: '#e0b040', boots: '#e0b040', belt: '#e0b040', wings: 'feather', wingColor: '#f6f6fc' },
      awake: { skin: '#3a6ad8', hair: '#141414', suit: '#1a1a3a', chest: '#24244a', accent: '#9a9ab0', gloves: '#9a9ab0', boots: '#9a9ab0', belt: '#9a9ab0',
        wings: 'metal', wingColor: '#9ab0c8', eyes: '#ffffff', sclera: '#101020', trim: '#ff5ad8' },
    },
    bishop: {
      look: { skin: SK.brown, hair: '#141414', hairStyle: 'ponytail', eyes: '#3a2a1a', extras: ['tattoo'], bulk: 1,
        suit: '#3a4a6a', chest: '#5a74b8', accent: '#5a74b8', trim: '#8ab0ff', armor: true, gloves: '#141414', boots: '#141414', belt: '#141414', weapon: 'gun' },
      awake: { chest: '#c8a42a', accent: '#c8a42a', trim: '#ffe08a', aura: '#ffcf3a' },
    },
    havok: {
      look: { skin: SK.fair, hair: '#e0bc6a', hairStyle: 'swept', eyes: '#3a6ab0',
        suit: '#1a2a6a', chest: '#243a8a', accent: '#2a3a8a', trim: '#ffd23f', emblem: 'core', emblemColor: '#ffd23f', gloves: '#1a2240', boots: '#1a2240' },
      awake: { suit: '#e8e8f0', chest: '#ffffff', accent: '#c8c8d8', trim: '#ff5a1c', emblemColor: '#ff5a1c', gloves: '#c8c8d8', boots: '#c8c8d8' },
    },
    banshee: {
      look: { skin: SK.fair, hair: '#e07a2a', hairStyle: 'short', eyes: '#2f8a4a', extras: ['freckles', 'wingsuit'],
        suit: '#2a6a4a', chest: '#348a5a', accent: '#c8f040', trim: '#d8ff8a', gloves: '#a8e040', boots: '#3a4450', belt: '#a8e040' },
      awake: { suit: '#16161e', chest: '#22222c', accent: '#40e0a0', aura: '#8affaa' },
    },
    pyro: {
      look: { skin: SK.fair, hair: '#e0a040', hairStyle: 'spiky', eyes: '#3a2a1a', extras: ['tank'],
        suit: '#3a3a4a', chest: '#5a2a1a', accent: '#ff7a1a', trim: '#ffc06a', gloves: '#3a2414', boots: '#3a2414', belt: '#ff7a1a', weapon: 'flamer' },
      awake: { suit: '#5a1010', chest: '#7a1a14', aura: '#ff8a1c' },
    },
    blob: {
      look: { skin: SK.light, hair: '#3a2a1a', hairStyle: 'short', eyes: '#3a2a1a', extras: ['stubble'], bulk: 3,
        suit: '#e8e4dc', chest: '#f4f0e8', bareArms: true, legs: '#4a5a3a', boots: '#3a2a1a', belt: '#3a2a1a' },
      awake: { suit: '#ffd21a', chest: '#ffe04a', aura: '#ffe23a' },
    },
    avalanche: {
      look: { skin: SK.tan, hair: '#3a2a1a', hairStyle: 'short', mask: 'dome', maskColor: '#7a6a5a', maskColor2: '#4a3e34',
        suit: '#5a4e44', chest: '#7a6a5a', accent: '#c8a060', trim: '#ffd890', armor: true, gloves: '#4a3e34', legs: '#4a3e34', boots: '#2a2018' },
      awake: { suit: '#3a5a3a', chest: '#4a7a4a', maskColor: '#4a7a4a', aura: '#c8a060' },
    },
    toad: {
      look: { skin: '#8ab04a', hair: '#3a3a1a', hairStyle: 'short', eyes: '#ffe23a', sclera: '#ffe23a',
        suit: '#5a4a3a', chest: '#6a5a44', accent: '#3a3024', gloves: '#8ab04a', boots: '#3a3024', belt: '#3a3024' },
    },
    acolyte: {
      look: { skin: SK.light, hair: '#3a2a1a', hairStyle: 'short', mask: 'helm', maskColor: '#4a4060', maskColor2: '#2a2438',
        suit: '#2a2438', chest: '#6a5a90', accent: '#6a5a90', trim: '#b8a8ff', armor: true, gloves: '#6a5a90', boots: '#6a5a90', belt: '#1a1624' },
    },
    purifier: {
      look: { skin: SK.fair, hairStyle: 'bald', mask: 'hood', maskColor: '#e0dccc', suit: '#d8d4c4', chest: '#e8e4d8', accent: '#9a3a2a', armor: true,
        gloves: '#3a3a44', legs: '#c8c4b4', boots: '#3a3a44', belt: '#9a3a2a', weapon: 'gun', emblem: 'chevron', emblemColor: '#9a3a2a' },
    },
    morlock: {
      look: { skin: '#a8a070', hair: '#4a4a2a', hairStyle: 'wild', extras: ['ears'], suit: '#5a4a3a', chest: '#6a5a44', coat: '#4a3a2a',
        bareArms: true, gloves: '#a8a070', legs: '#4a3a2a', boots: '#2a2a1a' },
    },
    hellfire: {
      look: { skin: SK.light, hair: '#1a1a1a', hairStyle: 'slick', mask: 'mask', maskColor: '#1a1a1a', suit: '#3a0e14', chest: '#4a141c', accent: '#d4a42a',
        trim: '#ffe08a', collar: '#d4a42a', gloves: '#1a1a1a', legs: '#1a1a1a', boots: '#1a1a1a', belt: '#d4a42a', weapon: 'gun' },
    },
    sentinel: { look: { robot: true, suit: '#4a5262', chest: '#2ad8e8', accent: '#2a303c', eyes: '#2ad8e8' } },
    drone: { look: { robot: true, small: true, suit: '#5a6272', accent: '#2a303c', eyes: '#ff3a4a' } },
  };
})();
