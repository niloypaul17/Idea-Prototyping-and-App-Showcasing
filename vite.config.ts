import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// The live site's security headers come from vercel.json. `npm run preview` sends the same ones, so a local
// OWASP ZAP scan (npm run security) checks what production really sends. Only change: no
// upgrade-insecure-requests, because the preview runs on plain http://localhost.
type VercelHeaders = { source: string; headers: { key: string; value: string }[] }[]
const vercelHeaders = (JSON.parse(readFileSync('vercel.json', 'utf8')).headers as VercelHeaders)
  .find((h) => h.source === '/(.*)')!
  .headers.map(
    ({ key, value }) =>
      [
        key,
        key === 'Content-Security-Policy'
          ? value.replace('; upgrade-insecure-requests', '')
          : value,
      ] as const,
  )

// Faster first paint: ask for the main font (Inter Tight, Latin) together with the app's code instead
// of after it. Without this the phone only finds the font once the JavaScript has run (about 0.5 s
// later on a slow 4G connection), and the welcome text waits for it.
const preloadFont: Plugin = {
  name: 'preload-main-font',
  transformIndexHtml: {
    order: 'post',
    handler(_html, ctx) {
      const font = Object.keys(ctx.bundle ?? {}).find((f) => /inter-tight-latin-wght-normal-.*\.woff2$/.test(f))
      return font
        ? [{ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${font}`, crossorigin: '' }, injectTo: 'head' }]
        : []
    },
  },
}

// https://vite.dev/config/
// 'virtual:glass-program': the text of the liquid glass engine's graphics program, taken from the kit's own file, so
// src/lib/prepareGlass.ts can prepare exactly the same program without a copy that could go out of step
const glassProgram: Plugin = {
  name: 'glass-program',
  resolveId: (id) => (id === 'virtual:glass-program' ? '\0glass-program' : undefined),
  load(id) {
    if (id !== '\0glass-program') return
    const engine = readFileSync(fileURLToPath(new URL('./src/components/liquid-glass/engine.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
    return ['VERTEX', 'FRAGMENT']
      .map((name) => {
        const text = engine.match(new RegExp(`const ${name} = \`([^\`]*)\``))?.[1]
        if (!text || /[\\]|\$\{/.test(text)) throw new Error(`glass program ${name} not found as plain text`)
        return `export const ${name} = ${JSON.stringify(text)}`
      })
      .join('\n')
  },
}

export default defineConfig({
  // "@/..." means src/ (the liquid glass component files use it)
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  preview: { headers: Object.fromEntries(vercelHeaders) },
  plugins: [
    preloadFont,
    glassProgram,
    react(),
    tailwindcss(),
    // Installable app (Add to Home screen) with an offline-ready app shell.
    VitePWA({
      // The app registers the service worker itself (src/lib/pwa.ts) so it can reload into new versions.
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: [
        'favicon.svg',
        'favicon.ico',
        'icons/apple-touch-icon-v5.png',
        'apple-touch-icon.png',
      ],
      manifest: {
        name: 'Haatmilao',
        short_name: 'Haatmilao',
        id: '/',
        lang: 'en',
        description:
          'A community app for neighbours and classmates in Bangladesh: help, games, group tours, jobs and to-lets.',
        categories: ['social', 'lifestyle', 'travel'],
        theme_color: '#fff3dc',
        background_color: '#fff3dc',
        display: 'standalone',
        orientation: 'any', // the app works turned sideways too
        start_url: '/',
        icons: [
          { src: '/icons/icon-192-v5.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512-v5.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/maskable-512-v5.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // only the Latin font files: the Bangla font is fetched when someone uses Bangla
        globIgnores: ['**/anek-*', '**/*cyrillic*', '**/*greek*', '**/*vietnamese*'],
        navigateFallback: '/index.html',
        // push notifications (mentions in tour chats): public/push-sw.js
        importScripts: ['/push-sw.js'],
        // A new version takes over at once and old cached files are deleted.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // Map tiles: keep recently seen ones so the map still shows on a weak connection.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/[abc]\.tile\.openstreetmap\.org\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 400, maxAgeSeconds: 7 * 24 * 3600 },
            },
          },
        ],
      },
    }),
  ],
})
