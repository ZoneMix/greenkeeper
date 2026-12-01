import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';
import { ICON_COLORS, ICONS, THEME_COLORS } from '@/lib/pwa/brand';
import { LEAF, OUTPUTS, TILE } from '../../scripts/generate-icons.mjs';

const ROOT = path.resolve(__dirname, '../..');

/** Where a public URL lives on disk: public/ for static files, src/app/ for Next's icon files. */
function fileFor(url: string): string {
  const appFiles: Readonly<Record<string, string>> = {
    [ICONS.apple]: 'src/app/apple-icon.png',
    [ICONS.svg]: 'src/app/icon.svg',
    [ICONS.favicon]: 'src/app/favicon.ico',
  };
  return path.join(ROOT, appFiles[url] ?? path.join('public', url));
}

function tokenValue(css: string, block: string, name: string): string | undefined {
  const body = css.slice(css.indexOf(block));
  return new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(body)?.[1];
}

describe('web app manifest', () => {
  const m = manifest();

  it('describes an installable standalone app', () => {
    expect(m).toMatchObject({
      id: '/',
      name: 'GreenKeeper',
      short_name: 'GreenKeeper',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#f6f0e4',
      theme_color: '#f6f0e4',
    });
    expect(m.description).toMatch(/organic/i);
  });

  it('lists any-purpose and maskable icons that exist at the stated size', async () => {
    const icons = m.icons ?? [];
    expect(icons.map((icon) => `${icon.sizes} ${icon.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
    for (const icon of icons) {
      const meta = await sharp(fileFor(icon.src)).metadata();
      expect(`${meta.width}x${meta.height}`, icon.src).toBe(icon.sizes);
      expect(meta.format).toBe('png');
    }
  });

  it('offers Today and Shopping shortcuts', () => {
    expect((m.shortcuts ?? []).map((s) => [s.short_name, s.url])).toEqual([
      ['Today', '/'],
      ['Shopping', '/shopping'],
    ]);
  });
});

describe('icons and colours', () => {
  it('matches the day and night --bg tokens', async () => {
    const css = await readFile(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');
    expect(tokenValue(css, ':root {', '--bg')).toBe(THEME_COLORS.day);
    expect(tokenValue(css, ':root.dark {', '--bg')).toBe(THEME_COLORS.night);
    expect(tokenValue(css, ':root {', '--fg')).toBe(ICON_COLORS.tile);
    expect(tokenValue(css, ':root.dark {', '--accent')).toBe(ICON_COLORS.leaf);
  });

  it('uses the same colours in the icon generator', () => {
    expect({ tile: TILE, leaf: LEAF }).toEqual(ICON_COLORS);
  });

  it('keeps the Apple touch icon and maskable icon opaque', async () => {
    const apple = await sharp(fileFor(ICONS.apple)).metadata();
    expect([apple.width, apple.height, apple.hasAlpha]).toEqual([180, 180, false]);
    const maskable = await sharp(fileFor(ICONS.maskable512)).metadata();
    expect(maskable.hasAlpha).toBe(false);
  });

  it('keeps the maskable leaf inside the 80% safe zone', async () => {
    const size = 512;
    const { data, info } = await sharp(fileFor(ICONS.maskable512)).raw().toBuffer({ resolveWithObject: true });
    const tile = [0x2a, 0x23, 0x1b];
    let farthest = 0;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = (y * size + x) * info.channels;
        const differs = tile.some((v, c) => Math.abs((data[i + c] ?? 0) - v) > 24);
        if (differs) farthest = Math.max(farthest, Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2));
      }
    }
    expect(farthest).toBeGreaterThan(0);
    expect(farthest).toBeLessThan(size * 0.4);
  });

  it('commits every generated file, plus a three-size favicon', async () => {
    for (const output of OUTPUTS) {
      const meta = await sharp(path.join(ROOT, output.file)).metadata();
      expect(meta.width, output.file).toBe(output.size);
    }
    const ico = await readFile(fileFor(ICONS.favicon));
    expect([ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([1, 3]);
  });
});
