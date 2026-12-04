"""Extract approved Bandit artwork and pack anchored, opaque runtime atlases.

Run with Python, Pillow, NumPy and SciPy. No new artwork is synthesized: source
alpha separates silhouettes from the generated sheet's translucent backdrop.
"""
from pathlib import Path
import argparse
import json
import numpy as np
from scipy import ndimage
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/homm2'
W, H, VX, VY, BASE, CENTER = 288, 224, 72, 26, 190, 144
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--review-dir', type=Path)
args = parser.parse_args()


def extract(action, columns, rows):
    rgba = np.array(Image.open(ART / f'sources/bandit-{action}-source.png').convert('RGBA'))
    labels, _ = ndimage.label(rgba[:, :, 3] >= 160, np.ones((3, 3)))
    counts = np.bincount(labels.ravel())
    poses = {}
    for label, box in enumerate(ndimage.find_objects(labels), 1):
        if box is None or counts[label] < 500:
            continue
        ys, xs = box
        x, y = xs.start, ys.start
        col = min(columns - 1, int((xs.start + xs.stop) / 2 / (rgba.shape[1] / columns)))
        row = min(rows - 1, int((ys.start + ys.stop) / 2 / (rgba.shape[0] / rows)))
        key = row * columns + col
        if key in poses:
            raise ValueError(f'{action}: two silhouettes in cell {row},{col}')
        pixels = rgba[ys, xs].copy()
        pixels[:, :, 3] = np.where(labels[ys, xs] == label, 255, 0)
        pixels[pixels[:, :, 3] == 0] = 0
        poses[key] = {
            'image': Image.fromarray(pixels),
            'x': x - col * rgba.shape[1] / columns,
            'y': y - row * rgba.shape[0] / rows,
        }
    if len(poses) != columns * rows:
        raise ValueError(f'{action}: expected {columns * rows} silhouettes, got {len(poses)}')
    return [poses[i] for i in range(columns * rows)]


def boots(image):
    pixels = np.array(image)
    r, g, b, a = [pixels[:, :, i].astype(int) for i in range(4)]
    mask = (a > 0) & (r > 40) & (r < 205) & (r - g > 12) & (g - b > 3)
    mask[:int(image.height * .76)] = False
    labels, _ = ndimage.label(mask, np.ones((3, 3)))
    counts = np.bincount(labels.ravel())
    parts = [(counts[i], box) for i, box in enumerate(ndimage.find_objects(labels), 1) if box is not None]
    parts.sort(key=lambda p: p[0], reverse=True)
    if not parts:
        raise ValueError('Missing support boots')
    selected = [box for count, box in parts[:2] if count >= parts[0][0] * .18]
    return ((min(p[1].start for p in selected) + max(p[1].stop for p in selected)) / 2,
            max(p[0].stop for p in selected))


def frame(image, scale, x, y):
    result = Image.new('RGBA', (W, H))
    size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    resized = image.resize(size, Image.Resampling.NEAREST)
    x, y = round(x), round(y)
    if x < 0 or y < 0 or x + resized.width > W or y + resized.height > H:
        raise ValueError(f'Frame would clip: {(x, y, *size)}')
    result.alpha_composite(resized, (x, y))
    return result


standing = extract('standing', 3, 1)
idle = []
for pose in standing:
    image = pose['image']
    scale = 150 / image.height
    x, y = boots(image)
    idle.append(frame(image, scale, CENTER - x * scale, BASE - y * scale))

atlas = Image.new('RGBA', (W * 8, H * 11))
death = Image.new('RGBA', (W * 8, H * 3))
all_frames = {}
for action, columns, offset in [('walk', 8, 0), ('melee', 8, 24), ('throw', 12, 48), ('death', 8, 0)]:
    poses = extract(action, columns, 3)
    frames = []
    for direction in range(3):
        first = poses[direction * columns]
        scale = 150 / first['image'].height
        origin_x, origin_y = boots(first['image'])
        origin_x += first['x']
        origin_y += first['y']
        for index in range(columns):
            pose = poses[direction * columns + index]
            image = pose['image']
            if action in ('walk', 'melee', 'throw'):
                # Anchor to boots rather than to the silhouette: extending an axe
                # must not shift the body. Preserve scale and natural torso lean.
                x, y = boots(image)
                current = frame(image, scale, CENTER - x * scale, BASE - y * scale)
            else:
                # One cell-relative transform for the entire fall, including its
                # final corpse. Never refit a lying body to standing dimensions.
                current = frame(image, scale,
                                CENTER + (pose['x'] - origin_x) * scale,
                                BASE + (pose['y'] - origin_y) * scale)
            if action != 'walk' and (index == 0 or (action in ('melee', 'throw') and index == columns - 1)):
                current = idle[direction].copy()
            frames.append(current)
            at = offset + direction * columns + index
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

# Portrait is a crop of the approved front pose, not a separately redesigned face.
front = standing[1]['image']
portrait = front.crop((round(front.width * .14), 0, round(front.width * .86), round(front.height * .37)))
background = Image.new('RGBA', (128, 128), '#171e25')
portrait.thumbnail((128, 128), Image.Resampling.NEAREST)
background.alpha_composite(portrait, ((128 - portrait.width) // 2, 128 - portrait.height))
background.convert('RGB').save(ART / 'portraits/portrait-bandit.png', optimize=True)

projectiles = extract('projectile', 8, 1)
flight = Image.new('RGBA', (48 * 8, 48))
for index, pose in enumerate(projectiles):
    image = pose['image']
    # One physical scale for every rotation; no per-frame zooming.
    scale = 32 / max(projectiles[0]['image'].size)
    size = tuple(max(1, round(n * scale)) for n in image.size)
    image = image.resize(size, Image.Resampling.NEAREST)
    flight.alpha_composite(image, (index * 48 + (48 - image.width) // 2, (48 - image.height) // 2))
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
        'walk': [0, 8, 16], 'attack': [24, 32, 40], 'throw': [48, 60, 72]
    }, indent=2))
print('Packed Bandit: 24 walk, 24 melee, 36 throw/reload, 3 idle, 24 death and 8 flight frames.')
