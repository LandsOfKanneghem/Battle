"""Shared portrait overrides: approved artwork with a dark navy gradient backdrop.

Only crops, nearest-neighbor sizing and palette encoding happen here. Character
and background edits were authored together in the generated source sheets.
"""
from functools import lru_cache
from pathlib import Path
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / 'assets/homm2/sources/portrait-backgrounds'


@lru_cache(maxsize=1)
def manifest():
    return json.loads((SOURCES / 'manifest.json').read_text())


@lru_cache(maxsize=3)
def sheet(name):
    with Image.open(SOURCES / name) as image:
        return image.convert('RGB')


def portrait_image(name, fallback=None):
    entry = manifest().get(name)
    if entry is None:
        if fallback is None:
            raise KeyError(f'No portrait artwork for {name}')
        return fallback
    image = sheet(entry['sheet'])
    if 'column' in entry:
        column, row = entry['column'], entry['row']
        # Exclude the atlas separator lines; they are not portrait frames.
        box = (round(column * image.width / 3) + 2,
               round(row * image.height / 3) + 2,
               round((column + 1) * image.width / 3) - 2,
               round((row + 1) * image.height / 3) - 2)
        image = image.crop(box)
    return image.resize(tuple(entry['size']), Image.Resampling.NEAREST).quantize(
        colors=256, method=Image.Quantize.MEDIANCUT)


def build_all():
    destination = ROOT / 'assets/homm2/portraits'
    destination.mkdir(parents=True, exist_ok=True)
    for name in manifest():
        portrait_image(name).save(destination / f'{name}.png', optimize=True)
    return len(manifest())
