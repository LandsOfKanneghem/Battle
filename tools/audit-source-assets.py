"""Rebuild into a temporary directory and compare actual runtime artwork.

Run with Pillow installed: python tools/audit-source-assets.py
No game assets are overwritten. Documentation preview sheets are not runtime art.
"""
from contextlib import redirect_stdout
from hashlib import sha256
from io import StringIO
from pathlib import Path
import runpy
import shutil
from tempfile import TemporaryDirectory
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/homm2'
SOURCES = ART / 'sources'
BUILDERS = [
    'build-homm2-assets.py', 'build-wolf-animation.py',
    'build-creature-animations.py',
    'build-shadow-waist-animation.py', 'build-ghost-monk-assets.py',
    'build-giant-toad-animation.py', 'build-creature-deaths.py',
    'build-skeleton-assets.py', 'build-specter-assets.py', 'build-zombie-assets.py', 'build-vampire-assets.py', 'build-vision-assets.py', 'build-black-wolf-assets.py',
]


def signature(path):
    with Image.open(path) as image:
        rgba = image.convert('RGBA')
        # Ignore invisible RGB stored under fully transparent pixels.
        visible = Image.alpha_composite(Image.new('RGBA', rgba.size), rgba)
        return rgba.size, sha256(visible.tobytes()).digest()


def audit_builder(name, destination):
    inputs, outputs = set(), {}
    original_open, original_save, original_copy = Image.open, Image.Image.save, shutil.copyfile

    def open_image(fp, *args, **kwargs):
        if isinstance(fp, (str, Path)):
            path = Path(fp).resolve()
            if path.is_relative_to(SOURCES):
                inputs.add(path)
        return original_open(fp, *args, **kwargs)

    def redirect(path):
        path = Path(path).resolve()
        target = destination / path.relative_to(ROOT)
        target.parent.mkdir(parents=True, exist_ok=True)
        outputs[path] = target
        return target

    def save_image(image, fp, *args, **kwargs):
        return original_save(image, redirect(fp), *args, **kwargs)

    def copy_file(src, dst, *args, **kwargs):
        path = Path(src).resolve()
        if path.is_relative_to(SOURCES):
            inputs.add(path)
        return original_copy(src, redirect(dst), *args, **kwargs)

    try:
        Image.open, Image.Image.save, shutil.copyfile = open_image, save_image, copy_file
        with redirect_stdout(StringIO()):
            runpy.run_path(str(ROOT / 'tools' / name), run_name='__main__')
    finally:
        Image.open, Image.Image.save, shutil.copyfile = original_open, original_save, original_copy

    runtime = {path: temp for path, temp in outputs.items()
               if path.is_relative_to(ROOT / 'assets') and not path.is_relative_to(SOURCES)}
    different = [str(path.relative_to(ROOT)) for path, temp in runtime.items()
                 if not path.exists() or signature(path) != signature(temp)]
    print(f'{name}: {len(inputs)} source inputs; {len(runtime)} runtime outputs; '
          f'{len(different)} mismatches', flush=True)
    for path in different:
        print(f'  DIFFERENT: {path}')
    return inputs, different


def main():
    inputs, different = set(), []
    with TemporaryDirectory(prefix='source-assets-audit-') as directory:
        for builder in BUILDERS:
            used, mismatches = audit_builder(builder, Path(directory) / builder)
            inputs.update(used)
            different.extend(mismatches)

    files = {path for path in SOURCES.rglob('*') if path.is_file()}
    unused = files - inputs
    current = {}
    for folder in ['portraits', 'spells', 'states', 'resistances', 'ui', 'animations', 'deaths', 'corpses']:
        for path in (ART / folder).glob('*.png'):
            current[signature(path)] = path
    duplicates = [(path, current[signature(path)]) for path in sorted(files)
                  if path.suffix == '.png' and signature(path) in current]
    for path in sorted(unused):
        print(f'UNREAD SOURCE: {path.relative_to(ROOT)}')
    for source, target in duplicates:
        print(f'DUPLICATE: {source.relative_to(ROOT)} = {target.relative_to(ROOT)}')
    print(f'{len(files)} source files; {len(unused)} unread; {len(duplicates)} complete duplicates; '
          f'{len(different)} mismatched runtime outputs')
    return 1 if unused or duplicates or different else 0


if __name__ == '__main__':
    raise SystemExit(main())
