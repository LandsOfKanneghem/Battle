// Ассассин: характеристики Скелета, врождённые атаки арбалетом и кинжалом.
(() => {
  const base = window.CREATURE_TEMPLATES.skeleton;
  const sequence = (start, count = 8) => Array.from({ length: count }, (_, i) => start + i);
  const crossbowIcon = 'assets/homm2/spells/spell-assassin-crossbow.png';
  const daggerIcon = 'assets/equipment/starter/iron-dagger.png';
  const shot = {
    ...base.spells[0],
    id: 'assassin-crossbow-shot', name: 'Выстрел из Арбалета', weaponType: 'crossbow', isShot: true,
    description: 'Наносит физический урон болтом и при попадании накладывает слабый яд на 2 хода.',
    damageBase: 2, damagePerStr: 1, baseAccuracy: 80, baseCritChance: 10,
    range: 6, minRange: 1, modifiable: false,
    stateId: 'weak-poison', durationBase: 2, durationPerInt: 0, stackable: false,
    effectDescription: 'Слабый яд на 2 хода', projectileType: 'arrow', hideProjectile: true,
    iconPath: crossbowIcon,
    svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="${crossbowIcon}" width="64" height="64"/></svg>`
  };
  const dagger = {
    ...base.spells[0],
    id: 'assassin-dagger-strike', name: 'Удар кинжалом', weaponType: 'dagger',
    description: 'Наносит физический урон кинжалом по соседней цели.',
    damageBase: 1, damagePerStr: 1, baseAccuracy: 100, baseCritChance: 15, apCost: 2,
    iconPath: daggerIcon,
    svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="${daggerIcon}" width="64" height="64"/></svg>`
  };
  window.CREATURE_TEMPLATES.assassin = {
    ...base, name: 'Ассассин', type: 'assassin', ai: 'assassin', attributes: { ...base.attributes },
    appearance: {
      sprite: 'assets/map-editor/mobs/assassin.png', portrait: 'assets/homm2/portraits/portrait-assassin.png',
      sourceSize: { width: 144, height: 172 }, displaySize: { width: 72, height: 86 },
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      animations: {
        spriteSheet: 'assets/homm2/animations/assassin.png?v=20261211-assassin-palette',
        frameWidth: 288, frameHeight: 224, columns: 8, rows: 10,
        viewport: { x: 72, y: 26 }, stepDuration: 480, attackDuration: 730,
        shotDuration: 1280, shotReleaseIndex: 2, attackLunge: false,
        directions: {
          right: { idle: 72, walk: sequence(1, 6), attack: sequence(24, 6), shot: sequence(48) },
          left: { idle: 72, walk: sequence(1, 6), attack: sequence(24, 6), shot: sequence(48), mirror: true },
          down: { idle: 73, walk: sequence(9, 6), attack: sequence(32, 6), shot: sequence(56) },
          up: { idle: 74, walk: sequence(17, 6), attack: sequence(40, 6), shot: sequence(64) }
        }
      },
      death: {
        duration: 960, startWithFrame: true, spriteSheet: 'assets/homm2/deaths/assassin.png',
        corpseSprites: { right: 'assets/homm2/corpses/assassin-right.png',
          down: 'assets/homm2/corpses/assassin-down.png', up: 'assets/homm2/corpses/assassin-up.png' }
      },
      svg: '<image href="assets/map-editor/mobs/assassin.png" width="144" height="172"/>'
    },
    spells: [shot, dagger],
    spellPages: [[shot.id, dagger.id, ...Array(18).fill(null)]]
  };
})();
