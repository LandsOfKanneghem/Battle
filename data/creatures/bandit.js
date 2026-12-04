// Бандит с топорами: стартовые характеристики Разбойника, два врождённых удара.
window.CREATURE_TEMPLATES.bandit = {
  name: 'Бандит', type: 'bandit', ai: 'bandit',
  level: 1, baseHP: 16, hpPerLevel: 8, baseWP: 10, wpPerLevel: 4,
  baseAP: 6, baseMP: 4, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { vit: 2, str: 2, att: 2, int: 0, wis: 1, cha: 0, luc: 1 },
  appearance: {
    sprite: 'assets/map-editor/mobs/bandit.png', portrait: 'assets/homm2/portraits/portrait-bandit.png',
    sourceSize: { width: 144, height: 172 }, displaySize: { width: 72, height: 86 },
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    animations: {
      spriteSheet: 'assets/homm2/animations/bandit.png',
      frameWidth: 288, frameHeight: 224, columns: 8, rows: 11,
      viewport: { x: 72, y: 26 }, stepDuration: 360, attackDuration: 640,
      throwDuration: 1200, attackLunge: false,
      axeThrow: {
        projectile: 'assets/homm2/animations/bandit-axe-flight.png',
        frameSize: 64, frames: 8, releaseIndex: 3,
        anchors: {
          right: { x: 164, y: 69 }, left: { x: 164, y: 69 },
          down: { x: 113, y: 73 }, up: { x: 177, y: 65 }
        }
      },
      directions: {
        // Moving frames only: the source endpoints are exact resting poses.
        right: { idle: 84, walk: [1,2,3,4,5,6], attack: [24,25,26,27,28,29,30,31], throw: [48,49,50,51,52,53,54,55,56,57,58,59] },
        left: { idle: 84, walk: [1,2,3,4,5,6], attack: [24,25,26,27,28,29,30,31], throw: [48,49,50,51,52,53,54,55,56,57,58,59], mirror: true },
        down: { idle: 85, walk: [9,10,11,12,13,14], attack: [32,33,34,35,36,37,38,39], throw: [60,61,62,63,64,65,66,67,68,69,70,71] },
        up: { idle: 86, walk: [17,18,19,20,21,22], attack: [40,41,42,43,44,45,46,47], throw: [72,73,74,75,76,77,78,79,80,81,82,83] }
      }
    },
    death: {
      duration: 450, spriteSheet: 'assets/homm2/deaths/bandit.png',
      corpseSprites: { right: 'assets/homm2/corpses/bandit-right.png',
        down: 'assets/homm2/corpses/bandit-down.png', up: 'assets/homm2/corpses/bandit-up.png' }
    },
    svg: '<image href="assets/map-editor/mobs/bandit.png" width="144" height="172"/>'
  },
  spells: [{
    id: 'axe-strike', name: 'Удар топором', abilityType: 'weapon-strike', magicSchool: null, isShot: false,
    description: 'Наносит удар топором по соседней цели.',
    damageBase: 2, damagePerStr: 1, damageType: 'physical', baseAccuracy: 95, baseCritChance: 5,
    stackable: false, apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
    range: 1, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1, target: 'any',
    iconPath: 'assets/equipment/starter/woodcutter-axe.png',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/equipment/starter/woodcutter-axe.png" width="64" height="64"/></svg>'
  }, {
    id: 'axe-throw', name: 'Бросок топора', abilityType: 'weapon-strike', magicSchool: null, isShot: true,
    description: 'Бросает топор в цель и достаёт следующий из-за спины.',
    damageBase: 2, damagePerStr: 1, damageType: 'physical', baseAccuracy: 80, baseCritChance: 10,
    stackable: false, apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
    range: 5, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1, target: 'any',
    iconPath: 'assets/equipment/starter/woodcutter-axe.png',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/equipment/starter/woodcutter-axe.png" width="64" height="64"/></svg>'
  }],
  spellPages: [['axe-strike', 'axe-throw', ...Array(18).fill(null)]]
};
