// Спектр наследует характеристики и умения Тени, сохраняя собственные экземпляры.
(() => {
  const base = window.CREATURE_TEMPLATES.shadow;
  const animations = base.appearance.animations;
  const directions = Object.fromEntries(Object.entries(animations.directions).map(([name, value]) =>
    [name, { ...value, ...Object.fromEntries(['walk', 'attack', 'cast'].map(key => [key, [...value[key]]])),
      gaze: name === 'up' ? [26] : Array.from({ length: 12 }, (_, i) => (name === 'down' ? 52 : 40) + i) }]));
  const gaze = {
    id: 'terrifying-gaze', name: 'Ужасающий взгляд', abilityType: 'spell', magicSchool: 'dark', isShot: false,
    description: 'Отнимает у вражеской цели Очки Воли и, если после урона её Воля достаточно подавлена, накладывает Страх на 1 ход. Эффективность заклинания зависит от разницы CHA заклинателя и цели.',
    damageBase: 8, damagePerCha: 1, damageType: 'will', noCrit: true,
    fearWPThreshold: SPELL_SCHOOLS.mind.find(s => s.control === 'fear').threshold, durationBase: 1, durationPerInt: 0,
    apCost: 3, maxUsesPerTurn: 1, maxCooldown: 0,
    range: 5, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1, target: 'enemy',
    iconPath: 'assets/homm2/spells/spell-terrifying-gaze.png',
    svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-terrifying-gaze.png" width="64" height="64"/></svg>'
  };
  window.CREATURE_TEMPLATES.specter = {
    ...base, name: 'Спектр', type: 'specter', ai: 'specter', attributes: { ...base.attributes },
    innateStates: [...base.innateStates, 'spirit'],
    appearance: {
      ...base.appearance,
      sprite: 'assets/map-editor/mobs/specter-clean.png', portrait: 'assets/homm2/portraits/portrait-specter.png',
      animations: { ...animations, spriteSheet: 'assets/homm2/animations/specter-clean.png', rows: 16,
        gazeDuration: 960, directions },
      death: { ...base.appearance.death },
      svg: '<image href="assets/map-editor/mobs/specter-clean.png" width="200" height="172"/>'
    },
    spells: [...base.spells.map(spell => ({ ...spell })), gaze],
    spellPages: [['turn-invisible', 'spectral-strike', 'terrifying-gaze', ...Array(17).fill(null)]]
  };
})();
