// Данные существа: характеристики, графика и раскладка книги.
window.CREATURE_TEMPLATES['specter'] = {
  name: 'Спектр', type: 'specter', ai: 'specter',
  level: 8, baseHP: 8, hpPerLevel: 5, baseWP: 15, wpPerLevel: 6, baseAP: 6, baseMP: 4, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { vit: 2, str: 2, att: 1, int: 2, wis: 2, cha: 1, luc: 0 },
  appearance: {
    sprite: 'assets/map-editor/mobs/specter-blue.png',
    portrait: 'assets/homm2/portrait-specter.png',
    sourceSize: { width: 144, height: 172 },
    displaySize: { width: 72, height: 86 },
    padding: { top: 2, right: 2, bottom: 2, left: 2 },
    animations: {
      spriteSheet: 'assets/homm2/animations/specter-blue.png',
      frameWidth: 144, frameHeight: 172, columns: 4, rows: 7,
      stepDuration: 320, attackDuration: 400,
      directions: {
        right: { idle: 24, walk: [0, 1, 2, 3], attack: [4, 5, 6, 7], cast: [4, 5, 6, 7] },
        left: { idle: 24, walk: [0, 1, 2, 3], attack: [4, 5, 6, 7], cast: [4, 5, 6, 7], mirror: true },
        down: { idle: 25, walk: [8, 9, 10, 11], attack: [12, 13, 14, 15], cast: [12, 13, 14, 15] },
        up: { idle: 26, walk: [16, 17, 18, 19], attack: [20, 21, 22, 23], cast: [20, 21, 22, 23] }
      },
      // Hand-local flashes grow during the wind-up and disappear before recovery.
      castFlash: {
        5: [[61, 76, 8], [100, 74, 8]], 6: [[110, 56, 14], [105, 76, 14]],
        13: [[44, 67, 8], [101, 62, 8]], 14: [[29, 58, 14], [113, 60, 14]],
        21: [[35, 60, 8], [111, 54, 8]], 22: [[25, 56, 14], [115, 57, 14]]
      }
    },
    svg: `<path d="M16 14 Q10 8 16 4 Q23 1 25 8 L23 14 L29 20 L34 29 L30 31 L25 24 L25 30 L30 38 H23 L20 31 L17 38 H10 L15 28 L14 22 L9 31 L5 29 L10 19 Z M17 8 H20 V10 H17 Z M18 18 H21 V21 H18 Z M21 25 H23 V28 H21 Z" fill="#000" fill-rule="evenodd"/>`
  },
  // Собственные копии заклинаний: параметры существа можно менять независимо.
  spells: [{
    id: 'turn-invisible', name: 'Уйти в невидимость', abilityType: 'spell', magicSchool: 'dark',
    description: 'Накладывает на заклинателя Невидимость.',
    stateId: 'invisibility', durationBase: 2, durationPerInt: 0, stackable: false,
    apCost: 3, maxUsesPerTurn: 1, maxCooldown: 4,
    range: 0, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
    target: 'ally',
    effectDescription: 'Невидимость',
    svg: INVISIBILITY.icon
  }, {
    id: 'spectral-strike', name: 'Спектральный удар', abilityType: 'spell', magicSchool: 'dark', isShot: false,
    description: 'Наносит урон тьмой по одиночной цели.',
    damageBase: 6, damagePerInt: 1, damageType: 'dark',
    apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
    range: 4, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
    target: 'any',
    svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="#100b20"/><path d="M16 4 H25 V9 H30 V15 H35 V25 H29 V31 H23 V36 H13 V31 H7 V24 H4 V16 H10 V10 H16 Z" fill="#45326c"/><path d="M18 9 H24 V15 H29 V24 H23 V30 H15 V25 H10 V17 H18 Z" fill="#8d70d5"/><path d="M23 10 L13 22 H21 L17 32 L30 18 H22 Z" fill="#e1d4ff"/></svg>`
  }],
  spellPages: [
    ['turn-invisible', 'spectral-strike', null, null, null,
      null, null, null, null, null,
      null, null, null, null, null,
      null, null, null, null, null]
  ]
};
