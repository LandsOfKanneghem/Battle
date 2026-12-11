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
from scipy.spatial import cKDTree
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parent
ART = ROOT / 'assets/homm2'
SOURCES = ART / 'sources/assassin'
EDITOR = WORKSPACE / 'MapEditor'
W, H, GROUND = 288, 224, 190
PALETTE_VERSION = '20261211-assassin-palette'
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


def import_recolored_walk():
    """Compile recolored sheets with one scale and the current idle RGB palette."""
    def materials(rgb):
        r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        plum = (r > g*1.5) & (b > g*1.25) & (r > b*1.05)
        brown = (r > g*1.2) & (r > b*1.25) & (g > b*1.05) & ~plum
        dark = (rgb.max(axis=-1) < 140) & (r <= b*1.35) & (g >= b*.8) & ~plum & ~brown
        return {'plum': plum, 'brown': brown, 'dark': dark}

    for view, _ in VIEWS:
        path = SOURCES / 'walk-recolor' / f'{view}.png'
        if not path.exists():
            continue
        raw = np.array(Image.open(path).convert('RGB')).astype('int16')
        r, g, b = raw[:, :, 0], raw[:, :, 1], raw[:, :, 2]
        pink = (r >= 180) & (b >= 145) & (r-g > 16) & (b-g > 8)
        rgba = np.dstack((raw.astype('uint8'), np.where(pink, 0, 255).astype('uint8')))
        rgba[pink, :3] = 0
        image = Image.fromarray(rgba)
        cells = []
        for i in range(8):
            cell = image.crop((round(i % 4 * image.width / 4), round(i // 4 * image.height / 2),
                               round((i % 4 + 1) * image.width / 4), round((i // 4 + 1) * image.height / 2)))
            a = np.array(cell)
            labels, _ = ndimage.label(a[:, :, 3] > 0, structure=np.ones((3, 3)))
            sizes = np.bincount(labels.ravel())
            small = sizes < 30
            small[0] = False
            a[small[labels]] = 0
            cells.append(Image.fromarray(a))
        first = cells[0].getbbox()
        scale = 400 / (first[3] - first[1])
        xoffset = 320 - (first[0] + first[2]) / 2 * scale
        idle = np.array(Image.open(SOURCES / view / 'shot/01.png').convert('RGBA'))
        palette = np.unique(idle[idle[:, :, 3] > 200, :3], axis=0)
        lookup = cKDTree(palette.astype(float))
        # Match each material separately: cape shadows must not select boot browns.
        reference = Image.new('RGBA', (640, 560))
        reference.alpha_composite(cells[0].resize((round(cells[0].width * scale), round(cells[0].height * scale)),
                                  Image.Resampling.NEAREST),
                                  (round(xoffset), 480 - round(first[3] * scale)))
        ref = np.array(reference)
        ref_masks = materials(ref[:, :, :3].astype(float))
        idle_masks = materials(idle[:, :, :3].astype(float))
        ref_body = (ref[:, :, 3] > 200) & (np.indices(ref.shape[:2])[0] >= 180)
        idle_body = (idle[:, :, 3] > 200) & (np.indices(idle.shape[:2])[0] >= 36)
        ramps = {}
        for material in ref_masks:
            old = ref[:, :, :3][ref_masks[material] & ref_body].astype(float)
            desired = idle[:, :, :3][idle_masks[material] & idle_body].astype(float)
            if len(old) < 8 or len(desired) < 8:
                continue
            q = [0, 5, 20, 50, 80, 95, 100]
            old_q, new_q = np.percentile(old, q, axis=0), np.percentile(desired, q, axis=0)
            colours = np.unique(desired, axis=0).astype('uint8')
            ramps[material] = (old_q, new_q, colours, cKDTree(colours.astype(float)))
        for i, cell in enumerate(cells):
            bounds = cell.getbbox()
            frame = Image.new('RGBA', (640, 560))
            frame.alpha_composite(cell.resize((round(cell.width * scale), round(cell.height * scale)),
                                  Image.Resampling.NEAREST),
                                  (round(xoffset), 480 - round(bounds[3] * scale)))
            a = np.array(frame)
            opaque = a[:, :, 3] > 0
            rgb = a[:, :, :3].astype(float)
            masks = materials(rgb)
            _, nearest = lookup.query(a[opaque, :3].astype(float))
            a[opaque, :3] = palette[nearest]
            for material, (old_q, new_q, colours, material_lookup) in ramps.items():
                mask = masks[material] & opaque & (np.indices(a.shape[:2])[0] >= 180)
                values = rgb[mask].copy()
                for channel in range(3):
                    x = old_q[:, channel]
                    keep = np.concatenate(([True], np.diff(x) > 0))
                    values[:, channel] = np.interp(values[:, channel], x[keep], new_q[keep, channel])
                _, nearest = material_lookup.query(values)
                a[mask, :3] = colours[nearest]
            Image.fromarray(a).save(SOURCES / view / 'walk' / f'{i+1:02}.png', optimize=True)
    manifest_path = SOURCES / 'provenance.json'
    manifest = json.loads(manifest_path.read_text())
    manifest['walkPaletteVersion'] = PALETTE_VERSION
    manifest['walkRecolorSources'] = {view: f'walk-recolor/{view}.png' for view, _ in VIEWS}
    manifest['walkRGBPalette'] = 'Current per-direction shot idle, with separate charcoal, plum and brown shade ramps.'
    manifest_path.write_text(json.dumps(manifest, indent=2))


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
import_recolored_walk()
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
    entries[direction] = {'src': f'{path}?v={PALETTE_VERSION}', 'displaySize': {'width': 144, 'height': 112},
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
