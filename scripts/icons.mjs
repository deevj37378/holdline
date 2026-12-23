// Makes the app icons from the logo mark. Run once: node scripts/icons.mjs
import sharp from "sharp";
const svg = (size, pad) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
<rect width="32" height="32" fill="#1f4e79"/>
<g transform="translate(${pad} ${pad}) scale(${(32 - 2 * pad) / 32})">
<path d="M16 3 V29" stroke="#ffffff" stroke-width="3" stroke-linecap="round" fill="none"/>
<circle cx="16" cy="11" r="4.2" fill="#1f4e79" stroke="#ffffff" stroke-width="2.6"/>
<circle cx="16" cy="22" r="4.2" fill="#ffffff"/></g></svg>`);
for (const [name, size, pad] of [["icon-192.png", 192, 4], ["icon-512.png", 512, 4], ["icon-maskable-512.png", 512, 7], ["apple-touch-icon.png", 180, 4]])
  await sharp(svg(size, pad)).png().toFile(`public/${name}`);
