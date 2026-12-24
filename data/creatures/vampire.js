// Вампир: характеристики и физический укус с вампиризмом.
(() => {
  const base = window.CREATURE_TEMPLATES.zombie;
  const frames = (start, count = 8) => Array.from({length: count}, (_, i) => start+i);
  const pose = (direction, mirror = false) => ({
    idle: 72+direction, walk: frames(direction*8, 6), attack: frames(24+direction*8),
    travelStart: frames(80+direction*18,18), travelEnd: frames(80+direction*18,18).reverse(), mirror
  });
  const bite = {...window.CREATURE_TEMPLATES.skeleton.spells[0], id: 'vampire-bite', name: 'Удар вампира',
    lifeSteal: true,
    description: 'Наносит физический урон. Вампир восстанавливает 100% ОЗ, потерянных врагом от этой атаки.'};
  window.CREATURE_TEMPLATES.vampire = {
    ...base, name: 'Вампир', type: 'vampire', ai: 'vampire', attributes: {...base.attributes},
    innateStates: ['polymorph-bat'],
    Equipment: {chest: window.EQUIPMENT_ITEMS['vampire-breastplate']},
    appearance: {
      ...base.appearance, sprite: 'assets/map-editor/mobs/vampire-purple.png',
      portrait: 'assets/homm2/portraits/portrait-vampire.png',
      animations: {spriteSheet: 'assets/homm2/animations/vampire-purple.png',
        frameWidth: 288, frameHeight: 224, columns: 8, rows: 17, viewport: {x: 72, y: 26},
        stepDuration: 360, attackDuration: 800, attackLunge: false, travelTransformDuration: 720,
        directions: {right: pose(0), left: pose(0, true), down: pose(1), up: pose(2)}},
      death: {mode: 'animation', duration: 480, startWithFrame: true,
        spriteSheet: 'assets/homm2/deaths/vampire-purple.png',
        corpseSprites: {right: 'assets/homm2/corpses/vampire-purple-ash.png',
          down: 'assets/homm2/corpses/vampire-purple-ash.png', up: 'assets/homm2/corpses/vampire-purple-ash.png'}},
      svg: '<image href="assets/map-editor/mobs/vampire-purple.png" width="144" height="172"/>'
    },
    spells: [bite], spellPages: [['vampire-bite', ...Array(19).fill(null)]]
  };
})();
