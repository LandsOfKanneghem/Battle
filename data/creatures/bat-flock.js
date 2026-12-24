// Один игровой юнит из трёх маленьких мышей. В отличие от мыши-вампира, стая не восстанавливает ОЗ при укусе.
(() => {
  // Definitions contain data only; keep all arrays and counters independent.
  const flock = JSON.parse(JSON.stringify(window.CREATURE_TEMPLATES.bat));
  const bite = flock.spells.find(spell => spell.id === 'bite');
  delete bite.lifeSteal;
  delete bite.description;
  flock.name = 'Летучие мыши';
  flock.type = 'bat-flock';
  flock.ai = 'bat-flock';
  Object.assign(flock.appearance, {
    sprite: 'assets/map-editor/mobs/bat-flock.png',
    portrait: 'assets/homm2/portraits/portrait-bat-flock.png',
    padding: { top: 65, right: 31, bottom: 34, left: 31 }
  });
  flock.appearance.animations.spriteSheet = 'assets/homm2/animations/bat-flock.png';
  Object.assign(flock.appearance.death, {
    spriteSheet: 'assets/homm2/deaths/bat-flock.png',
    corpseSprites: {
      right: 'assets/homm2/corpses/bat-flock-right.png',
      down: 'assets/homm2/corpses/bat-flock-down.png',
      up: 'assets/homm2/corpses/bat-flock-up.png'
    }
  });
  window.CREATURE_TEMPLATES['bat-flock'] = flock;
})();
