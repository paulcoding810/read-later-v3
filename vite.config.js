import { crx } from '@crxjs/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import svgr from 'vite-plugin-svgr'
import { patchManifest } from './convert.js'
import manifest from './src/manifest.js'

const browser = process.env.BROWSER ?? 'chrome'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const convertedManifest = browser === 'firefox' ? patchManifest(manifest) : manifest

  return {
    build: {
      emptyOutDir: true,
      outDir: `build/${browser}`,
      sourcemap: mode === 'development',
      rollupOptions: {
        input: {
          groups: './groups.html',
          shortcutWarning: './shortcut-warning.html',
          usage: './usage.html',
          backup: './backup.html',
        },
        output: {
          chunkFileNames: 'assets/chunk-[hash].js',
        },
      },
    },

    resolve: {
      alias: [
        { find: '@', replacement: '/src' },
        { find: '@assets', replacement: 'src/assets' },
        { find: '@components', replacement: 'src/components' },
      ],
    },

    plugins: [
      ...(process.env.VITEST ? [] : [crx({ manifest: convertedManifest, browser })]),
      react(),
      svgr(),
    ],
    server: {
      port: 5173,
      strictPort: true,
      hmr: {
        port: 5173,
      },
    },
    // https://github.com/bozzhik/snable/commit/e7603e71a19edd782e22a7a94a4b2a96f6fa34af
    legacy: {
      skipWebSocketTokenCheck: true,
    },
  }
})
