window.CREATURE_TEMPLATES.ifrit = {
  name: 'Ифрит', type: 'ifrit', ai: 'ifrit',
  level: 1, baseHP: 10, hpPerLevel: 0, baseWP: 0, wpPerLevel: 0, baseAP: 6, baseMP: 4,
  baseES: 0, baseVS: 0, baseRA: 0, baseCRI: 0, baseEVA: 0, baseSFC: 0, baseBLO: 0, baseINI: 0,
  baseAC: 0, basePhysical: 0, baseFire: 0, baseWater: 0, baseAir: 0, baseEarth: 0, baseMind: 0, basePoison: 0,
  attributes: { end: 0, str: 0, att: 0, int: 4, wis: 0, cha: 0, luc: 0 },
  innateStates: ['fire-entity', { id: 'levitation', permanent: true, innate: true, unremovable: true }],
  appearance: {
    sprite: 'assets/map-editor/mobs/ifrit.png', portrait: 'assets/homm2/portraits/portrait-ifrit.png',
    sourceSize: { width: 54, height: 78 }, displaySize: { width: 54, height: 78 },
    padding: { left: 0, top: 0, right: 0, bottom: 0 },
    animations: {
      spriteSheet: 'assets/homm2/animations/ifrit.png', frameWidth: 54, frameHeight: 78,
      columns: 3, rows: 1, stepDuration: 260, disappearDuration: 520, dissolveCellSize: 2,
      directions: {
        right: { idle: 0, walk: [0] }, left: { idle: 0, walk: [0], mirror: true },
        down: { idle: 1, walk: [1] }, up: { idle: 2, walk: [2] }
      }
    },
    death: { mode: 'dissolve', duration: 520 },
    svg: '<image href="assets/map-editor/mobs/ifrit.png" width="40" height="40"/>'
  },
  spells: SPELL_SCHOOLS.fire.filter(spell => ['fire-shot', 'burning-hands'].includes(spell.id)),
  spellPages: [['fire-shot', 'burning-hands', ...Array(18).fill(null)]]
};
