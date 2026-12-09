"""Regression checks for the generated wolf's opaque near-white matte."""
import unittest
import numpy as np
from PIL import Image,ImageDraw
from black_wolf_matte import clear_matte


class BlackWolfMatteTests(unittest.TestCase):
    def scene(self):
        image=Image.new('RGB',(64,64),'#FFD1E4')
        draw=ImageDraw.Draw(image)
        draw.rectangle((9,9,54,54),fill=(255,253,254))
        draw.rectangle((10,10,53,53),fill=(30,38,60))
        return image

    def test_exterior_near_white_clears_without_erasing_dark_fur_or_teeth(self):
        image=self.scene();draw=ImageDraw.Draw(image)
        draw.rectangle((37,32,45,39),fill=(150,20,25))
        draw.rectangle((39,29,41,33),fill=(245,242,232))
        result=clear_matte(image,0)
        self.assertEqual(result.getpixel((9,20)),(0,0,0,0))
        self.assertEqual(result.getpixel((0,0)),(0,0,0,0))
        self.assertEqual(result.getpixel((20,20)),(30,38,60,255))
        self.assertEqual(result.getpixel((40,30)),(245,242,232,255))
        self.assertEqual(result.getpixel((40,35)),(150,20,25,255))

    def test_enclosed_pale_speck_becomes_fur_without_a_transparent_hole(self):
        image=self.scene();image.putpixel((20,20),(255,250,253))
        result=clear_matte(image,2)
        self.assertEqual(result.getpixel((20,20)),(30,38,60,255))
        p=np.array(result)
        self.assertFalse(((p[:,:,:3].min(axis=2)>=155)&(p[:,:,3]>0)).any())

    def test_rear_view_does_not_protect_fringe_as_a_false_mouth(self):
        image=self.scene();image.putpixel((10,20),(150,30,40))
        result=clear_matte(image,2)
        self.assertEqual(result.getpixel((9,20)),(0,0,0,0))


if __name__=='__main__':unittest.main()
