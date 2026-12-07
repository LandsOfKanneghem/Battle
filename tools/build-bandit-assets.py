"""Pack the approved, anchored green Bandit sheets without redrawing or refitting.

Sources contain prepared 288x224 frames: right/down/up rows, with exact copies
of the approved stance at action endpoints. Melee/throw weapon poses and flight
rotations were assembled from one rigid axe texture before packing.
Run with Python and Pillow; --review-dir optionally exports runtime contact sheets.
"""
from pathlib import Path
import argparse
import json
import statistics
from PIL import Image
from portrait_art import portrait_image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/homm2'
W, H, VX, VY, FLIGHT = 288, 224, 72, 26, 64
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--review-dir', type=Path)
args = parser.parse_args()


def load(action, columns, rows):
    image = Image.open(ART / f'sources/bandit-{action}-source.png').convert('RGBA')
    if image.size != (W * columns, H * rows):
        raise ValueError(f'{action}: unexpected prepared sheet size {image.size}')
    return [image.crop((x * W, y * H, (x + 1) * W, (y + 1) * H))
            for y in range(rows) for x in range(columns)]


def head_center(image):
    # Register the head silhouette, not hands/weapon pixels near the belt.
    # The crown band is above the walking arms in all three prepared views.
    alpha = image.getchannel('A').crop((0, 44, W, 69))
    pixels = alpha.load()
    remaining = {(x, y) for y in range(alpha.height) for x in range(W) if pixels[x, y]}
    components = []
    while remaining:
        stack = [remaining.pop()]
        points = []
        while stack:
            x, y = stack.pop()
            points.append(x)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    neighbor = (x + dx, y + dy)
                    if neighbor in remaining:
                        remaining.remove(neighbor)
                        stack.append(neighbor)
        components.append(points)
    if not components:
        raise ValueError('Missing Bandit head silhouette')
    head = max(components, key=len)
    return (min(head) + max(head)) / 2


def hood_size(image):
    # Compare the hood/face itself, not the changing arm span during a fall.
    # The first moving poses must keep the stature of the approved idle.
    pixels = image.load()
    top = image.getchannel('A').getbbox()[1]
    remaining = set()
    for y in range(top, min(H, top + 55)):
        for x in range(W):
            r, g, b, a = pixels[x, y]
            if a and r > 30 and r - g > 10 and g - b > 3:
                remaining.add((x, y))
    components = []
    while remaining:
        stack = [remaining.pop()]
        points = []
        while stack:
            x, y = stack.pop()
            points.append((x, y))
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    neighbor = (x + dx, y + dy)
                    if neighbor in remaining:
                        remaining.remove(neighbor)
                        stack.append(neighbor)
        components.append(points)
    if not components:
        raise ValueError('Missing Bandit hood')
    head = max(components, key=len)
    return (max(x for x, y in head) - min(x for x, y in head) + 1,
            max(y for x, y in head) - min(y for x, y in head) + 1)


def cloth_tones(image):
    # Compare cloth pixels, excluding pose-dependent background and metal.
    pixels = image.load()
    tones = []
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = pixels[x, y]
            if a == 255 and g > r * 1.3 and g > b * 1.3 and g > 30:
                tones.append(.2126 * r + .7152 * g + .0722 * b)
    if not tones:
        raise ValueError('Missing Bandit sweater palette')
    deciles = statistics.quantiles(tones, n=10, method='inclusive')
    return statistics.median(tones), deciles[8] - deciles[0]


idle = load('standing', 3, 1)
atlas = Image.new('RGBA', (W * 8, H * 11))
death = Image.new('RGBA', (W * 8, H * 3))
all_frames = {}
for action, columns, offset in [('walk', 8, 0), ('melee', 8, 24), ('throw', 12, 48), ('death', 8, 0)]:
    frames = load(action, columns, 3)
    for direction in range(3):
        if frames[direction * columns].tobytes() != idle[direction].tobytes():
            raise ValueError(f'{action}/{direction}: start must match the approved stance')
        if action != 'death' and frames[(direction + 1) * columns - 1].tobytes() != idle[direction].tobytes():
            raise ValueError(f'{action}/{direction}: end must match the approved stance')
        if action == 'walk':
            anchor = head_center(idle[direction])
            for index in range(1, 7):
                if abs(head_center(frames[direction * columns + index]) - anchor) > 1:
                    raise ValueError(f'walk/{direction}/{index}: sideways body jitter')
        if action == 'death':
            width, height = hood_size(idle[direction])
            for index in range(1, 4):
                w, h = hood_size(frames[direction * columns + index])
                # Allow rotation/foreshortening, reject the old inflated heads.
                if w * h > width * height * 1.35:
                    raise ValueError(f'death/{direction}/{index}: oversized hood/head')
        if action == 'throw':
            brightness, contrast = cloth_tones(idle[direction])
            for index in range(1, columns - 1):
                level, spread = cloth_tones(frames[direction * columns + index])
                if abs(level - brightness) > brightness * .06:
                    raise ValueError(f'throw/{direction}/{index}: cloth brightness jump')
                if abs(spread - contrast) > contrast * .18:
                    raise ValueError(f'throw/{direction}/{index}: inconsistent cloth contrast')
    for i, current in enumerate(frames):
        at = offset + i
        target = death if action == 'death' else atlas
        target.alpha_composite(current, (at % 8 * W, at // 8 * H))
    all_frames[action] = frames

for direction, pose in enumerate(idle):
    index = 84 + direction
    atlas.alpha_composite(pose, (index % 8 * W, index // 8 * H))

for directory in ['animations', 'deaths', 'corpses', 'portraits']:
    (ART / directory).mkdir(exist_ok=True)
(ROOT / 'assets/map-editor/mobs').mkdir(parents=True, exist_ok=True)
atlas.save(ART / 'animations/bandit.png', optimize=True)
death.save(ART / 'deaths/bandit.png', optimize=True)
for direction, name in enumerate(['right', 'down', 'up']):
    all_frames['death'][direction * 8 + 7].save(ART / f'corpses/bandit-{name}.png', optimize=True)
idle[0].crop((VX, VY, VX + 144, VY + 172)).save(ROOT / 'assets/map-editor/mobs/bandit.png', optimize=True)

portrait = Image.open(ART / 'sources/bandit-portrait-source.png').convert('RGB')
portrait_image('portrait-bandit', portrait.resize((128, 128), Image.Resampling.NEAREST)).save(ART / 'portraits/portrait-bandit.png', optimize=True)

# Keep the held axe's physical size. Crop the padded projectile frames around
# their existing rotation center; per-frame fitting would make the axe pulsate.
flight = Image.new('RGBA', (FLIGHT * 8, FLIGHT))
for index, source in enumerate(load('projectile', 8, 1)):
    bounds = (W // 2 - FLIGHT // 2, H // 2 - FLIGHT // 2,
              W // 2 + FLIGHT // 2, H // 2 + FLIGHT // 2)
    box = source.getchannel('A').getbbox()
    if box is None:
        raise ValueError(f'Missing projectile frame {index}')
    if box[0] < bounds[0] or box[1] < bounds[1] or box[2] > bounds[2] or box[3] > bounds[3]:
        raise ValueError(f'Projectile frame {index} would clip')
    image = source.crop(bounds)
    flight.alpha_composite(image, (index * FLIGHT, 0))
flight.save(ART / 'animations/bandit-axe-flight.png', optimize=True)

if args.review_dir:
    args.review_dir.mkdir(parents=True, exist_ok=True)
    for action, frames in all_frames.items():
        columns = 12 if action == 'throw' else 8
        review = Image.new('RGBA', (W * columns, H * 3), '#263e30')
        for i, pose in enumerate(frames):
            review.alpha_composite(pose, (i % columns * W, i // columns * H))
        review.save(args.review_dir / f'{action}.png')
    review = Image.new('RGBA', (W * 3, H), '#263e30')
    for i, pose in enumerate(idle):
        review.alpha_composite(pose, (i * W, 0))
    review.save(args.review_dir / 'standing.png')
    (args.review_dir / 'layout.json').write_text(json.dumps({
        'frame': [W, H], 'viewport': [VX, VY], 'idle': [84, 85, 86],
        'walk': [1, 9, 17], 'attack': [24, 32, 40], 'throw': [48, 60, 72]
    }, indent=2))
print('Packed approved green Bandit with unchanged frame pixels and matching idle endpoints.')
