"""Copy wolf PNGs with a baked dark palette, preserving geometry and alpha.
Requires Playwright and Chromium. Original black-wolf side idle/portrait are untouched.
Canvas performs only a deterministic per-pixel recolour, never resampling frames.
"""
from pathlib import Path
import base64
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ['animations/wolf.png', 'animations/wolf-front-idle-2x.png',
           'deaths/wolf.png', 'corpses/wolf-right.png',
           'corpses/wolf-down.png', 'corpses/wolf-up.png']
RECOLOUR = '''async ({dataUrl, relative}) => {
  const image = new Image(); image.src = dataUrl; await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width; canvas.height = image.height;
  const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const r = pixels.data[i], g = pixels.data[i + 1], b = pixels.data[i + 2];
    // Preserve warm eyes/mouth. Bright grey/white fur is always recoloured:
    // the former SVG fang mask incorrectly kept isolated fur highlights white.
    const column = Math.floor((i / 4 % canvas.width) / 288);
    const alive = !relative.startsWith('corpses/') &&
      (!relative.startsWith('deaths/') || column < 5);
    if (alive && r - b > 110 && (r > g * 1.4 || g - b > 65)) continue;
    const dark = .08 * r + .24 * g + .03 * b;
    pixels.data[i] = Math.round(dark);
    pixels.data[i + 1] = Math.round(dark);
    pixels.data[i + 2] = Math.round(.09 * r + .26 * g + .04 * b);
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png').split(',')[1];
}'''

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    for relative in SOURCES:
        source = ROOT / 'assets/homm2' / relative
        destination = source.with_name(source.name.replace('wolf', 'black-wolf', 1))
        data = 'data:image/png;base64,' + base64.b64encode(source.read_bytes()).decode()
        encoded = page.evaluate(RECOLOUR, {'dataUrl': data, 'relative': relative})
        destination.write_bytes(base64.b64decode(encoded))
        print(destination.relative_to(ROOT))
    browser.close()
