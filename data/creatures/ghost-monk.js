// Дух монаха: характеристики и атака Тени.
window.CREATURE_TEMPLATES['ghost-monk'] = {
  name: 'Дух монаха', type: 'ghost-monk', ai: 'ghost-monk',
  innateStates: ['spirit'],
  level: 5, baseHP: 8, hpPerLevel: 5, baseWP: 15, wpPerLevel: 6, baseAP: 6, baseMP: 4, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { end: 2, str: 2, att: 1, int: 2, wis: 2, cha: 1, luc: 0 },
  appearance: {
    sprite: 'assets/map-editor/mobs/ghost-monk-right-opaque.png',
    portrait: 'assets/homm2/portraits/portrait-ghost-monk.png',
    sourceSize: { width: 144, height: 172 },
    displaySize: { width: 72, height: 86 },
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    // Sprites are fully opaque; only transparent background/dissolve pixels have zero alpha.
    animations: {
      spriteSheet: 'assets/homm2/animations/ghost-monk-solid.png',
      frameWidth: 288, frameHeight: 224, columns: 8, rows: 7,
      viewport: { x: 72, y: 26 },
      stepDuration: 320, attackDuration: 720,
      projectileCast: {
        spriteSheet: 'assets/homm2/animations/ghost-monk-ranged.png',
        chargeFrame: 4, releaseFrame: 5,
        sideOrb: 'assets/homm2/animations/ghost-monk-orb-right.png',
        frontOrb: 'assets/homm2/animations/ghost-monk-orb-down.png',
        // Atlas coordinates match the exact charged sphere, before/after extending the palms.
        anchors: {
          right: { x: 156, y: 95, width: 19, height: 18, extendX: 31, extendY: 0 },
          left: { x: 156, y: 95, width: 19, height: 18, extendX: 31, extendY: 0 },
          down: { x: 135, y: 91, width: 23, height: 24, extendX: 0, extendY: 0 },
          up: { x: 135, y: 91, width: 23, height: 24, extendX: 0, extendY: -10 }
        }
      },
      directions: {
        right: { idle: 48, walk: [0, 1, 2, 3, 4, 5, 6, 7], attack: [24, 25, 26, 27, 28, 29, 30, 31], cast: [24, 25, 26, 27, 28, 29, 30, 31] },
        left: { idle: 48, walk: [0, 1, 2, 3, 4, 5, 6, 7], attack: [24, 25, 26, 27, 28, 29, 30, 31], cast: [24, 25, 26, 27, 28, 29, 30, 31], mirror: true },
        down: { idle: 49, walk: [8, 9, 10, 11, 12, 13, 14, 15], attack: [32, 33, 34, 35, 36, 37, 38, 39], cast: [32, 33, 34, 35, 36, 37, 38, 39] },
        up: { idle: 50, walk: [16, 17, 18, 19, 20, 21, 22, 23], attack: [40, 41, 42, 43, 44, 45, 46, 47], cast: [40, 41, 42, 43, 44, 45, 46, 47] }
      }
    },
    death: { mode: 'animation', duration: 450, revealOnDeath: true,
      spriteSheet: 'assets/homm2/deaths/ghost-monk-opaque.png' },
    svg: '<image href="assets/map-editor/mobs/ghost-monk-right-opaque.png" width="144" height="172"/>'
  },
  spells: [{
    id: 'spectral-strike', name: 'Призрачный удар', abilityType: 'spell', magicSchool: 'dark', isShot: false,
    description: 'Наносит урон тьмой по одиночной цели.',
    damageBase: 6, damagePerInt: 1, damageType: 'dark',
    apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
    range: 4, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
    target: 'any',
    svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="#100b20"/><path d="M16 4 H25 V9 H30 V15 H35 V25 H29 V31 H23 V36 H13 V31 H7 V24 H4 V16 H10 V10 H16 Z" fill="#45326c"/><path d="M18 9 H24 V15 H29 V24 H23 V30 H15 V25 H10 V17 H18 Z" fill="#8d70d5"/><path d="M23 10 L13 22 H21 L17 32 L30 18 H22 Z" fill="#e1d4ff"/></svg>`
  }],
  spellPages: [['spectral-strike', ...Array(19).fill(null)]]
};
