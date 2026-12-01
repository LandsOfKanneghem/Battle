"""Pack the chosen waist-deep human Shadow without changing its colors or proportions."""
from pathlib import Path
from statistics import median
from PIL import Image, ImageChops, ImageOps

ROOT = Path(__file__).resolve().parents[1]
FRAME = (320, 256)
VIEWPORT = (60, 42, 200, 172)
GROUND = (160, 206)
BODY_HEIGHT = 96


def body_box(image):
    r, g, b, alpha = image.split()
    hi = ImageChops.lighter(ImageChops.lighter(r, g), b)
    lo = ImageChops.darker(ImageChops.darker(r, g), b)
    mask = ImageChops.multiply(alpha.point(lambda v: 255 if v > 128 else 0),
        ImageChops.multiply(hi.point(lambda v: 255 if v < 100 else 0),
            ImageChops.subtract(hi, lo).point(lambda v: 255 if v < 35 else 0)))
    return mask.getbbox()


source = Image.open(ROOT / 'assets/homm2/sources/shadow-waist-source.png').convert('RGBA')
alpha = source.getchannel('A')
bands, start = [], None
for y in range(source.height + 1):
    occupied = y < source.height and alpha.crop((0, y, source.width, y + 1)).getextrema()[1] >= 96
    if occupied and start is None:
        start = y
    elif not occupied and start is not None:
        if y - start > 35:
            bands.append((start, y))
        start = None
assert len(bands) == 7, bands
boundaries = [0] + [(bands[i - 1][1] + bands[i][0]) // 2 for i in range(1, 7)] + [source.height]


def cell(row, col):
    return source.crop((round(col * source.width / 4), boundaries[row],
        round((col + 1) * source.width / 4), boundaries[row + 1]))


# Use one scale for every action. Arm poses must not make the torso change size.
idles = [body_box(cell(0, col)) for col in range(1, 4)]
scale = BODY_HEIGHT / median(b[3] - b[1] for b in idles)
sheet = Image.new('RGBA', (FRAME[0] * 4, FRAME[1] * 7))
for row in range(7):
    for i, col in enumerate(range(1, 4) if row == 0 else range(4)):
        image = cell(row, col)
        body = body_box(image)
        assert body is not None, (row, col)
        waist = body_box(image.crop((0, body[3] - max(6, round((body[3] - body[1]) * .12)), image.width, body[3])))
        waist_x = (waist[0] + waist[2]) / 2
        x = round(GROUND[0] - waist_x * scale)
        y = round(GROUND[1] - body[3] * scale)
        image = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.NEAREST)
        frame = Image.new('RGBA', FRAME)
        frame.alpha_composite(image, (x, y))
        index = 24 + i if row == 0 else (row - 1) * 4 + i
        sheet.paste(frame, (index % 4 * FRAME[0], index // 4 * FRAME[1]))
sheet.save(ROOT / 'assets/homm2/animations/shadow-waist.png', optimize=True)

# Keep the entire raised hand and aura in the static/editor image.
x, y, width, height = VIEWPORT
idle = sheet.crop((x, 6 * FRAME[1] + y, x + width, 6 * FRAME[1] + y + height))
idle.save(ROOT / 'assets/map-editor/mobs/shadow-waist.png', optimize=True)
portrait = cell(0, 0)
box = portrait.getchannel('A').point(lambda v: 255 if v > 64 else 0).getbbox()
portrait = ImageOps.pad(portrait.crop(box), (192, 192), method=Image.Resampling.NEAREST, color=(16, 16, 20, 255))
portrait.save(ROOT / 'assets/homm2/portrait-shadow-waist.png', optimize=True)
