import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';
  const basePath = isProd ? '/mobile/' : '/';

  return {
    base: basePath,
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'splash-screen.jpg'],
        manifest: {
          name: 'Surestaff Time Clock',
          short_name: 'Surestaff',
          description: 'Employee Portal for Attendance, Timesheets & Pay History',
          theme_color: '#000000',
          background_color: '#F4F5F7',
          display: 'standalone',
          orientation: 'portrait',
          scope: basePath,
          start_url: basePath,
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,jpg,ico,woff2}'],
          // Never cache live API or SSE endpoints
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
    ],
    server: {
      host: '0.0.0.0',
      port: 5174,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:5001',
          changeOrigin: true,
        },
      },
    },
  };
});
