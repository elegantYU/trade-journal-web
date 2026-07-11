import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: '复盘笔记',
        short_name: '复盘笔记',
        description: '加密货币交易复盘 — 冷静记录，清晰复盘',
        theme_color: '#f0b90b',
        background_color: '#fafafa',
        display: 'standalone',
        lang: 'zh-CN',
        start_url: '/',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}'],
        runtimeCaching: [
          {
            urlPattern: /^\/api\/binance-static\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'binance-logos',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    proxy: {
      '/api/binance-static': {
        target: 'https://bin.bnbstatic.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/binance-static/, ''),
      },
      '/api/binance': {
        target: 'https://www.binance.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/binance/, '/bapi'),
      },
    },
  },
});
