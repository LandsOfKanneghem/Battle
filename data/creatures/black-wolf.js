// Данные существа и его собственных способностей.
window.CREATURE_TEMPLATES['black-wolf'] = {
  name: 'Чёрный волк', type: 'black-wolf', ai: 'black-wolf',
  level: 4, baseHP: 8, hpPerLevel: 5, baseWP: 8, wpPerLevel: 3, baseAP: 7, baseMP: 6, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 25, baseEVA: 30, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { vit: 3, str: 2, att: 5, int: 0, wis: 0, cha: 0, luc: 0 },
  appearance: {
    sprite: 'assets/map-editor/mobs/black-wolf-clean.png',
    portrait: 'assets/homm2/portraits/portrait-black-wolf.png',
    sourceSize: { width: 144, height: 172 },
    displaySize: { width: 90, height: 108 },
    padding: { top: 88, right: 2, bottom: 8, left: 2 },
    animations: {
      spriteSheet: 'assets/homm2/animations/black-wolf-run-v3.png',
      frameWidth: 288, frameHeight: 224, columns: 8, rows: 7,
      viewport: { x: 72, y: 26 },
      // Milliseconds per tile AND per complete eight-frame running cycle.
      // Increase to 480 or 560 to try a slower gait and travel speed.
      stepDuration: 400,
      attackDuration: 400, attackLunge: false,
      directions: {
        right: { idle: 48, walk: [0, 1, 2, 3, 4, 5, 6, 7], attack: [24, 25, 26, 27, 28, 29, 30, 31] },
        left: { idle: 48, walk: [0, 1, 2, 3, 4, 5, 6, 7], attack: [24, 25, 26, 27, 28, 29, 30, 31], mirror: true },
        down: { idle: 49, walk: [8, 9, 10, 11, 12, 13, 14, 15], attack: [32, 33, 34, 35, 36, 37, 38, 39] },
        up: { idle: 50, walk: [16, 17, 18, 19, 20, 21, 22, 23], attack: [40, 41, 42, 43, 44, 45, 46, 47] }
      }
    },
    death: {
      duration: 450, startWithFrame: true, spriteSheet: 'assets/homm2/deaths/black-wolf-clean.png',
      corpseSprites: { right: 'assets/homm2/corpses/black-wolf-clean-right.png',
        down: 'assets/homm2/corpses/black-wolf-clean-down.png', up: 'assets/homm2/corpses/black-wolf-clean-up.png' }
    },
    svg: '<image href="assets/map-editor/mobs/black-wolf-clean.png" width="144" height="172"/>'
  },
  // Собственные способности: одинаковые id у других существ не связывают их параметры.
  spells: [{
    id: 'bite', name: 'Укус волка', abilityType: 'weapon-strike', magicSchool: null, isShot: false,
    description: 'Наносит физический урон и с шансом 75% накладывает на цель 1 стак кровотечения.',
    damageBase: 4, damagePerStr: 1, damageType: 'physical', baseAccuracy: 95, baseCritChance: 5,
    stateId: 'bleeding', stackable: false,
    apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
    range: 1, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
    target: 'any', bleedChance: 75, bleedDuration: 2,
    effectDescription: 'Кровотечение [75%]',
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
