"""Pack approved Ghost Monk sheets; preserve per-direction anchors and opaque character pixels."""
from pathlib import Path
import subprocess
from PIL import Image
from portrait_art import portrait_image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/homm2'
W, H, VX, VY = 288, 224, 72, 26
sources = {}
for action in ['movement', 'attack', 'death']:
    image = Image.open(ART / f'sources/ghost-monk-{action}-source.png').convert('RGBA')
    assert image.size == (2048, 768)
    image.putalpha(image.getchannel('A').point(lambda alpha: 255 if alpha >= 160 else 0))
    sources[action] = image

# Alpha alone cannot undo pale, translucent-looking RGB in generated frames.
# Use the approved idle palette for every floating frame before packing.
matched = subprocess.run(['node', str(ROOT / 'tools/match-ghost-monk-movement.mjs')],
                         input=sources['movement'].tobytes() + sources['attack'].tobytes(),
                         stdout=subprocess.PIPE, check=True).stdout
corrected = Image.frombytes('RGBA', (2048, 768), matched)
assert corrected.getchannel('A').tobytes() == sources['movement'].getchannel('A').tobytes()
sources['movement'] = corrected
sources['movement'].save(ART / 'sources/ghost-monk-movement-source.png', optimize=True)


def cell(action, direction, index):
    return sources[action].crop((index * 256, direction * 256, (index + 1) * 256, (direction + 1) * 256))


living = Image.new('RGBA', (W * 8, H * 7))
dying = Image.new('RGBA', (W * 8, H * 3))
ranged = Image.new('RGBA', living.size)
release = Image.open(ART / 'sources/ghost-monk-release-source.png').convert('RGBA')
orbs = Image.open(ART / 'sources/ghost-monk-orbs-source.png').convert('RGBA')
for direction, facing in enumerate(['right', 'down', 'up']):
    reference = cell('attack', direction, 0).getbbox()
    canonical_w, canonical_h = reference[2] - reference[0], reference[3] - reference[1]
    scale = 150 / canonical_h
    idle = None
    for action in ['movement', 'attack', 'death']:
        origin = cell(action, direction, 0).getbbox()
        sx = scale * canonical_w / (origin[2] - origin[0])
        sy = scale * canonical_h / (origin[3] - origin[1])
        x = round(VX + 72 - (origin[0] + origin[2]) / 2 * sx)
        y = round(VY + 164 - origin[3] * sy)
        for index in range(8):
            frame = Image.new('RGBA', (W, H))
            image = cell(action, direction, index).resize((round(256 * sx), round(256 * sy)), Image.Resampling.NEAREST)
            frame.alpha_composite(image, (x, y))
            if action == 'attack' and index == 0:
                idle = frame.copy()
            if action == 'death' and index == 0:
                frame = idle.copy()
            bounds = frame.getbbox()
            assert bounds is None or (0 < bounds[0] < bounds[2] < W and 0 < bounds[1] < bounds[3] < H), (action, facing, index, bounds)
            if action == 'death':
                dying.alpha_composite(frame, (index * W, direction * H))
            else:
                row = direction + (3 if action == 'attack' else 0)
                living.alpha_composite(frame, (index * W, row * H))
                ranged_frame = frame
                if action == 'attack' and direction < 2 and index in [4, 5, 6]:
                    ranged_frame = Image.new('RGBA', (W, H))
                    clean = release.crop((index * 256, direction * 256, (index + 1) * 256, (direction + 1) * 256))
                    ranged_frame.alpha_composite(clean.resize(image.size, Image.Resampling.NEAREST), (x, y))
                ranged.alpha_composite(ranged_frame, (index * W, row * H))
            if action == 'attack' and index == 4 and direction < 2:
                # The projectile is an exact extraction of the visible charged orb.
                orb = Image.new('RGBA', (W, H))
                sprite = orbs.crop((4 * 256, direction * 256, 5 * 256, (direction + 1) * 256))
                orb.alpha_composite(sprite.resize(image.size, Image.Resampling.NEAREST), (x, y))
                bounds = orb.getbbox()
                orb.crop(bounds).save(ART / f'animations/ghost-monk-orb-{facing}.png', optimize=True)
                print('Orb anchor', facing, bounds)
    living.alpha_composite(idle, (direction * W, 6 * H))
    ranged.alpha_composite(idle, (direction * W, 6 * H))
    if facing == 'right':
        idle.crop((VX, VY, VX + 144, VY + 172)).save(ROOT / 'assets/map-editor/mobs/ghost-monk-right-opaque.png', optimize=True)
        # Published fallback URL remains valid for cached creature definitions.
        idle.crop((VX, VY, VX + 144, VY + 172)).save(ROOT / 'assets/map-editor/mobs/ghost-monk-right.png', optimize=True)

living.save(ART / 'animations/ghost-monk-solid.png', optimize=True)
ranged.save(ART / 'animations/ghost-monk-ranged.png', optimize=True)
for name in ['ghost-monk.png', 'ghost-monk-opaque.png']:
    living.save(ART / 'animations' / name, optimize=True)
dying.save(ART / 'deaths/ghost-monk-opaque.png', optimize=True)
dying.save(ART / 'deaths/ghost-monk.png', optimize=True)
portrait = Image.open(ART / 'sources/ghost-monk-portrait-source.png').convert('RGB')
(ART / 'portraits').mkdir(exist_ok=True)
portrait_image('portrait-ghost-monk', portrait.resize((128, 128), Image.Resampling.NEAREST)).save(ART / 'portraits/portrait-ghost-monk.png', optimize=True)
print('Packed 8-frame movement/attack/death, 3 idles, portrait; body alpha 255/255')
