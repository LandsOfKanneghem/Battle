"""Crop the approved black-background status artwork into opaque runtime icons."""
from functools import lru_cache
from pathlib import Path
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / 'assets/homm2/sources/state-backgrounds'

@lru_cache(maxsize=1)
def manifest():
    return json.loads((SOURCES / 'manifest.json').read_text())

@lru_cache(maxsize=3)
def sheet(name):
    return Image.open(SOURCES / name).convert('RGB')

def state_image(name, fallback=None):
    entry = manifest().get(name)
    if entry is None:
        return fallback
    image = sheet(entry['sheet'])
    if 'column' in entry:
        x, y = entry['column'], entry['row']
        image = image.crop((round(x*image.width/4), round(y*image.height/4),
                            round((x+1)*image.width/4), round((y+1)*image.height/4)))
    return image.resize((64,64), Image.Resampling.NEAREST)

if __name__ == '__main__':
    for name in manifest():
        state_image(name).save(ROOT / f'assets/homm2/states/{name}.png', optimize=True)
    print(f'Exported {len(manifest())} opaque black-background icons.')
