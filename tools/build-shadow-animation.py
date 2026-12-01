"""Prepare the approved blue-aura Shadow and its soft-alpha 144x172 frames."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
def visible_box(image, threshold=16):
    return image.getchannel('A').point(lambda a: 255 if a >= threshold else 0).getbbox()

approved = Image.open(ROOT / 'assets/homm2/sources/shadow-blue-source.png').convert('RGBA')
approved = approved.crop(visible_box(approved, 8))
scale = min(132 / approved.width, 160 / approved.height)
approved = approved.resize((round(approved.width * scale), round(approved.height * scale)), Image.Resampling.LANCZOS)
idle = Image.new('RGBA', (144, 172))
idle.alpha_composite(approved, ((144 - approved.width) // 2, (172 - approved.height) // 2))
idle.save(ROOT / 'assets/map-editor/mobs/shadow-blue.png', optimize=True)

source = Image.open(ROOT / 'assets/homm2/sources/shadow-blue-animation-source.png').convert('RGBA')
alpha = source.getchannel('A')
bands, start = [], None
for y in range(source.height + 1):
    occupied = y < source.height and alpha.crop((0, y, source.width, y + 1)).getextrema()[1] >= 32
    if occupied and start is None:
        start = y
    elif not occupied and start is not None:
        if y - start > 20:
            bands.append((start, y))
        start = None
assert len(bands) == 7, bands
boundaries = [0] + [(bands[i - 1][1] + bands[i][0]) // 2 for i in range(1, 7)] + [source.height]
cells = []
for row in range(7):
    for col in range(4):
        cell = source.crop((round(col * source.width / 4), boundaries[row], round((col + 1) * source.width / 4), boundaries[row + 1]))
        box = visible_box(cell, 16)
        cells.append(cell.crop(box) if box else None)
scale_x = 132 / max(cell.width for cell in cells if cell)
scale_y = 160 / max(cell.height for cell in cells if cell)
sheet = Image.new('RGBA', (576, 1204))
for i, cell in enumerate(cells):
    if cell is None or i in [24, 27]:
        continue
    width, height = round(cell.width * scale_x), round(cell.height * scale_y)
    cell = cell.resize((width, height), Image.Resampling.LANCZOS)
    # Keep a soft, multilevel alpha edge; never threshold the aura into a solid outline.
    sheet.alpha_composite(cell, (i % 4 * 144 + (144 - width) // 2, i // 4 * 172 + (172 - height) // 2))
# The initial/right idle is the exact approved artwork, not a generated stride.
sheet.paste(idle, (0, 1032))
sheet.save(ROOT / 'assets/homm2/animations/shadow-blue.png', optimize=True)
