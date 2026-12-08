"""Palette encoding for Skeleton artwork, independent of atlas packing.

Side attacks match skull, chest, arms and legs independently. The planted legs
reuse one shade field so changing the upper-body pose cannot relight the feet.
Only RGB is encoded; the authored alpha, pose and weapon pixels are retained.
"""
from collections import deque


def bone_pixel(color):
    r, g, b, a = color
    return (a == 255 and r > 65 and r >= g >= b and r - b >= 5
            and r - g <= 38 and g - b <= 38 and not (r > g * 1.35 and g > b * 1.25))


def pixel_colors(image):
    pixels = image.load()
    return [pixels[x, y] for y in range(image.height) for x in range(image.width)]


def lightness(color):
    r, g, b = color[:3]
    return round(.2126 * r + .7152 * g + .0722 * b)


def bone_palette(image):
    palette = [color[:3] for color in pixel_colors(image) if bone_pixel(color)]
    if not palette:
        raise ValueError('Missing reference bone palette')
    return sorted(palette, key=lightness)


def tone_lookup(colors, palette):
    histogram = [0] * 256
    for color in colors:
        histogram[lightness(color)] += 1
    total = sum(histogram)
    if not total:
        raise ValueError('Missing animated bone pixels')
    lookup = []
    count = 0
    for amount in histogram:
        percentile = (count + amount / 2) / total
        count += amount
        lookup.append(palette[min(len(palette) - 1, int(percentile * len(palette)))])
    return lookup


def encode_bone_palette(image, palette):
    # Retain the existing rear-walk encoding; the side attack uses regions below.
    pixels = pixel_colors(image)
    lookup = tone_lookup([color for color in pixels if bone_pixel(color)], palette)
    result = image.copy()
    result.putdata([(*lookup[lightness(color)], color[3]) if bone_pixel(color) else color for color in pixels])
    return result


# Native 288x224 atlas coordinates of the existing eight approved side poses.
# Weapon/hand movement above the crown must not become the skull's light sample.
HEADS = [(154, 33, 185, 69), (143, 30, 176, 66), (145, 43, 177, 78), (151, 46, 183, 83),
         (158, 42, 192, 79), (160, 50, 194, 88), (152, 39, 188, 77), (151, 35, 184, 72)]
CHESTS = [(127, 64, 165, 112), (124, 62, 163, 109), (139, 75, 171, 113), (133, 77, 165, 116),
          (121, 71, 159, 115), (125, 79, 163, 122), (125, 70, 165, 116), (133, 66, 170, 114)]
LEGS = (80, 125, 190, 195)


def inside(x, y, box):
    return box[0] <= x < box[2] and box[1] <= y < box[3]


def leg_pixel(color):
    r, g, b, a = color
    # The anatomical leg region can contain neutral-grey bone shades, too.
    return a == 255 and max(r, g, b) > 45 and not (r > g * 1.35 and g > b * 1.25)


def region_points(image, index):
    pixels = image.load()
    regions = {name: [] for name in ('head', 'chest', 'arms', 'legs')}
    for y in range(image.height):
        for x in range(image.width):
            color = pixels[x, y]
            # The returning blade crosses the leg sampling rectangle in pose 6.
            # Keep its neutral/cold steel pixels out of the anatomical sample.
            if (index == 6 and 125 <= x < 220 and 117 <= y < 153
                    and color[2] >= color[0] - 5 and max(color[:3]) > 75):
                continue
            if inside(x, y, LEGS) and leg_pixel(color):
                regions['legs'].append((x, y))
            elif bone_pixel(color):
                key = 'head' if inside(x, y, HEADS[index]) else 'chest' if inside(x, y, CHESTS[index]) else 'arms'
                regions[key].append((x, y))
    return regions


def leg_shade_field(master, points, radius=4):
    """Extend the master shades only a few pixels for the source's edge jitter.
    This changes no alpha or outlines and never translates or repaints a pose.
    """
    pixels = master.load()
    field = {point: pixels[point][:3] for point in points}
    distance = {point: 0 for point in points}
    queue = deque(points)
    while queue:
        x, y = queue.popleft()
        if distance[(x, y)] >= radius:
            continue
        for point in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if not inside(*point, LEGS) or point in field:
                continue
            field[point] = field[(x, y)]
            distance[point] = distance[(x, y)] + 1
            queue.append(point)
    return field


def stable_side_attack(frames, idle):
    if len(frames) != 8 or any(frame.size != (288, 224) for frame in [idle, *frames]):
        raise ValueError('Expected eight native Skeleton side poses and idle')
    reference = region_points(idle, 0)
    pixels = idle.load()
    palettes = {}
    for key, points in reference.items():
        if not points:
            raise ValueError(f'Missing idle {key} palette')
        palettes[key] = sorted([pixels[x, y][:3] for x, y in points], key=lightness)
    results = []
    master_field = None
    for index, frame in enumerate(frames):
        source = frame.load()
        regions = region_points(frame, index)
        result = frame.copy()
        target = result.load()
        for key, points in regions.items():
            if not points:
                raise ValueError(f'Missing frame {index} {key} pixels')
            lookup = tone_lookup([source[x, y] for x, y in points], palettes[key])
            for x, y in points:
                rgb = master_field.get((x, y)) if key == 'legs' and master_field else None
                target[x, y] = (*(rgb if rgb is not None else lookup[lightness(source[x, y])]), source[x, y][3])
        if master_field is None:
            master_field = leg_shade_field(result, regions['legs'])
        results.append(result)
    return results
