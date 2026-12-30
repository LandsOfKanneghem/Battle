// Segments replace eligible ground cover independently, including at the edges of a cast.
window.FireWall = (() => {
  const state = window.gameState;
  const tiles = new Map();
  let timer;

  function area(center, caster, entities) {
    const horizontal = caster.position.x === center.x;
    if (!horizontal && caster.position.y !== center.y) return [];
    return [-1, 0, 1].map(offset => ({
      x: center.x + (horizontal ? offset : 0),
      y: center.y + (horizontal ? 0 : offset)
    })).filter(p => {
      const key = state.keyOf(p);
      return p.x >= 0 && p.x < state.SIZE && p.y >= 0 && p.y < state.HEIGHT
        && window.WebLayer.isGround(state.terrain.get(key))
        && !['puddle', 'ice'].includes(state.surfaces.get(key))
        && !state.obstacles.has(key) && !tiles.has(key)
        && !state.mapObjects.some(obj => state.keyOf(obj) === key)
        && !entities.some(unit => unit.hp > 0 && state.keyOf(unit.position) === key);
    });
  }

  // One self-contained fire per tile, with a different flicker phase on each cell.
  const palette = ['#a31206', '#ec2b06', '#ff7105', '#ffc415', '#fff39c'];
  function draw() {
    const time = performance.now() / 155;
    for (const { ctx, p } of tiles.values()) {
      ctx.clearRect(0, 0, 24, 24);
      const t = time + p.x * 2.4 + p.y * 3.7;
      const peaks = [10 + 3 * Math.sin(t), 16 + 2 * Math.cos(t * .8), 11 + 3 * Math.sin(t + 2)];
      for (let band = 0; band < palette.length; band++) {
        ctx.fillStyle = palette[band];
        for (let i = 0; i < peaks.length; i++) {
          const height = Math.round(peaks[i] * (1 - band * .19));
          const base = i === 1 ? 21 : 20;
          for (let y = 0; y < height; y++) {
            const rise = y / height;
            const sway = rise * (2 * Math.sin(t + i + y * .5) + i - 1);
            const x = 12 + (i - 1) * 5 + sway;
            const width = (i === 1 ? 5 : 4) * (1 - rise) * (1 - band * .1);
            ctx.fillRect(Math.floor(x - width), base - y, Math.ceil(x + width) - Math.floor(x - width), 1);
          }
        }
      }
    }
  }

  function create(points, caster, spell, duration) {
    if (!points.length) return;
    window.Webs.burn(spell, points);
    for (const p of points) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 24;
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:absolute;left:0;bottom:0;width:48px;height:48px;pointer-events:none;image-rendering:pixelated;z-index:2';
      state.cells[p.y * state.SIZE + p.x].append(canvas);
      tiles.set(state.keyOf(p), { p, ctx: canvas.getContext('2d'), caster, spell, duration });
    }
    window.Surfaces.react('wall', points, caster.id);
    draw();
    timer ??= setInterval(draw, 95);
  }

  function damage(unit) {
    const wall = tiles.get(state.keyOf(unit.position));
    if (!wall || unit.hp <= 0 || state.isFlying(unit)) return;
    window.applyDamage(wall.spell, unit, wall.caster);
    return wall;
  }

  function enter(unit) {
    const wall = damage(unit);
    if (!wall) return;
    const { spell, caster } = wall;
    if (unit.hp > 0) window.applyState(unit, {
      id: 'burning', duration: spell.burnDuration, casterId: caster.id, casterName: caster.name,
      tickOnTargetTurn: !state.entities.includes(caster)
    });
  }

  function remove(key) {
    if (!tiles.has(key)) return;
    tiles.get(key).ctx.canvas.remove();
    tiles.delete(key);
    if (!tiles.size) {
      clearInterval(timer);
      timer = undefined;
    }
  }
  function tick(casterId) {
    for (const [key, wall] of tiles) if (wall.caster.id === casterId && --wall.duration <= 0) remove(key);
  }
  function clear() {
    for (const key of tiles.keys()) remove(key);
  }
  return { area, create, enter, damage, tick, clear, remove, remaining: key => tiles.get(key)?.duration };
})();
