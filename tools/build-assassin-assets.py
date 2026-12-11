"""Pack approved Assassin artwork for Battle and MapEditor without repainting poses.

Source cells use 128x112 logical pixels, 80px standing bodies and ground y=100.
Earlier 640x560 walk/melee sources have ground y=480 (96 logical pixels).
Register each sequence with one transform; do not fit individual falling poses.
The rear death is the original approved seven-pose sheet, before either arm edit.
"""
from pathlib import Path
import json
import shutil
import numpy as np
from scipy import ndimage
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parent
ART = ROOT / 'assets/homm2'
SOURCES = ART / 'sources/assassin'
EDITOR = WORKSPACE / 'MapEditor'
W, H, GROUND = 288, 224, 190
VIEWS = [('side', 'right'), ('front', 'down'), ('back', 'up')]
DEATH_SOURCES = {
    'side': 'assassin-side-death-reference-transition',
    'front': 'assassin-death-with-transition',
    'back': 'assassin-back-death-reference-transition',
}


def stage_sources():
    """Keep the chosen source frames in the project for reproducible builds."""
    paths = {}
    for view, _ in VIEWS:
        for action, count in [('walk', 8), ('melee', 6), ('shot', 8), ('death', 7)]:
            if action in ('walk', 'melee'):
                src = WORKSPACE / 'artifacts/assassin-current-assets' / view / action
            elif action == 'shot':
                src = WORKSPACE / 'artifacts/assassin-shooting-three-directions' / view / 'frames'
            else:
                src = WORKSPACE / 'artifacts' / DEATH_SOURCES[view] / 'frames'
            dest = SOURCES / view / action
            dest.mkdir(parents=True, exist_ok=True)
            paths[f'{view}/{action}'] = str(src.relative_to(WORKSPACE))
            for i in range(1, count + 1):
                target = dest / f'{i:02}.png'
                if not target.exists():
                    shutil.copy2(src / f'{i:02}.png', target)
    manifest = SOURCES / 'provenance.json'
    for view, name in [('front', 'portrait-reference.png'), ('side', 'crossbow-reference.png')]:
        target = SOURCES / name
        if not target.exists():
            shutil.copy2(WORKSPACE / 'artifacts/assassin-shooting-three-directions'
                         / view / 'frames-large/01.png', target)
    if not manifest.exists():
        manifest.write_text(json.dumps({'sources': paths,
            'rearDeath': 'Original reference sheet; no arm matching/lowering edits.',
            'sourceBodyHeight': 80, 'runtimeBodyHeight': 160}, indent=2))


def clean_outline(image):
    p = np.array(image)
    rgb = p[:, :, :3].astype(float)
    alpha = p[:, :, 3] > 0
    edge = alpha & (ndimage.distance_transform_edt(alpha) <= 1.05)
    lum = .2126 * rgb[:, :, 0] + .7152 * rgb[:, :, 1] + .0722 * rgb[:, :, 2]
    pale = (rgb.min(axis=2) > 65) & (lum > 90)
    pink = ((rgb[:, :, 0] - rgb[:, :, 1] > 10)
            & (rgb[:, :, 2] - rgb[:, :, 1] > 7)
            & (rgb[:, :, 0] > 150) & (rgb[:, :, 2] > 130))
    fringe = edge & (pale | pink)
    neutral = rgb.max(axis=2) - rgb.min(axis=2) < 45
    p[fringe & neutral, :3] = (55, 48, 57)
    p[fringe & ~neutral, :3] = (29, 25, 31)
    p[p[:, :, 3] == 0, :3] = 0
    return Image.fromarray(p)


def logical_frame(view, action, index):
    source = Image.open(SOURCES / view / action / f'{index:02}.png').convert('RGBA')
    source = source.resize((128, 112), Image.Resampling.NEAREST)
    if action in ('walk', 'melee'):
        registered = Image.new('RGBA', source.size)
        registered.alpha_composite(source, (0, 4))
        source = registered
    return clean_outline(source)


def runtime_frame(view, action, index):
    source = logical_frame(view, action, index).resize((256, 224), Image.Resampling.NEAREST)
    frame = Image.new('RGBA', (W, H))
    frame.alpha_composite(source, (16, GROUND - 200))
    return frame


stage_sources()
for path in ['animations', 'deaths', 'corpses', 'portraits', 'spells']:
    (ART / path).mkdir(parents=True, exist_ok=True)
(ROOT / 'assets/map-editor/mobs').mkdir(parents=True, exist_ok=True)
(EDITOR / 'assets/mobs/directions').mkdir(parents=True, exist_ok=True)
atlas = Image.new('RGBA', (W * 8, H * 10))
deaths = Image.new('RGBA', (W * 8, H * 3))
idles = {}
for row, (view, direction) in enumerate(VIEWS):
    idle = runtime_frame(view, 'shot', 1)
    idles[direction] = idle
    atlas.alpha_composite(idle, (row * W, 9 * H))
    for action, offset, count in [('walk', 0, 8), ('melee', 3, 6), ('shot', 6, 8)]:
        for col in range(8):
            frame = runtime_frame(view, action, min(col + 1, count))
            atlas.alpha_composite(frame, (col * W, (row + offset) * H))
    # Seven authored frames; the eighth holds the final corpse for the renderer.
    for col in range(8):
        fallen = runtime_frame(view, 'death', min(col + 1, 7))
        deaths.alpha_composite(fallen, (col * W, row * H))
    fallen.save(ART / f'corpses/assassin-{direction}.png', optimize=True)
atlas.save(ART / 'animations/assassin.png', optimize=True)
deaths.save(ART / 'deaths/assassin.png', optimize=True)
sprite = idles['right'].crop((72, 26, 216, 198))
sprite.save(ROOT / 'assets/map-editor/mobs/assassin.png', optimize=True)
sprite.save(EDITOR / 'assets/mobs/assassin.png', optimize=True)

# Use the existing character's face and crossbow as UI art, preserving his design.
portrait_source = Image.open(SOURCES / 'portrait-reference.png').convert('RGBA')
head = portrait_source.crop((172, 68, 332, 228)).resize((128, 128), Image.Resampling.NEAREST)
portrait = Image.new('RGBA', (128, 128), (15, 23, 41, 255))
portrait.alpha_composite(head)
portrait.convert('RGB').save(ART / 'portraits/portrait-assassin.png', optimize=True)
weapon_source = Image.open(SOURCES / 'crossbow-reference.png').convert('RGBA')
weapon = weapon_source.crop((248, 208, 345, 254)).resize((58, 28), Image.Resampling.NEAREST)
icon = Image.new('RGBA', (64, 64), (15, 23, 41, 255))
icon.alpha_composite(weapon, (3, 18))
icon.save(ART / 'spells/spell-assassin-crossbow.png', optimize=True)

# Append just Assassin's direction art; do not regenerate other creatures' files.
manifest_path = EDITOR / 'creatureDirections.js'
text = manifest_path.read_text()
prefix, payload = text.split('window.CreatureDirectionArt = ', 1)
manifest = json.loads(payload.rstrip().removesuffix(';'))
entries = {}
for direction in ('right', 'left', 'down', 'up'):
    image = idles['right' if direction == 'left' else direction]
    if direction == 'left':
        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    path = f'assets/mobs/directions/assassin-{direction}.png'
    image.save(EDITOR / path, optimize=True)
    box = image.getbbox()
    entries[direction] = {'src': path, 'displaySize': {'width': 144, 'height': 112},
        'padding': {'left': box[0], 'top': box[1], 'right': W - box[2], 'bottom': H - box[3]},
        'offset': {'x': -36, 'y': -13}}
manifest['assassin'] = entries
manifest_path.write_text(prefix + 'window.CreatureDirectionArt = '
    + json.dumps(manifest, ensure_ascii=False, indent=2) + ';\n')

# A compact visual record of the exact packed sequences.
preview = Image.new('RGB', (W * 8, H * 4), (27, 35, 48))
for row, action in enumerate(('walk', 'melee', 'shot', 'death')):
    count = {'walk': 8, 'melee': 6, 'shot': 8, 'death': 7}[action]
    for col in range(count):
        frame = runtime_frame('side', action, col + 1)
        preview.paste(frame, (col * W, row * H), frame)
review = WORKSPACE / 'artifacts/assassin-game-integration'
review.mkdir(exist_ok=True)
preview.save(review / 'packed-side-actions.png')
print('Packed Assassin: movement, dagger, crossbow, deaths, corpses, portrait and editor facings.')
