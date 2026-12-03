// Разбойник: базовые характеристики Воина 1 уровня, собственная атака кинжалами.
window.CREATURE_TEMPLATES.rogue = {
  name: 'Разбойник', type: 'rogue', ai: 'rogue',
  level: 1, baseHP: 16, hpPerLevel: 8, baseWP: 10, wpPerLevel: 4,
  baseAP: 6, baseMP: 4, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { vit: 2, str: 2, att: 2, int: 0, wis: 1, cha: 0, luc: 1 },
  appearance: {
    sprite: 'assets/map-editor/mobs/rogue.png', portrait: 'assets/homm2/portraits/portrait-rogue.png',
    sourceSize: { width: 144, height: 172 }, displaySize: { width: 72, height: 86 },
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    animations: {
      spriteSheet: 'assets/homm2/animations/rogue.png',
      frameWidth: 288, frameHeight: 224, columns: 8, rows: 7,
      viewport: { x: 72, y: 26 }, stepDuration: 360, attackDuration: 920, attackLunge: false,
      // Loop only the moving poses; the leading/trailing guard poses caused a hitch per cell.
      directions: {
        right: { idle: 48, walk: [1,2,3,4,5,6], attack: [24,25,26,27,28,29,30,31] },
        left: { idle: 48, walk: [1,2,3,4,5,6], attack: [24,25,26,27,28,29,30,31], mirror: true },
        down: { idle: 49, walk: [9,10,11,12,13,14], attack: [32,33,34,35,36,37,38,39] },
        up: { idle: 50, walk: [17,18,19,20,21,22], attack: [40,41,42,43,44,45,46,47] }
      }
    },
    death: {
      duration: 450, spriteSheet: 'assets/homm2/deaths/rogue.png',
      corpseSprites: { right: 'assets/homm2/corpses/rogue-right.png',
        down: 'assets/homm2/corpses/rogue-down.png', up: 'assets/homm2/corpses/rogue-up.png' }
    },
    svg: '<image href="assets/map-editor/mobs/rogue.png" width="144" height="172"/>'
  },
  spells: [{
    id: 'daggers-strike', name: 'Удар кинжалами', abilityType: 'weapon-strike', magicSchool: null, isShot: false,
    description: 'Наносит физический урон двумя последовательными выпадами кинжалов.',
    damageBase: 2, damagePerStr: 1, damageType: 'physical', baseAccuracy: 95, baseCritChance: 5,
    stackable: false, apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
    range: 1, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1, target: 'any',
    iconPath: 'assets/equipment/starter/iron-dagger.png',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/equipment/starter/iron-dagger.png" width="64" height="64"/></svg>'
  }],
  spellPages: [['daggers-strike', ...Array(19).fill(null)]]
};
