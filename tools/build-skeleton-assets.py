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

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/homm2'
SOURCES = ART / 'sources/skeleton'
W, H, CELL, SCALED = 288, 224, 256, 176
GROUND = 190
MOTION_CELL = 352
BASELINES = {'idle': [243, 243, 243], 'walk': [304, 304, 304],
             'attack': [304, 304, 304], 'death': [254, 250, 252]}


def bone_pixel(color):
    r, g, b, a = color
    # Warm ivory bone only; retain black outlines, neutral steel and brown hilt.
    return (a == 255 and r > 65 and r >= g >= b and r - b >= 5
            and r - g <= 38 and g - b <= 38 and not (r > g * 1.35 and g > b * 1.25))


def pixel_colors(image):
    pixels = image.load()
    return [pixels[x, y] for y in range(image.height) for x in range(image.width)]


def lightness(color):
    r, g, b = color[:3]
    return round(.2126 * r + .7152 * g + .0722 * b)


def bone_palette(image):
    palette = [color[:3] for color in pixel_colors(image) if bone_pixel(color)]
    if not palette:
        raise ValueError('Missing reference bone palette')
    return sorted(palette, key=lightness)


def encode_bone_palette(image, palette):
    """Encode ivory shades against the same idle palette, preserving every pixel's
    position and alpha. Tone order retains the authored shading; a shared tone
    distribution prevents generated frames changing the whole unit's exposure.
    """
    pixels = pixel_colors(image)
    histogram = [0] * 256
    for color in pixels:
        if bone_pixel(color):
            histogram[lightness(color)] += 1
    total = sum(histogram)
    if not total:
        raise ValueError('Missing animated bone pixels')
    lookup = []
    count = 0
    for amount in histogram:
        percentile = (count + amount / 2) / total
        count += amount
        lookup.append(palette[min(len(palette) - 1, int(percentile * len(palette)))])
    result = image.copy()
    result.putdata([(*lookup[lightness(color)], color[3]) if bone_pixel(color) else color for color in pixels])
    return result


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
    if (action == 'attack' and direction == 0) or (action == 'walk' and direction == 2):
        source = encode_bone_palette(source, palettes[direction])
    frame = Image.new('RGBA', (W, H))
    origin = ((W - size) // 2, GROUND - round(BASELINES[action][direction] * size / cell))
    frame.alpha_composite(source, origin)
    return frame


idle, walk = load('idle', 3, 1), load('walk', 8, 3)
attack, death = load('attack', 8, 3), load('death', 6, 3)
palettes = {direction: bone_palette(idle.crop((direction * CELL, 0, (direction + 1) * CELL, CELL)))
            for direction in (0, 2)}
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
atlas.save(ART / 'animations/skeleton-consistent.png', optimize=True)
deaths.save(ART / 'deaths/skeleton.png', optimize=True)
portrait_image('portrait-skeleton').save(ART / 'portraits/portrait-skeleton.png', optimize=True)
print('Packed Skeleton idle, HoMM III-inspired walk/cut, collapse, bone piles and portrait.')
