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

// Files the service worker doesn't download on installing, only the first time
// each is used (then they stay on the phone too):
const ON_DEMAND = [
  // what needs a connection anyway: FIESTA's lists of other real words, the
  // rooms' QR reader, the admin page
  /^assets\/e[sn]-(real|full|ten)-/,
  /^assets\/jsQR-/,
  /^assets\/AdminPage-/,
  // music (over half of the whole download): with the sound on, all of it is
  // saved from the start screen (utils/musicDownload); phones start muted
  /^assets\/(music|background)-.*\.mp3$/,
]

// The service worker (public/sw.js) gets the build's lists of files to save
// on the phone and the build's id (a new list = a new worker = an update)
function precacheServiceWorker(): Plugin {
  return {
    name: 'precache-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((name) => name.startsWith('assets/') && !name.endsWith('.map'))
        .sort()
      const onDemand = (name: string) => ON_DEMAND.some((re) => re.test(name))
      const list = (names: string[]) => JSON.stringify(names.map((name) => `/${name}`))
      // (one that no longer matches anything: a file changed its name)
      for (const re of ON_DEMAND) {
        if (!files.some((name) => re.test(name))) this.error(`sw.js: no file matches ${re}`)
      }
      const sw = readFileSync(resolve(__dirname, 'public/sw.js'), 'utf8')
      const out = sw
        .replace('const BUILD = "dev";', `const BUILD = ${JSON.stringify(BUILD_ID)};`)
        .replace('const PRECACHE = [];', `const PRECACHE = ${list(files.filter((f) => !onDemand(f)))};`)
        .replace('const ON_DEMAND = [];', `const ON_DEMAND = ${list(files.filter(onDemand))};`)
      if (/^const (BUILD = "dev"|PRECACHE = \[\]|ON_DEMAND = \[\]);/m.test(out)) {
        this.error('sw.js: BUILD / PRECACHE / ON_DEMAND placeholders not found')
      }
      // (emitted over the copy of public/sw.js)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: out })
    },
  }
}

export default defineConfig({
  plugins: [react(), precacheServiceWorker()],
  resolve: {
    alias: {
      '@supabase/storage-js': resolve(__dirname, 'src/stubs/supabaseStorage.ts'),
    },
  },
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  // Tests: the app's Supabase client needs its two variables to load, even
  // though no test talks to it (some test files failed without a .env)
  test: {
    // (a WebSocket stand-in for Node 20, see the file)
    setupFiles: ['src/test/setup.ts'],
    // As fast as one worker per core (8 s), with half the processes, so it
    // doesn't freeze a laptop with other things open
    ...(process.env.CI ? {} : { maxWorkers: 4 }),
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
          // (the QR reader and maker, only with the screens that use them)
          if (id.includes('node_modules') && !/jsqr|qrcode\.react/.test(id)) return 'vendor'
        },
      },
    },
  },
})
