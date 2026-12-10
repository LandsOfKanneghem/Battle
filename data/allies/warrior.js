// Воин: союзный герой с собственным оружейным умением.
window.CREATURE_TEMPLATES.warrior = {
  name: 'Воин', type: 'warrior', partyOrder: 3,
  level: 1, baseHP: 20, hpPerLevel: 4.5, baseWP: 10, wpPerLevel: 3,
  baseAP: 6, baseMP: 4, baseES: 0, baseVS: 0, baseRA: 0,
  baseCRI: 0, baseEVA: 0, baseGuaranteedEvasions: 0, baseSFC: 0, baseBLO: 0, baseGuaranteedBlocks: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0,
  baseEarth: 0, baseMind: 0, basePoison: 0,
  Equipment: {
    head: null,
    boots: null,
    gloves: null,
    belt: window.EQUIPMENT_ITEMS['starter-belt'],
    chest: window.EQUIPMENT_ITEMS['body-armor'],
    rightHand: window.EQUIPMENT_ITEMS['warrior-weapon'],
    leftHand: window.EQUIPMENT_ITEMS['shield'],
    other1: null,
    other2: null,
  },
  attributes: { vit: 0, str: 0, att: 0, int: 0, wis: 0, cha: 0, luc: 0 },
  appearance: {
    sprite: 'assets/map-editor/mobs/warrior.png', portrait: 'assets/homm2/portraits/portrait-warrior.png',
    displaySize: { width: 72, height: 86 }, padding: { top: 4, right: 13, bottom: 4, left: 12 },
    svg: '<image href="assets/map-editor/mobs/warrior.png" width="40" height="40"/>'
  },
  spells: SPELL_SCHOOLS.war,
  spellPages: [
    ['weapon-attack', 'maiming-strike', 'charge', null, null,
      null, null, null, null, null,
      null, null, null, null, null,
      null, null, null, null, null]
  ]
};
