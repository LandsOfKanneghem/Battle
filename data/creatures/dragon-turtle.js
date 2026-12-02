// Данные существа и его собственных способностей.
window.CREATURE_TEMPLATES['dragon-turtle'] = {
  name: 'Драконовая черепаха', type: 'dragon-turtle', ai: 'dragon-turtle',
  level: 3, baseHP: 14, hpPerLevel: 6, baseWP: 10, wpPerLevel: 4, baseAP: 5, baseMP: 3, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 2, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  armorSources: [{ id: 'shell', name: 'Панцирь', ac: 2, maxDurability: 10 }],
  baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { vit: 4, str: 4, att: 0, int: 0, wis: 3, cha: 0, luc: 0 },
  innateStates: ['sharp-shell'],
  appearance: {
    sprite: 'assets/map-editor/mobs/dragon-turtle.png',
    portrait: 'assets/homm2/portraits/portrait-dragon-turtle.png',
    displaySize: { width: 90, height: 108 },
    padding: { top: 20, right: 0, bottom: 3, left: 0 },
    animations: {
      spriteSheet: 'assets/homm2/animations/dragon-turtle.png',
      frameWidth: 144, frameHeight: 172, columns: 4, rows: 7,
      stepDuration: 360, attackDuration: 440,
      directions: {
        right: { idle: 24, walk: [0, 1, 2, 3], attack: [4, 5, 6, 7] },
        left: { idle: 24, walk: [0, 1, 2, 3], attack: [4, 5, 6, 7], mirror: true },
        down: { idle: 25, walk: [8, 9, 10, 11], attack: [12, 13, 14, 15] },
        up: { idle: 26, walk: [16, 17, 18, 19], attack: [20, 21, 22, 23] }
      }
    },
    death: {
      duration: 450, spriteSheet: 'assets/homm2/deaths/dragon-turtle.png',
      corpseSprites: { right: 'assets/homm2/corpses/dragon-turtle-right.png',
        down: 'assets/homm2/corpses/dragon-turtle-down.png', up: 'assets/homm2/corpses/dragon-turtle-up.png' }
    },
    svg: `
        <path d="M8 27 L5 34 H11 L15 27 M24 27 L25 34 H31 L29 26" fill="#66693b" stroke="#30291b"/>
        <path d="M4 26 Q4 13 18 13 Q31 13 33 26 Z" fill="#84602f" stroke="#30291b" stroke-width="2"/>
        <path d="M9 16 L11 11 L14 15 M18 14 L20 9 L23 15 M27 17 L29 13 L31 20" fill="#ba9954" stroke="#62451f"/>
        <path d="M29 23 Q34 17 38 22 L39 28 L34 27 L30 29 Z" fill="#777745" stroke="#30291b"/>
        <circle cx="36" cy="23" r="1" fill="#ffca36"/>`
  },
  // Собственные способности: одинаковые id у других существ не связывают их параметры.
  spells: [{
    id: 'bite', name: 'Укус черепахи', abilityType: 'weapon-strike', magicSchool: null, isShot: false,
    damageBase: 4, damagePerStr: 1, damageType: 'physical', baseAccuracy: 95, baseCritChance: 0,
    stackable: false,
    apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
    range: 1, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
    target: 'any',
    iconPath: 'assets/homm2/spells/spell-bite.png',
    svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 8 Q10 4 14 6 L18 10 Q20 8 22 10 L26 6 Q30 4 32 8 L28 18 L32 28 Q30 32 26 30 L22 26 Q20 28 18 26 L14 30 Q10 32 8 28 L12 18 Z" fill="#c93650" stroke="#ffadb6" stroke-width="2"/><circle cx="16" cy="14" r="2" fill="#fff"/><circle cx="24" cy="14" r="2" fill="#fff"/></svg>`
  }],
  spellPages: [
    ['bite', null, null, null, null,
      null, null, null, null, null,
      null, null, null, null, null,
      null, null, null, null, null]
  ]
};
