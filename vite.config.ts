import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/** Lists the built files with their hashes, which is how the desktop app downloads the site. */
function appFiles(): Plugin {
  let out = ''
  return {
    name: 'app-files',
    apply: 'build',
    configResolved(config) {
      out = join(config.root, config.build.outDir)
    },
    closeBundle() {
      const files = Object.fromEntries(
        readdirSync(out, { recursive: true, encoding: 'utf8' })
          .filter((name) => name !== 'app-files.json' && statSync(join(out, name)).isFile())
          .map((name) => [
            relative(out, join(out, name)).split(sep).join('/'),
            createHash('sha256').update(readFileSync(join(out, name))).digest('hex'),
          ]),
      )
      writeFileSync(join(out, 'app-files.json'), JSON.stringify({ builtAt: Date.now(), files }))
    },
  }
}

// Local dev stays at /before11/. The GitHub Pages project site is /Before11/.
// The desktop app (desktop/) serves its own copy from the root.
export default defineConfig(({ command, mode }) => ({
  base: mode === 'desktop' ? '/' : command === 'serve' ? '/before11/' : '/Before11/',
  plugins: [react(), appFiles()],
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
