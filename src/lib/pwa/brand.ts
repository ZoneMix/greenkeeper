// Installed-app identity, shared by the web app manifest, the viewport theme colours
// and the icon generator (scripts/generate-icons.mjs keeps its own copy of the colours
// because it runs in plain Node; tests/unit/pwa-manifest.test.ts checks they match).

export const APP_NAME = 'GreenKeeper';
// Location-neutral on purpose: personal values (location, zone) live in the personal config.
export const APP_DESCRIPTION = 'Organic, kid- and pet-safe lawn care planner.';

/** Mirrors --bg in src/styles/tokens.css: linen by day, dusk soil by night. */
export const THEME_COLORS = { day: '#f6f0e4', night: '#1a1511' } as const;

/** Icon tile colours: soil ink (--fg by day) behind a new-grass leaf (--accent by night). */
export const ICON_COLORS = { tile: '#2a231b', leaf: '#a6d98a' } as const;

export const ICONS = {
  any192: '/icons/icon-192.png',
  any512: '/icons/icon-512.png',
  maskable512: '/icons/icon-maskable-512.png',
  apple: '/apple-icon.png',
  svg: '/icon.svg',
  favicon: '/favicon.ico',
} as const;

export const MANIFEST_URL = '/manifest.webmanifest';
export const OFFLINE_URL = '/offline';
