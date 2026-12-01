"""Pack generated directional animations at 2x resolution, retaining original side idles."""
from pathlib import Path
from statistics import median
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
# Black wolves use ordinary wolf frames with a rendering palette; their old
# generated source/atlas remain archived, but are no longer used by the game.
for name, threshold in [('dragon-turtle', 128), ('hill-giant', 128), ('lake-spirit', 200)]:
    source = Image.open(ROOT / f'assets/homm2/sources/{name}-animation-source.png').convert('RGBA')
    source.putalpha(source.getchannel('A').point(lambda alpha: 255 if alpha >= threshold else 0))
    alpha = source.getchannel('A')
    bands, start = [], None
    for y in range(source.height + 1):
        occupied = y < source.height and alpha.crop((0, y, source.width, y + 1)).getbbox() is not None
        if occupied and start is None:
            start = y
        elif not occupied and start is not None:
            if y - start > 20:
                bands.append((start, y))
            start = None
    assert len(bands) == 7, (name, bands)
    cells = []
    for top, bottom in bands:
        for col in range(4):
            cell = source.crop((round(col * source.width / 4), top, round((col + 1) * source.width / 4), bottom))
            box = cell.getbbox()
            cells.append(cell.crop(box) if box else None)

    original = Image.open(ROOT / f'assets/map-editor/mobs/{name}.png').convert('RGBA')
    frame_width, frame_height = original.width * 2, original.height * 2
    original_box = original.getbbox()
    target_height = (original_box[3] - original_box[1]) * 2
    # Fixed scales per creature keep its height and proportions stable across poses.
    natural_scale = target_height / median(cell.height for cell in cells[:4])
    scale_x = min(natural_scale, (frame_width - 6) / max(cell.width for cell in cells if cell))
    scale_y = min(natural_scale, (frame_height - 16) / max(cell.height for cell in cells if cell))
    sheet = Image.new('RGBA', (frame_width * 4, frame_height * 7))
    for row in range(7):
        row_cells = cells[row * 4:row * 4 + 4]
        baseline = max(cell.height for cell in row_cells if cell)
        for col, cell in enumerate(row_cells):
            if cell is None or row == 6 and col in [0, 3]:
                continue
            width, height = round(cell.width * scale_x), round(cell.height * scale_y)
            frame = cell.resize((width, height), Image.Resampling.NEAREST)
            # Row-level grounding retains the changing foot positions of the walk cycle.
            y = row * frame_height + original_box[3] * 2 - round(baseline * scale_y)
            sheet.alpha_composite(frame, (col * frame_width + (frame_width - width) // 2, y))
    # Same visible pixels, pose, scale and baseline as before the animation update.
    sheet.paste(original.resize((frame_width, frame_height), Image.Resampling.NEAREST), (0, 6 * frame_height))
    sheet.save(ROOT / f'assets/homm2/animations/{name}.png', optimize=True)
    print(name, 'walk height', round(cells[0].height * scale_y / 2))
