// Optional battlefield animation. Only templates with appearance.animations opt in.
// Positions, MP, targeting and damage remain owned by the movement/combat code.
(() => {
  const states = new WeakMap();
  const active = new Set();
  const animatedIdles = new Set();
  const travelForms = new Set();
  const clearTravel = state => { state.travelForm = false; travelForms.delete(state); };
  let maskSerial = 0;
  const configFor = entity => window.CREATURE_TEMPLATES?.[entity?.type]?.appearance?.animations;

  function showFrame(state, frame) {
    const { frameWidth, frameHeight, columns } = state.config;
    state.image.setAttribute('x', -(frame % columns) * frameWidth);
    state.image.setAttribute('y', -Math.floor(frame / columns) * frameHeight);
    const idleSprite = !state.idleFailed && state.svg.dataset.animation === 'idle'
      && state.config.directions[state.direction].idleSprite;
    state.image.setAttribute('visibility', idleSprite ? 'hidden' : 'visible');
    state.idleImage.setAttribute('visibility', idleSprite ? 'visible' : 'hidden');
    if (idleSprite) state.idleImage.setAttribute('href', idleSprite);
    state.image.setAttribute('filter', state.config.imageFilter ?? 'none');
    state.idleImage.setAttribute('filter', state.config.directions[state.direction].idleFilter
      ?? state.config.imageFilter ?? 'none');
    state.group.setAttribute('transform', state.config.directions[state.direction].mirror
      ? `translate(${state.logicalWidth} 0) scale(-1 1)` : '');
    state.svg.dataset.facing = state.direction;
    state.svg.dataset.animationFrame = frame;
  }

  function startIdle(state) {
    const frames = state.config.directions[state.direction].idleFrames;
    if (!frames?.length) return;
    animatedIdles.add(state);
    // Native discrete SVG animation needs no perpetual JS timers. It is removed
    // before an attack/death and recreated only when the creature returns to idle.
    for (const [attribute, coordinate] of [
      ['x', frame => -(frame % state.config.columns) * state.config.frameWidth],
      ['y', frame => -Math.floor(frame / state.config.columns) * state.config.frameHeight]
    ]) {
      const animation = document.createElementNS('http://www.w3.org/2000/svg', 'animate');
      for (const [name, value] of Object.entries({ attributeName: attribute, values: frames.map(coordinate).join(';'),
        calcMode: 'discrete', dur: `${state.config.idleDuration ?? state.config.stepDuration}ms`, repeatCount: 'indefinite' })) animation.setAttribute(name, value);
      state.image.appendChild(animation);
      state.idleAnimations.push(animation);
      if (state.svg.isConnected) animation.beginElement?.();
    }
  }

  function stop(state, resumeIdle = true) {
    state.idleAnimations.forEach(animation => animation.remove());
    state.idleAnimations = [];
    animatedIdles.delete(state);
    state.timers.forEach(clearTimeout);
    state.timers.clear();
    state.cleanup?.();
    state.cleanup = null;
    state.schedule = null;
    state.motion?.cancel();
    state.motion = null;
    state.onDone = null;
    active.delete(state);
    state.svg.dataset.animation = 'idle';
    state.image.setAttribute('href', state.config.spriteSheet);
    showFrame(state, state.config.directions[state.direction].idle);
    if (resumeIdle) startIdle(state);
  }

  const createSvg = window.createCreatureSvg;
  window.createCreatureSvg = function(kind) {
    const svg = createSvg(kind);
    const config = configFor({ type: kind });
    if (!config) return svg;
    const original = svg.innerHTML;
    const { frameWidth: w, frameHeight: h } = config;
    const logical = window.CREATURE_TEMPLATES[kind].appearance.sourceSize
      ?? window.DEFAULT_CREATURE_SOURCE_SIZE ?? { width: 72, height: 86 };
    // A padded frame can extend its aura/attack outside the original body area,
    // without scaling the body down or exposing adjacent frames in the atlas.
    const viewport = config.viewport;
    const bounds = viewport ? `x="${-viewport.x}" y="${-viewport.y}" width="${w}" height="${h}"`
      : `width="${logical.width}" height="${logical.height}"`;
    if (viewport) svg.dataset.animationOverflow = 'true';
    svg.innerHTML = `<g data-animation-direction><svg ${bounds} viewBox="0 0 ${w} ${h}" overflow="hidden"><image data-animation-atlas href="${config.spriteSheet}" width="${w * config.columns}" height="${h * config.rows}"/><image data-animation-idle width="${w}" height="${h}" visibility="hidden"/></svg></g>`;
    const state = { svg, config, direction: 'right', timers: new Set(), motion: null, idleAnimations: [],
      logicalWidth: logical.width,
      image: svg.querySelector('[data-animation-atlas]'), idleImage: svg.querySelector('[data-animation-idle]'),
      group: svg.querySelector('[data-animation-direction]') };
    states.set(svg, state);
    stop(state);
    state.image.addEventListener('error', () => {
      // An unavailable optional atlas falls back to the original static artwork.
      const onDone = state.onDone;
      clearTravel(state); stop(state, false); states.delete(svg); svg.innerHTML = original;
      delete svg.dataset.animation; delete svg.dataset.facing; delete svg.dataset.animationFrame;
      delete svg.dataset.animationOverflow;
      onDone?.();
    }, { once: true });
    state.idleImage.addEventListener('error', () => {
      // A missing optional high-resolution pose falls back to its atlas frame.
      state.idleFailed = true;
      state.idleImage.setAttribute('visibility', 'hidden');
      state.image.setAttribute('visibility', 'visible');
    });
    return svg;
  };

  function face(state, from, to) {
    const dx = to.x - from.x, dy = to.y - from.y;
    if (dx || dy) state.direction = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  }

  function play(entity, action, from, to, duration, onDone, overrideFrames = null, afterDeath = false, options = {}) {
    const state = states.get(entity?.svg);
    if (!state || !entity.svg.animate) return false;
    stop(state, false);
    face(state, from, to);
    entity.facing = state.direction;
    const frames = overrideFrames ?? state.config.directions[state.direction][action];
    const battle = window.gameState.battleVersion, turn = window.gameState.turnVersion;
    const current = () => window.gameState.battleVersion === battle && (afterDeath ? entity.hp <= 0
      : window.gameState.turnVersion === turn && entity.hp > 0 && window.gameState.entities.includes(entity));
    active.add(state);
    state.onDone = () => { if (current()) onDone(); };
    state.svg.dataset.animation = action;
    if (options.spriteSheet) state.image.setAttribute('href', options.spriteSheet);
    showFrame(state, frames[0]);
    options.onFrame?.(frames[0]);
    function later(callback, delay) {
      const timer = setTimeout(() => {
        state.timers.delete(timer);
        if (!current()) { clearTravel(state); stop(state); return; }
        callback();
      }, delay);
      state.timers.add(timer);
    }
    state.schedule = later;
    frames.slice(1).forEach((frame, i) => later(() => {
      showFrame(state, frame);
      options.onFrame?.(frame);
    }, duration * (i + 1) / frames.length));
    later(() => { const finish = state.onDone; stop(state); finish?.(); }, duration);
    return state;
  }

  window.playCreatureWalk = function(entity, from, onDone) {
    const config = configFor(entity);
    const action = config?.travelRequiresState && !window.hasActiveState?.(entity, config.travelRequiresState)
      ? 'groundWalk' : 'walk';
    const state = play(entity, action, from, entity.position, config?.stepDuration, onDone);
    if (!state) return false;
    const cells = window.gameState.cells, width = window.gameState.SIZE;
    const source = cells[from.y * width + from.x].getBoundingClientRect();
    const destination = cells[entity.position.y * width + entity.position.x].getBoundingClientRect();
    state.motion = entity.svg.animate([
      { transform: `translate(calc(-50% + ${source.left - destination.left}px), ${source.top - destination.top}px)` },
      { transform: 'translateX(-50%)' }
    ], { duration: state.config.stepDuration, easing: 'linear' });
    return true;
  };

  // Optional route-wide transformation. Walking cells reuse the existing
  // animation/translation code, so resources and collision remain in movement.
  window.playCreatureTravelStart = function(entity, target, onDone) {
    const state = states.get(entity?.svg);
    if (!state?.config.travelTransformDuration || state.travelForm) return false;
    if (state.config.travelRequiresState && !window.hasActiveState?.(entity, state.config.travelRequiresState)) return false;
    state.travelForm = true;
    travelForms.add(state);
    const played = play(entity, 'travelStart', entity.position, target,
      state.config.travelTransformDuration, onDone);
    if (!played) clearTravel(state);
    return !!played;
  };

  window.playCreatureTravelEnd = function(entity, onDone) {
    const state = states.get(entity?.svg);
    if (!state?.travelForm) return false;
    clearTravel(state);
    return !!play(entity, 'travelEnd', entity.position, entity.position,
      state.config.travelTransformDuration, onDone);
  };

  window.playCreatureAttack = function(entity, target, onDone, action = 'attack', options = {}) {
    if (!configFor(entity)?.directions.right[action]) return false;
    const config = configFor(entity);
    const duration = config[`${action}Duration`] ?? config.attackDuration;
    const state = play(entity, action, entity.position, target, duration, onDone, null, false, options);
    if (!state) return false;
    if (action === 'attack' && config.attackLunge === false) return true;
    const dx = action !== 'attack' ? 0 : Math.sign(target.x - entity.position.x) * 9;
    const dy = action !== 'attack' ? 0 : Math.sign(target.y - entity.position.y) * 7;
    state.motion = entity.svg.animate([
      { transform: 'translateX(-50%)' },
      { transform: `translate(calc(-50% + ${dx}px), ${dy}px)`, offset: .5 },
      { transform: 'translateX(-50%)' }
    ], { duration, easing: 'ease-in-out' });
    return true;
  };

  window.playCreatureDisappear = function(entity, onDone, options = {}) {
    const config = configFor(entity), previous = states.get(entity?.svg);
    if (!config?.disappearDuration || !previous || !entity.svg.animate) return false;
    const duration = options.duration ?? config.disappearDuration;
    const idle = config.directions[previous.direction].idle;
    const ns = 'http://www.w3.org/2000/svg';
    const defs = document.createElementNS(ns, 'defs');
    const mask = document.createElementNS(ns, 'mask');
    const id = `creature-pixel-dissolve-${++maskSerial}`;
    const x = -(config.viewport?.x ?? 0), y = -(config.viewport?.y ?? 0);
    const size = config.dissolveCellSize ?? 8;
    for (const [key, value] of Object.entries({ id, maskUnits: 'userSpaceOnUse',
      maskContentUnits: 'userSpaceOnUse', x, y, width: config.frameWidth, height: config.frameHeight })) {
      mask.setAttribute(key, value);
    }
    const cells = [];
    for (let row = 0; row * size < config.frameHeight; row++) {
      for (let col = 0; col * size < config.frameWidth; col++) {
        // A fixed spatial hash avoids consuming random rolls used by combat.
        let rank = Math.imul(col + 1, 0x45d9f3b) ^ Math.imul(row + 1, 0x27d4eb2d);
        rank = Math.imul(rank ^ (rank >>> 16), 0x45d9f3b);
        cells.push({ x: x + col * size, y: y + row * size, rank: (rank ^ (rank >>> 16)) >>> 0 });
      }
    }
    cells.sort((a, b) => a.rank - b.rank);
    // Keep fine pixels in twelve paths rather than creating thousands of DOM
    // nodes. Each path holds the pixels removed together on the same step.
    const steps = 12, batches = [];
    for (let step = 0; step < steps; step++) {
      const path = document.createElementNS(ns, 'path');
      const batch = cells.slice(Math.floor(cells.length * step / steps), Math.floor(cells.length * (step + 1) / steps));
      path.setAttribute('d', batch.map(cell => `M${cell.x} ${cell.y}h${size}v${size}h-${size}z`).join(''));
      path.setAttribute('fill', 'white');
      path.setAttribute('shape-rendering', 'crispEdges');
      mask.appendChild(path);
      batches.push(path);
    }
    defs.appendChild(mask);
    // Start the clock after mask preparation, preserving all twelve frames.
    const state = play(entity, 'disappear', entity.position, entity.position,
      duration, onDone, [idle], options.afterDeath === true);
    if (!state) return false;
    state.svg.appendChild(defs);
    const oldMask = state.group.getAttribute('mask');
    state.group.setAttribute('mask', `url(#${id})`);
    state.svg.dataset.dissolveStep = '0';
    state.cleanup = () => {
      if (oldMask === null) state.group.removeAttribute('mask');
      else state.group.setAttribute('mask', oldMask);
      defs.remove();
      delete state.svg.dataset.dissolveStep;
    };
    for (let step = 1; step <= steps; step++) {
      state.schedule(() => {
        batches[step - 1].remove();
        state.svg.dataset.dissolveStep = String(step);
      }, duration * step / (steps + 1));
    }
    // Hold the empty mask briefly. onDone hides or removes the entity in the
    // same callback that removes the mask, preventing a visible enemy flash.
    return true;
  };

  window.playCreatureJump = function(entity, target, onDone) {
    const config = configFor(entity);
    if (!config?.directions.right.jump) return false;
    const state = play(entity, 'jump', entity.position, target, config.jumpDuration, onDone);
    if (!state) return false;
    const { cells, SIZE } = window.gameState;
    const from = cells[entity.position.y * SIZE + entity.position.x].getBoundingClientRect();
    const to = cells[target.y * SIZE + target.x].getBoundingClientRect();
    const landing = `translate(calc(-50% + ${to.left - from.left}px), ${to.top - from.top}px)`;
    // The atlas supplies the vertical arc. Translate only during flight, keeping
    // the preparation/landing grounded; gameplay commits the move in onDone.
    state.motion = entity.svg.animate([
      { transform: 'translateX(-50%)', offset: 0 },
      { transform: 'translateX(-50%)', offset: .25 },
      { transform: landing, offset: .75 },
      { transform: landing, offset: 1 }
    ], { duration: config.jumpDuration, easing: 'ease-in-out' });
    return true;
  };

  window.setCreatureFacing = (entity, direction) => {
    if (!entity?.svg || !['up','down','right','left'].includes(direction)) return false;
    entity.facing = direction;
    const state = states.get(entity.svg);
    if (state) {
      clearTravel(state); stop(state, false); state.direction = direction;
      showFrame(state, state.config.directions[direction].idle);
      startIdle(state);
    } else {
      const svg = entity.svg;
      let group = svg.querySelector('[data-static-facing]');
      if (!group) {
        svg.innerHTML = `<g data-static-facing>${svg.innerHTML}</g>`;
        group = svg.querySelector('[data-static-facing]');
      }
      const appearance = window.CREATURE_TEMPLATES[entity.type].appearance;
      const width = (appearance.sourceSize ?? window.DEFAULT_CREATURE_SOURCE_SIZE).width;
      group.setAttribute('transform', direction === 'left' ? `translate(${width} 0) scale(-1 1)` : '');
      svg.dataset.facing = direction;
    }
    return true;
  };

  window.stopCreatureAnimation = entity => {
    const state = states.get(entity?.svg);
    if (state) { clearTravel(state); stop(state, false); }
  };
  window.resetCreatureAnimations = () => [...new Set([...active, ...animatedIdles, ...travelForms])].forEach(state => {
    clearTravel(state); stop(state, false);
  });
})();
