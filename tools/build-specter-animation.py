"""Pack the approved Specter artwork into 144x172 frames, preserving soft alpha."""
from pathlib import Path
from statistics import median
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
FRAME = (240, 240)
VIEWPORT = (48, 34)  # Keep the original 144x172 body area; aura/attacks can extend outside it.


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
head = body_box(approved.crop((0, body[1], approved.width, body[1] + round((body[3] - body[1]) * .22))))
right_head_x = (head[0] + head[2]) / 2 * scale + (144 - round(approved.width * scale)) // 2
body_top = body[1] * scale + (172 - round(approved.height * scale)) // 2
approved = approved.resize((round(approved.width * scale), round(approved.height * scale)), Image.Resampling.LANCZOS)
idle = Image.new('RGBA', (144, 172))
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
sheet = Image.new('RGBA', (FRAME[0] * 4, FRAME[1] * 7))
for row in range(7):
    cells = []
    for col in range(3 if row == 6 else 4):
        cell = source.crop((round(col * source.width / 4), boundaries[row], round((col + 1) * source.width / 4), boundaries[row + 1]))
        cells.append(cell)
    # Scale by the body only. Fitting the entire aura/hand flash shrinks the creature.
    bodies = [body_box(c) for c in cells]
    row_scale = body_height / median(b[3] - b[1] for b in bodies)
    heads = [body_box(c.crop((0, b[1], c.width, b[1] + round((b[3] - b[1]) * .22)))) for c, b in zip(cells, bodies)]
    source_head_x = median((h[0] + h[2]) / 2 for h in heads)
    source_body_top = median(b[1] for b in bodies)
    for col, cell in enumerate(cells):
        if row == 6 and col == 0:
            continue
        target_head_x = right_head_x if row < 2 else 72
        if row == 6:
            target_head_x = right_head_x if col == 0 else 72
            source_head_x = (heads[col][0] + heads[col][2]) / 2
            source_body_top = bodies[col][1]
        x = round(VIEWPORT[0] + target_head_x - source_head_x * row_scale)
        y = round(VIEWPORT[1] + body_top - source_body_top * row_scale)
        cell = cell.resize((round(cell.width * row_scale), round(cell.height * row_scale)), Image.Resampling.LANCZOS)
        # Clip to this frame only, so even imperceptible source speckles cannot leak into neighbors.
        frame = Image.new('RGBA', FRAME)
        frame.alpha_composite(cell, (x, y))
        sheet.paste(frame, (col * FRAME[0], row * FRAME[1]))
# Keep the exact approved resting pose; the older Specter artwork stays archived.
sheet.paste(idle, (VIEWPORT[0], 6 * FRAME[1] + VIEWPORT[1]))
sheet.save(ROOT / 'assets/homm2/animations/specter-blue.png', optimize=True)
