/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

// https://vite.dev/config/
// Which build a player runs (sent with error reports): Vercel's commit, or
// the build time elsewhere
const BUILD_ID =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? `local-${new Date().toISOString().slice(0, 16)}`

export default defineConfig({
  plugins: [react()],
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
