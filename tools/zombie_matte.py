"""Remove only the light-pink source matte; black artwork stays opaque."""
import numpy as np
from PIL import Image


def pink_background(rgb):
    # Signed arithmetic is essential: uint8 channel differences wrap around.
    p = np.asarray(rgb, dtype=np.int16)
    r, g, b = p[..., 0], p[..., 1], p[..., 2]
    # Allow small variations from the nominal #FFD1E4 generated background.
    # Zombie skin is cool lilac (blue >= red); cloth/boots never meet this key.
    # Pink has red > blue > green, including pale antialiased edge variants.
    # Brown boots have blue < green; lilac skin has blue >= red. Dark neutral
    # artwork never matches this light-pink key.
    return ((r >= 80) & (r - g >= 5) & (r - b >= 3) & (b - g >= 2))


def remove_pink_matte(image):
    """Clear the shared pink preview matte without keying any dark artwork."""
    pixels = np.array(image.convert('RGBA'))
    pixels[pink_background(pixels[:, :, :3])] = 0
    return Image.fromarray(pixels)
