"""Pack the approved Specter artwork into 144x172 frames, preserving soft alpha."""
from pathlib import Path
from statistics import median
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
FRAME = (144, 172)


def visible_box(image, threshold=8):
    return image.getchannel('A').point(lambda a: 255 if a >= threshold else 0).getbbox()


def body_box(image):
    r, g, b, alpha = image.split()
    hi = ImageChops.lighter(ImageChops.lighter(r, g), b)
    lo = ImageChops.darker(ImageChops.darker(r, g), b)
    mask = ImageChops.multiply(alpha.point(lambda a: 255 if a > 128 else 0),
        ImageChops.multiply(hi.point(lambda c: 255 if c < 100 else 0),
            ImageChops.subtract(hi, lo).point(lambda c: 255 if c < 55 else 0)))
    return mask.getbbox()


approved = Image.open(ROOT / 'assets/homm2/sources/specter-blue-source.png').convert('RGBA')
approved = approved.crop(visible_box(approved))
scale = min(132 / approved.width, 160 / approved.height)
body = body_box(approved)
body_height = (body[3] - body[1]) * scale
approved = approved.resize((round(approved.width * scale), round(approved.height * scale)), Image.Resampling.LANCZOS)
idle = Image.new('RGBA', FRAME)
idle.alpha_composite(approved, ((144 - approved.width) // 2, (172 - approved.height) // 2))
idle.save(ROOT / 'assets/map-editor/mobs/specter-blue.png', optimize=True)

source = Image.open(ROOT / 'assets/homm2/sources/specter-blue-animation-source.png').convert('RGBA')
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
sheet = Image.new('RGBA', (576, 1204))
for row in range(7):
    cells = []
    for col in range(3 if row == 6 else 4):
        cell = source.crop((round(col * source.width / 4), boundaries[row], round((col + 1) * source.width / 4), boundaries[row + 1]))
        cells.append(cell.crop(visible_box(cell)))
    # Normalize each row to the approved body's size, without stretching anatomy.
    row_scale = min(body_height / median(body_box(c)[3] - body_box(c)[1] for c in cells),
        132 / max(c.width for c in cells), 160 / max(c.height for c in cells))
    for col, cell in enumerate(cells):
        if row == 6 and col == 0:
            continue
        cell = cell.resize((round(cell.width * row_scale), round(cell.height * row_scale)), Image.Resampling.LANCZOS)
        sheet.alpha_composite(cell, (col * 144 + (144 - cell.width) // 2, row * 172 + (172 - cell.height) // 2))
# Keep the exact approved resting pose; the older Specter artwork stays archived.
sheet.paste(idle, (0, 6 * 172))
sheet.save(ROOT / 'assets/homm2/animations/specter-blue.png', optimize=True)
