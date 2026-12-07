"""Pack three generated wooden floor variants at the existing terrain resolution."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = Image.open(root / 'assets/homm2/sources/wooden-floor.png').convert('RGB')
atlas = Image.new('RGB', (144, 48))
for column in range(3):
    tile = source.crop((round(column*source.width/3), 0,
                        round((column+1)*source.width/3), source.height))
    atlas.paste(tile.resize((48, 48), Image.Resampling.NEAREST), (column*48, 0))
atlas.save(root / 'assets/map-editor/terrain/wooden-floor.png', optimize=True)
