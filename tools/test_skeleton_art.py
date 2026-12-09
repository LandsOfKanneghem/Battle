"""Run: python tools/test_skeleton_art.py (Pillow required)."""
from pathlib import Path
import re
import unittest
from PIL import Image
from zombie_matte import remove_pink_matte

ROOT = Path(__file__).resolve().parents[1]


class SkeletonArtTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        template = (ROOT/'data/creatures/skeleton.js').read_text()
        path = re.search(r"spriteSheet: '([^']+)'", template).group(1)
        cls.atlas = Image.open(ROOT/path).convert('RGBA')

    def frame(self, index):
        return self.atlas.crop((index%8*288, index//8*224,
                                (index%8+1)*288, (index//8+1)*224))

    def test_attack_starts_with_the_actual_idle_drawing(self):
        self.assertEqual(self.frame(24).tobytes(), self.frame(48).tobytes())

    def test_redrawn_phases_retain_source_colours_without_palette_filters(self):
        source = remove_pink_matte(Image.open(ROOT/'assets/homm2/sources/skeleton/attack.png'))
        phases = []
        for column in range(1, 8):
            raw = source.crop((column*352, 0, (column+1)*352, 352))
            raw = raw.resize((242, 242), Image.Resampling.NEAREST)
            # Compare visible artwork in its local bounds, independently of
            # atlas padding. Both its silhouette and all colours must survive.
            rendered = self.frame(24+column)
            self.assertEqual(raw.crop(raw.getbbox()).tobytes(),
                             rendered.crop(rendered.getbbox()).tobytes(), column)
            phases.append(rendered.tobytes())
        self.assertEqual(len(set(phases)), 7)


if __name__ == '__main__':
    unittest.main()
