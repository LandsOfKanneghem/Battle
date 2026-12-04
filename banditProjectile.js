// Optional physical axe projectile. Impact and reload complete independently;
// the combat handler applies damage on impact and unlocks after both phases.
(() => {
  const ready = new Set(), preloads = new Map();
  const animationFor = kind => window.CREATURE_TEMPLATES?.[kind]?.appearance?.animations;
  const previousPreload = window.preloadCreatureProjectile;
  window.preloadCreatureProjectile = function(kind) {
    const animation = animationFor(kind), config = animation?.axeThrow;
    if (!config) return previousPreload?.(kind) ?? Promise.resolve(true);
    if (!preloads.has(config)) preloads.set(config, Promise.all([
      previousPreload?.(kind) ?? true,
      ...[animation.spriteSheet, config.projectile].map(src => new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
        image.src = src;
      }))
    ]).then(results => {
      if (results.every(Boolean)) { ready.add(config); return true; }
      preloads.delete(config);
      return false;
    }));
    return preloads.get(config);
  };

  window.playCreatureAxeThrow = function(caster, target, onImpact, onDone) {
    const animation = animationFor(caster?.type), config = animation?.axeThrow;
    if (!config || !ready.has(config) || !caster.svg.querySelector('[data-animation-atlas]')) return false;
    const game = window.gameState, battle = game.battleVersion, turn = game.turnVersion;
    const timers = new Set();
    let node = null, flight = null, spin = null, released = false;
    let recovered = false, arrived = false, finished = false;
    const current = () => game.battleVersion === battle && game.turnVersion === turn
      && caster.hp > 0 && game.entities.includes(caster);
    function later(callback, delay) {
      const id = setTimeout(() => { timers.delete(id); callback(); }, delay);
      timers.add(id);
    }
    function cancel() {
      finished = true;
      timers.forEach(clearTimeout); timers.clear();
      flight?.cancel(); spin?.cancel(); node?.remove();
    }
    function complete() {
      if (finished || !arrived || !recovered) return;
      const valid = current();
      cancel();
      if (valid) onDone();
    }
    function observe() {
      if (!current() || (!recovered && caster.svg.dataset.animation !== 'throw')) { cancel(); return; }
      later(observe, 40);
    }
    function release() {
      if (finished || released) return;
      if (!current()) { cancel(); return; }
      released = true;
      const direction = caster.svg.dataset.facing;
      const anchor = config.anchors[direction];
      const logical = window.CREATURE_TEMPLATES[caster.type].appearance.sourceSize;
      const rect = caster.svg.getBoundingClientRect(), field = game.battlefield.getBoundingClientRect();
      const sx = rect.width / logical.width, sy = rect.height / logical.height;
      let x = anchor.x - animation.viewport.x;
      if (animation.directions[direction].mirror) x = logical.width - x;
      const start = {
        x: rect.left + x * sx - field.left - game.battlefield.clientLeft,
        y: rect.top + (anchor.y - animation.viewport.y) * sy - field.top - game.battlefield.clientTop
      };
      const victim = game.entities.find(entity => entity.hp > 0
        && entity.position.x === target.x && entity.position.y === target.y);
      const cell = game.cells[target.y * game.SIZE + target.x];
      const endRect = (victim?.svg ?? cell).getBoundingClientRect();
      const end = {
        x: endRect.left + endRect.width / 2 - field.left - game.battlefield.clientLeft,
        y: endRect.top + endRect.height * .45 - field.top - game.battlefield.clientTop
      };
      const size = config.frameSize * sx;
      node = document.createElement('span');
      node.className = 'spell-projectile'; node.dataset.type = 'bandit-axe';
      node.setAttribute('aria-hidden', 'true');
      Object.assign(node.style, {
        left: `${start.x - size / 2}px`, top: `${start.y - size / 2}px`,
        width: `${size}px`, height: `${size}px`, overflow: 'hidden',
        filter: 'none', background: 'none', borderRadius: '0', zIndex: direction === 'up' ? '2' : '4'
      });
      const image = document.createElement('img');
      image.src = config.projectile;
      Object.assign(image.style, { display: 'block', maxWidth: 'none',
        width: `${size * config.frames}px`, height: `${size}px`, imageRendering: 'pixelated' });
      node.appendChild(image); game.battlefield.appendChild(node);
      spin = image.animate([{ transform: 'translateX(0)' },
        { transform: `translateX(${-size * config.frames}px)` }],
      { duration: 320, iterations: Infinity, easing: `steps(${config.frames})` });
      const dx = end.x - start.x, dy = end.y - start.y;
      const duration = Math.max(160, Math.hypot(dx, dy) / .55);
      flight = node.animate([{ transform: 'translate(0, 0)' },
        { transform: `translate(${dx}px, ${dy}px)` }], { duration, easing: 'linear', fill: 'forwards' });
      function impact() {
        if (finished || arrived) return;
        if (!current()) { cancel(); return; }
        arrived = true;
        flight.cancel(); spin.cancel(); node.remove();
        onImpact();
        complete();
      }
      flight.onfinish = impact;
      later(impact, duration);
    }
    const started = window.playCreatureAttack?.(caster, target, () => {
      recovered = true;
      complete();
    }, 'throw', {
      onFrame(frame) {
        const frames = animation.directions[caster.svg.dataset.facing].throw;
        if (frames.indexOf(frame) === config.releaseIndex) release();
      }
    });
    if (!started) return false;
    later(observe, 40);
    return true;
  };
})();
