"""Export the generated unlit inventory torch without its transparent margins."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = Image.open(root / 'assets/homm2/sources/consumable-torch.png').convert('RGBA')
alpha = source.getchannel('A').point(lambda value: 255 if value >= 128 else 0)
source.putalpha(alpha)
source = source.crop(alpha.getbbox())
source.thumbnail((60, 60), Image.Resampling.NEAREST)
icon = Image.new('RGBA', (64, 64))
icon.paste(source, ((64-source.width)//2, (64-source.height)//2), source.getchannel('A'))
icon.save(root / 'assets/equipment/unlit-torch.png', optimize=True)
