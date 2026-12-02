"""Pack directional deaths and corpse sprites without changing living artwork."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
W, H = 288, 224
VIEW_X, VIEW_Y = 72, 26
KINDS = ['wolf', 'dragon-turtle', 'hill-giant', 'giant-toad']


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
    source = Image.open(ROOT / f'assets/homm2/sources/{kind}-death-source.png').convert('RGBA')
    source.putalpha(source.getchannel('A').point(lambda alpha: 255 if alpha >= 160 else 0))
    cells = [source.crop((round(col * source.width / 8), round(row * source.height / 4),
                          round((col + 1) * source.width / 8), round((row + 1) * source.height / 4)))
             for row in range(4) for col in range(8)]
    idles = current_idles(kind)
    atlas = Image.new('RGBA', (W * 8, H * 3))
    for direction, facing in enumerate(['right', 'down', 'up']):
        poses = cells[direction * 8:direction * 8 + 8]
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
