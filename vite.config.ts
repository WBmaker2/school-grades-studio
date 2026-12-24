import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: '생기부 스튜디오',
        short_name: '생기부 스튜디오',
        description: '초등 교사를 위한 AI 생활기록부 작성·검수 워크스페이스',
        lang: 'ko',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#4f46e5',
        background_color: '#090e1a',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        globIgnores: [
          '**/exceljs*.js',
          '**/pdf-*.js',
          '**/pdf.worker*',
          '**/jszip*.js',
        ],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\.zip$/i],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/(exceljs|pdf|jszip)[^/]*\.(?:js|mjs)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'heavy-parsers-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
    }),
  ],
  optimizeDeps: {
    entries: ['index.html'],
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-genai': ['@google/genai'],
          'vendor-icons': ['lucide-react'],
        },
      },
    },
  },
});
