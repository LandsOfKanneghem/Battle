"""Pack walking/attack frames and dedicated idle poses into a 72x86 atlas."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
source = Image.open(ROOT / 'assets/homm2/sources/wolf-animation-source.png').convert('RGBA')
# The generator leaves a near-transparent matte. Remove it before cropping so
# it cannot appear in the yellow silhouette outline or darken the terrain.
source.putalpha(source.getchannel('A').point(lambda alpha: 255 if alpha >= 128 else 0))
sheet = Image.new('RGBA', (72 * 4, 86 * 7))
bands = [(0, 280), (280, 540), (540, 790), (790, 1020), (1020, 1280), (1280, 1536)]
scale = 72 / 256
for row, (top, bottom) in enumerate(bands):
    frames = [source.crop((col * 256, top, (col + 1) * 256, bottom)) for col in range(4)]
    baseline = max(frame.getbbox()[3] for frame in frames)
    for col, frame in enumerate(frames):
        # A shared scale and baseline per row preserve body size and gait.
        frame = frame.resize((72, round(frame.height * scale)), Image.Resampling.NEAREST)
        sheet.alpha_composite(frame, (col * 72, row * 86 + 81 - round(baseline * scale)))

# Frame 24 is the original standing artwork, copied pixel for pixel. The
# existing left-facing transform mirrors this same pose without repainting it.
original = Image.open(ROOT / 'assets/map-editor/mobs/wolf.png').convert('RGBA')
assert original.size == (72, 86)
sheet.paste(original, (0, 6 * 86))

# Frames 25/26 are actual planted-foot idle poses, not frozen walking frames.
idle = Image.open(ROOT / 'assets/homm2/sources/wolf-idle-source.png').convert('RGBA')
idle.putalpha(idle.getchannel('A').point(lambda alpha: 255 if alpha >= 128 else 0))
half = idle.width // 2
poses = [idle.crop((col * half, 0, (col + 1) * half, idle.height)) for col in range(2)]
poses = [pose.crop(pose.getbbox()) for pose in poses]
idle_scale = 50 / max(pose.height for pose in poses)
# The front-facing resting wolf bares its teeth, matching the original side
# pose. Keep its existing footprint and leave the rear-facing artwork intact.
front = Image.open(ROOT / 'assets/homm2/sources/wolf-front-idle-snarl-source.png').convert('RGBA')
front.putalpha(front.getchannel('A').point(lambda alpha: 255 if alpha >= 128 else 0))
front = front.crop(front.getbbox())
for col, pose in enumerate(poses, 1):
    size = (round(pose.width * idle_scale), round(pose.height * idle_scale))
    pose = (front if col == 1 else pose).resize(size, Image.Resampling.NEAREST)
    sheet.alpha_composite(pose, (col * 72 + (72 - pose.width) // 2, 6 * 86 + 81 - pose.height))
assert sheet.crop((0, 6 * 86, 72, 7 * 86)).tobytes() == original.tobytes()
sheet.save(ROOT / 'assets/homm2/animations/wolf.png', optimize=True)

# Export the experimental front idle directly from the detailed source, rather
# than enlarging the 27x50 image already packed into the low-resolution atlas.
front_2x = front.resize((54, 100), Image.Resampling.NEAREST)
high_resolution = Image.new('RGBA', (144, 172))
# Double the original placement (x=22, y=31) so the displayed pose does not move.
high_resolution.alpha_composite(front_2x, (44, 62))
high_resolution.save(ROOT / 'assets/homm2/animations/wolf-front-idle-2x.png', optimize=True)
