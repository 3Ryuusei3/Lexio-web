/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
