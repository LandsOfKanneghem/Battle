// Друид: союзный герой с однократными бессрочными призывами существ.
window.CREATURE_TEMPLATES.druid = {
  name: 'Друид', type: 'druid', partyOrder: 6,
  level: 1, baseHP: 12, hpPerLevel: 3, baseWP: 16, wpPerLevel: 4, 
  baseAP: 6, baseMP: 4, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  Equipment: {
    head: null,
    boots: null,
    gloves: null,
    belt: window.EQUIPMENT_ITEMS['starter-belt'],
    chest: null,
    rightHand: null,
    leftHand: null,
    other1: null,
    other2: null,
  },
  attributes: { vit: 0, str: 0, att: 0, int: 0, wis: 0, cha: 0, luc: 0 },
  appearance: {
    sprite: 'assets/map-editor/mobs/druid.png', portrait: 'assets/homm2/portraits/portrait-druid.png',
    displaySize: { width: 72, height: 86 }, padding: { top: 4, right: 4, bottom: 4, left: 4 },
    svg: '<image href="assets/map-editor/mobs/druid.png" width="40" height="40"/>'
  },
  spells: SPELL_SCHOOLS.nature,
  spellPages: [
    ['summon-wolf', null, null, null, null,
      'summon-black-wolf', 'create-web', null, null, null,
      'summon-bear', null, null, null, null,
      null, null, null, null, null]
  ]
};
