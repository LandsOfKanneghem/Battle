// Cell inspection and the surface chapter share the same names and effect text.
window.SurfaceUI = (() => {
  const state = window.gameState;
  const terrainNames = {
    grass: 'Трава', dirt: 'Грязь', sand: 'Песок', swamp: 'Болото',
    'wooden-floor': 'Дощатый пол', 'monastery-floor': 'Пол монастыря', 'cave-earth': 'Пещерный пол',
    'shallow-water': 'Мелководье', 'deep-water': 'Глубоководье', void: 'Пустота'
  };
  const types = window.SurfaceLayer.types;
  const tooltip = document.createElement('div');
  tooltip.className = 'spell-tooltip cell-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  let heldCell = null;
  let inspecting = false;

  function append(parent, tag, text, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  function costLabel(point, terrain) {
    const mover = state.activeEntity();
    const crate = state.obstacles.get(state.keyOf(point)) === 'crate';
    const cost = state.entryCost(point, mover);
    if (!Number.isFinite(cost) || (crate && !state.isFlying(mover))) return 'Непроходимо';
    return cost + ' ОП' + (state.isWater(terrain) || crate ? ' · без остановки' : '');
  }

  function hide() {
    tooltip.remove();
    heldCell = null;
  }

  function refresh() {
    if (!heldCell) return;
    if (!heldCell.isConnected) return hide();
    const point = { x: Number(heldCell.dataset.x), y: Number(heldCell.dataset.y) };
    const key = state.keyOf(point), terrain = state.terrain.get(key);
    tooltip.replaceChildren();
    append(tooltip, 'strong', heldCell.dataset.wall ? 'Стена' : terrainNames[terrain], 'spell-title');
    append(tooltip, 'div', 'Стоимость перемещения: ' + costLabel(point, terrain));
    for (const {type, turns} of window.Surfaces.layersAt(key)) {
      const layer = append(tooltip, 'section', '');
      append(layer, 'strong', types[type].name);
      append(layer, 'p', types[type].effect);
      append(layer, 'div', 'Длительность: ' + window.spellTurnLabel(turns), 'cell-duration');
    }
    if (!tooltip.isConnected) document.body.appendChild(tooltip);
    const rect = heldCell.getBoundingClientRect();
    const x = rect.right + 8 + tooltip.offsetWidth <= innerWidth
      ? rect.right + 8 : rect.left - 8 - tooltip.offsetWidth;
    tooltip.style.left = Math.max(8, Math.min(x, innerWidth - tooltip.offsetWidth - 8)) + 'px';
    tooltip.style.top = Math.max(8, Math.min(rect.top, innerHeight - tooltip.offsetHeight - 8)) + 'px';
  }

  // Browsers dispatch contextmenu on either press or release. Remember Ctrl
  // from the initial press even when it is released before the mouse button.
  state.battlefield.addEventListener('mousedown', event => {
    if (event.button !== 2) return;
    inspecting = event.ctrlKey;
    if (!inspecting) return;
    event.preventDefault();
    heldCell = window.battleCellFromEvent(event);
    refresh();
  });
  window.addEventListener('mouseup', event => { if (event.button === 2) hide(); }, true);
  window.addEventListener('mousemove', event => {
    if (heldCell && !(event.buttons & 2)) hide();
  }, true);
  window.addEventListener('pointercancel', hide);
  window.addEventListener('blur', hide);
  document.addEventListener('visibilitychange', hide);
  window.addEventListener('resize', refresh);
  window.addEventListener('scroll', refresh, true);

  function renderHelp(container) {
    const chapter = append(container, 'div', '', 'surface-guide');
    const paragraph = text => append(chapter, 'p', text);
    paragraph('Зажмите Ctrl + ПКМ на клетке, чтобы увидеть стоимость входа, эффекты и оставшееся время. Карточка показывает стоимость входа без доплаты за обход врага. Например, вход на песок стоит 2 ОП, а на песок с Грязевой поверхностью — 3 ОП. Запас ОП не меняется.');
    append(chapter, 'h3', 'Дополнительные поверхности');
    for (const [type, info] of Object.entries(types)) {
      const row = append(chapter, 'div', '', 'surface-example');
      const icon = type === 'web' || type === 'wall' ? document.createElement('img')
        : window.SurfaceLayer.render(new Map([['0,0',type]]), 1, 1, 48);
      if (type === 'web') icon.src = 'assets/homm2/spells/spell-create-web.png';
      if (type === 'wall') icon.src = 'assets/homm2/spells/spell-fire-wall.png';
      icon.setAttribute('aria-hidden', 'true');
      row.appendChild(icon);
      const text = append(row, 'div', '');
      append(text, 'strong', info.name);
      append(text, 'p', info.effect);
    }
    paragraph('Полёт и Левитация защищают от эффектов Ледяной, Грязевой и Ядовитой поверхностей. Паутина и Стена огня действуют и на летящих существ.');
    append(chapter, 'h3', 'Как меняется клетка');
    const rule = (name, text) => {
      const row = append(chapter, 'p', '');
      append(row, 'strong', name + '. ');
      row.append(text);
    };
    rule('Дождь и Гейзер', 'Создают Водную поверхность на суше, смывают грязь и яд. Ледяная поверхность сохраняется. На клетке со Стеной огня пламя гаснет, вода не остаётся.');
    rule('Мороз', 'Водная и Грязевая поверхности превращаются в Ледяную. Кольцо холода пропускает центр. Глубокая заморозка воздействует и на цель, и на клетку под ней.');
    rule('Огонь по области', 'Огненный куб, Опаляющие руки, Армагеддон и Гремучая смесь сжигают Паутину и испаряют Водную поверхность. Ледяная поверхность становится Водной. Чтобы испарить её, нужен ещё один удар огнём. Грязевая и Ядовитая поверхности сохраняются.');
    rule('Ледяная стрела и Огненный выстрел', 'Применяют мороз или огонь к клетке только при отсутствии существа. Выстрел по занятой клетке направлен в существо, даже если это союзник или невидимый враг. Даже при промахе поверхности и Паутина остаются целы.');
    rule('Глиняный шар', 'Создаёт Грязевую поверхность на суше, заменяя Водную, Ледяную или Ядовитую. Обычная грязь под ногами сама по себе не замедляет.');
    rule('Обратить в грязь', 'Превращает Водную, Ледяную и Ядовитую поверхности в Грязевую на 2 хода в квадрате 3×3. Сухие клетки и уже существующая Грязевая поверхность остаются без изменений.');
    rule('Ядовитая поверхность', 'При создании заменяет Водную, Ледяную или Грязевую поверхность. Мороз на яд не действует.');
    rule('Паутина', 'Может лежать поверх любой из четырёх наземных поверхностей. Их замена не снимает Путы, пока сама Паутина цела.');
    rule('Стена огня', 'Появляется только на свободных клетках суши без Водной и Ледяной поверхностей. Сжигает Паутину, заменяет Грязевую и Ядовитую поверхности. Пока горит огонь, создать их на этой клетке нельзя.');
    append(chapter, 'h3', 'Длительность');
    paragraph('Заклинания создают поверхности на 2 хода. Гибель заклинателя их не снимает. Поверхности из редактора бессрочны. Повторное создание того же покрытия сохраняет больший срок.');
    paragraph('При превращении начинается новый срок в 2 хода. Когда он закончится, прежняя поверхность не вернётся. Например, если заморозить бессрочную воду, после исчезновения льда останется основной террейн.');
  }

  return { refresh, renderHelp, isInspecting: () => inspecting };
})();
