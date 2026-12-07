// Данные существа: характеристики, графика и раскладка книги.
window.CREATURE_TEMPLATES['shadow'] = {
  name: 'Тень', type: 'shadow', ai: 'shadow',
  level: 5, baseHP: 8, hpPerLevel: 5, baseWP: 15, wpPerLevel: 6, baseAP: 6, baseMP: 4, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { vit: 2, str: 2, att: 1, int: 2, wis: 2, cha: 1, luc: 0 },
  innateStates: ['photophobia'],
  appearance: {
    // Black fill has 0.7 alpha in the PNG; the blue rim and red flash retain their alpha.
    sprite: 'assets/map-editor/mobs/shadow-waist-070.png',
    portrait: 'assets/homm2/portraits/portrait-shadow-waist.png',
    sourceSize: { width: 200, height: 172 },
    displaySize: { width: 100, height: 86 },
    padding: { top: 60, right: 0, bottom: 4, left: 44 },
    animations: {
      spriteSheet: 'assets/homm2/animations/shadow-waist-red-070-8.png',
      frameWidth: 320, frameHeight: 256, columns: 4, rows: 10,
      viewport: { x: 60, y: 42 },
      stepDuration: 320, attackDuration: 700,
      disappearDuration: 900, dissolveCellSize: 2,
      directions: {
        right: { idle: 24, walk: [0, 1, 2, 3], attack: [4, 5, 28, 29, 6, 30, 31, 7], cast: [4, 5, 28, 29, 6, 30, 31, 7] },
        left: { idle: 24, walk: [0, 1, 2, 3], attack: [4, 5, 28, 29, 6, 30, 31, 7], cast: [4, 5, 28, 29, 6, 30, 31, 7], mirror: true },
        down: { idle: 25, walk: [8, 9, 10, 11], attack: [12, 13, 32, 33, 14, 34, 35, 15], cast: [12, 13, 32, 33, 14, 34, 35, 15] },
        up: { idle: 26, walk: [16, 17, 18, 19], attack: [20, 21, 36, 37, 22, 38, 39, 23], cast: [20, 21, 36, 37, 22, 38, 39, 23] }
      }
    },
    death: { mode: 'dissolve', duration: 450, revealOnDeath: true },
    svg: `<path d="M16 14 Q10 8 16 4 Q23 1 25 8 L23 14 L29 20 L34 29 L30 31 L25 24 L25 30 L30 38 H23 L20 31 L17 38 H10 L15 28 L14 22 L9 31 L5 29 L10 19 Z M17 8 H20 V10 H17 Z M18 18 H21 V21 H18 Z M21 25 H23 V28 H21 Z" fill="#000" fill-rule="evenodd"/>`
  },
  // Собственные копии заклинаний: параметры существа можно менять независимо.
  spells: [{
    id: 'turn-invisible', name: 'Уйти в тень', abilityType: 'spell', magicSchool: 'dark',
    description: 'Бессрочно накладывает Теневую невидимость. При яркости клетки 100% и выше заклинатель виден, но состояние сохраняется.',
    stateId: 'shadow-invisibility', durationBase: Infinity, durationPerInt: 0, stackable: false,
    apCost: 3, maxUsesPerTurn: 1, maxCooldown: 4,
    range: 0, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
    target: 'ally',
    effectDescription: 'Теневая невидимость',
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
