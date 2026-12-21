// Fog belongs to the air layer. Ground, flight, light and occupancy stay independent.
window.Fog = (() => {
  const state = window.gameState;
  const tiles = new Map();
  let observer, canvas, timer;
  const has = p => tiles.has(state.keyOf(p));

  function obscures(from, to) {
    if (!tiles.size || !from || !to) return false;
    if (has(from)) return Math.abs(from.x - to.x) + Math.abs(from.y - to.y) > 1;
    return !window.clearGridLine(from, to, (x, y) => tiles.has(`${x},${y}`));
  }

  // Never borrow an ally's sight. During automatic turns keep the last player's view.
  function playerView() {
    const active = state.activeEntity();
    if (active && state.isAlly(active) && active.hp > 0) observer = active;
    if (!observer || observer.hp <= 0 || !state.entities.includes(observer)) {
      observer = state.entities.find(unit => unit.hp > 0 && state.isAlly(unit));
    }
    return observer;
  }
  function hidden(unit, point = unit?.position) {
    if (!tiles.size || !point || state.isAlly(unit)) return false;
    const viewer = playerView();
    return viewer ? obscures(viewer.position, point) : has(point);
  }

  function concealsCell(cell) {
    if (!tiles.size) return false;
    return state.entities.some(unit => unit.position.x === Number(cell.dataset.x)
      && unit.position.y === Number(cell.dataset.y) && hidden(unit));
  }

  // A single canvas samples the same moving cloud banks across tile boundaries.
  const scale = 16;
  const palette = ['#688da6a8', '#88aabaa8', '#a6c8d8b8', '#c4e2ebcc', '#e3f7ffd9', '#f4ffffed'];
  function draw() {
    const ctx = canvas.getContext('2d');
    const t = performance.now() / 1200;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const {x, y, edges} of tiles.values()) {
      const left = x * scale, top = y * scale;
      for (let j = 0; j < scale; j++) {
        const v = top + j;
        const drift = 2 * t + 2 * Math.cos(v * .1 + t);
        for (let i = 0; i < scale; i++) {
          const u = left + i + drift;
          const ridge = v + 1.3 * Math.sin(u * .24 + v * .17) + .5 * Math.sin(u * .57 - t);
          const light = 2.7 + Math.sin(ridge * .53) + .7 * Math.cos(u * .19 - v * .27)
            + .8 * Math.sin(ridge * 1.28 + t) + .45 * Math.cos(u * .31 + v * .73);
          const distance = Math.min(edges.left ? i : scale, edges.right ? scale - i - 1 : scale,
            edges.top ? j : scale, edges.bottom ? scale - j - 1 : scale);
          const edge = .32 + .15 * Math.sin(u * .64 + v * .48);
          ctx.globalAlpha = Math.min(1, edge + distance * .25);
          ctx.fillStyle = palette[Math.max(0, Math.min(5, Math.floor(light)))];
          ctx.fillRect(left + i, top + j, 1, 1);
        }
      }
    }
  }

  function refresh() {
    state.previewKey = null;
    window.SurfaceUI?.refresh();
    if (!tiles.size) {
      clearInterval(timer);
      canvas?.remove();
      canvas = null;
      return;
    }
    for (const tile of tiles.values()) {
      const {x,y} = tile;
      tile.edges = {left: !has({x:x-1,y}), right: !has({x:x+1,y}),
        top: !has({x,y:y-1}), bottom: !has({x,y:y+1})};
    }
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = state.SIZE * scale;
      canvas.height = state.HEIGHT * scale;
      canvas.className = 'fog-layer';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;pointer-events:none;z-index:2';
      state.battlefield.appendChild(canvas);
      timer = setInterval(draw, 140);
    }
    draw();
  }

  function create(points, caster, duration) {
    if (!points.length) return;
    for (const point of points) {
      const key = state.keyOf(point);
      if (!tiles.has(key)) tiles.set(key, {...point, turns: new Map()});
      tiles.get(key).turns.set(caster.id, duration);
    }
    window.Surfaces.track(caster.id);
    refresh();
  }
  function tick(id) {
    let changed = false;
    for (const [key, {turns}] of tiles) {
      if (!turns.has(id)) continue;
      if (turns.get(id) > 1) turns.set(id, turns.get(id) - 1);
      else turns.delete(id);
      if (!turns.size) tiles.delete(key);
      changed = true;
    }
    if (changed) refresh();
  }
  function disperse(point) {
    let changed = false;
    for (let y = point.y - 1; y <= point.y + 1; y++)
      for (let x = point.x - 1; x <= point.x + 1; x++)
        if (tiles.delete(`${x},${y}`)) changed = true;
    if (changed) refresh();
  }
  function reset() {
    observer = null;
    tiles.clear();
    refresh();
  }
  const remaining = key => tiles.has(key) ? Math.max(...tiles.get(key).turns.values()) : 0;
  return { has, obscures, hidden, concealsCell, playerView, create, tick, disperse, reset, remaining };
})();
