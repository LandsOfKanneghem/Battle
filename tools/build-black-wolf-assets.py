"""Copy wolf PNGs using the original black-wolf side idle's fur palette.
Requires Playwright and Chromium. Original black-wolf side idle/portrait are untouched.
Canvas matches each frame's fur tones without resampling or changing alpha.
"""
from pathlib import Path
import base64
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ['animations/wolf.png', 'animations/wolf-front-idle-2x.png',
           'deaths/wolf.png', 'corpses/wolf-right.png',
           'corpses/wolf-down.png', 'corpses/wolf-up.png']
RECOLOUR = '''async ({dataUrl, referenceUrl, relative}) => {
  const image = new Image(); image.src = dataUrl; await image.decode();
  const reference = new Image(); reference.src = referenceUrl; await reference.decode();
  const referenceCanvas = document.createElement('canvas');
  referenceCanvas.width = reference.width; referenceCanvas.height = reference.height;
  const referenceContext = referenceCanvas.getContext('2d');
  referenceContext.drawImage(reference, 0, 0);
  const referencePixels = referenceContext.getImageData(0, 0, reference.width, reference.height).data;
  const lightness = (r, g, b) => Math.round(.2126 * r + .7152 * g + .0722 * b);
  const warm = (r, g, b) => r - b > 110 && (r > g * 1.4 || g - b > 65);
  const palette = [];
  for (let i = 0; i < referencePixels.length; i += 4) {
    const r = referencePixels[i], g = referencePixels[i + 1], b = referencePixels[i + 2];
    // Sample fur, not eyes, mouth, bright teeth or soft transparent edges.
    if (referencePixels[i + 3] >= 160 && Math.max(r, g, b) <= 125 &&
        Math.max(r, g, b) - Math.min(r, g, b) <= 45 && !warm(r, g, b))
      palette.push([r, g, b]);
  }
  palette.sort((a, b) => lightness(...a) - lightness(...b));
  if (!palette.length) throw new Error('Empty reference fur palette');
  const canvas = document.createElement('canvas');
  canvas.width = image.width; canvas.height = image.height;
  const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const fw = relative === 'animations/wolf.png' ? 72 :
    relative.includes('front-idle') ? canvas.width : 288;
  const fh = relative === 'animations/wolf.png' ? 86 :
    relative.includes('front-idle') ? canvas.height : 224;
  for (let fy = 0; fy < canvas.height; fy += fh) for (let fx = 0; fx < canvas.width; fx += fw) {
    const alive = !relative.startsWith('corpses/') &&
      (!relative.startsWith('deaths/') || fx / fw < 5);
    const histogram = new Uint32Array(256);
    let total = 0;
    for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) {
      const i = (y * canvas.width + x) * 4;
      const r = pixels.data[i], g = pixels.data[i + 1], b = pixels.data[i + 2];
      if (pixels.data[i + 3] >= 160 && !(alive && warm(r, g, b))) {
        histogram[lightness(r, g, b)]++; total++;
      }
    }
    if (!total) continue;
    // Match each frame to the same fur distribution, so different source art
    // cannot make the wolf turn lighter or greyer when it moves or dies.
    let count = 0;
    const lookup = Array.from(histogram, amount => {
      const percentile = (count + amount / 2) / total;
      count += amount;
      return palette[Math.min(palette.length - 1, Math.floor(percentile * palette.length))];
    });
    for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) {
      const i = (y * canvas.width + x) * 4;
      const r = pixels.data[i], g = pixels.data[i + 1], b = pixels.data[i + 2];
      if (!pixels.data[i + 3] || (alive && warm(r, g, b))) continue;
      const colour = lookup[lightness(r, g, b)];
      pixels.data[i] = colour[0]; pixels.data[i + 1] = colour[1]; pixels.data[i + 2] = colour[2];
    }
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png').split(',')[1];
}'''

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    reference = ROOT / 'assets/map-editor/mobs/black-wolf.png'
    reference_url = 'data:image/png;base64,' + base64.b64encode(reference.read_bytes()).decode()
    for relative in SOURCES:
        source = ROOT / 'assets/homm2' / relative
        destination = source.with_name(source.name.replace('wolf', 'black-wolf', 1))
        data = 'data:image/png;base64,' + base64.b64encode(source.read_bytes()).decode()
        encoded = page.evaluate(RECOLOUR, {'dataUrl': data, 'referenceUrl': reference_url, 'relative': relative})
        destination.write_bytes(base64.b64decode(encoded))
        print(destination.relative_to(ROOT))
    browser.close()
