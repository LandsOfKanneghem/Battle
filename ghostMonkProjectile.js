// Optional orb cast. Gameplay handlers own payment and apply damage on arrival.
(() => {
  const ready = new Set(), preloads = new Map();
  const configFor = kind => window.CREATURE_TEMPLATES?.[kind]?.appearance?.animations;

  window.preloadCreatureProjectile = function(kind) {
    const config = configFor(kind)?.projectileCast;
    if (!config) return Promise.resolve(true);
    if (!preloads.has(config)) preloads.set(config, Promise.all([
      config.spriteSheet, config.sideOrb, config.frontOrb
    ].map(src => new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(true);
      image.onerror = () => resolve(false);
      image.src = src;
    }))).then(results => {
      if (results.every(Boolean)) { ready.add(config); return true; }
      preloads.delete(config);
      return false;
    }));
    return preloads.get(config);
  };

  window.playCreatureProjectileCast = function(caster, target, onImpact) {
    const animation = configFor(caster?.type), config = animation?.projectileCast;
    if (!config || !ready.has(config) || !caster.svg.querySelector('[data-animation-atlas]')) return false;
    const game = window.gameState, battle = game.battleVersion, turn = game.turnVersion;
    const timers = new Set();
    let orb = null, flight = null, pulse = null, origin = null, finished = false, recovered = false;
    const current = () => game.battleVersion === battle && game.turnVersion === turn
      && caster.hp > 0 && game.entities.includes(caster);
    function later(callback, delay) {
      const timer = setTimeout(() => { timers.delete(timer); callback(); }, delay);
      timers.add(timer);
    }
    function cancel() {
      finished = true;
      timers.forEach(clearTimeout); timers.clear();
      flight?.cancel(); pulse?.cancel(); orb?.remove();
    }
    function observe() {
      if (!current() || (!recovered && caster.svg.dataset.animation !== 'cast')) { cancel(); return; }
      later(observe, 40);
    }
    function makeOrb(src, width, height, point, behind = false, mirror = false) {
      const node = document.createElement('span'), image = document.createElement('img');
      node.className = 'spell-projectile'; node.dataset.type = 'ghost-monk-orb';
      node.setAttribute('aria-hidden', 'true');
      Object.assign(node.style, { left: `${point.x - width / 2}px`, top: `${point.y - height / 2}px`,
        width: `${width}px`, height: `${height}px`, filter: 'none', zIndex: behind ? '2' : '4' });
      image.src = src;
      Object.assign(image.style, { display: 'block', width: '100%', height: '100%', imageRendering: 'pixelated',
        transform: mirror ? 'scaleX(-1)' : 'none' });
      node.appendChild(image); game.battlefield.appendChild(node);
      return node;
    }
    function charge() {
      if (finished) return;
      if (!current()) { cancel(); return; }
      const direction = caster.svg.dataset.facing, anchor = config.anchors[direction];
      const rect = caster.svg.getBoundingClientRect(), field = game.battlefield.getBoundingClientRect();
      const logical = window.CREATURE_TEMPLATES[caster.type].appearance.sourceSize;
      const sx = rect.width / logical.width, sy = rect.height / logical.height;
      let x = anchor.x + anchor.width / 2 - animation.viewport.x;
      const y = anchor.y + anchor.height / 2 - animation.viewport.y;
      const mirror = animation.directions[direction].mirror;
      if (mirror) x = logical.width - x;
      const point = { x: rect.left + x * sx - field.left - game.battlefield.clientLeft,
        y: rect.top + y * sy - field.top - game.battlefield.clientTop };
      origin = { x: point.x + anchor.extendX * sx * (mirror ? -1 : 1), y: point.y + anchor.extendY * sy,
        width: anchor.width * sx, height: anchor.height * sy,
        src: ['right', 'left'].includes(direction) ? config.sideOrb : config.frontOrb, mirror };
      orb = makeOrb(origin.src, origin.width, origin.height, point, direction === 'up', mirror);
      orb.dataset.phase = 'hands';
      // Same sphere follows the extending palms before it starts flying.
      flight = orb.animate([{ transform: 'translate(0, 0)' },
        { transform: `translate(${origin.x - point.x}px, ${origin.y - point.y}px)` }],
      { duration: animation.attackDuration * (config.releaseFrame - config.chargeFrame) / animation.directions[direction].cast.length,
        easing: 'linear', fill: 'forwards' });
    }
    function release() {
      if (finished) return;
      if (!orb || !current()) { cancel(); return; }
      flight.cancel();
      Object.assign(orb.style, { left: `${origin.x - origin.width / 2}px`, top: `${origin.y - origin.height / 2}px` });
      orb.dataset.phase = 'flight';
      const victim = game.entities.find(entity => entity.hp > 0 && entity.position.x === target.x && entity.position.y === target.y);
      const cell = game.cells[target.y * game.SIZE + target.x];
      const rect = (victim?.svg ?? cell).getBoundingClientRect(), field = game.battlefield.getBoundingClientRect();
      const destination = { x: rect.left + rect.width / 2 - field.left - game.battlefield.clientLeft,
        y: rect.top + rect.height * .45 - field.top - game.battlefield.clientTop };
      const dx = destination.x - origin.x, dy = destination.y - origin.y;
      // Arrival follows recovery even at point blank range, so the next action cannot cut it short.
      const remaining = animation.attackDuration * (1 - config.releaseFrame / animation.directions[caster.svg.dataset.facing].cast.length);
      const duration = Math.max(remaining + 40, Math.hypot(dx, dy) / .5);
      pulse = orb.firstElementChild.animate([
        { filter: 'drop-shadow(0 0 0px #2865ff)' },
        { filter: 'drop-shadow(0 0 2px #2865ff)' },
        { filter: 'drop-shadow(0 0 1px #2865ff)' }
      ], { duration: 240, iterations: Infinity, easing: 'steps(3)' });
      flight = orb.animate([{ transform: 'translate(0, 0)' }, { transform: `translate(${dx}px, ${dy}px)` }],
        { duration, easing: 'linear', fill: 'forwards' });
      function arrive() {
        if (finished) return;
        const valid = current();
        cancel();
        if (!valid) return;
        const impact = makeOrb(origin.src, origin.width, origin.height, destination, false, origin.mirror);
        impact.dataset.phase = 'impact';
        impact.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.6)', opacity: 0 }],
          { duration: 180, easing: 'ease-out', fill: 'forwards' });
        setTimeout(() => impact.remove(), 180);
        onImpact();
      }
      flight.onfinish = arrive;
      later(arrive, duration);
    }
    const started = window.playCreatureAttack?.(caster, target, () => { recovered = true; }, 'cast', {
      spriteSheet: config.spriteSheet,
      onFrame(frame) {
        const index = frame % animation.columns;
        if (index === config.chargeFrame) charge();
        if (index === config.releaseFrame) release();
      }
    });
    if (!started) return false;
    later(observe, 40);
    return true;
  };
})();
