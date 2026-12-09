"""Pack approved Vision art; remove black matte and register the robe, not hands.

No animation is redrawn: sources retain the approved seventh-frame mouth fixes.
Frame size/viewport follow the existing creature/death renderer contract.
"""
from pathlib import Path
from statistics import median
import numpy as np
from PIL import Image
from scipy import ndimage
from portrait_art import portrait_image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/homm2'
SOURCE = ART / 'sources/vision'
W, H, GROUND = 288, 224, 188


def rows(name, count):
    image = Image.open(SOURCE / name).convert('RGB')
    return [image.crop((0, round(i * image.height / count), image.width,
                        round((i + 1) * image.height / count))) for i in range(count)]


def cutout(image, dissolve=False):
    rgb = np.array(image)
    black = rgb.max(axis=2) <= 18
    if dissolve:
        background = black
    else:
        # Preserve opaque black eye/mouth interiors, erase exterior matte only.
        seed = black.copy()
        seed[1:-1, 1:-1] = False
        background = ndimage.binary_propagation(seed, mask=black)
    rgba = np.dstack((rgb, np.where(background, 0, 255).astype('uint8')))
    rgba[background, :3] = 0
    return Image.fromarray(rgba)


def living_poses(row):
    labels, count = ndimage.label(np.array(row).max(axis=2) > 18, np.ones((3, 3)))
    sizes = np.bincount(labels.ravel())
    ids = sorted(range(1, count + 1), key=lambda i: sizes[i], reverse=True)[:8]
    boxes = []
    for label in ids:
        y, x = np.where(labels == label)
        boxes.append((int(x.min()), int(y.min()), int(x.max()) + 1, int(y.max()) + 1))
    boxes.sort()
    assert len(boxes) == 8 and all(sizes[i] > 1000 for i in ids)
    # Main connected poses identify real source boundaries, avoiding cut-off hands
    # where a reaching attack extends past the nominal eighth-of-sheet cell.
    edges = [0] + [round((a[2] + b[0]) / 2) for a, b in zip(boxes, boxes[1:])] + [row.width]
    result = []
    for i, box in enumerate(boxes):
        image = cutout(row.crop((edges[i], 0, edges[i+1], row.height)))
        bounds = image.getbbox()
        assert bounds
        result.append(image.crop(bounds))
    return result


def robe_anchor(pose):
    alpha = np.array(pose)[:, :, 3] > 64
    # Track lower cloth, excluding the moving hands/head; the ghost has no feet.
    y, x = np.where(alpha[round(pose.height * .63):round(pose.height * .85)])
    return float(np.median(x))


def pack(pose, scale, baseline=GROUND):
    size = (round(pose.width * scale), round(pose.height * scale))
    frame = Image.new('RGBA', (W, H))
    x = round(W / 2 - robe_anchor(pose) * scale)
    y = baseline - size[1]
    assert x >= 0 and y >= 0 and x + size[0] <= W and y + size[1] <= H
    frame.paste(pose.resize(size, Image.Resampling.NEAREST), (x, y))
    return frame


walk = [living_poses(row) for row in rows('movement.png', 3)]
attack = [living_poses(row) for row in rows('attack.png', 3)]
scale = 144 / median(pose.height for row in walk for pose in row)
atlas = Image.new('RGBA', (W * 8, H * 7))
idle = []
for direction in range(3):
    standing = pack(walk[direction][0], scale)
    idle.append(standing)
    atlas.paste(standing, (direction * W, H * 6))
    for i in range(8):
        # The attack endpoints are the authoritative movement idle, so returning
        # to idle never switches costume, size or palette.
        strike = standing if i in (0, 7) else pack(attack[direction][i], scale)
        atlas.paste(pack(walk[direction][i], scale), (i * W, direction * H))
        atlas.paste(strike, (i * W, (direction + 3) * H))
atlas.save(ART / 'animations/vision.png', optimize=True)
idle[0].crop((72, 26, 216, 198)).save(ROOT / 'assets/map-editor/mobs/vision.png', optimize=True)

death = Image.new('RGBA', (W * 8, H * 3))
sources = rows('death-side.png', 1) + rows('death-front-back.png', 2)
for direction, row in enumerate(sources):
    first = cutout(row.crop((0, 0, round(row.width / 8), row.height)), True)
    box = first.getbbox()
    factor = idle[direction].getbbox()[3] - idle[direction].getbbox()[1]
    factor /= box[3] - box[1]
    # Register every cell to the same intact lower-robe anchor; never recenter
    # disconnected disappearing fragments as the silhouette loses pixels.
    anchor = robe_anchor(first.crop(box)) + box[0]
    for i in range(8):
        frame = Image.new('RGBA', (W, H))
        if i == 0:
            frame = idle[direction]
        elif i < 7:
            cell = cutout(row.crop((round(i * row.width / 8), 0,
                                   round((i + 1) * row.width / 8), row.height)), True)
            cell = cell.resize((round(cell.width * factor), round(cell.height * factor)), Image.Resampling.NEAREST)
            frame.paste(cell, (round(W/2 - anchor * factor), round(GROUND - box[3] * factor)))
        death.paste(frame, (i * W, direction * H))
death.save(ART / 'deaths/vision.png', optimize=True)
portrait_image('portrait-vision').save(ART / 'portraits/portrait-vision.png', optimize=True)
print('Packed Vision: 8 movement/attack/death frames, 3 directions, transparent matte, no corpse.')
