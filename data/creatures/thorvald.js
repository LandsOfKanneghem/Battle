(() => {
  const base = window.CREATURE_TEMPLATES.skeleton;
  const frames = start => Array.from({ length: 6 }, (_, index) => start + index);
  const pose = (row, mirror = false) => ({
    idle: 48 + row, walk: frames(row * 8), attack: frames(24 + row * 8), mirror
  });
  const hammer = {
    ...base.spells[0], ...window.weaponActionIcon('thorvald-hammer'),
    id: 'thorvald-hammer', name: 'Удар молотом', weaponType: 'club',
    damageBase: 4, damagePerStr: 1, baseAccuracy: 90, baseCritChance: 5,
    armorBreakChance: 50,
    description: 'При попадании с вероятностью 50% ломает один предмет. Сначала щит, затем нагрудник, затем шлем.'
  };
  window.CREATURE_TEMPLATES.thorvald = {
    ...base, name: 'Король гномов Торвальд', type: 'thorvald', ai: 'thorvald',
    level: 4, baseMP: 3, attributes: { end: 4, str: 5, att: 4, int: 2, wis: 2, cha: 3, luc: 1 },
    skills: ['shield-2'],
    Equipment: { leftHand: window.EQUIPMENT_ITEMS['iron-rim-shield'], chest: window.EQUIPMENT_ITEMS['short-chainmail'] },
    appearance: {
      ...base.appearance, sprite: 'assets/map-editor/mobs/thorvald.png',
      portrait: 'assets/homm2/portraits/portrait-thorvald.png',
      animations: {
        ...base.appearance.animations, spriteSheet: 'assets/homm2/animations/thorvald.png',
        stepDuration: 480, attackDuration: 720,
        directions: { right: pose(0), left: pose(0, true), down: pose(1), up: pose(2) }
      },
      death: {
        duration: 840, startWithFrame: true, spriteSheet: 'assets/homm2/deaths/thorvald.png',
        corpseSprites: { right: 'assets/homm2/corpses/thorvald-right.png',
          down: 'assets/homm2/corpses/thorvald-down.png', up: 'assets/homm2/corpses/thorvald-up.png' }
      },
      svg: '<image href="assets/map-editor/mobs/thorvald.png" width="144" height="172"/>'
    },
    spells: [hammer], spellPages: [[hammer.id, ...Array(19).fill(null)]]
  };
})();
