"""Pack approved variant-four Skeleton art without repainting or fitting poses.

Each direction uses a fixed walk scale and ground origin, matching the idle
body height without refitting individual frames. Existing idle, attack and
death poses keep their original scale; a fallen pile is never enlarged.
The attack source includes the approved replacement for side frame two.
Run with Python and Pillow.
"""
from pathlib import Path
from PIL import Image
from portrait_art import portrait_image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/homm2'
SOURCES = ART / 'sources/skeleton'
W, H, CELL, SCALED = 288, 224, 256, 176
GROUND = 190
WALK_SCALES = [170, 170, 176]
BASELINES = {'idle': [243, 243, 243], 'walk': [243, 246, 242],
             'attack': [234, 237, 236], 'death': [254, 250, 252]}


def load(name, columns, rows):
    image = Image.open(SOURCES / f'{name}.png').convert('RGBA')
    if image.size != (columns * CELL, rows * CELL):
        raise ValueError(f'Unexpected {name} sheet size: {image.size}')
    return image


def pose(image, column, row, action, direction):
    box = (column * CELL, row * CELL, (column + 1) * CELL, (row + 1) * CELL)
    size = WALK_SCALES[direction] if action == 'walk' else SCALED
    source = image.crop(box).resize((size, size), Image.Resampling.NEAREST)
    frame = Image.new('RGBA', (W, H))
    origin = ((W - size) // 2, GROUND - round(BASELINES[action][direction] * size / CELL))
    frame.alpha_composite(source, origin)
    return frame


idle, walk = load('idle', 3, 1), load('walk', 8, 3)
attack, death = load('attack', 8, 3), load('death', 6, 3)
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
atlas.save(ART / 'animations/skeleton-walk8.png', optimize=True)
deaths.save(ART / 'deaths/skeleton.png', optimize=True)
portrait_image('portrait-skeleton').save(ART / 'portraits/portrait-skeleton.png', optimize=True)
print('Packed Skeleton idle, walk, corrected attack, collapse, bone piles and portrait.')
