"""Run: python tools/test_skeleton_anchors.py (Pillow required)."""
from collections import Counter
from pathlib import Path
import re
import unittest
from PIL import Image, ImageDraw
from skeleton_anchors import anchored_attack, support_anchor
from zombie_matte import remove_pink_matte

ROOT = Path(__file__).resolve().parents[1]


class SkeletonAnchorTests(unittest.TestCase):
    def test_artwork_is_only_translated_while_the_support_stays_in_place(self):
        standing = Image.new('RGBA', (288, 224))
        draw = ImageDraw.Draw(standing)
        draw.rectangle((115, 180, 130, 188), fill=(200, 185, 170, 255))
        draw.rectangle((157, 181, 174, 189), fill=(180, 165, 150, 255))
        for direction in ('down', 'up'):
            frames = []
            for i, shift in enumerate([-13, 9, -4, 17, -8, 3, 11, -2]):
                pose = standing.copy()
                # The moving upper body's size and sword reach must not
                # influence registration of the support foot.
                d = ImageDraw.Draw(pose)
                d.rectangle((95-i*4, 35+i, 165+i*4, 100+i), fill=(190, 175, 160, 255))
                d.line((160, 50, 230+i*5, 25), fill=(160, 165, 175, 255), width=3)
                moved = Image.new('RGBA', pose.size)
                moved.paste(pose, (shift, (i % 3) - 1))
                frames.append(moved)
            result = anchored_attack(frames, standing, direction)
            anchor = support_anchor(standing, direction)
            for before, after in zip(frames, result):
                self.assertEqual(support_anchor(after, direction), anchor)
                a, b = before.getbbox(), after.getbbox()
                self.assertEqual(before.crop(a).tobytes(), after.crop(b).tobytes())
                self.assertEqual(before.crop(a).size, after.crop(b).size)

    def test_published_attack_keeps_the_same_contact_point_as_idle(self):
        template = (ROOT/'data/creatures/skeleton.js').read_text()
        path = re.search(r"spriteSheet: '([^']+)'", template).group(1)
        atlas = Image.open(ROOT/path).convert('RGBA')
        source = remove_pink_matte(Image.open(ROOT/'assets/homm2/sources/skeleton/attack.png'))
        for direction, row, idle in [('down', 1, 49), ('up', 2, 50)]:
            def frame(index):
                return atlas.crop((index%8*288, index//8*224,
                                   (index%8+1)*288, (index//8+1)*224))
            anchor = support_anchor(frame(idle), direction)
            frames = []
            for i in range(8):
                rendered = frame((row+3)*8+i)
                self.assertEqual(support_anchor(rendered, direction), anchor, (direction, i))
                # Registered poses preserve every visible source colour and
                # silhouette at the established runtime pixel scale.
                raw = source.crop((i*352, row*352, (i+1)*352, (row+1)*352))
                raw = raw.resize((242, 242), Image.Resampling.NEAREST)
                before = Counter(p for p in raw.get_flattened_data() if p[3])
                after = Counter(p for p in rendered.get_flattened_data() if p[3])
                self.assertEqual(before, after, (direction, i))
                frames.append(rendered.tobytes())
            self.assertEqual(len(set(frames)), 8)


if __name__ == '__main__':
    unittest.main()
