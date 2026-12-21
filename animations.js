// Визуальные эффекты игры: глобальные функции window.play* без изменения состояния боя.
// Поле и клетки доступны через window.gameState; DOM создаётся только при вызове анимации.

function appendCombatPopup(cell, label, lifetime, preferredSlot = 0) {
  if (window.Fog?.concealsCell(cell)) return;
  // Одновременные тики и бонусы не перекрывают друг друга.
  const used = new Set([...cell.querySelectorAll('[data-popup-slot]')].map(item => Number(item.dataset.popupSlot)));
  let slot = preferredSlot;
  while (used.has(slot)) slot++;
  label.dataset.popupSlot = slot;
  const nearTop = Number(cell.dataset.y) < 2;
  label.style.top = `calc(${nearTop ? '65%' : '35%'} ${nearTop ? '+' : '-'} ${slot * 26}px)`;
  cell.appendChild(label);
  setTimeout(() => label.remove(), lifetime);
}

window.playSprintAnimation = function(cell) {
  const arrows = document.createElement('span');
  arrows.className = 'state-animation wind';
  arrows.setAttribute('aria-hidden', 'true');
  arrows.innerHTML = MONK_SPELLS.find(spell => spell.id === 'sprint').svg;
  cell.appendChild(arrows);
  setTimeout(() => arrows.remove(), 500);
};

window.playHealHarmAnimation = function(cell, target, kind) {
  if (kind === 'ally') { window.playHealAnimation(cell); return; }
  const wound = document.createElement('span');
  wound.className = 'state-animation adrenaline';
  wound.setAttribute('aria-hidden', 'true');
  wound.innerHTML = stateTypes.get('bleeding').icon;
  cell.appendChild(wound);
  setTimeout(() => wound.remove(), 500);
};

window.playHealAnimation = function(cell) {
  // Каждый каст владеет своим набором частиц и отдельным таймером очистки.
  const sparks = [];
  for (let i = 0; i < 5; i++) {
    const spark = document.createElement('span');
    spark.className = 'heal-spark';
    spark.textContent = '+';
    spark.setAttribute('aria-hidden', 'true');
    // Оставляем место справа под ширину символа даже в маленькой клетке.
    spark.style.left = `${Math.random() * Math.max(0, cell.clientWidth - 12)}px`;
    spark.style.animationDelay = `${Math.random() * 100}ms`;
    cell.appendChild(spark);
    sparks.push(spark);
  }
  setTimeout(() => sparks.forEach(spark => spark.remove()), 1100);
};

window.playTonguePullAnimation = function(fromCell, toCell, options = {}) {
  const from = fromCell.getBoundingClientRect(), to = toCell.getBoundingClientRect();
  const duration = options.duration ?? 500;
  let x = from.left + from.width / 2, y = from.top + from.height / 2;
  if (options.caster) {
    const rect = options.caster.svg.getBoundingClientRect();
    const [mouthX, mouthY] = { right: [.94, .72], left: [.06, .72],
      down: [.5, .76], up: [.5, .6] }[options.caster.svg.dataset.facing];
    x = rect.left + rect.width * mouthX;
    y = rect.top + rect.height * mouthY;
  }
  const dx = to.left + to.width / 2 - x;
  const dy = to.top + to.height / 2 - y;
  const tongue = document.createElement('span');
  tongue.className = 'spell-projectile tongue-animation';
  tongue.setAttribute('aria-hidden', 'true');
  Object.assign(tongue.style, {
    left: `${x + window.scrollX}px`,
    top: `${y + window.scrollY - 3}px`,
    width: `${Math.hypot(dx, dy)}px`, height: '6px', background: '#d45579',
    border: '1px solid #76283e', boxShadow: '0 1px 0 #2b1620', transformOrigin: '0 50%',
    filter: 'drop-shadow(0 0 2px #572435)'
  });
  document.body.appendChild(tongue);
  const rotation = `rotate(${Math.atan2(dy, dx)}rad)`;
  tongue.animate([
    { transform: `${rotation} scaleX(0)`, offset: 0 },
    ...(options.caster ? [{ transform: `${rotation} scaleX(0)`, offset: .25 }] : []),
    { transform: `${rotation} scaleX(1)`, offset: options.caster ? .5 : .4 },
    { transform: `${rotation} scaleX(1)`, offset: .55 },
    ...(options.caster ? [{ transform: `${rotation} scaleX(0)`, offset: .875 }] : []),
    { transform: `${rotation} scaleX(0)`, offset: 1 }
  ], { duration, easing: 'linear', fill: 'both' });
  setTimeout(() => tongue.remove(), duration);
};

window.playProjectileAnimation = function(fromCell, toCell, type = 'fire', onArrival = null, spell = null) {
  const battleVersion = window.gameState.battleVersion;
  const isCube = type === 'fire-cube';
  const duration = isCube ? 350 : type === 'spark' ? 220 : type === 'spark-bounce' ? 180 : 250;
  if (spell?.hideProjectile) {
    // Keep impact timing and combat callbacks while the flight visual is disabled.
    setTimeout(() => {
      if (battleVersion === window.gameState.battleVersion) onArrival?.();
    }, duration);
    return;
  }
  const from = fromCell.getBoundingClientRect();
  const to = toCell.getBoundingClientRect();
  const size = Math.min(from.width, from.height) * (isCube ? .65 : type === 'spark-bounce' ? .3 : .5);
  const projectile = document.createElement('span');
  projectile.className = 'spell-projectile';
  projectile.dataset.type = type;
  projectile.setAttribute('aria-hidden', 'true');
  projectile.innerHTML = type.startsWith('spark')
    ? WIZARD_SPELLS.find(spell => spell.id === 'sparks').svg
    : type === 'water'
    ? spell?.svg ?? ''
    : type === 'rock' ? spell?.svg ?? ''
    : type === 'sling-stone'
    ? '<svg viewBox="0 0 40 40"><path d="M14 14L23 11L29 17L27 26L18 29L11 23Z" fill="#736c60" stroke="#302e2a" stroke-width="2"/><path d="M15 15L23 13L25 17L18 21L13 20Z" fill="#c9c3af"/></svg>'
    : type === 'arrow'
    ? '<svg viewBox="0 0 40 40"><path d="M3 20H31" stroke="#a96b32" stroke-width="3"/><path d="M29 14L39 20L29 26Z" fill="#e1e5e7"/><path d="M2 14L11 18V22L2 26L5 20Z" fill="#ece0bc"/></svg>'
    : type === 'dart'
    ? '<svg viewBox="0 0 40 40"><path d="M7 20H29" stroke="#8e572d" stroke-width="3"/><path d="M27 15L39 20L27 25Z" fill="#e5e9ec" stroke="#616c77"/><path d="M3 15L12 18V22L3 25L6 20Z" fill="#c3342c"/></svg>'
    : type === 'ice'
    ? WIZARD_SPELLS.find(spell => spell.id === 'ice-arrow').svg
    : `<svg viewBox="0 0 40 40"><path d="M20 2 Q24 14 32 17 Q40 29 28 36 Q10 43 6 29 Q3 20 13 12 L12 24 Q22 19 20 2" fill="#f65a25"/><path d="M22 17 Q35 34 21 35 Q11 34 15 25 L19 28 Z" fill="#ffdc36"/></svg>`;
  projectile.style.width = projectile.style.height = `${size}px`;
  projectile.style.left = `${from.left + from.width / 2 + window.scrollX - size / 2}px`;
  projectile.style.top = `${from.top + from.height / 2 + window.scrollY - size / 2}px`;
  document.body.appendChild(projectile);
  // Анимация в экранных координатах: прямая между центрами, без шагов сетки.
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  if (type === 'arrow' || type === 'dart') projectile.querySelector('svg').style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  const flight = projectile.animate([
    { transform: 'translate(0, 0)' },
    { transform: `translate(${dx}px, ${dy}px)` }
  ], { duration, easing: 'linear', fill: 'forwards' });
  let arrived = false;
  function finishFlight() {
    // Событие окончания и страховочный таймер не дублируют взрыв.
    if (arrived) return;
    arrived = true;
    projectile.remove();
    if (onArrival && battleVersion === window.gameState.battleVersion) onArrival();
  }
  flight.onfinish = finishFlight;
  // Страховочная очистка, даже если браузер приостановил отрисовку.
  setTimeout(finishFlight, duration + 50);
};

window.playSparksAnimation = function(fromCell, primaryCell, sparkCells, onArrival, onPrimaryImpact) {
  playProjectileAnimation(fromCell, primaryCell, 'spark', () => {
    // Без существа в точке каста или при промахе цепь заканчивается без отскоков.
    if (!onPrimaryImpact()) { onArrival(); return; }
    if (!sparkCells.length) { setTimeout(onArrival, 180); return; }
    let pending = sparkCells.length;
    for (const cell of sparkCells) {
      playProjectileAnimation(primaryCell, cell, 'spark-bounce', () => {
        if (--pending === 0) onArrival();
      });
    }
  });
};

window.playCubeExplosion = function(centerCell, spell) {
  const center = { x: Number(centerCell.dataset.x), y: Number(centerCell.dataset.y) };
  const flashes = [];
  // Зона берётся из той же функции, что и для урона, включая обрезку краёв.
  for (const point of affectedCells(center, spell, window.gameState.activeEntity(), window.gameState.entities, window.gameState.obstacles, window.gameState.terrain, window.gameState.keyOf, window.gameState.SIZE, window.gameState.HEIGHT)) {
    const flash = document.createElement('span');
    flash.className = 'cube-explosion';
    flash.setAttribute('aria-hidden', 'true');
    window.gameState.cells[point.y * window.gameState.SIZE + point.x].appendChild(flash);
    flashes.push(flash);
  }
  setTimeout(() => flashes.forEach(flash => flash.remove()), 500);
};

window.playArmageddonAnimation = function(water = false) {
  const rain = document.createElement('div');
  rain.className = `armageddon-rain${water ? ' water' : ''}`;
  rain.setAttribute('aria-hidden', 'true');
  // Плотная сетка из 320 капель покрывает всё поле без крупных пробелов.
  // Разброс внутри каждого участка не даёт дождю выглядеть строем.
  const columns = 20, rows = 16;
  for (let i = 0; i < columns * rows; i++) {
    const drop = document.createElement('span');
    drop.className = 'armageddon-drop';
    drop.style.left = `${((i % columns) + .15 + Math.random() * .7) * 100 / columns}%`;
    drop.style.top = `${(Math.floor(i / columns) + .15 + Math.random() * .7) * 100 / rows}%`;
    drop.style.animationDelay = `${Math.random() * 100}ms`;
    rain.appendChild(drop);
  }
  window.gameState.battlefield.appendChild(rain);
  setTimeout(() => rain.remove(), 900);
};

window.playRainAnimation = function(center, spell) {
  const area = affectedCells(center, spell, window.gameState.activeEntity(), window.gameState.entities, window.gameState.obstacles, window.gameState.terrain, window.gameState.keyOf, window.gameState.SIZE, window.gameState.HEIGHT);
  const layers = [];
  for (const point of area) {
    const cell = window.gameState.cells[point.y * window.gameState.SIZE + point.x];
    const { width, height } = cell.getBoundingClientRect();
    const layer = document.createElement('span');
    layer.className = 'rain-cell';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.setProperty('--rain-distance', `${height * 1.5}px`);
    // Отдельный обрезающий слой удерживает капли внутри каждой клетки АОЕ.
    for (let i = 0; i < 3; i++) {
      const drop = document.createElement('span');
      drop.className = 'rain-drop';
      drop.style.left = `${Math.random() * Math.max(0, width - 3)}px`;
      drop.style.top = `${-35 - Math.random() * 10}%`;
      drop.style.animationDelay = `${Math.random() * 150}ms`;
      layer.appendChild(drop);
    }
    cell.appendChild(layer);
    layers.push(layer);
  }
  setTimeout(() => layers.forEach(layer => layer.remove()), 900);
};

window.playMissAnimation = function(cell) {
  const label = document.createElement('span');
  label.className = 'miss-label';
  label.textContent = 'MISS';
  label.setAttribute('aria-hidden', 'true');
  appendCombatPopup(cell, label, 1000);
};

window.playDamageAnimation = function(cell, amount) {
  const label = document.createElement('span');
  label.className = 'damage-label';
  label.textContent = `-${amount}`;
  label.setAttribute('aria-hidden', 'true');
  appendCombatPopup(cell, label, 1200);
};

window.playFailureAnimation = function(cell) {
  const label = document.createElement('span');
  label.className = 'failure-label';
  label.textContent = 'FAILURE';
  label.setAttribute('aria-hidden', 'true');
  appendCombatPopup(cell, label, 1000);
};

window.playElementalShieldAnimation = function(cell, spell) {
  const flash = document.createElement('span');
  flash.className = 'elemental-shield-flash';
  flash.setAttribute('aria-hidden', 'true');
  flash.innerHTML = spell.svg;
  cell.appendChild(flash);
  setTimeout(() => flash.remove(), 500);
};

window.playFreezeAnimation = function(cell) {
  const crystals = document.createElement('span');
  crystals.className = 'freeze-animation';
  crystals.setAttribute('aria-hidden', 'true');
  crystals.innerHTML = FREEZE.icon;
  cell.appendChild(crystals);
  setTimeout(() => crystals.remove(), 500);
};

window.playSkyShotAnimation = function(cell, spell) {
  const arrow = document.createElement('span');
  arrow.className = 'state-animation sky-shot';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.innerHTML = spell.svg;
  cell.appendChild(arrow);
  setTimeout(() => arrow.remove(), 500);
};

window.playWeaknessVigorAnimation = function(cell, ally) {
  const choice = document.createElement('span');
  choice.className = `state-animation weakness-vigor ${ally ? 'ally' : 'enemy'}`;
  choice.setAttribute('aria-hidden', 'true');
  choice.innerHTML = ally ? VIGOR.icon : WEAKNESS.icon;
  cell.appendChild(choice);
  setTimeout(() => choice.remove(), 500);
};

window.playHeavyAnimation = function(cell) {
  const impact = document.createElement('span');
  impact.className = 'state-animation heavy';
  impact.setAttribute('aria-hidden', 'true');
  impact.innerHTML = `${HEAVY.icon}<span class="heavy-impact"></span>`;
  cell.appendChild(impact);
  setTimeout(() => impact.remove(), 500);
};

window.playStateAnimation = function(cell, stateId) {
  if (stateId === 'freeze') { playFreezeAnimation(cell); return; }
  if (stateId === 'heavy') { playHeavyAnimation(cell); return; }
  if (stateId === 'adrenaline') {
    const pulse = document.createElement('span');
    pulse.className = 'state-animation adrenaline';
    pulse.setAttribute('aria-hidden', 'true');
    pulse.innerHTML = ADRENALINE.icon;
    cell.appendChild(pulse);
    setTimeout(() => pulse.remove(), 500);
    return;
  }
  const animation = document.createElement('span');
  const wind = stateId === 'speed' || stateId === 'light';
  animation.className = `state-animation ${wind ? 'wind' : 'mud'}`;
  animation.setAttribute('aria-hidden', 'true');
  animation.innerHTML = wind
    ? `<svg viewBox="0 0 40 40"><path d="M1 10 H29 Q38 10 33 5 M4 21 H33 Q40 21 35 28 M1 32 H23 Q30 32 26 36" fill="none" stroke="#c3ffff" stroke-width="2" stroke-linecap="round"/></svg>`
    : `<svg viewBox="0 0 40 40"><ellipse cx="20" cy="25" rx="17" ry="10" fill="#86552c" fill-opacity=".6"/><g fill="none" stroke="#c6a06a" stroke-width="2"><ellipse cx="20" cy="25" rx="12" ry="7"/><ellipse cx="20" cy="25" rx="5" ry="3"/></g></svg>`;
  cell.appendChild(animation);
  setTimeout(() => animation.remove(), 500);
};

window.playLightFlashAnimation = function(cell) {
  const flash = document.createElement('span');
  flash.className = 'light-flash';
  flash.setAttribute('aria-hidden', 'true');
  flash.innerHTML = MONK_SPELLS.find(spell => spell.id === 'light-flash').svg;
  cell.appendChild(flash);
  setTimeout(() => flash.remove(), 400);
};

window.playMembraneAnimation = function(cell) {
  const bubble = document.createElement('span');
  bubble.className = 'membrane-animation';
  bubble.setAttribute('aria-hidden', 'true');
  bubble.innerHTML = WIZARD_SPELLS.find(spell => spell.isMembrane).svg;
  cell.appendChild(bubble);
  setTimeout(() => bubble.remove(), 500);
};

window.playBurningHandsAnimation = function(centerCell, direction) {
  const origin = { x: Number(centerCell.dataset.x), y: Number(centerCell.dataset.y) };
  const cone = getConeCells(origin, direction, window.gameState.SIZE, window.gameState.HEIGHT);
  const blocked = getBlockedConeCells(cone, direction, window.gameState.entities, window.gameState.obstacles, window.gameState.keyOf);
  const flames = [];
  for (const point of cone) {
    if (blocked.has(window.gameState.keyOf(point))) continue;
    const flame = document.createElement('span');
    flame.className = 'burning-hands-flame';
    flame.setAttribute('aria-hidden', 'true');
    flame.style.animationDelay = `${point.depth * 40}ms`;
    window.gameState.cells[point.y * window.gameState.SIZE + point.x].appendChild(flame);
    flames.push(flame);
  }
  setTimeout(() => flames.forEach(flame => flame.remove()), 500);
};

window.playWindRoseAnimation = function(centerCell) {
  const gust = document.createElement('span');
  gust.className = 'state-animation wind-rose';
  gust.setAttribute('aria-hidden', 'true');
  gust.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke="#c3ffff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M60 48 V12 M49 24 L60 12 L71 24 M60 72 V108 M49 96 L60 108 L71 96 M48 60 H12 M24 49 L12 60 L24 71 M72 60 H108 M96 49 L108 60 L96 71"/><circle cx="60" cy="60" r="9" stroke="#82c9dc"/></g></svg>`;
  centerCell.appendChild(gust);
  setTimeout(() => gust.remove(), 500);
};

window.playBiteAnimation = function(cell) {
  const wound = document.createElement('span');
  wound.className = 'state-animation adrenaline';
  wound.setAttribute('aria-hidden', 'true');
  wound.innerHTML = stateTypes.get('bleeding').icon;
  cell.appendChild(wound);
  setTimeout(() => wound.remove(), 500);
};

window.playTeleportAnimation = function(cell) {
  const flash = document.createElement('span');
  flash.className = 'teleport-flash';
  flash.setAttribute('aria-hidden', 'true');
  cell.appendChild(flash);
  setTimeout(() => flash.remove(), 500);
};

// Песочные часы переворачиваются на цели; снаряд от заклинателя не используется.
window.playOldAgeAnimation = function(cell) {
  const icon = document.createElement('span');
  icon.className = 'old-age-animation';
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = stateTypes.get('old-age').icon;
  cell.appendChild(icon);
  setTimeout(() => icon.remove(), 500);
};

window.playPowerHourAnimation = function(cell) {
  const flash = document.createElement('span');
  flash.className = 'power-hour-flash';
  flash.setAttribute('aria-hidden', 'true');
  cell.appendChild(flash);
  setTimeout(() => flash.remove(), 500);
};

window.playBonusAnimation = function(cell, text, offset = 0) {
  const label = document.createElement('span');
  label.className = 'bonus-label';
  label.textContent = text;
  label.setAttribute('aria-hidden', 'true');
  appendCombatPopup(cell, label, 1400, offset);
};

window.playBarrierAnimation = function(cell) {
  const label = document.createElement('span');
  label.className = 'miss-label barrier-label';
  label.textContent = 'Преграда!';
  label.setAttribute('aria-hidden', 'true');
  appendCombatPopup(cell, label, 1200);
};

window.playSpectralStrikeAnimation = function(cell, spell) {
  const flash = document.createElement('span');
  flash.className = 'spectral-strike-animation';
  flash.setAttribute('aria-hidden', 'true');
  flash.innerHTML = spell.svg;
  cell.appendChild(flash);
  setTimeout(() => flash.remove(), 500);
};

window.playSwordStrikeAnimation = function(cell) {
  const slash = document.createElement('span');
  slash.className = 'light-flash sword-strike-animation';
  slash.setAttribute('aria-hidden', 'true');
  slash.innerHTML = '<svg viewBox="0 0 48 48"><path d="M5 43L30 7L43 3L18 37Z" fill="#f4faff" stroke="#92a7be" stroke-width="2"/></svg>';
  cell.appendChild(slash);
  setTimeout(() => slash.remove(), 400);
};

window.playCritAnimation = function(cell) {
  const label = document.createElement('span');
  label.className = 'miss-label crit-label';
  label.textContent = 'Crit!';
  label.setAttribute('aria-hidden', 'true');
  appendCombatPopup(cell, label, 1200);
};


window.playJumpAnimation = function(caster, fromCell, targetCell) {
  const from = fromCell.getBoundingClientRect(), to = targetCell.getBoundingClientRect();
  const dx = to.left - from.left, dy = to.top - from.top;
  caster.svg.animate?.([
    { transform: 'translateX(-50%)' },
    { transform: `translate(calc(-50% + ${dx / 2}px), ${dy / 2 - 32}px)` },
    { transform: `translate(calc(-50% + ${dx}px), ${dy}px)` }
  ], { duration: 350, easing: 'ease-in-out' });
};


window.playChargeAnimation = function(caster, fromCell, targetCell) {
  const from = fromCell.getBoundingClientRect(), to = targetCell.getBoundingClientRect();
  caster.svg.animate?.([
    { transform: 'translateX(-50%)' },
    { transform: `translate(calc(-50% + ${to.left - from.left}px), ${to.top - from.top}px)` }
  ], { duration: 300, easing: 'ease-in' });
};

// Координаты привязаны к сетке поля, в том числе при масштабировании карты.
window.playElementalCast = function(ctx) {
  const { battlefield, SIZE, HEIGHT } = window.gameState;
  const { caster, target, spell } = ctx;
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  layer.setAttribute('viewBox', `0 0 ${SIZE * 48} ${HEIGHT * 48}`);
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1000;shape-rendering:crispEdges';
  battlefield.appendChild(layer);
  const x = target.x * 48 + 24, y = target.y * 48 + 24;
  const dx = (caster.position.x - target.x) * 48, dy = (caster.position.y - target.y) * 48;
  const travel = (t, lift = 0) => `translate(${dx * t}px,${dy * t - lift}px)`;
  let duration = 420;
  function sprite(markup, frames, time = duration, delay = 0) {
    const group = document.createElementNS(layer.namespaceURI, 'g');
    group.innerHTML = markup;
    group.style.transformOrigin = `${x}px ${y}px`;
    layer.appendChild(group);
    group.animate(frames, { duration: time, delay, fill: 'both' });
  }
  if (spell.isWaveStep) {
    duration = 240 + (Math.abs(dx) + Math.abs(dy)) * 1.5;
    caster.svg?.animate([{opacity:1}, {opacity:0,offset:.12}, {opacity:0}], duration);
    const angle = Math.atan2(-dy, -dx) * 180 / Math.PI;
    sprite(`<g transform="translate(${x} ${y}) rotate(${angle})">
      <path fill="#164bca" d="M-39 18Q-13 12 -9 -6Q7 -37 22 -6Q3 -15 12 7L22 18Z"/>
      <path fill="#33ccff" d="M-34 18Q-6 8 -6 -9Q8 -33 22 -6Q3 -20 1 4L-8 12Z"/>
      <path fill="none" stroke="#dcffff" stroke-width="4" d="M-23 13Q-13 9 -7 -8T19 -10L13 -12L16 -4M-26 4L-20 1M-15 -12L-11 -17"/>
    </g>`, [{transform:travel(1)}, {transform:travel(0)}]);
  } else if (spell.id === 'stone-to-flesh') {
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      sprite(`<path d="M${x + 7 * side} ${y - 14 + i * 3}l4 -3 4 5 -6 3Z" fill="#b9b1b2" stroke="#514d58"/>`,
        [{transform:'translate(0,0)'}, {transform:`translate(${side*(12+i)}px,-10px)`,opacity:1},
          {transform:`translate(${side*(23+i)}px,15px)`,opacity:0}]);
    }
  } else if (spell.id === 'turn-to-mud') {
    const { entities, obstacles, terrain, keyOf, surfaces } = window.gameState;
    const area = window.affectedCells(target, spell, caster, entities, obstacles, terrain, keyOf, SIZE, HEIGHT);
    const splash = area.filter(p => window.Surfaces.result(surfaces.get(keyOf(p)), spell.surfaceAction) === 'mire');
    duration = splash.length ? 390 : 160;
    for (const p of splash) {
      const delay = 40 * (Math.abs(p.x - target.x) + Math.abs(p.y - target.y));
      sprite(`<g transform="translate(${p.x * 48 + 24} ${p.y * 48 + 30})">
        <ellipse rx="19" ry="7" fill="#623219" stroke="#d59149" stroke-width="2"/>
        <path d="M-12 1Q-12 -5 -19 -12Q-12 -12 -6 -6L-3 -19L3 -6Q8 -12 16 -9L10 1Z" fill="#99522a" stroke="#512718" stroke-width="2"/>
        <path d="M-10 1Q0 5 10 0M-5 -8L-3 -14M-14 -15v-3M12 -13v-4" fill="none" stroke="#ffb55c" stroke-width="3"/>
      </g>`, [{opacity:0,transform:'translateY(8px)'}, {opacity:1,transform:'translateY(-3px)'},
        {opacity:0,transform:'translateY(6px)'}], 310, delay);
    }
  } else if (spell.id === 'geyser') {
    duration = 540;
    const { entities, obstacles, terrain, keyOf } = window.gameState;
    const area = window.affectedCells(target, spell, caster, entities, obstacles, terrain, keyOf, SIZE, HEIGHT);
    for (const p of area) {
      const center = p.x === target.x && p.y === target.y;
      sprite(`<g transform="translate(${p.x*48+24} ${p.y*48+33}) scale(${center ? 1 : .7})">
        <path fill="#108cda" d="M-9 0Q-7 -32 -23 -25Q-17 -38 -6 -27Q-14 -55 0 -45Q12 -54 6 -29Q21 -43 23 -24Q10 -33 9 0Z"/>
        <path fill="none" stroke="#bfffff" stroke-width="4" d="M0 0V-41M-4 -5Q-6 -33 -17 -29M4 -9Q8 -39 17 -31"/>
        <path fill="#bd632f" stroke="#512718" d="M-20 -7l4 -10 6 4 -3 7ZM11 -20l4 -6 6 6 -8 3Z"/>
      </g>`, [{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-9px)'}],
        450, center ? 0 : 90);
    }
  } else if (spell.id === 'lightning-bolt') {
    const bolt = 'M18 -164L-9 -101H6L-16 -57H4L-8 -21H3L0 0';
    sprite(`<g transform="translate(${x} ${y})" fill="none" stroke-linejoin="bevel">
      <path d="${bolt}" stroke="#863fff" stroke-width="10"/>
      <path d="${bolt} M-8 -58L-31 -78H-22L-43 -104M2 -37L21 -52H14L34 -72" stroke="#fbf4ff" stroke-width="3"/>
      <path d="M-20 1H18M-14 -14L13 12M-11 13L12 -14" stroke="#dfbcff" stroke-width="4"/>
    </g>`, [{opacity:1},{opacity:.2},{opacity:1},{opacity:0}]);
  } else {
    const ice = spell.isRing;
    const delay = ice ? 0 : 240;
    duration = delay + 340;
    if (!ice) sprite(`<circle cx="${x}" cy="${y}" r="11" fill="#ab4722" stroke="#612517" stroke-width="3"/>
      <path d="M${x-7} ${y}l4 -6h6" fill="none" stroke="#ffac61" stroke-width="3"/>`,
      [{transform:travel(1)}, {transform:travel(.5,32)}, {transform:travel(0)}, {opacity:0,transform:travel(0)}], delay);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if (ice && !i && !j) continue;
      const shard = ice
        ? '<path d="M-10 5L0 -20L10 5L0 15Z" fill="#47bfff" stroke="#dfffff" stroke-width="2"/><path d="M0 -16V11L-6 4Z" fill="white"/>'
        : '<path d="M-16 5L-9 -6L2 -4L14 8L3 13Z M6 -9L10 -17L15 -9Z" fill="#b45931" stroke="#763018" stroke-width="2"/>';
      sprite(`<g transform="translate(${x+i*48} ${y+j*48})">${shard}</g>`,
        [{opacity:0,transform:'scale(.64)'},{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(1.08)'}],340,delay);
    }
  }
  setTimeout(() => { layer.remove(); ctx.finishCast(); }, duration);
};
