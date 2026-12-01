// Optional battlefield animation. Only templates with appearance.animations opt in.
// Positions, MP, targeting and damage remain owned by the movement/combat code.
(() => {
  const states = new WeakMap();
  const active = new Set();
  let flashId = 0;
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
    if (state.flash) {
      const points = state.svg.dataset.animation === 'cast' && state.config.castFlash[frame];
      state.flash.setAttribute('visibility', points ? 'visible' : 'hidden');
      if (points) state.hands.forEach((hand, i) => {
        const [x, y, radius] = points[i];
        hand.setAttribute('transform', `translate(${x} ${y}) scale(${radius / 14})`);
      });
    }
  }

  function stop(state) {
    state.timers.forEach(clearTimeout);
    state.timers.clear();
    state.motion?.cancel();
    state.motion = null;
    state.onDone = null;
    active.delete(state);
    state.svg.dataset.animation = 'idle';
    showFrame(state, state.config.directions[state.direction].idle);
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
    const gradient = `creature-hand-flash-${++flashId}`;
    const flash = config.castFlash ? `<defs><radialGradient id="${gradient}"><stop offset="0" stop-color="#000"/><stop offset=".45" stop-color="#000" stop-opacity=".95"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><g data-animation-cast-flash visibility="hidden" pointer-events="none">${[0, 1].map(i => `<g data-animation-hand="${i}"><circle r="14" fill="url(#${gradient})"/><path d="M0 -9 L2 -4 L7 -7 L5 -2 L10 0 L5 2 L7 7 L2 5 L0 10 L-2 5 L-7 7 L-5 2 L-10 0 L-5 -2 L-7 -7 L-2 -4 Z" fill="#000"/></g>`).join('')}</g>` : '';
    svg.innerHTML = `<g data-animation-direction><svg width="${logical.width}" height="${logical.height}" viewBox="0 0 ${w} ${h}" overflow="hidden"><image data-animation-atlas href="${config.spriteSheet}" width="${w * config.columns}" height="${h * config.rows}"/><image data-animation-idle width="${w}" height="${h}" visibility="hidden"/>${flash}</svg></g>`;
    const state = { svg, config, direction: 'right', timers: new Set(), motion: null,
      logicalWidth: logical.width,
      image: svg.querySelector('[data-animation-atlas]'), idleImage: svg.querySelector('[data-animation-idle]'),
      group: svg.querySelector('[data-animation-direction]'),
      flash: config.castFlash ? svg.querySelector('[data-animation-cast-flash]') : null,
      hands: config.castFlash ? [0, 1].map(i => svg.querySelector(`[data-animation-hand="${i}"]`)) : [] };
    states.set(svg, state);
    stop(state);
    state.image.addEventListener('error', () => {
      // An unavailable optional atlas falls back to the original static artwork.
      const onDone = state.onDone;
      stop(state); states.delete(svg); svg.innerHTML = original;
      delete svg.dataset.animation; delete svg.dataset.facing; delete svg.dataset.animationFrame;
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

  function play(entity, action, from, to, duration, onDone) {
    const state = states.get(entity?.svg);
    if (!state || !entity.svg.animate) return false;
    stop(state);
    face(state, from, to);
    const frames = state.config.directions[state.direction][action];
    const battle = window.gameState.battleVersion, turn = window.gameState.turnVersion;
    const current = () => window.gameState.battleVersion === battle && window.gameState.turnVersion === turn
      && entity.hp > 0 && window.gameState.entities.includes(entity);
    active.add(state);
    state.onDone = () => { if (current()) onDone(); };
    state.svg.dataset.animation = action;
    showFrame(state, frames[0]);
    function later(callback, delay) {
      const timer = setTimeout(() => {
        state.timers.delete(timer);
        if (!current()) { stop(state); return; }
        callback();
      }, delay);
      state.timers.add(timer);
    }
    frames.slice(1).forEach((frame, i) => later(() => showFrame(state, frame), duration * (i + 1) / frames.length));
    later(() => { const finish = state.onDone; stop(state); finish?.(); }, duration);
    return state;
  }

  window.playCreatureWalk = function(entity, from, onDone) {
    const state = play(entity, 'walk', from, entity.position, configFor(entity)?.stepDuration, onDone);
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

  window.playCreatureAttack = function(entity, target, onDone, action = 'attack') {
    if (!configFor(entity)?.directions.right[action]) return false;
    const state = play(entity, action, entity.position, target, configFor(entity)?.attackDuration, onDone);
    if (!state) return false;
    const dx = action !== 'attack' ? 0 : Math.sign(target.x - entity.position.x) * 9;
    const dy = action !== 'attack' ? 0 : Math.sign(target.y - entity.position.y) * 7;
    state.motion = entity.svg.animate([
      { transform: 'translateX(-50%)' },
      { transform: `translate(calc(-50% + ${dx}px), ${dy}px)`, offset: .5 },
      { transform: 'translateX(-50%)' }
    ], { duration: state.config.attackDuration, easing: 'ease-in-out' });
    return true;
  };

  window.stopCreatureAnimation = entity => {
    const state = states.get(entity?.svg);
    if (state) stop(state);
  };
  window.resetCreatureAnimations = () => [...active].forEach(stop);
})();
