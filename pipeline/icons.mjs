/**
 * Favicons and app icons from the logo.
 *
 *   node pipeline/icons.mjs
 *
 * Reads public/logo.svg and writes public/logo.png (1024), the PNG favicons,
 * apple-touch-icon, the Android icons and a 16/32/48 favicon.ico.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const svg = readFileSync(join(pub, 'logo.svg'));

const png = (size) => sharp(svg, { density: Math.max(72, (72 * size) / 32) }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

const outputs = {
  'logo.png': 1024,
  'favicon.png': 96,
  'favicon-16x16.png': 16,
  'favicon-32x32.png': 32,
  'apple-touch-icon.png': 180,
  'android-chrome-192x192.png': 192,
  'android-chrome-512x512.png': 512
};
for (const [file, size] of Object.entries(outputs)) {
  writeFileSync(join(pub, file), await png(size));
  console.log(`  public/${file}  ${size}×${size}`);
}

// ICO with embedded PNGs (supported by every current browser)
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(png));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(s, e);
  header.writeUInt8(s, e + 1);
  header.writeUInt8(0, e + 2);
  header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4);
  header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(images[i].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += images[i].length;
});
writeFileSync(join(pub, 'favicon.ico'), Buffer.concat([header, ...images]));
console.log('  public/favicon.ico  16, 32, 48');
