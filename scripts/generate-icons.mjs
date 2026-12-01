// Draws GreenKeeper's app icons from the leaf mark in src/app/icon.svg and writes PNGs
// (plus a PNG-in-ICO favicon). Run `pnpm icons` after changing the mark or colours and
// commit the output; the build does not run this. Output is deterministic for a given
// sharp version.

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Keep in step with ICON_COLORS in src/lib/pwa/brand.ts (a unit test compares them).
export const TILE = '#2a231b';
export const LEAF = '#a6d98a';

// The leaf from icon.svg on a 32-unit grid; its bounding box is centred on (16.5, 16.5).
const LEAF_PATH = 'M8 25c0-10 6-16 17-17-1 11-7 17-17 17Zm0 0 9-9';
const LEAF_CENTRE = 16.5;
const GRID = 32;
const TILE_RADIUS = 9;
const FAVICON_SIZES = [16, 32, 48];

/**
 * @param {{ fullBleed: boolean, leafScale: number }} options
 *   fullBleed: square tile with no transparent corners (maskable, Apple touch icon).
 *   leafScale: 1 matches icon.svg; smaller keeps the leaf inside a safe zone.
 * @returns {string}
 */
export function iconSvg({ fullBleed, leafScale }) {
  const radius = fullBleed ? 0 : TILE_RADIUS;
  const offset = GRID / 2;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}">`,
    `<rect width="${GRID}" height="${GRID}" rx="${radius}" fill="${TILE}"/>`,
    `<g transform="translate(${offset} ${offset}) scale(${leafScale}) translate(${-LEAF_CENTRE} ${-LEAF_CENTRE})">`,
    `<path d="${LEAF_PATH}" fill="none" stroke="${LEAF}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    '</g></svg>',
  ].join('');
}

// Maskable icons are cropped to a circle of 80% diameter; at 0.8 the leaf's farthest
// point (corner of its box plus half the stroke) sits about 31% from the centre.
const MASKABLE_LEAF_SCALE = 0.8;
// iOS rounds the corners itself and wants no transparency; a little inset keeps it airy.
const APPLE_LEAF_SCALE = 0.85;

/** @type {ReadonlyArray<{ file: string, size: number, svg: string, opaque: boolean }>} */
export const OUTPUTS = [
  { file: 'public/icons/icon-192.png', size: 192, svg: iconSvg({ fullBleed: false, leafScale: 1 }), opaque: false },
  { file: 'public/icons/icon-512.png', size: 512, svg: iconSvg({ fullBleed: false, leafScale: 1 }), opaque: false },
  {
    file: 'public/icons/icon-maskable-512.png',
    size: 512,
    svg: iconSvg({ fullBleed: true, leafScale: MASKABLE_LEAF_SCALE }),
    opaque: true,
  },
  { file: 'src/app/apple-icon.png', size: 180, svg: iconSvg({ fullBleed: true, leafScale: APPLE_LEAF_SCALE }), opaque: true },
];

/**
 * @param {string} svg
 * @param {number} size
 * @param {boolean} opaque
 * @returns {Promise<Buffer>}
 */
async function rasterize(svg, size, opaque) {
  // Render at the target pixel density so strokes are drawn, not resampled.
  const image = sharp(Buffer.from(svg), { density: (72 * size) / GRID }).resize(size, size);
  const flattened = opaque ? image.flatten({ background: TILE }).removeAlpha() : image;
  return flattened.png({ compressionLevel: 9, adaptiveFiltering: false, palette: false }).toBuffer();
}

/**
 * Packs PNG images into an ICO container (PNG payloads are valid ICO entries since Vista).
 * @param {ReadonlyArray<{ size: number, png: Buffer }>} images
 * @returns {Buffer}
 */
export function packIco(images) {
  const HEADER = 6;
  const ENTRY = 16;
  const header = Buffer.alloc(HEADER);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = HEADER + ENTRY * images.length;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(ENTRY);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // palette size
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((image) => image.png)]);
}

async function write(relative, data) {
  const target = path.join(ROOT, relative);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data);
  console.warn(`wrote ${relative} (${data.length} bytes)`);
}

async function main() {
  for (const output of OUTPUTS) {
    await write(output.file, await rasterize(output.svg, output.size, output.opaque));
  }
  const tile = iconSvg({ fullBleed: false, leafScale: 1 });
  const favicons = await Promise.all(FAVICON_SIZES.map(async (size) => ({ size, png: await rasterize(tile, size, false) })));
  await write('src/app/favicon.ico', packIco(favicons));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
