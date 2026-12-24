/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react-swc'
import type { Plugin } from 'vite'

// https://vite.dev/config/
// Which build a player runs (sent with error reports): Vercel's commit, or
// the build time elsewhere
const BUILD_ID =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? `local-${new Date().toISOString().slice(0, 16)}`

// The service worker (public/sw.js) gets the build's list of files to save
// on the phone and the build's id (a new list = a new worker = an update)
function precacheServiceWorker(): Plugin {
  return {
    name: 'precache-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((name) => name.startsWith('assets/') && !name.endsWith('.map'))
        // (FIESTA's lists of other real words: it needs a connection anyway)
        .filter((name) => !/^assets\/e[sn]-real-/.test(name))
        .map((name) => `/${name}`)
        .sort()
      const sw = readFileSync(resolve(__dirname, 'public/sw.js'), 'utf8')
      const out = sw
        .replace('const BUILD = "dev";', `const BUILD = ${JSON.stringify(BUILD_ID)};`)
        .replace('const PRECACHE = [];', `const PRECACHE = ${JSON.stringify(files)};`)
      if (out === sw) this.error('sw.js: BUILD / PRECACHE placeholders not found')
      // (emitted over the copy of public/sw.js)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: out })
    },
  }
}

export default defineConfig({
  plugins: [react(), precacheServiceWorker()],
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  // Tests: the app's Supabase client needs its two variables to load, even
  // though no test talks to it (some test files failed without a .env)
  test: {
    // (a WebSocket stand-in for Node 20, see the file)
    setupFiles: ['src/test/setup.ts'],
    env: {
      VITE_SUPABASE_URL: 'http://supabase.test',
      VITE_SUPABASE_ANON_KEY: 'test',
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Libraries in their own file: they rarely change, so after a deploy
        // the browser keeps them cached and only fetches the game's code
        manualChunks(id) {
          if (id.includes('node_modules') && !id.includes('jsqr')) return 'vendor'
        },
      },
    },
  },
})
