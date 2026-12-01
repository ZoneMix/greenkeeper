import type { MetadataRoute } from 'next';
import { APP_DESCRIPTION, APP_NAME, ICONS, THEME_COLORS } from '@/lib/pwa/brand';

/** Web app manifest, served at /manifest.webmanifest and linked from every page. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: THEME_COLORS.day,
    theme_color: THEME_COLORS.day,
    categories: ['lifestyle', 'productivity'],
    icons: [
      { src: ICONS.any192, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: ICONS.any512, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: ICONS.maskable512, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Today',
        short_name: 'Today',
        description: "What's due now and the forecast",
        url: '/',
        icons: [{ src: ICONS.any192, sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Shopping list',
        short_name: 'Shopping',
        description: 'What to buy for upcoming tasks',
        url: '/shopping',
        icons: [{ src: ICONS.any192, sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
