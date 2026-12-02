Creature artwork
================

Current sprites, portraits, animation sheets and death artwork are referenced by
`data/creatures/*.js` and `data/allies/*.js`. School and equipment icons also use
paths assembled at runtime; a plain text search alone cannot identify unused art.

`homm2/sources/` contains inputs for the current asset builders in `tools/`.
`map-editor/mobs/giant-toad.png` is also an input for the toad builder, even though
the battlefield uses its compiled idle and animation sheet.

Keep these published Ghost Monk URLs for cached creature definitions:

- `homm2/animations/ghost-monk.png` and `ghost-monk-opaque.png` copy `ghost-monk-solid.png`.
- `homm2/deaths/ghost-monk.png` copies `ghost-monk-opaque.png` in that directory.
- `map-editor/mobs/ghost-monk-right.png` copies `ghost-monk-right-opaque.png`.

The Ghost Monk builder maintains those compatibility copies. Its front and rear
poses are inside the animation sheets; separate static files are unnecessary.
