"""Pack one coherent pixel-art Specter sheet, including every resting pose."""
from pathlib import Path
from statistics import median
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
FRAME = (240, 240)
VIEWPORT = (48, 34)
BODY_SIZE = (144, 172)
BODY_HEIGHT = 130
BODY_TOP = 22


def body_box(image):
    r, g, b, alpha = image.split()
    hi = ImageChops.lighter(ImageChops.lighter(r, g), b)
    lo = ImageChops.darker(ImageChops.darker(r, g), b)
    mask = ImageChops.multiply(alpha.point(lambda a: 255 if a > 128 else 0),
        ImageChops.multiply(hi.point(lambda c: 255 if c < 95 else 0),
            ImageChops.subtract(hi, lo).point(lambda c: 255 if c < 20 else 0)))
    return mask.getbbox()


# Standing, movement and attack artwork share the same palette and aura.
source = Image.open(ROOT / 'assets/homm2/sources/specter-pixel-animation-source.png').convert('RGBA')
alpha = source.getchannel('A')
bands, start = [], None
for y in range(source.height + 1):
    occupied = y < source.height and alpha.crop((0, y, source.width, y + 1)).getextrema()[1] >= 96
    if occupied and start is None:
        start = y
    elif not occupied and start is not None:
        if y - start > 20:
            bands.append((start, y))
        start = None
assert len(bands) == 7, bands
boundaries = [0] + [(bands[i - 1][1] + bands[i][0]) // 2 for i in range(1, 7)] + [source.height]
sheet = Image.new('RGBA', (FRAME[0] * 4, FRAME[1] * 7))
for row in range(7):
    cells = [source.crop((round(col * source.width / 4), boundaries[row],
        round((col + 1) * source.width / 4), boundaries[row + 1])) for col in range(3 if row == 6 else 4)]
    bodies = [body_box(c) for c in cells]
    heads = [body_box(c.crop((0, b[1], c.width, b[1] + round((b[3] - b[1]) * .22)))) for c, b in zip(cells, bodies)]
    # Normalize by the body, leaving the full aura and hand flashes in the padding.
    row_scale = BODY_HEIGHT / median(b[3] - b[1] for b in bodies)
    row_head_x = median((h[0] + h[2]) / 2 for h in heads)
    row_top = median(b[1] for b in bodies)
    for col, cell in enumerate(cells):
        scale = BODY_HEIGHT / (bodies[col][3] - bodies[col][1]) if row == 6 else row_scale
        head_x = (heads[col][0] + heads[col][2]) / 2 if row == 6 else row_head_x
        top = bodies[col][1] if row == 6 else row_top
        target_head_x = 96 if row < 2 or (row == 6 and col == 0) else 72
        x = round(VIEWPORT[0] + target_head_x - head_x * scale)
        y = round(VIEWPORT[1] + BODY_TOP - top * scale)
        # Preserve authored pixel clusters. Smooth resampling would reintroduce blur.
        cell = cell.resize((round(cell.width * scale), round(cell.height * scale)), Image.Resampling.NEAREST)
        frame = Image.new('RGBA', FRAME)
        frame.alpha_composite(cell, (x, y))
        sheet.paste(frame, (col * FRAME[0], row * FRAME[1]))
sheet.save(ROOT / 'assets/homm2/animations/specter-blue.png', optimize=True)

# The editor and Battle's static fallback use the exact same new right idle frame.
x, y = VIEWPORT[0], 6 * FRAME[1] + VIEWPORT[1]
idle = sheet.crop((x, y, x + BODY_SIZE[0], y + BODY_SIZE[1]))
idle.save(ROOT / 'assets/map-editor/mobs/specter-blue.png', optimize=True)
