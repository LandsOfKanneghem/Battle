"""Pack approved variant-four Skeleton art without repainting or fitting poses.

Walk and sword-cut sources follow the approved HoMM III motion reference.
Their padded 352px cells already share a body height and ground anchor, so
one uniform pixel scale preserves proportions across all frames/directions.
Existing idle and death artwork keep their original size and position.
Run with Python and Pillow.
"""
from pathlib import Path
from PIL import Image
from portrait_art import portrait_image
from skeleton_colours import bone_palette, encode_bone_palette, stable_side_attack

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
    return image


def pose(image, column, row, action, direction):
    cell = MOTION_CELL if action in ('walk', 'attack') else CELL
    box = (column * cell, row * cell, (column + 1) * cell, (row + 1) * cell)
    size = round(cell * SCALED / CELL)
    source = image.crop(box).resize((size, size), Image.Resampling.NEAREST)
    if action == 'walk' and direction == 2:
        source = encode_bone_palette(source, palettes[direction])
    frame = Image.new('RGBA', (W, H))
    origin = ((W - size) // 2, GROUND - round(BASELINES[action][direction] * size / cell))
    frame.alpha_composite(source, origin)
    return frame


idle, walk = load('idle', 3, 1), load('walk', 8, 3)
attack, death = load('attack', 8, 3), load('death', 6, 3)
palettes = {2: bone_palette(idle.crop((2 * CELL, 0, 3 * CELL, CELL)))}
atlas = Image.new('RGBA', (W * 8, H * 7))
deaths = Image.new('RGBA', (W * 8, H * 3))
for direction, name in enumerate(('right', 'down', 'up')):
    standing = pose(idle, direction, 0, 'idle', direction)
    atlas.alpha_composite(standing, (direction * W, 6 * H))
    if direction == 0:
        standing.crop((72, 26, 216, 198)).save(ROOT / 'assets/map-editor/mobs/skeleton.png', optimize=True)
    for column in range(8):
        atlas.alpha_composite(pose(walk, column, direction, 'walk', direction), (column * W, direction * H))
    for column in range(8):
        atlas.alpha_composite(pose(attack, column, direction, 'attack', direction), (column * W, (direction + 3) * H))
        # Six authored collapse poses, followed by a short hold of the bone pile.
        fallen = pose(death, min(column, 5), direction, 'death', direction)
        deaths.alpha_composite(fallen, (column * W, direction * H))
    fallen.save(ART / f'corpses/skeleton-{name}.png', optimize=True)
side_frames = [atlas.crop((column * W, 3 * H, (column + 1) * W, 4 * H)) for column in range(8)]
standing = atlas.crop((0, 6 * H, W, 7 * H))
for column, frame in enumerate(stable_side_attack(side_frames, standing)):
    atlas.paste(frame, (column * W, 3 * H))
atlas.save(ART / 'animations/skeleton-stable-colours.png', optimize=True)
deaths.save(ART / 'deaths/skeleton.png', optimize=True)
portrait_image('portrait-skeleton').save(ART / 'portraits/portrait-skeleton.png', optimize=True)
print('Packed Skeleton idle, HoMM III-inspired walk/cut, collapse, bone piles and portrait.')
