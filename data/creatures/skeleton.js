// Скелет: характеристики Воина 1 уровня, собственный удар мечом.
window.CREATURE_TEMPLATES.skeleton = {
  name: 'Скелет', type: 'skeleton', ai: 'skeleton',
  level: 1, baseHP: 16, hpPerLevel: 8, baseWP: 10, wpPerLevel: 4,
  baseAP: 6, baseMP: 4, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { vit: 2, str: 2, att: 2, int: 0, wis: 1, cha: 0, luc: 1 },
  appearance: {
    sprite: 'assets/map-editor/mobs/skeleton-white.png', portrait: 'assets/homm2/portraits/portrait-skeleton.png',
    sourceSize: { width: 144, height: 172 }, displaySize: { width: 72, height: 86 },
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    animations: {
      spriteSheet: 'assets/homm2/animations/skeleton-white.png',
      frameWidth: 288, frameHeight: 224, columns: 8, rows: 7,
      viewport: { x: 72, y: 26 }, stepDuration: 360, attackDuration: 720, attackLunge: false,
      directions: {
        right: { idle: 48, walk: [0,1,2,3,4,5,6,7], attack: [24,25,26,27,28,29,30,31] },
        left: { idle: 48, walk: [0,1,2,3,4,5,6,7], attack: [24,25,26,27,28,29,30,31], mirror: true },
        down: { idle: 49, walk: [8,9,10,11,12,13,14,15], attack: [32,33,34,35,36,37,38,39] },
        up: { idle: 50, walk: [16,17,18,19,20,21,22,23], attack: [40,41,42,43,44,45,46,47] }
      }
    },
    death: {
      duration: 450, startWithFrame: true, spriteSheet: 'assets/homm2/deaths/skeleton-white.png',
      corpseSprites: { right: 'assets/homm2/corpses/skeleton-white-right.png',
        down: 'assets/homm2/corpses/skeleton-white-down.png', up: 'assets/homm2/corpses/skeleton-white-up.png' }
    },
    svg: '<image href="assets/map-editor/mobs/skeleton-white.png" width="144" height="172"/>'
  },
  spells: [{
    id: 'skeleton-sword-strike', name: 'Удар мечом', abilityType: 'weapon-strike', magicSchool: null, isShot: false,
    description: 'Наносит размашистый удар мечом по врагу.',
    damageBase: 2, damagePerStr: 1, damageType: 'physical', baseAccuracy: 95, baseCritChance: 5,
    stackable: false, apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
    range: 1, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1, target: 'any',
    iconPath: 'assets/homm2/spells/spell-sword-strike.png',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-sword-strike.png" width="64" height="64"/></svg>'
  }],
  spellPages: [['skeleton-sword-strike', ...Array(19).fill(null)]]
};
