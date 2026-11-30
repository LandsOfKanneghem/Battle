"""Pack the generated 4x6 sheet into aligned, transparent 72x86 game frames."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
source = Image.open(ROOT / 'assets/homm2/sources/wolf-animation-source.png').convert('RGBA')
# The generator leaves a near-transparent matte. Remove it before cropping so
# it cannot appear in the yellow silhouette outline or darken the terrain.
source.putalpha(source.getchannel('A').point(lambda alpha: 255 if alpha >= 128 else 0))
sheet = Image.new('RGBA', (72 * 4, 86 * 6))
bands = [(0, 280), (280, 540), (540, 790), (790, 1020), (1020, 1280), (1280, 1536)]
scale = 72 / 256
for row, (top, bottom) in enumerate(bands):
    frames = [source.crop((col * 256, top, (col + 1) * 256, bottom)) for col in range(4)]
    baseline = max(frame.getbbox()[3] for frame in frames)
    for col, frame in enumerate(frames):
        # A shared scale and baseline per row preserve body size and gait.
        frame = frame.resize((72, round(frame.height * scale)), Image.Resampling.NEAREST)
        sheet.alpha_composite(frame, (col * 72, row * 86 + 81 - round(baseline * scale)))
sheet.save(ROOT / 'assets/homm2/animations/wolf.png', optimize=True)
