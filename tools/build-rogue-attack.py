"""Pack prepared Rogue poses without fitting or moving their silhouettes.

The prepared sources retain the published body/hand/foot coordinates, with only
blue trousers and longer, slimmer dagger blades. Earlier high-resolution art in
sources/ remains reference material; it is not refitted into these animations.
Run with Python and Pillow. build-rogue-idle.py calls the same packer.
"""
from pathlib import Path
import argparse
import json
from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--review-dir', type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
art = root / 'assets/homm2'
W, H = 288, 224
atlas = Image.open(art/'sources/rogue-poses-source.png').convert('RGBA')
death = Image.open(art/'sources/rogue-death-source.png').convert('RGBA')
if atlas.size != (W*8, H*7) or death.size != (W*8, H*3):
    raise ValueError('Unexpected prepared Rogue atlas layout')


def frame(image, index):
    x, y = index % 8 * W, index // 8 * H
    return image.crop((x, y, x + W, y + H))


for direction in range(3):
    idle = frame(atlas, 48+direction)
    for candidate in [frame(atlas, direction*8), frame(atlas, 24+direction*8),
                      frame(atlas, 31+direction*8), frame(death, direction*8)]:
        if candidate.tobytes() != idle.tobytes():
            raise ValueError(f'Rogue direction {direction}: mismatched resting stance')

atlas.save(art/'animations/rogue.png', optimize=True)
death.save(art/'deaths/rogue.png', optimize=True)
for direction, name in enumerate(['right', 'down', 'up']):
    frame(death, direction*8+7).save(art/f'corpses/rogue-{name}.png', optimize=True)
frame(atlas,48).crop((72,26,216,198)).save(root/'assets/map-editor/mobs/rogue.png', optimize=True)

if args.review_dir:
    args.review_dir.mkdir(parents=True, exist_ok=True)
    still = Image.new('RGBA',(W*3,H),'#303642')
    for direction in range(3):still.alpha_composite(frame(atlas,48+direction),(direction*W,0))
    still.save(args.review_dir/'idle.png')
    for column in range(8):
        review = Image.new('RGBA',(W*3,H),'#303642')
        for direction in range(3):
            review.alpha_composite(frame(atlas,24+direction*8+column),(direction*W,0))
        review.save(args.review_dir/f'{column:02}.png')
    (args.review_dir/'layout.json').write_text(json.dumps({
        'frame':[W,H], 'viewport':[72,26], 'idle':[48,49,50],
        'walk':[[1,2,3,4,5,6],[9,10,11,12,13,14],[17,18,19,20,21,22]],
        'attack':[24,32,40], 'stepDuration':360, 'attackDuration':920
    },indent=2))
print('Packed updated Rogue details; all prepared pose coordinates retained.')
