// Данные существа и его собственных способностей.
window.CREATURE_TEMPLATES['lake-spirit'] = {
  name: 'Дух озера', type: 'lake-spirit', ai: 'lake-spirit',
  level: 1, baseHP: 1, hpPerLevel: 0, baseWP: 0, wpPerLevel: 0, baseAP: 6, baseMP: 3, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { vit: 0, str: 0, att: 0, int: 0, wis: 0, cha: 0, luc: 0 },
  innateStates: ['water-entity', { id: 'levitation', permanent: true }],
  appearance: {
    sprite: 'assets/map-editor/mobs/lake-spirit.png',
    portrait: 'assets/homm2/portrait-lake-spirit.png',
    sourceSize: { width: 60, height: 72 },
    displaySize: { width: 60, height: 72 },
    padding: { top: 2, right: 1, bottom: 3, left: 1 },
    animations: {
      spriteSheet: 'assets/homm2/animations/lake-spirit.png',
      frameWidth: 120, frameHeight: 144, columns: 4, rows: 7,
      stepDuration: 320, attackDuration: 400,
      directions: {
        right: { idle: 24, walk: [0, 1, 2, 3], attack: [4, 5, 6, 7], shot: [4, 5, 6, 7] },
        left: { idle: 24, walk: [0, 1, 2, 3], attack: [4, 5, 6, 7], shot: [4, 5, 6, 7], mirror: true },
        down: { idle: 25, walk: [8, 9, 10, 11], attack: [12, 13, 14, 15], shot: [12, 13, 14, 15] },
        up: { idle: 26, walk: [16, 17, 18, 19], attack: [20, 21, 22, 23], shot: [20, 21, 22, 23] }
      }
    },
    svg: `<circle cx="20" cy="22" r="12" fill="#2a7fff" stroke="#a0d4ff" stroke-width="2"/><ellipse cx="15" cy="17" rx="3" ry="2" fill="#fff" opacity=".6"/>`
  },
  // Собственные способности: одинаковые id у других существ не связывают их параметры.
  spells: [{
    id: 'water-shot', name: 'Водный выстрел', abilityType: 'spell', magicSchool: 'water', isShot: true,
    description: 'Наносит небольшой урон водой.',
    damageBase: 3, damageType: 'water', baseAccuracy: 80, baseCritChance: 10,
    stackable: false,
    apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
    range: 4, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
    target: 'any',
    iconPath: 'assets/homm2/spell-water-shot.png',
    svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 30 Q2 22 10 14 Q18 6 28 10 Q36 14 34 24 Q32 34 20 34 Q12 34 8 30 Z" fill="#2a7fff" stroke="#a0d4ff" stroke-width="2"/><path d="M14 22 Q18 18 24 20" fill="none" stroke="#d0f4ff" stroke-width="1.5" opacity=".7"/></svg>`
  }],
  spellPages: [
    ['water-shot', null, null, null, null,
      null, null, null, null, null,
      null, null, null, null, null,
      null, null, null, null, null]
  ]
};
