// Видение: характеристики Зомби, обычная ближняя атака без дополнительных эффектов.
(() => {
  const base = window.CREATURE_TEMPLATES.zombie;
  const frames = start => Array.from({length: 8}, (_, i) => start + i);
  const grasp = {...window.CREATURE_TEMPLATES.skeleton.spells[0], id: 'ghostly-grasp', name: 'Призрачная хватка',
    description: 'Наносит физический урон как обычный удар оружием.',
    iconPath: 'assets/homm2/spells/spell-maiming-strike.png',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-maiming-strike.png" width="64" height="64"/></svg>'};
  window.CREATURE_TEMPLATES.vision = {
    ...base, name: 'Видение', type: 'vision', ai: 'vision', attributes: {...base.attributes},
    innateStates: [...(base.innateStates ?? []), 'spirit'],
    appearance: {
      ...base.appearance, sprite: 'assets/map-editor/mobs/vision.png',
      portrait: 'assets/homm2/portraits/portrait-vision.png',
      animations: {spriteSheet: 'assets/homm2/animations/vision.png',
        frameWidth: 288, frameHeight: 224, columns: 8, rows: 7, viewport: {x: 72, y: 26},
        stepDuration: 480, attackDuration: 800, attackLunge: false,
        directions: {
          right: {idle: 48, walk: frames(0), attack: frames(24)},
          left: {idle: 48, walk: frames(0), attack: frames(24), mirror: true},
          down: {idle: 49, walk: frames(8), attack: frames(32)},
          up: {idle: 50, walk: frames(16), attack: frames(40)}
        }},
      death: {mode: 'animation', duration: 480, startWithFrame: true,
        spriteSheet: 'assets/homm2/deaths/vision.png'},
      svg: '<image href="assets/map-editor/mobs/vision.png" width="144" height="172"/>'
    },
    spells: [grasp], spellPages: [['ghostly-grasp', ...Array(19).fill(null)]]
  };
})();
