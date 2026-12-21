// Death visuals outlive the living entity and its turn, but never their battle.
// Corpses are decoration/data, not entities: they do not occupy cells or block LOS.
(() => {
  const pending = new Set();
  const preloads = new Map();
  const state = () => window.gameState;
  const current = record => record.battle === state().battleVersion && record.svg.isConnected !== false;
  const clearTimers = record => { record.timers.forEach(clearTimeout); record.timers.clear(); };

  window.preloadCreatureDeath = function(kind) {
    const config = window.CREATURE_TEMPLATES?.[kind]?.appearance?.death;
    if (!config?.spriteSheet) return Promise.resolve();
    return Promise.all([config.spriteSheet, ...Object.values(config.corpseSprites ?? {})].map(src => {
      if (!preloads.has(src)) preloads.set(src, new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(true);
        image.onerror = () => { preloads.delete(src); resolve(false); };
        image.src = src;
      }));
      return preloads.get(src);
    }));
  };

  function discard(record) {
    clearTimers(record);
    pending.delete(record);
    if (record.entity) window.stopCreatureAnimation?.(record.entity);
    record.svg.remove();
  }

  function imageMarkup(record, frame = null) {
    const facing = record.facing === 'left' ? 'right' : record.facing;
    const mirror = record.facing === 'left' ? 'transform="translate(144 0) scale(-1 1)"' : '';
    const filter = record.config.imageFilter ?? 'none';
    if (frame === null) return `<g ${mirror}><image href="${record.config.corpseSprites[facing]}" x="-72" y="-26" width="288" height="224" filter="${filter}"/></g>`;
    const row = { right: 0, down: 1, up: 2 }[facing];
    return `<g ${mirror}><svg x="-72" y="-26" width="288" height="224" viewBox="0 0 288 224" overflow="hidden"><image href="${record.config.spriteSheet}" x="${-frame * 288}" y="${-row * 224}" width="2304" height="672" filter="${filter}"/></svg></g>`;
  }

  function settle(record) {
    if (!pending.has(record)) return;
    if (!current(record)) { discard(record); return; }
    if (!record.config.corpseSprites) { discard(record); return; }
    clearTimers(record);
    pending.delete(record);
    record.svg.removeEventListener('error', record.onError, true);
    record.svg.setAttribute('viewBox', '0 0 144 172');
    record.svg.innerHTML = imageMarkup(record);
    record.svg.classList.remove('battle-creature', 'entity-dying', 'entity-invisible', 'entity-hover', 'spell-target');
    record.svg.classList.add('battle-corpse');
    record.svg.style.removeProperty('opacity');
    record.svg.dataset.animation = 'corpse';
    delete record.svg.dataset.deathFrame;
    record.svg.style.visibility = window.Fog?.hidden(record) ? 'hidden' : '';
    state().corpses.push({ id: record.id, team: record.team, type: record.type, name: record.name,
      position: { ...record.position }, facing: record.facing, element: record.svg });
  }

  function later(record, callback, delay) {
    const timer = setTimeout(() => {
      record.timers.delete(timer);
      if (!current(record)) { discard(record); return; }
      callback();
    }, delay);
    record.timers.add(timer);
  }

  window.playCreatureDeath = function(entity, { hidden = false } = {}) {
    if (entity.type === 'gelatinous-cube') return window.GelatinousCube.melt(entity, hidden);
    const config = window.CREATURE_TEMPLATES?.[entity.type]?.appearance?.death;
    if (!config || (!config.corpseSprites && config.mode !== 'dissolve' && config.mode !== 'animation')) return false;
    const position = { ...(entity.deathPosition ?? entity.position) };
    const cell = state().cells[position.y * state().SIZE + position.x];
    if (!cell) return false;
    const dissolve = config.mode === 'dissolve';
    // Clone sheet-based deaths so old walking/attack callbacks cannot rewrite
    // them. Shadow keeps its registered SVG for the existing pixel mask.
    const svg = dissolve ? entity.svg : entity.svg.cloneNode(true);
    if (!dissolve) entity.svg.remove();
    cell.appendChild(svg);
    const record = { svg, config, position, team: entity.team, id: entity.id, type: entity.type, name: entity.name,
      facing: entity.svg.dataset.facing ?? 'right', battle: state().battleVersion, timers: new Set() };
    pending.add(record);
    svg.classList.remove('entity-hover', 'spell-target');
    svg.classList.add('entity-dying');
    svg.setAttribute('aria-hidden', 'true');
    if (config.revealOnDeath && !window.Fog?.hidden(entity)) {
      // Only the dying visual is revealed; living units keep their invisibility.
      svg.classList.remove('entity-invisible');
      svg.style.removeProperty('opacity');
    } else if (hidden) svg.style.opacity = '0';
    if (dissolve) {
      record.entity = entity;
      if (!window.playCreatureDisappear?.(entity, () => { pending.delete(record); svg.remove(); },
        { afterDeath: true, duration: config.duration })) discard(record);
      return true;
    }
    svg.dataset.animation = 'death';
    svg.dataset.deathFrame = '0';
    record.onError = () => settle(record);
    svg.addEventListener('error', record.onError, { capture: true, once: true });
    if (config.startWithFrame) {
      svg.setAttribute('viewBox', '0 0 144 172');
      svg.dataset.animationOverflow = 'true';
      svg.innerHTML = imageMarkup(record, 0);
    }
    for (let frame = 1; frame < 8; frame++) {
      later(record, () => {
        svg.setAttribute('viewBox', '0 0 144 172');
        svg.dataset.animationOverflow = 'true';
        svg.dataset.deathFrame = String(frame);
        svg.innerHTML = imageMarkup(record, frame);
      }, config.duration * frame / 8);
    }
    later(record, () => settle(record), config.duration);
    return true;
  };

  window.resetBattleRemains = function() {
    [...pending].forEach(discard);
    for (const corpse of state().corpses) corpse.element.remove();
    state().corpses = [];
  };
})();
