"""Derive Specter from Shadow, preserving every frame's exact alpha and anchor.
Only RGB changes: blue aura becomes red and eyes emit red light. The gaze uses
one idle silhouette throughout; eye light cannot add outline fragments.
"""
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/homm2'
SRC = ART / 'sources/specter'
W, H = 320, 256
shadow = Image.open(ART / 'animations/shadow-waist-red-070-8.png').convert('RGBA')
out = Image.new('RGBA', (W * 4, H * 16))
light = Image.open(SRC / 'eye-glow.png').convert('RGBA')


def frame(image, index):
    x, y = index % 4 * W, index // 4 * H
    return image.crop((x, y, x + W, y + H))


def red(image, portrait=False):
    pixels = []
    for r, g, b, a in image.get_flattened_data():
        # Portrait background is navy too: change saturated aura pixels only.
        blue = (b >= 60 and b >= g * 3 and b > r * 3) if portrait else (b > r * 1.3 and b > g * 1.15)
        pixels.append((b, r, round(g * .35), a) if blue else (r, g, b, a))
    result = Image.new('RGBA', image.size)
    result.putdata(pixels)
    return result


def eye_positions(image, side):
    black = {(x, y) for y in range(65, 150) for x in range(145, 212)
             if (p := image.getpixel((x, y)))[3] >= 100 and max(p[:3]) < 20}
    top = min(y for x, y in black if 163 <= x < 191)
    row = [x for x in range(145, 212) if (x, top + 14) in black]
    cx = (min(row) + max(row)) // 2
    return [(max(row) - 2, top + 14)] if side else [(cx - 5, top + 14), (cx + 5, top + 14)]


def eyes(image, points, size=11, strength=1):
    glow = light.resize((size, size), Image.Resampling.NEAREST)
    glow.putalpha(glow.getchannel('A').point(lambda a: round(a * strength)))
    layer = Image.new('RGBA', image.size)
    for x, y in points:
        layer.alpha_composite(glow, (x - size // 2, y - size // 2))
    emission = Image.new('RGB', image.size)
    emission.paste(layer.convert('RGB'), (0, 0), layer.getchannel('A'))
    result = ImageChops.screen(image.convert('RGB'), emission).convert('RGBA')
    result.putalpha(image.getchannel('A'))
    return result


for index in range(40):
    original = frame(shadow, index)
    colored = red(original)
    if index < 16 or index in (24, 25, 28, 29, 30, 31, 32, 33, 34, 35):
        side = index < 8 or index == 24 or 28 <= index <= 31
        colored = eyes(colored, eye_positions(original, side))
    assert colored.getchannel('A').tobytes() == original.getchannel('A').tobytes()
    out.paste(colored, (index % 4 * W, index // 4 * H))

# Keep the approved twelve-frame pulse and its timing on the clean base pose.
intensities = [0, .04, .12, .28, .50, .75, 1, 1, .70, .40, .15, 0]
for idle, first in [(24, 40), (25, 52)]:
    resting = frame(out, idle)
    points = eye_positions(frame(shadow, idle), side=idle == 24)
    for i, intensity in enumerate(intensities):
        current = eyes(resting, points, size=30, strength=intensity)
        assert current.getchannel('A').tobytes() == resting.getchannel('A').tobytes()
        if i in (0, 11):
            assert current.tobytes() == resting.tobytes()
        index = first + i
        out.paste(current, (index % 4 * W, index // 4 * H))

out.save(ART / 'animations/specter-clean.png', optimize=True)
frame(out, 24).crop((60, 42, 260, 214)).save(ROOT / 'assets/map-editor/mobs/specter-clean.png', optimize=True)

# Copy Shadow's actual portrait: same resolution, crop, body and navy backdrop.
portrait = Image.open(ART / 'portraits/portrait-shadow-waist.png').convert('RGBA')
portrait = eyes(red(portrait, portrait=True), [(117, 75)], size=15)
portrait.convert('RGB').save(ART / 'portraits/portrait-specter.png', optimize=True)
front = frame(out, 25)
icon = Image.new('RGBA', (64, 64), 'black')
head = front.crop((153, 103, 204, 143)).resize((64, 50), Image.Resampling.NEAREST)
icon.alpha_composite(head, (0, 7))
icon.save(ART / 'spells/spell-terrifying-gaze.png', optimize=True)
print('Packed Specter with exact Shadow silhouettes and portrait framing.')
