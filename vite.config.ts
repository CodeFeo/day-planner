/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const testExecArgv = Number(process.versions.node.split('.')[0]) >= 22 ? ['--no-experimental-webstorage'] : [];

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'ДЕНЬ — план целей',
        short_name: 'ДЕНЬ',
        description: 'Планирование и отслеживание целей на день',
        lang: 'ru',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F3F5F8',
        theme_color: '#F3F5F8',
        icons: [
          { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}']
      }
    })
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: false,
    poolOptions: {
      threads: { execArgv: testExecArgv },
      forks: { execArgv: testExecArgv }
    }
  }
});
