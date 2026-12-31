// Разум. Порог задаётся в очках Воли до поправки за CHA.
(() => {
  function entry(id, name, level, description, rules) {
    const version = ['will-surge', 'will-pulse', 'silence-mark'].includes(id) ? '?v=3'
      : ['mind-fear', 'mind-sleep', 'suggestion', 'feeblemind', 'second-wind'].includes(id) ? '?v=2' : '';
    const iconPath = 'assets/homm2/spells/spell-' + id + '.png' + version;
    return { id, name, level, description, magicSchool: 'mind', abilityType: 'spell',
      iconPath, svg: `<svg viewBox="0 0 64 64"><image href="${iconPath}" width="64" height="64"/></svg>`,
      ...rules };
  }
  function cast(apCost, maxCooldown, range, target, extra) {
    return { apCost, maxCooldown, range, target, minRange: target === 'enemy' ? 1 : 0,
      maxUsesPerTurn: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1, ...extra };
  }
  const will = 'Отнимает ОВ у врага или восстанавливает ОВ союзнику.';
  SPELL_SCHOOLS.mind = [
    entry('mind-sleep', 'Наложить / Снять Сон', 1,
      'Погружает врага в Сон или будит союзника. Потеря ОЗ пробуждает спящего. Эффективность заклинания зависит от разницы CHA заклинателя и цели.',
      cast(3, 3, 5, 'any', { control: 'sleep', threshold: 8, durationBase: 2, effectDescription: 'Сон' })),
    entry('will-pulse', 'Потрясение / Утешение', 1, will,
      cast(2, 1, 5, 'any', { willTransfer: true, damageType: 'will', damageBase: 6, fixedDamage: true, noCrit: true })),
    entry('feeblemind', 'Слабоумие', 1, 'Временно снижает интеллект врага.',
      cast(2, 3, 5, 'enemy', { durationBase: 3, effectDescription: '−3 INT', intPenalty: 3 })),
    entry('ghost-touch', 'Зачарование оружия: Призрачное касание', 1,
      'Временно зачаровывает оружие союзника, позволяя наносить урон Духам. Нельзя применить на оружие, у которого уже есть зачарование.',
      cast(2, 3, 4, 'ally', { durationBase: 3, effectDescription: 'Оружие наносит урон по Духам',
        restriction: 'действует только на союзную цель, у которой в руках есть оружие без зачарования.' })),
    entry('charm', 'Обаяние', 1, 'Улучшает отношение NPC к заклинателю на 1.', { placeholder: true }),
    entry('suggestion', 'Внушение', 1, 'Вынуждает врага сделать шаг в выбранную соседнюю клетку без затрат ОП. Эффективность заклинания зависит от разницы CHA заклинателя и цели.',
      cast(2, 2, 4, 'enemy', { threshold: 15 })),
    entry('mind-fear', 'Наложить / Снять Страх', 2,
      'Заставляет врага бежать от заклинателя или снимает Страх с союзника. Эффективность заклинания зависит от разницы CHA заклинателя и цели.',
      cast(3, 3, 5, 'any', { control: 'fear', threshold: 12, durationBase: 1, effectDescription: 'Страх' })),
    entry('phantom', 'Фантом', 2,
      'Создаёт бестелесную иллюзию, отвлекающую врагов с низкой Волей. Исчезает при первом попадании. Эффективность заклинания зависит от разницы CHA заклинателя и цели.',
      cast(3, 4, 5, 'none', { minRange: 1, threshold: 20, durationBase: 3, effectDescription: 'Фантом' })),
    entry('will-surge', 'Подавление / Воодушевление', 2, will,
      cast(3, 2, 5, 'any', { willTransfer: true, damageType: 'will', damageBase: 8, damagePerCha: 0.5, noCrit: true })),
    entry('silence-mark', 'Метка Молчания', 2,
      'После второго успешно сотворённого под меткой заклинания цель получает Безмолвие на 2 хода.',
      cast(2, 4, 5, 'enemy', { durationBase: 3, effectDescription: 'Метка Молчания', casts: 2, silenceTurns: 2 })),
    entry('second-wind', 'Второе дыхание', 2, 'Позволяет союзнику временно игнорировать штрафы Слабости и Истощения.',
      cast(2, 4, 5, 'ally', { durationBase: 3, effectDescription: 'Второе дыхание' }))
  ];
})();
