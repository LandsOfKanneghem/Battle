"""Run: python tools/test_skeleton_colours.py (Pillow required)."""
from pathlib import Path
import unittest
from PIL import Image, ImageDraw
from skeleton_colours import stable_side_attack, region_points, lightness, bone_pixel, LEGS

ROOT = Path(__file__).resolve().parents[1]


class SkeletonColourTests(unittest.TestCase):
    def test_upper_body_lighting_cannot_recolour_planted_feet(self):
        frames = []
        for i in range(8):
            image = Image.new('RGBA', (288, 224))
            draw = ImageDraw.Draw(image)
            draw.rectangle((157, 50, 165, 58), fill=(200, 185, 170, 255))
            draw.rectangle((145, 90, 150, 100), fill=(130, 115, 100, 255))
            draw.rectangle((205, 95, 205 + i, 110), fill=(90 + 15 * i, 80 + 15 * i, 70 + 15 * i, 255))
            draw.rectangle((110, 178, 116, 183), fill=(170 - 7 * i, 150 - 6 * i, 130 - 5 * i, 255))
            draw.point((109, 178), fill=(15, 15, 15, 255))
            draw.rectangle((225, 75, 235, 77), fill=(150, 150, 160, 255))
            draw.rectangle((219, 75, 223, 77), fill=(130, 75, 40, 255))
            frames.append(image)
        result = stable_side_attack(frames, frames[0])
        for before, after in zip(frames, result):
            self.assertEqual(after.getchannel('A').tobytes(), before.getchannel('A').tobytes())
            self.assertEqual(after.getpixel((113, 180)), result[0].getpixel((113, 180)))
            for point in [(109, 178), (230, 76), (221, 76)]:
                self.assertEqual(after.getpixel(point), before.getpixel(point))

    def test_real_poses_keep_shapes_and_have_stable_local_colours(self):
        idle = Image.open(ROOT/'assets/homm2/sources/skeleton/idle.png').convert('RGBA')
        attack = Image.open(ROOT/'assets/homm2/sources/skeleton/attack.png').convert('RGBA')
        reference = Image.new('RGBA', (288, 224))
        reference.alpha_composite(idle.crop((0, 0, 256, 256)).resize((176, 176), Image.Resampling.NEAREST), (56, 23))
        frames = []
        for i in range(8):
            frame = Image.new('RGBA', (288, 224))
            frame.alpha_composite(attack.crop((i*352, 0, (i+1)*352, 352)).resize((242, 242), Image.Resampling.NEAREST), (23, -19))
            frames.append(frame)
        result = stable_side_attack(frames, reference)
        levels = {key: [] for key in ('head', 'chest', 'arms')}
        reference_points = region_points(reference, 0)
        reference_levels = {key: sum(lightness(reference.getpixel(p)) for p in reference_points[key])
                            / len(reference_points[key]) for key in levels}
        for i, (before, after) in enumerate(zip(frames, result)):
            self.assertEqual(after.getchannel('A').tobytes(), before.getchannel('A').tobytes())
            points = region_points(before, i)
            for key in levels:
                levels[key].append(sum(lightness(after.getpixel(p)) for p in points[key]) / len(points[key]))
            for y in range(224):
                for x in range(288):
                    r, g, b, a = before.getpixel((x, y))
                    if a and ((max(r, g, b) <= 45) or (b > r + 3 and b > g and b > 80)):
                        self.assertEqual(after.getpixel((x, y)), (r, g, b, a), (i, x, y))
        for key, values in levels.items():
            self.assertLess(max(values) - min(values), 1.0, (key, values))
            for value in values:
                self.assertLess(abs(value - reference_levels[key]), 1.0, (key, value, reference_levels[key]))
        stable_count = 0
        for y in range(LEGS[1], LEGS[3]):
            for x in range(LEGS[0], LEGS[2]):
                # Compare exposed bone shared by all poses, excluding the sword
                # when it passes in front of this region during recovery.
                if all(bone_pixel(frame.getpixel((x, y))) for frame in frames):
                    colours = [frame.getpixel((x, y)) for frame in result]
                    self.assertTrue(all(c == colours[0] for c in colours), (x, y, colours))
                    stable_count += 1
        self.assertGreater(stable_count, 500)


if __name__ == '__main__':
    unittest.main()
