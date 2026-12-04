Creature artwork
================

`homm2/` is organized by purpose:

- `portraits/`: creature and hero portraits.
- `animations/`: movement, attacks, casting and projectiles.
- `deaths/` and `corpses/`: death sequences and final corpse sprites.
- `resistances/`: resistance icons.
- `spells/`: spell and ability icons.
- `states/`: state icons.
- `ui/`: interface textures, including `leather.png`.
- `sources/`: original artwork used to build those runtime files.

Current sprites, portraits, animation sheets and death artwork are referenced by
`data/creatures/*.js` and `data/allies/*.js`. School and equipment icons also use
paths assembled at runtime; a plain text search alone cannot identify unused art.

`homm2/sources/` contains inputs for the current asset builders in `tools/`.
The game never loads this directory during a battle. The builders crop, align,
resize and pack these source sheets into the runtime folders above. Some sheets
contain unused cells as well as cells that still produce current artwork.
Keep the remaining sources for rebuilding. See `docs/source-assets-audit.md`.

Hand-tuned final icons in `spells/` and `states/` are authoritative inputs too:
there are no duplicate copies in `sources/refinements/`. The current Shadow
animation atlas is likewise authoritative; its builder only derives the fallback.
Resistance icons and the Specter portrait are independently authored final assets
and are deliberately not overwritten by the older sheet builder.

Run `python tools/audit-source-assets.py` to rebuild in a temporary directory,
compare runtime pixels and identify unread sources or complete source duplicates.
`map-editor/mobs/giant-toad.png` is also an input for the toad builder, even though
the battlefield uses its compiled idle and animation sheet.

Keep these published Ghost Monk URLs for cached creature definitions:

- `homm2/animations/ghost-monk.png` and `ghost-monk-opaque.png` copy `ghost-monk-solid.png`.
- `homm2/deaths/ghost-monk.png` copies `ghost-monk-opaque.png` in that directory.
- `map-editor/mobs/ghost-monk-right.png` copies `ghost-monk-right-opaque.png`.

The Ghost Monk builder maintains those compatibility copies. Its front and rear
poses are inside the animation sheets; separate static files are unnecessary.

Bandit
------

`python tools/build-bandit-assets.py` packs the six `bandit-*-source.png` sheets
with Pillow, NumPy and SciPy. It extracts silhouettes using source alpha, exports
opaque character pixels, anchors living poses to the boots and applies one fixed
transform throughout each backward fall and its final corpse. The 8-column atlas
contains 24 walking, 24 melee, 36 throwing/reloading and three standing frames.
The axe flight has a separate eight-frame atlas. Its release is synchronized to
the empty-hand frame; damage occurs on arrival and actions resume after reload.
