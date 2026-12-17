window.CREATURE_TEMPLATES['gelatinous-cube'] = {
  name: 'Желатиновый куб', type: 'gelatinous-cube', ai: 'gelatinous-cube',
  level: 1, baseHP: 40, hpPerLevel: 0, baseWP: 0, wpPerLevel: 0, baseAP: 0, baseMP: 1,
  baseES: 0, baseVS: 0, baseRA: 0, baseCRI: 0, baseEVA: 0, baseSFC: 0, baseBLO: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0, baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { vit: 0, str: 0, att: 0, int: 0, wis: 0, cha: 0, luc: 0 },
  innateStates: ['corrosive-gel'],
  appearance: {
    sprite: 'assets/map-editor/mobs/gelatinous-cube.png',
    portrait: 'assets/homm2/portraits/portrait-gelatinous-cube.png',
    sourceSize: { width: 48, height: 48 }, displaySize: { width: 48, height: 48 },
    padding: { left: 0, right: 0, top: 0, bottom: 0 },
    svg: '<image href="assets/map-editor/mobs/gelatinous-cube.png" width="40" height="40"/>'
  },
  spells: [{
    id: 'engulf', name: 'Поглотить существо', abilityType: 'ability', isEngulf: true,
    description: 'Поглощает вражеское существо, не позволяя ему перемещаться.',
    apCost: 0, maxCooldown: 0, maxUsesPerTurn: 1, maxUsesPerBattle: 1,
    range: 1, minRange: 1, modifiable: false, noLOS: false, target: 'enemy', isAOE: false, aoeSize: 1,
    effectDescription: 'Путы', durationBase: 2,
    iconPath: 'assets/homm2/spells/spell-engulf.png',
    svg: '<svg viewBox="0 0 64 64"><image href="assets/homm2/spells/spell-engulf.png" width="64" height="64"/></svg>'
  }],
  spellPages: [['engulf', ...Array(19).fill(null)]]
};
