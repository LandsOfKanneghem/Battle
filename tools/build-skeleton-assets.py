"""Pack approved white/cyan Skeleton art without repainting or fitting poses.

Side motion follows HoMM III; front/rear motion follows the approved MM7 set.
Padded 352px motion cells share a body height and ground anchor. New front/rear
idles use the original 256px source cells. All source sheets use a light pink
matte; remove only that colour, keeping black outlines and rib shadows opaque.
Front/rear sword poses are registered by the support foot using integer
translations after scaling, preserving the approved artwork's pixel colours.
Run with Python and Pillow.
"""
from pathlib import Path
from PIL import Image
from portrait_art import portrait_image
from skeleton_anchors import anchored_attack
from zombie_matte import remove_pink_matte

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/homm2'
SOURCES = ART / 'sources/skeleton'
W, H, CELL, SCALED = 288, 224, 256, 176
GROUND = 190
MOTION_CELL = 352
BASELINES = {'idle': [243, 243, 243], 'walk': [304, 304, 304],
             'attack': [304, 304, 304], 'death': [254, 250, 252]}


def load(name, columns, rows):
    image = Image.open(SOURCES / f'{name}.png').convert('RGBA')
    cell = MOTION_CELL if name in ('walk', 'attack') else CELL
    if image.size != (columns * cell, rows * cell):
        raise ValueError(f'Unexpected {name} sheet size: {image.size}')
    return remove_pink_matte(image)


def pose(image, column, row, action, direction):
    cell = MOTION_CELL if action in ('walk', 'attack') else CELL
    box = (column * cell, row * cell, (column + 1) * cell, (row + 1) * cell)
    source = image.crop(box)
    baseline = BASELINES[action][direction]
    if action == 'idle' and direction in (1, 2):
        # Restore the approved ready pose's padding before sampling. Resizing
        # its 256px crop directly shifts the nearest-neighbour sampling phase.
        padded = Image.new('RGBA', (MOTION_CELL, MOTION_CELL))
        padded.alpha_composite(source, (48, 61))
        source, cell, baseline = padded, MOTION_CELL, baseline + 61
    size = round(cell * SCALED / CELL)
    source = source.resize((size, size), Image.Resampling.NEAREST)
    frame = Image.new('RGBA', (W, H))
    origin = ((W - size) // 2, GROUND - round(baseline * size / cell))
    frame.alpha_composite(source, origin)
    return frame


idle, walk = load('idle', 3, 1), load('walk', 8, 3)
attack, death = load('attack', 8, 3), load('death', 6, 3)
atlas = Image.new('RGBA', (W * 8, H * 7))
deaths = Image.new('RGBA', (W * 8, H * 3))
for direction, name in enumerate(('right', 'down', 'up')):
    standing = pose(idle, direction, 0, 'idle', direction)
    if direction == 2:
        # Rear ready pose and first rear step share the same drawing.
        standing = pose(walk, 0, direction, 'walk', direction)
    if direction == 1:
        # Raising the front guard must not move the planted foot or change
        # the registration of the already approved sword-attack frames.
        reference = pose(walk, 0, direction, 'walk', direction)
        standing = anchored_attack([standing], reference, name)[0]
    atlas.alpha_composite(standing, (direction * W, 6 * H))
    if direction == 0:
        standing.crop((72, 26, 216, 198)).save(ROOT / 'assets/map-editor/mobs/skeleton-white.png', optimize=True)
    for column in range(8):
        atlas.alpha_composite(pose(walk, column, direction, 'walk', direction), (column * W, direction * H))
    for column in range(8):
        atlas.alpha_composite(pose(attack, column, direction, 'attack', direction), (column * W, (direction + 3) * H))
        # Six authored collapse poses, followed by a short hold of the bone pile.
        fallen = pose(death, min(column, 5), direction, 'death', direction)
        deaths.alpha_composite(fallen, (column * W, direction * H))
    fallen.save(ART / f'corpses/skeleton-white-{name}.png', optimize=True)
standing = atlas.crop((0, 6 * H, W, 7 * H))
# The opening guard is the actual idle sprite, not a second drawing of it.
# Subsequent poses use their approved artwork directly, without tone filters.
atlas.paste(standing, (0, 3 * H))
for direction, name in ((0, 'down'), (1, 'down'), (2, 'up')):
    row = direction + 3
    frames = [atlas.crop((column * W, row * H, (column + 1) * W, (row + 1) * H))
              for column in range(8)]
    standing = atlas.crop((direction * W, 6 * H, (direction + 1) * W, 7 * H))
    for column, frame in enumerate(anchored_attack(frames, standing, name)):
        atlas.paste(frame, (column * W, row * H))
atlas.save(ART / 'animations/skeleton-white.png', optimize=True)
deaths.save(ART / 'deaths/skeleton-white.png', optimize=True)
portrait_image('portrait-skeleton').save(ART / 'portraits/portrait-skeleton.png', optimize=True)
print('Packed Skeleton ready poses, side/MM7 walk and cut, collapse, bone piles and portrait.')
