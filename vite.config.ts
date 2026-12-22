import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Local dev stays at /before11/. The GitHub Pages project site is /Before11/.
// The desktop app (desktop/) serves its own copy from the root.
export default defineConfig(({ command, mode }) => ({
  base: mode === 'desktop' ? '/' : command === 'serve' ? '/before11/' : '/Before11/',
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Libraries change rarely, so they get their own files and stay cached across deploys.
        codeSplitting: {
          groups: [
            { name: 'supabase', test: /node_modules[\\/]@supabase/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5199,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 5199,
    strictPort: true,
  },
}))
