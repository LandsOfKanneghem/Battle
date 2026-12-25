// Данные существа и его собственных способностей.
window.CREATURE_TEMPLATES['bat'] = {
  name: 'Летучая мышь - вампир', type: 'bat', ai: 'bat',
  level: 3, baseHP: 8, hpPerLevel: 4, baseWP: 8, wpPerLevel: 3, baseAP: 6, baseMP: 5, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { end: 2, str: 2, att: 3, int: 0, wis: 0, cha: 0, luc: 0 },
  innateStates: ['flight'],
  appearance: {
    sprite: 'assets/map-editor/mobs/bat-vampire.png',
    portrait: 'assets/homm2/portraits/portrait-bat-vampire.png',
    sourceSize: { width: 144, height: 172 },
    displaySize: { width: 72, height: 86 },
    padding: { top: 27, right: 4, bottom: 15, left: 3 },
    animations: {
      spriteSheet: 'assets/homm2/animations/bat-vampire.png',
      frameWidth: 144, frameHeight: 172, columns: 6, rows: 6,
      idleDuration: 360, stepDuration: 360, attackDuration: 420,
      directions: {
        right: { idle: 0, idleFrames: [0,1,2,3,4,5], walk: [0,1,2,3,4,5], attack: [18,19,20,21,22,23] },
        left: { idle: 0, idleFrames: [0,1,2,3,4,5], walk: [0,1,2,3,4,5], attack: [18,19,20,21,22,23], mirror: true },
        down: { idle: 6, idleFrames: [6,7,8,9,10,11], walk: [6,7,8,9,10,11], attack: [24,25,26,27,28,29] },
        up: { idle: 12, idleFrames: [12,13,14,15,16,17], walk: [12,13,14,15,16,17], attack: [30,31,32,33,34,35] }
      }
    },
    death: {
      duration: 450, spriteSheet: 'assets/homm2/deaths/bat-vampire.png',
      corpseSprites: { right: 'assets/homm2/corpses/bat-vampire-right.png',
        down: 'assets/homm2/corpses/bat-vampire-down.png', up: 'assets/homm2/corpses/bat-vampire-up.png' }
    }
  },
  spells: [{
    id: 'bite', name: 'Укус летучей мыши', abilityType: 'weapon-strike', magicSchool: null, isShot: false,
    lifeSteal: true,
    description: 'Летучая мышь восстанавливает 100% ОЗ, потерянных врагом от этой атаки.',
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
