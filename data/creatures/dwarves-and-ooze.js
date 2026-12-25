(() => {
  const templates = window.CREATURE_TEMPLATES;
  const base = templates.skeleton;
  const directions = ['right', 'down', 'up'];
  function register(type, data, spells, stepDuration, walkFrames = 8, attackFrames = 8) {
    const pose = (row, mirror = false) => ({
      idle: 48 + row, mirror,
      walk: Array.from({length: walkFrames}, (_, i) => row * 8 + i),
      attack: Array.from({length: attackFrames}, (_, i) => 24 + row * 8 + i)
    });
    const sprite = 'assets/map-editor/mobs/' + type + '.png';
    templates[type] = {
      ...base, type, ai: type, ...data, spells,
      spellPages: [[...spells.map(s => s.id), ...Array(20 - spells.length).fill(null)]],
      appearance: {
        ...base.appearance, sprite, portrait: 'assets/homm2/portraits/portrait-' + type + '.png',
        svg: '<image href="' + sprite + '" width="144" height="172"/>',
        animations: {
          ...base.appearance.animations,
          spriteSheet: 'assets/homm2/animations/' + type + '.png',
          stepDuration, attackDuration: 680,
          directions: {right: pose(0), left: pose(0, true), down: pose(1), up: pose(2)}
        },
        death: {
          duration: 800, startWithFrame: true, spriteSheet: 'assets/homm2/deaths/' + type + '.png',
          corpseSprites: Object.fromEntries(directions.map(d => [d, 'assets/homm2/corpses/' + type + '-' + d + '.png']))
        }
      }
    };
  }

  register('poison-ooze', {
    damageImmunities: ['poison'],
    name: 'Ядовитая слизь', level: 2, baseHP: 14, hpPerLevel: 5, baseWP: 0, wpPerLevel: 0,
    baseMP: 3, basePhysical: 1, baseFire: -2, innateStates: ['amorphous', 'all-around-vision'],
    attributes: {end: 2, str: 1, att: 1, int: 0, wis: 0, cha: 0, luc: 0}
  }, [{
    ...templates['giant-toad'].spells.find(s => s.id === 'poison-bite'),
    ...window.weaponActionIcon('ooze-strike'),
    id: 'ooze-strike', name: 'Ядовитый удар', damageBase: 4, baseAccuracy: 90
  }], 400, 6, 7);

  register('dwarf-soldier', {
    name: 'Гном-солдат', level: 2, baseMP: 3, baseEarth: 2, baseHP: 16, hpPerLevel: 6,
    attributes: {end: 3, str: 4, att: 3, int: 0, wis: 1, cha: 1, luc: 1},
    Equipment: {leftHand: window.EQUIPMENT_ITEMS['iron-rim-shield'], chest: window.EQUIPMENT_ITEMS['short-chainmail']}
  }, [{
    ...base.spells[0], ...window.weaponActionIcon('thorvald-hammer'),
    id: 'dwarf-hammer', name: 'Удар молотом', weaponType: 'club', damageBase: 3,
    description: 'Наносит удар молотом по соседней цели.'
  }], 420);

  register('dwarf-mage', {
    name: 'Гном-маг', level: 3, baseMP: 3, baseHP: 12, hpPerLevel: 5, baseEarth: 3,
    attributes: {end: 1, str: 1, att: 1, int: 4, wis: 3, cha: 2, luc: 1}
  }, ['clay-ball', 'stone-skin', 'slow'].map(id => {
    const spell = SPELL_SCHOOLS.earth.find(s => s.id === id);
    return id === 'clay-ball' ? {...spell} : {...spell, ...spell.expert};
  }), 440);
})();
