// Shared by Battle and MapEditor. The overlay never changes a tile's material.
((root) => {
  const ground = new Set(['grass', 'dirt', 'sand', 'swamp', 'wooden-floor', 'monastery-floor', 'cave-earth']);
  const key = (x, y) => `${x},${y}`;
  function read(cells = [], tiles, objects, types) {
    const blocked = new Set(objects.filter(o => types[o.type].blocking).map(o => key(o.x, o.y)));
    if (!Array.isArray(cells) || cells.length > tiles.length * tiles[0].length)
      throw new Error('Неверный слой паутины.');
    const result = new Set();
    for (const cell of cells) {
      if (!Number.isInteger(cell?.x) || !Number.isInteger(cell.y) || !ground.has(tiles[cell.y]?.[cell.x])
        || blocked.has(key(cell.x, cell.y)) || result.has(key(cell.x, cell.y)))
        throw new Error('Паутина может занимать только свободную от препятствий клетку суши.');
      result.add(key(cell.x, cell.y));
    }
    return result;
  }

  // Draw on a single clipped canvas. Spokes and rings cross tile edges uninterrupted.
  function render(cells, columns, rows, size) {
    if (!cells.size) return null;
    const canvas = document.createElement('canvas');
    canvas.width = columns * size;
    canvas.height = rows * size;
    const ctx = canvas.getContext('2d');
    ctx.scale(size / 48, size / 48);
    const points = [];
    ctx.beginPath();
    for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
      if (!cells.has(key(x, y))) continue;
      ctx.rect(x * 48, y * 48, 48, 48);
      const neighbors = [-1, 0, 1].reduce((count, dx) => count +
        [-1, 0, 1].filter(dy => cells.has(key(x + dx, y + dy))).length, 0);
      points.push({x, y, neighbors});
    }
    ctx.clip();
    ctx.fillStyle = 'rgba(185,202,219,.16)';
    ctx.fillRect(0, 0, 48 * columns, 48 * rows);
    // Prefer the middle of a patch. A D3 square gets one large web.
    const hubs = [];
    for (const p of points.sort((a,b) => b.neighbors - a.neighbors)) {
      if (hubs.some(h => Math.hypot(p.x - h.x, p.y - h.y) < 1.9)) continue;
      hubs.push(p);
      const phase = ((p.x * 17 + p.y * 29) % 13) * .47;
      const cx = p.x * 48 + 24 + Math.cos(phase) * 4;
      const cy = p.y * 48 + 24 + Math.sin(phase) * 4;
      const count = p.neighbors === 1 ? 10 : 16;
      const ray = (i, radius) => {
        const angle = phase + (i + .16 * Math.sin(i * 7 + phase)) * 2 * Math.PI / count;
        const r = radius * (1 + .07 * Math.cos(i * 5 + phase));
        return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
      };
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        ctx.moveTo(cx, cy);
        ctx.lineTo(...ray(i, 112));
        for (let r = 5; r < 108; r += 6 + r * .105) {
          const [x, y] = ray(i, r);
          const [u, v] = ray((i + 1) % count, r);
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(cx + .9 * ((x + u) / 2 - cx), cy + .9 * ((y + v) / 2 - cy), u, v);
        }
      }
      ctx.strokeStyle = 'rgba(28,32,55,.52)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(242,247,255,.92)';
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      for (let i = 0; i < count; i += 2) {
        const [x,y] = ray(i, i % 4 ? 25 : 58);
        ctx.fillRect(Math.round(x)-1, Math.round(y)-1, 2, 2);
      }
    }
    return canvas;
  }

  const api = Object.freeze({ read, render, isGround: type => ground.has(type) });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WebLayer = api;
})(typeof window === 'undefined' ? globalThis : window);
