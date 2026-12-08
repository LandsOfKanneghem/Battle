// Вампир: характеристики и обычный физический укус Зомби.
(() => {
  const base = window.CREATURE_TEMPLATES.zombie;
  const frames = (start, count = 8) => Array.from({length: count}, (_, i) => start+i);
  const pose = (direction, mirror = false) => ({
    idle: 72+direction, walk: frames(direction*8, 6), groundWalk: [72+direction], attack: frames(24+direction*8),
    travelStart: frames(48+direction*8), travelEnd: frames(48+direction*8).reverse(), mirror
  });
  const bite = {...base.spells[0], id: 'vampire-bite', name: 'Удар вампира',
    description: 'Одновременно бьёт двумя руками сверху вниз и кусает цель. Наносит физический урон как обычный удар оружием.'};
  window.CREATURE_TEMPLATES.vampire = {
    ...base, name: 'Вампир', type: 'vampire', ai: 'vampire', attributes: {...base.attributes},
    innateStates: ['polymorph-bat'],
    Equipment: {chest: window.EQUIPMENT_ITEMS['vampire-breastplate']},
    appearance: {
      ...base.appearance, sprite: 'assets/map-editor/mobs/vampire.png',
      portrait: 'assets/homm2/portraits/portrait-vampire.png',
      animations: {spriteSheet: 'assets/homm2/animations/vampire.png',
        frameWidth: 288, frameHeight: 224, columns: 8, rows: 10, viewport: {x: 72, y: 26},
        stepDuration: 360, attackDuration: 800, attackLunge: false, travelTransformDuration: 320,
        travelRequiresState: 'polymorph-bat',
        directions: {right: pose(0), left: pose(0, true), down: pose(1), up: pose(2)}},
      death: {mode: 'animation', duration: 480, startWithFrame: true,
        spriteSheet: 'assets/homm2/deaths/vampire-ash-tall.png',
        corpseSprites: {right: 'assets/homm2/corpses/vampire-ash-tall.png',
          down: 'assets/homm2/corpses/vampire-ash-tall.png', up: 'assets/homm2/corpses/vampire-ash-tall.png'}},
      svg: '<image href="assets/map-editor/mobs/vampire.png" width="144" height="172"/>'
    },
    spells: [bite], spellPages: [['vampire-bite', ...Array(19).fill(null)]]
  };
})();
