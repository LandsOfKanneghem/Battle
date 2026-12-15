// Shared by Battle and MapEditor. Only stable ids are serialized in maps.
((root) => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const equipment = node ? require('./mapEquipment.js') : root.MapEquipment;
  const list = [];
  let group, color;
  function add(id, name, om, ap, description, path, target = 'self') {
    const svg = `<svg viewBox="0 0 32 32" aria-hidden="true">
      <path fill="#192132" d="M0 0h32v32H0z"/><path fill="${color}" opacity=".17" d="M16 1 31 16 16 31 1 16Z"/>
      <path d="${path}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="round"/>
      <path fill="#ffdc82" d="M2 2h3v3H2zM27 27h3v3h-3z"/></svg>`;
    const minRange = target === 'self' ? 0 : 1;
    const range = id === 'counter' ? 6 : id === 'leap' ? 2 : id === 'watch' ? null : minRange;
    if (group === 'Стойки') description += ' До и после применения нельзя расходовать ОП.';
    if (group === 'Весь ход') description += ' До и после применения нельзя расходовать ОД.';
    list.push(Object.freeze({id, name, group, om, ap, description, target, minRange, range, svg, maneuver:true,
      aoeSize:1, maxCooldown:1, once:id === 'limit'}));
  }
  group = 'Мобильность'; color = '#82e0ba';
  add('step','Подшаг',1,1,'+1 ОП на один ход.','M5 22h7v-6h7v-6h8M21 5l6 5-6 5');
  add('leap','Пятифутовый шаг',2,2,'Прыжок на расстояние 1–2 клетки. Нельзя перепрыгнуть препятствие или существо.','M4 23Q12-7 27 19m-9-1 9 2-1-9M19 25h10','cell');
  add('swap','Рокировка',2,1,'Поменяться местами с соседним союзником. Союзник должен находиться в сознании, обе цели должны иметь возможность двигаться.','M5 10h22l-5-5m5 5-5 5M27 22H5l5 5m-5-5 5-5','ally');
  add('withdraw','Тактическое отступление',2,'all','+3 ОП на один ход. До и после применения нельзя расходовать ОД.','M15 7 6 16l9 9M25 7l-9 9 9 9');
  group = 'Заклинания'; color = '#bda2ff';
  add('focus','Концентрация',1,1,'Понижает шанс провала следующего заклинания на 15%.','M16 3l3 10 9 3-9 3-3 10-3-10-9-3 9-3Z');
  add('perfect','Сверхконцентрация',2,2,'Шанс провала следующего заклинания равен 0.','M16 4 26 9v9l-10 10L6 18V9Z M11 15l4 4 6-7');
  add('reach','Усилить дальность заклинания',2,1,'+1 к дальности следующего заклинания с модифицируемой дальностью.','M4 25 19 10M13 8l8 1 1 8M25 3v6m-3-3h6M10 19l3 3');
  group = 'Стрельба'; color = '#ffc671';
  add('far','Дальний выстрел',1,1,'+1 к дальности следующего выстрела из лука или арбалета.','M4 24 26 5l-8 1m8-1-1 8M5 18v6h6M16 25h11');
  add('aim','Точный выстрел',1,1,'+15% к точности следующего выстрела.','M16 6a10 10 0 1 1-.1 0M16 3v7m0 12v7M3 16h7m12 0h7M15 16h2');
  add('watch','Подготовленный выстрел',2,'weapon','Делает автоматический выстрел в выбранную клетку, если через нее прошел видимый враг. Расходует применение оружия дальнего боя.','M3 16Q16 0 29 16Q16 32 3 16ZM16 12a4 4 0 1 0 .1 0','cell');
  group = 'Ближний бой'; color = '#ffae84';
  add('strike','Точный удар',1,1,'+15% к точности следующего удара оружием ближнего боя.','M5 27l7-7m-6-4 10 10M10 17 21 6l6-1-1 6-11 11');
  add('counter','Контратака',1,'weapon','Ответить ударом на атаку или заклинание выбранного врага до начала следующего раунда. Расходует применение оружия ближнего боя.','M5 17Q5 5 17 6T26 21l-5 5M3 10l2 8 8-2M9 26l12-13','enemy');
  group = 'Стойки'; color = '#8ed6ff';
  add('precise','Точная стойка',2,0,'+15% к точности, −15% к уклонению до начала следующего хода.','M16 4 6 15h6v12h8V15h6Z');
  add('careful','Осторожная стойка',2,0,'+15% к уклонению, -15% к точности до начала следующего хода.','M6 24Q7 7 25 8l-6-5m6 5-5 6M16 26l10-10');
  add('guard','Защитная стойка',2,0,'+3 AC до начала следующего хода. Требуется щит.','M5 8 16 4l11 4v8Q24 24 16 28 8 24 5 16ZM16 5v21M6 13h20');
  add('sniper','Снайперская позиция',2,0,'+1 к дальности и +10% к точности выстрелов из лука или арбалета до начала следующего хода.','M6 6Q21 16 6 26ZM6 16h22l-5-5m5 5-5 5');
  group = 'Помощь союзникам'; color = '#94e699';
  add('aid','Первая помощь',1,1,'Восстановить 4 ОЗ соседнему союзнику.','M12 5h8v7h7v8h-7v7h-8v-7H5v-8h7Z','ally');
  add('wake','Привести в чувство',1,1,'Снять Сон с соседнего союзника без нанесения урона.','M4 22h24M8 18a8 8 0 0 1 16 0M16 4v3M5 8l3 3M27 8l-3 3','ally');
  add('cover','Прикрытие',2,2,'Принять на себя следующую физическую атаку по соседнему союзнику до своего следующего хода.','M10 11l9-4 9 4v8l-9 9-9-9ZM4 16V7l10-4','ally');
  group = 'Усталость'; color = '#ff9885';
  add('stable','Стабилизация',1,1,'Следующее действие не увеличивает счётчик усталости.','M3 16h7l3-9 5 18 4-9h7');
  add('economy','Экономный удар',2,0,'До начала следующего хода удары оружием не получают бонус от STR и не увеличивают усталость. Требуется меч, топор или дробящее оружие.','M5 27 25 7M7 21Q4 6 27 5 26 26 12 25');
  add('limit','На пределе',2,0,'Цель до начала следующего хода игнорирует Слабость и Истощение. Усталость от действий растёт втрое быстрее.','M19 3 6 18h9l-2 11 13-16h-9Z');
  group = 'Очки действия'; color = '#ffdc82';
  add('save','Сберечь силы',2,1,'+1 ОД в начале следующего хода.','M8 5h16M8 27h16M10 5v5l12 12v5M22 5v5L10 22v5');
  add('push','Сверхусилие',2,0,'Следующее действие стоит на 1 ОД меньше, но расходует 3 единицы усталости. Недоступно при Слабости или Истощении.','M4 17h9L9 27l15-14h-9l4-9ZM24 21v7m-4-3h8');
  group = 'Весь ход'; color = '#d7bb95';
  add('gear','Смена экипировки',3,'all','Позволяет сменить экипировку и предметы на поясе. Закрытие рюкзака завершает ход.','M7 27V11h18v16ZM12 10V6h8v4M7 17h18M16 15v5');
  add('rest','Отдых',3,'all','Позволяет снизить счётчик усталости от ударов на 8 и завершить ход.','M5 9v17M5 21h22v5M6 15h7v6M13 13h10l4 4v4');
  add('meditate','Медитация',3,'all','Позволяет снизить счётчик истощения от заклинаний на 8 и завершить ход.','M16 5a4 4 0 1 0 .1 0M9 20l7-5 7 5M5 21l11 5 11-5M8 26h16');
  const byId = new Map(list.map(m => [m.id,m]));
  const limit = (level=1) => 1 + Math.floor(level/2);
  function ids(mob) {
    return mob.maneuvers ?? (equipment.HEROES.includes(mob.type) ? ['step'] : []);
  }
  function read(mob) {
    const value = mob.maneuvers;
    if (value === undefined) return {};
    if (!equipment.HEROES.includes(mob.type) || mob.team !== 'ally' || !Array.isArray(value)
        || value.length > limit(mob.progression?.level) || new Set(value).size !== value.length
        || value.some(id => !byId.has(id))) throw new Error('Неверный список манёвров героя.');
    return {maneuvers:[...value]};
  }
  function fields(m, weapon, weaponRange = weapon?.range) {
    const ap = m.ap === 'all' ? 'все' : m.ap === 'weapon' ? weapon?.apCost ?? 'по оружию' : m.ap;
    const min = m.id === 'watch' ? weapon?.minRange ?? 1 : m.minRange;
    const max = m.range ?? weaponRange;
    const range = max == null ? 'по оружию' : min === max ? String(max) : min + '–' + max;
    const rows = [['ОМ',m.om],['ОД',ap]];
    if (m.group === 'Стойки' || ['economy','limit'].includes(m.id)) rows.push(['Длительность','1 раунд']);
    if (m.once) rows.push(['Лимит','1 раз за бой']);
    rows.push(['Дальность',range],['Цель', {self:'на себя',ally:'союзник',enemy:'враг',cell:'клетка'}[m.target]]);
    return rows;
  }
  const api = Object.freeze({list,byId,limit,ids,read,fields});
  if (node) module.exports = api;
  else root.ManeuverCatalog = api;
})(typeof window === 'undefined' ? globalThis : window);
