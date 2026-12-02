import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/deutsch-trainer/',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom/client'],
          vocabulary: ['./src/vocabulary.ts', './src/constructions.ts'],
        },
      },
    },
  },
  plugins: [
    {
      name: 'vocabulary-runtime-data',
      enforce: 'pre',
      transform(code, id) {
        if (!/[/\\]vocabulary[/\\](?:[ABC][12]|unclassified)\.json$/.test(id)) return;
        const file = JSON.parse(code);
        return JSON.stringify({
          entries: file.entries.map(({ type, level, article, plural, senses, notes, tags, source, ...entry }: Record<string, unknown>) => {
            const { pages, rawIds } = source as Record<string, unknown>;
            return { ...entry, source: { pages, rawIds } };
          }),
        });
      },
    },
    react(),
    VitePWA({
      injectRegister: false,
      manifest: {
        name: 'Deutsch Trainer', short_name: 'Deutsch Trainer', lang: 'uk',
        id: './', start_url: './', scope: './', display: 'standalone',
        background_color: '#101419', theme_color: '#101419',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,png,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
      },
    }),
  ],
});
