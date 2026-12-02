"""Build every giant-toad action from the approved original-sprite design.

Walking/idle pixels are copied from the approved walk sheet. Generated action
poses use the same logical pixel grid before their 2x export. Tongues are drawn
only by the target-dependent runtime effect, never by the body artwork.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
W, H = 384, 256
LOGICAL_W, LOGICAL_H = W // 2, H // 2
VIEW_X, VIEW_Y = 80, 42


def crop_frame(sheet, index, columns):
    return sheet.crop((index % columns * W, index // columns * H,
                       index % columns * W + W, index // columns * H + H))


def action_cells(action):
    sheet = Image.open(ROOT / f'assets/homm2/sources/giant-toad-unified-{action}-source.png').convert('RGBA')
    # Empty generated-export fringe has negligible alpha; use hard pixel edges.
    sheet.putalpha(sheet.getchannel('A').point(lambda alpha: 255 if alpha >= 128 else 0))
    return [sheet.crop((round(col * sheet.width / 4), round(row * sheet.height / 6),
                        round((col + 1) * sheet.width / 4), round((row + 1) * sheet.height / 6)))
            for row in range(6) for col in range(4)]


def upper_box(image):
    box = image.getbbox()
    return image.crop((0, 0, image.width, box[1] + round((box[3] - box[1]) * .65))).getbbox()


walk = Image.open(ROOT / 'assets/homm2/sources/giant-toad-walk-original-style.png').convert('RGBA')
assert walk.size == (W * 4, H * 7)
frames = [Image.new('RGBA', (W, H)) for _ in range(104)]
for first, destination, count in [(0, 0, 8), (8, 16, 8), (16, 32, 8), (24, 48, 3)]:
    for offset in range(count):
        frames[destination + offset] = crop_frame(walk, first + offset, 4)

for action, destinations in [('bite', [8, 24, 40]), ('tongue', [56, 64, 72]), ('jump', [80, 88, 96])]:
    cells = action_cells(action)
    for direction, destination in enumerate(destinations):
        poses = cells[direction * 8:direction * 8 + 8]
        idle = frames[48 + direction].resize((LOGICAL_W, LOGICAL_H), Image.Resampling.NEAREST)
        target = idle.getbbox()
        first = poses[0].getbbox()
        sx = (target[2] - target[0]) / (first[2] - first[0])
        sy = (target[3] - target[1]) / (first[3] - first[1])
        upper = upper_box(idle)
        center = (upper[0] + upper[2]) / 2
        for offset, cell in enumerate(poses):
            if offset == 0:
                # Each action starts on the exact approved resting pixels.
                frames[destination] = frames[48 + direction].copy()
                continue
            body = upper_box(cell)
            baseline = first[3] if action == 'jump' else cell.getbbox()[3]
            frame = Image.new('RGBA', (LOGICAL_W, LOGICAL_H))
            scaled = cell.resize((round(cell.width * sx), round(cell.height * sy)), Image.Resampling.NEAREST)
            frame.alpha_composite(scaled, (round(center - (body[0] + body[2]) / 2 * sx),
                                           round(target[3] - baseline * sy)))
            frames[destination + offset] = frame.resize((W, H), Image.Resampling.NEAREST)

atlas = Image.new('RGBA', (W * 8, H * 13))
for index, frame in enumerate(frames):
    atlas.alpha_composite(frame, (index % 8 * W, index // 8 * H))
atlas.save(ROOT / 'assets/homm2/animations/giant-toad-unified.png', optimize=True)

original = Image.open(ROOT / 'assets/map-editor/mobs/giant-toad.png').convert('RGBA')
original = original.resize((144, 172), Image.Resampling.NEAREST)
original.save(ROOT / 'assets/map-editor/mobs/giant-toad-idle-2x.png', optimize=True)
assert frames[48].crop((VIEW_X, VIEW_Y, VIEW_X + 144, VIEW_Y + 172)).tobytes() == original.tobytes()
for row in list(range(6)) + list(range(7, 13)):
    sequence = frames[row * 8:row * 8 + 8]
    assert len({frame.tobytes() for frame in sequence}) == 8, (row, 'duplicate frames')
    for frame in sequence:
        x0, y0, x1, y1 = frame.getbbox()
        assert min(x0, y0) > 0 and x1 < W and y1 < H, (row, frame.getbbox())
        reduced = frame.resize((LOGICAL_W, LOGICAL_H), Image.Resampling.NEAREST)
        assert reduced.resize((W, H), Image.Resampling.NEAREST).tobytes() == frame.tobytes(), (row, 'mixed pixel grids')
for direction in range(3):
    for first in [8 + direction * 16, 56 + direction * 8, 80 + direction * 8]:
        assert frames[first].tobytes() == frames[48 + direction].tobytes(), (first, 'mismatched neutral pose')
for frame in frames[56:80]:
    assert not any(a and r > 140 and b > 70 and b > g * .75 and g < r * .8
                   for r, g, b, a in frame.get_flattened_data()), 'baked-in pink tongue'
for index in range(51, 56):
    assert frames[index].getbbox() is None
print('Giant toad: one original-style design for all 99 active poses; all actions start on their matching idle; original side stance preserved.')
