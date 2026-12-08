"""Register approved front/rear sword poses by their planted right foot.

Coordinates refer to Skeleton's padded 288x224 runtime frames. The front
right foot is on the viewer's left; the rear right foot is on the right.
Only whole-frame integer translations are applied; artwork is not resampled.
"""
from PIL import Image

FEET = (75, 160, 215, 200)
CONTACT_HEIGHT = 12


def support_anchor(frame, direction):
    if direction not in ('down', 'up'):
        raise ValueError(f'Unsupported Skeleton foot direction: {direction}')
    alpha = frame.getchannel('A')
    bounds = alpha.crop(FEET).getbbox()
    if bounds is None:
        raise ValueError('Skeleton pose has no feet in the support region')
    bottom = FEET[1] + bounds[3]
    top = bottom - CONTACT_HEIGHT
    occupied = [x for x in range(FEET[0], FEET[2])
                if alpha.crop((x, top, x + 1, bottom)).getbbox()]
    groups = []
    for x in occupied:
        if groups and groups[-1][-1] + 1 == x:
            groups[-1].append(x)
        else:
            groups.append([x])
    groups = [group for group in groups if len(group) >= 3]
    if not groups:
        raise ValueError('Skeleton pose has no identifiable support foot')
    group = groups[0] if direction == 'down' else groups[-1]
    contact = alpha.crop((group[0], top, group[-1] + 1, bottom)).getbbox()
    return (group[0] + group[-1] + 1) // 2, top + contact[3]


def anchored_attack(frames, standing, direction):
    target_x, target_y = support_anchor(standing, direction)
    result = []
    for frame in frames:
        x, y = support_anchor(frame, direction)
        dx, dy = target_x - x, target_y - y
        bounds = frame.getbbox()
        if (bounds[0] + dx < 0 or bounds[2] + dx > frame.width
                or bounds[1] + dy < 0 or bounds[3] + dy > frame.height):
            raise ValueError('Registering Skeleton attack would clip the artwork')
        registered = Image.new('RGBA', frame.size)
        registered.paste(frame, (dx, dy))
        result.append(registered)
    return result
