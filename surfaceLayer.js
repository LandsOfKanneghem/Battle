// Shared map format and pixel-art overlays. Surfaces never replace the base tile.
((root) => {
  const types = {
    puddle: { name: 'Водная поверхность', effect: 'Не влияет на передвижение и не накладывает состояний.' },
    ice: { name: 'Ледяная поверхность', effect: 'При входе существо скользит ещё на 1 клетку без затрат ОП, если путь свободен. Повторного скольжения нет.' },
    mire: { name: 'Грязевая поверхность', effect: 'Слабая медлительность даёт −1 ОП, пока существо здесь. Обычная Медлительность перекрывает этот эффект.' },
    poison: { name: 'Ядовитая поверхность', effect: 'Наносит 3 урона ядом при каждом входе и в начале хода.' },
    web: { name: 'Паутина', effect: 'Путы запрещают двигаться, тратить ОП и перемещать существо, пока оно в Паутине.' },
    wall: { name: 'Стена огня', effect: 'При каждом входе наносит 8 урона огнём и накладывает Горение на 2 хода.' }
  };
  const hints = {
    puddle: 'Водная поверхность (2 хода), тушит Стену огня',
    mire: 'Грязевая поверхность (2 хода), −1 ОП',
    poison: 'Ядовитая поверхность (2 хода), 3 урона при входе и в начале хода',
    frost: 'Водная и Грязевая поверхности превращаются в Ледяную на 2 хода',
    heat: 'Испаряет Водную поверхность, превращает Ледяную в Водную на 2 хода и сжигает Паутину',
    web: 'Паутина (2 хода)',
    wall: 'Стена огня (2 хода)'
  };
  function describe(spell) {
    const hint = hints[spell.surfaceAction === 'convert-to-mire' ? 'mire' : spell.surfaceAction];
    return hint && (spell.isShot ? hint + '. Только на клетке без существа' : hint);
  }

  const palettes = {
    puddle: ['#14517b','#247fa7','#389cc4','#60c8dc','#b5fafa'],
    ice: ['#3883b8','#73c3ec','#94dafa','#c1efff','#f3ffff'],
    mire: ['#41291c','#704025','#92562d','#b57942','#efb672'],
    poison: ['#263e11','#437911','#69aa0d','#98db16','#dfff62']
  };
  function read(cells = [], tiles, objects, types) {
    const result = new Map();
    if (!Array.isArray(cells)) throw new Error('Неверный слой поверхностей.');
    for (const cell of cells) {
      const {x, y, type} = cell ?? {};
      const key = x + ',' + y;
      if (!Number.isInteger(x) || !Number.isInteger(y) || !tiles[y]?.[x]
          || ['void','deep-water','shallow-water'].includes(tiles[y][x])
          || !Object.hasOwn(palettes, type) || result.has(key)
          || objects.some(o => o.x === x && o.y === y && types[o.type].blocking)) {
        throw new Error('Поверхность должна занимать свободную клетку суши.');
      }
      result.set(key, type);
    }
    return result;
  }

  // Draw at half resolution, joining neighbouring pools along their shared edges.
  function render(cells, columns, rows, size) {
    if (!cells?.size) return null;
    const canvas = document.createElement('canvas');
    canvas.width = columns * size;
    canvas.height = rows * size;
    const ctx = canvas.getContext('2d');
    ctx.scale(size / 24, size / 24);
    for (const [key, type] of cells) {
      const [x,y] = key.split(',').map(Number);
      let seed = 43 + 797*x + 571*y;
      const rand = n => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0) >>> 8) % n;
      const same = (i,j) => cells.get(i + ',' + j) === type;
      const left = same(x-1,y), right = same(x+1,y), up = same(x,y-1), down = same(x,y+1);
      const pixel = (i,j,c,w=1,h=1) => {
        ctx.fillStyle = palettes[type][c];
        ctx.fillRect(x*24+i,y*24+j,w,h);
      };
      for (let j=0;j<24;j++) for (let i=0;i<24;i++) {
        const a = Math.min(left ? 24 : i, right ? 24 : 23-i);
        const b = Math.min(up ? 24 : j, down ? 24 : 23-j);
        const edge = Math.min(a,b) - Math.max(0, 5-Math.max(a,b))*.65;
        const d = Math.floor(edge + rand(2)*.55);
        if (d < 1) continue;
        const shade = d === 1 ? 0 : d === 2 ? 3 : rand(7) ? 2 : 1;
        pixel(i,j,shade);
      }
      if (type === 'ice') {
        for (const [i,j,n] of [[4,15,12],[7,15,6],[12,20,9],[13,21,5]]) {
          for (let k=0;k<n;k++) pixel(i+k,j-k,k%4 ? 3 : 4,2);
        }
        pixel(7,7,4,5); pixel(9,5,4,1,5);
      } else if (type === 'poison') {
        for (const [i,j] of [[6,13],[13,6],[16,16]]) {
          pixel(i,j+1,0,5,3); pixel(i+1,j,3,3,4); pixel(i,j+1,3,5,2);
          pixel(i+1,j+1,4,2); pixel(i+1,j+4,1,3);
        }
      } else {
        for (let k=0;k<8;k++) {
          const i=4+rand(12), j=5+rand(14);
          pixel(i,j,1,3+rand(3)); pixel(i+1,j-1,3,2+rand(3));
          if (type === 'puddle') pixel(i+2,j-1,4,2);
        }
        if (type === 'mire') for (const [i,j] of [[6,6],[13,13]]) {
          pixel(i,j,0,4,2); pixel(i+1,j+2,1,3); pixel(i,j+4,0,3); pixel(i,j+5,3,3);
        }
      }
    }
    return canvas;
  }
  const api = {read, render, types, describe};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SurfaceLayer = api;
})(globalThis);
