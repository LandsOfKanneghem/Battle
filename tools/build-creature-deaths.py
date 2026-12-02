"""Pack directional deaths and corpse sprites without changing living artwork."""
from pathlib import Path
from collections import deque
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
W, H = 288, 224
VIEW_X, VIEW_Y = 72, 26
KINDS = ['wolf', 'dragon-turtle', 'hill-giant', 'giant-toad']


def opaque_pixels(image):
    image = image.copy()
    image.putalpha(image.getchannel('A').point(lambda alpha: 255 if alpha >= 160 else 0))
    return image


# Final poses come from the approved sheet, not from an animation generator's
# reinterpretation of it. One scale per creature preserves proportions (including
# the giant's dropped boulder) across all three viewing directions.
approved = opaque_pixels(Image.open(ROOT / 'assets/homm2/sources/approved-corpses.png').convert('RGBA'))
approved_boxes = {
    'hill-giant': [(29, 208, 532, 351), (609, 169, 1004, 355), (1032, 172, 1464, 357)],
    'dragon-turtle': [(31, 479, 503, 644), (600, 459, 964, 645), (1107, 471, 1452, 651)],
    'wolf': [(30, 836, 518, 965), (598, 820, 954, 966), (1075, 816, 1468, 968)],
}


def animation_poses(image):
    """Find complete sprite islands; generated poses can cross grid boundaries."""
    width, height = image.size
    pixels = bytearray(image.getchannel('A').tobytes())
    components = []
    for seed in range(len(pixels)):
        if not pixels[seed]:
            continue
        pixels[seed] = 0
        queue = deque([seed])
        left = right = seed % width
        top = bottom = seed // width
        count = 0
        while queue:
            index = queue.popleft()
            x, y = index % width, index // width
            left, right, top, bottom = min(left, x), max(right, x), min(top, y), max(bottom, y)
            count += 1
            for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                nx, ny = x + dx, y + dy
                if 0 <= nx < width and 0 <= ny < height:
                    neighbor = ny * width + nx
                    if pixels[neighbor]:
                        pixels[neighbor] = 0
                        queue.append(neighbor)
        if count > 500:
            components.append((count, (left, top, right + 1, bottom + 1)))
    rows = []
    for row in range(3):
        candidates = [(count, box) for count, box in components
                      if int((box[1] + box[3]) / 2 / (height / 4)) == row]
        boxes = sorted([box for _, box in sorted(candidates, reverse=True)[:8]])
        assert len(boxes) == 8, (row, len(boxes))
        rows.append([image.crop(box) for box in boxes])
    return rows


def final_poses(kind, idles):
    poses = [approved.crop(box) for box in approved_boxes[kind]]
    reference = poses[0].getbbox()
    live = idles[0].getbbox()
    extent = live[3] - live[1] if kind == 'hill-giant' else live[2] - live[0]
    scale = extent / (reference[2] - reference[0])
    return [pose.crop(pose.getbbox()).resize(
        (round((pose.getbbox()[2] - pose.getbbox()[0]) * scale),
         round((pose.getbbox()[3] - pose.getbbox()[1]) * scale)), Image.Resampling.NEAREST)
        for pose in poses]


def current_idles(kind):
    if kind == 'giant-toad':
        sheet = Image.open(ROOT / 'assets/homm2/animations/giant-toad-unified.png').convert('RGBA')
        fw, fh, columns, indices, window = 384, 256, 8, [48, 49, 50], (80, 42, 224, 214)
    else:
        sheet = Image.open(ROOT / f'assets/homm2/animations/{kind}.png').convert('RGBA')
        fw, fh = (72, 86) if kind == 'wolf' else (144, 172)
        columns, indices, window = 4, [24, 25, 26], (0, 0, fw, fh)
    result = []
    for direction, index in enumerate(indices):
        image = sheet.crop((index % columns * fw, index // columns * fh,
                            index % columns * fw + fw, index // columns * fh + fh)).crop(window)
        if kind == 'wolf' and direction == 1:
            image = Image.open(ROOT / 'assets/homm2/animations/wolf-front-idle-2x.png').convert('RGBA')
        result.append(image.resize((144, 172), Image.Resampling.NEAREST))
    return result


for kind in KINDS:
    source = opaque_pixels(Image.open(ROOT / f'assets/homm2/sources/{kind}-death-source.png').convert('RGBA'))
    cells = [source.crop((round(col * source.width / 8), round(row * source.height / 4),
                          round((col + 1) * source.width / 8), round((row + 1) * source.height / 4)))
             for row in range(4) for col in range(8)]
    idles = current_idles(kind)
    finals = final_poses(kind, idles) if kind in approved_boxes else None
    extracted = animation_poses(source) if finals is not None else None
    atlas = Image.new('RGBA', (W * 8, H * 3))
    for direction, facing in enumerate(['right', 'down', 'up']):
        poses = extracted[direction] if extracted else cells[direction * 8:direction * 8 + 8]
        target = idles[direction].getbbox()
        original = poses[0].getbbox()
        sx = (target[2] - target[0]) / (original[2] - original[0])
        sy = (target[3] - target[1]) / (original[3] - original[1])
        baseline = VIEW_Y + target[3]
        center = VIEW_X + (target[0] + target[2]) / 2
        for index in range(8):
            frame = Image.new('RGBA', (W, H))
            if index == 0:
                frame.alpha_composite(idles[direction], (VIEW_X, VIEW_Y))
            elif finals is not None:
                final = finals[direction]
                if index == 7:
                    image = final
                else:
                    cell = poses[index].crop(poses[index].getbbox())
                    last = poses[7].getbbox()
                    end_sx = final.width / (last[2] - last[0])
                    end_sy = final.height / (last[3] - last[1])
                    # Gradually match the endpoint's bounds while preserving
                    # the living sprite's scale at the start of the fall.
                    progress = index / 7
                    width = round(cell.width * (sx + (end_sx - sx) * progress))
                    height = round(cell.height * (sy + (end_sy - sy) * progress))
                    image = cell.resize((width, height), Image.Resampling.NEAREST)
                frame.alpha_composite(image, (round(center - image.width / 2), round(baseline - image.height)))
            else:
                cell = cells[24 + direction] if index == 7 else poses[index]
                box = cell.getbbox()
                image = cell.resize((round(cell.width * sx), round(cell.height * sy)), Image.Resampling.NEAREST)
                frame.alpha_composite(image, (round(center - (box[0] + box[2]) / 2 * sx),
                                              round(baseline - box[3] * sy)))
                # Match the toad's approved coarse 2x logical pixel grid.
                if kind == 'giant-toad':
                    frame = frame.resize((W // 2, H // 2), Image.Resampling.NEAREST).resize((W, H), Image.Resampling.NEAREST)
            bounds = frame.getbbox()
            assert bounds and bounds[0] > 0 and bounds[1] > 0 and bounds[2] < W and bounds[3] < H, (kind, facing, index, bounds)
            atlas.alpha_composite(frame, (index * W, direction * H))
            if index == 7:
                frame.save(ROOT / f'assets/homm2/corpses/{kind}-{facing}.png', optimize=True)
    atlas.save(ROOT / f'assets/homm2/deaths/{kind}.png', optimize=True)
    print(kind, '8 directional death frames, 3 corpse poses')
