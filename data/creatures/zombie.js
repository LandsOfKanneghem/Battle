// Зомби: характеристики Скелета, собственная обычная физическая атака.
(() => {
  const base = window.CREATURE_TEMPLATES.skeleton;
  const sequence = start => Array.from({length: 8}, (_, i) => start + i);
  const bite = { ...base.spells[0], id: 'zombie-bite', name: 'Укус зомби',
    description: 'Наносит физический урон как обычный удар оружием.',
    iconPath: 'assets/homm2/spells/spell-bite.png',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-bite.png" width="64" height="64"/></svg>' };
  window.CREATURE_TEMPLATES.zombie = {
    ...base, name: 'Зомби', type: 'zombie', ai: 'zombie', attributes: {...base.attributes},
    appearance: {
      sprite: 'assets/map-editor/mobs/zombie-colors-pinkkey.png', portrait: 'assets/homm2/portraits/portrait-zombie.png',
      sourceSize: {width: 144, height: 172}, displaySize: {width: 72, height: 86},
      padding: {top: 0, right: 0, bottom: 0, left: 0},
      animations: {
        spriteSheet: 'assets/homm2/animations/zombie-colors-pinkkey.png', frameWidth: 288, frameHeight: 224, columns: 8, rows: 7,
        viewport: {x: 72, y: 26}, stepDuration: 640, attackDuration: 800, attackLunge: false,
        directions: {
          right: {idle: 48, walk: sequence(0), attack: sequence(24)},
          left: {idle: 48, walk: sequence(0), attack: sequence(24), mirror: true},
          down: {idle: 49, walk: sequence(8), attack: sequence(32)},
          up: {idle: 50, walk: sequence(16), attack: sequence(40)}
        }
      },
      death: {duration: 480, startWithFrame: true, spriteSheet: 'assets/homm2/deaths/zombie-colors-pinkkey.png',
        corpseSprites: {right: 'assets/homm2/corpses/zombie-right-colors-pinkkey.png',
          down: 'assets/homm2/corpses/zombie-down-colors-pinkkey.png', up: 'assets/homm2/corpses/zombie-up-colors-pinkkey.png'}},
      svg: '<image href="assets/map-editor/mobs/zombie-colors-pinkkey.png" width="144" height="172"/>'
    },
    spells: [bite], spellPages: [['zombie-bite', ...Array(19).fill(null)]]
  };
})();
