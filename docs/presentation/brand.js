// Brand images for the deck (see README.md). node brand.js  ->  brand/*.png
// mydocbd-logo.png    the MyDocBD mark: teal-to-indigo tile, white M, soft glow
// mydocbd-glow.png    the halo drawn behind the logo on the title and closing slides
// resndevs-chip.png   "Product of ResnDevs" with the ResnDevs mark, for every layout
// The ResnDevs mark itself (resndevs-mark.png) is cut from the supplied logo
// with a transparent background; it is an input here, not generated.
const path = require('path');
const sharp = require('sharp');

const DIR = path.join(__dirname, 'brand');
const out = (f) => path.join(DIR, f);

const logo = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0E9F9A"/><stop offset="1" stop-color="#5B6BB5"/></linearGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.32"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="28"/></filter>
  </defs>
  <rect x="120" y="140" width="400" height="400" rx="112" fill="#0E9F9A" opacity="0.55" filter="url(#glow)"/>
  <rect x="120" y="120" width="400" height="400" rx="112" fill="url(#g)"/>
  <rect x="120" y="120" width="400" height="400" rx="112" fill="url(#sheen)"/>
  <text x="320" y="410" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="250" fill="#fff">M</text>
</svg>`;

const glow = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
  <defs>
    <radialGradient id="r" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#0E9F9A" stop-opacity="0.55"/><stop offset="0.55" stop-color="#5B6BB5" stop-opacity="0.22"/><stop offset="1" stop-color="#5B6BB5" stop-opacity="0"/></radialGradient>
    <linearGradient id="arc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7FD6D2" stop-opacity="0.95"/><stop offset="0.45" stop-color="#8CB9F3" stop-opacity="0.15"/><stop offset="1" stop-color="#7FD6D2" stop-opacity="0.8"/></linearGradient>
  </defs>
  <circle cx="600" cy="600" r="600" fill="url(#r)"/>
  <circle cx="600" cy="600" r="470" fill="none" stroke="url(#arc)" stroke-width="5"/>
  <circle cx="600" cy="600" r="420" fill="none" stroke="#7FD6D2" stroke-opacity="0.3" stroke-width="2" stroke-dasharray="6 14"/>
</svg>`;

// Width follows the mark: mark, gap, the wider of the two text lines (~300 px), margin.
const chip = (markW) => {
  const w = 36 + markW + 24 + 300 + 40;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="176" viewBox="0 0 ${w} 176">
  <rect x="2" y="2" width="${w - 4}" height="172" rx="52" fill="#FFFFFF" stroke="#3A498A" stroke-opacity="0.18" stroke-width="3"/>
  <text x="${36 + markW + 26}" y="74" font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="40" letter-spacing="2" fill="#6B7393">Product of</text>
  <text x="${36 + markW + 24}" y="134" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="60" fill="#3A498A">Res<tspan fill="#E71E42">n</tspan>Devs</text>
</svg>`;
};

(async () => {
  await sharp(Buffer.from(logo)).png().toFile(out('mydocbd-logo.png'));
  await sharp(Buffer.from(glow)).png().toFile(out('mydocbd-glow.png'));
  const mark = await sharp(out('resndevs-mark.png')).resize({ height: 120 }).toBuffer({ resolveWithObject: true });
  await sharp(Buffer.from(chip(mark.info.width)))
    .composite([{ input: mark.data, left: 36, top: 28 }])
    .png()
    .toFile(out('resndevs-chip.png'));
  console.log('wrote', DIR);
})();
