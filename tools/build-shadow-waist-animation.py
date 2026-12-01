"""Export the approved Shadow: raised-hand red flash and 60% black-fill alpha."""
from pathlib import Path
from shutil import copyfile
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
# Alpha is already baked into the approved atlas: do not add a global opacity/filter.
# The unfiltered atlas, original attack generation and SVG colour mask remain in sources/.
source = ROOT / 'assets/homm2/sources/shadow-raised-hand-060-atlas.png'
sheet = Image.open(source).convert('RGBA')
assert sheet.size == (1280, 1792)
copyfile(source, ROOT / 'assets/homm2/animations/shadow-waist-red-060.png')

# The editor and static fallback use the exact same resting pose as the animation.
# Preserve the existing body size, waist anchor, viewport and portrait.
idle = sheet.crop((60, 6 * 256 + 42, 260, 6 * 256 + 214))
idle.save(ROOT / 'assets/map-editor/mobs/shadow-waist-060.png', optimize=True)
