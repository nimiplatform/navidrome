import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { nimiAppVitePlugin } from '@nimiplatform/app-tools/vite'

const uiRoot = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(uiRoot, '..')
const isNimiDev = process.env.NIMI_DEV_RENDERER === '1'
const frontendPort = parseInt(process.env.PORT, 10) || (isNimiDev ? 4481 : 4533)
const backendPort = frontendPort + 100

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    nimiAppVitePlugin({ root: repoRoot }),
    react(),
    VitePWA({
      manifest: manifest(),
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: {
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024, // 10 MiB
        // index.html is rendered per-user by the server, so a precached copy
        // would pin one user's config (and auth payload) across logins
        globIgnores: ['index.html'],
      },
      devOptions: {
        enabled: !isNimiDev,
      },
    }),
  ],
  server: {
    host: isNimiDev ? '127.0.0.1' : true,
    port: frontendPort,
    strictPort: isNimiDev,
    ...(isNimiDev
      ? {}
      : {
          proxy: {
            '^/(auth|api|rest|backgrounds)/.*': 'http://localhost:' + backendPort,
          },
        }),
  },
  base: './',
  define: {
    // JSONForms and other libraries use process.env
    'process.env': JSON.stringify({}),
  },
  build: {
    outDir: 'build',
    sourcemap: false,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
    css: true,
    reporters: ['verbose'],
    coverage: {
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*'],
      exclude: [],
    },
  },
})

// PWA manifest
function manifest() {
  return {
    name: 'Navidrome',
    short_name: 'Navidrome',
    description:
      'Navidrome, an open source web-based music collection server and streamer',
    categories: ['music', 'entertainment'],
    display: 'standalone',
    start_url: './',
    background_color: 'white',
    theme_color: 'blue',
    icons: [
      {
        src: './android-chrome-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: './android-chrome-512x512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  }
}
