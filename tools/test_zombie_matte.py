"""Regression: connected-to-background black shadows are NOT transparency."""
import unittest
import numpy as np
from zombie_matte import pink_background


class ZombieMatteTests(unittest.TestCase):
    def test_dark_body_parts_and_skin_stay_opaque(self):
        colors = np.array([[[0, 0, 0], [12, 10, 15], [6, 15, 40],
                            [77, 41, 22], [198, 142, 20], [160, 148, 192],
                            [225, 214, 240], [212, 182, 239],
                            [255, 255, 255]]], dtype=np.uint8)
        self.assertFalse(pink_background(colors).any())

    def test_light_pink_key_and_small_source_variations(self):
        colors = np.array([[[255, 209, 228], [252, 205, 225],
                            [255, 196, 220], [128, 104, 114],
                            [246, 229, 236]]], dtype=np.uint8)
        self.assertTrue(pink_background(colors).all())

    def test_black_shadow_touching_exterior_remains_solid_on_white(self):
        # A boot and dark waistband can touch the exterior of the silhouette.
        image = np.full((5, 5, 3), [255, 209, 228], dtype=np.uint8)
        image[1:4, 1:4] = [8, 8, 10]
        alpha = ~pink_background(image)
        composite = np.where(alpha[..., None], image, 255)
        self.assertEqual(int(alpha.sum()), 9)
        self.assertTrue((composite[1:4, 1:4] == [8, 8, 10]).all())


if __name__ == '__main__':
    unittest.main()
