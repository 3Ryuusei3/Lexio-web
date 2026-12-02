import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
