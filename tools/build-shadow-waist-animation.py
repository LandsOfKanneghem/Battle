"""Derive Shadow's static fallback from its authoritative 70% alpha atlas."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
# Alpha is already baked into the approved atlas: do not add a global opacity/filter.
# Use the existing packed atlas directly instead of keeping a byte-identical copy.
source = ROOT / 'assets/homm2/animations/shadow-waist-red-070-8.png'
sheet = Image.open(source).convert('RGBA')
assert sheet.size == (1280, 2560)

# The editor and static fallback use the exact same resting pose as the animation.
# Preserve the existing body size, waist anchor, viewport and portrait.
idle = sheet.crop((60, 6 * 256 + 42, 260, 6 * 256 + 214))
idle.save(ROOT / 'assets/map-editor/mobs/shadow-waist-070.png', optimize=True)
