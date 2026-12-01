"""Export the approved dark-blue Specter atlas without changing its layout or body scale."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
FRAME = (240, 240)
VIEWPORT = (48, 34)
BODY_SIZE = (144, 172)

# This is the final recolored artwork, with the wide aura and baked hand flashes.
# Earlier pose/idle sources remain archived alongside it.
source = Image.open(ROOT / 'assets/homm2/sources/specter-dark-blue-atlas-source.png').convert('RGBA')
assert abs(source.width / source.height - 4 / 7) < .001
sheet = Image.new('RGBA', (FRAME[0] * 4, FRAME[1] * 7))
for index in range(27):
    col, row = index % 4, index // 4
    cell = source.crop((round(col * source.width / 4), round(row * source.height / 7),
        round((col + 1) * source.width / 4), round((row + 1) * source.height / 7)))
    if cell.size != FRAME:
        cell = cell.resize(FRAME, Image.Resampling.LANCZOS)
    sheet.paste(cell, (col * FRAME[0], row * FRAME[1]))
sheet.save(ROOT / 'assets/homm2/animations/specter-blue.png', optimize=True)

# Battle's static fallback and the editor use the same resting pose as the atlas.
x, y = VIEWPORT[0], 6 * FRAME[1] + VIEWPORT[1]
idle = sheet.crop((x, y, x + BODY_SIZE[0], y + BODY_SIZE[1]))
idle.save(ROOT / 'assets/map-editor/mobs/specter-blue.png', optimize=True)
