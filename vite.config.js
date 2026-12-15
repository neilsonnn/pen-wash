import { readFile } from 'node:fs/promises'
import { defineConfig } from 'vite'
import { compileWash } from './shaders/tsl.js'

export default defineConfig({
  base: './',
  plugins: [{
    name: 'watercolour-tsl',
    enforce: 'pre',
    async load(id) {
      if (!id.endsWith('/src/wash.wgsl?raw')) return
      const path = id.split('?')[0]
      this.addWatchFile(path)
      const wash = await readFile(path, 'utf8')
      return 'export default ' + JSON.stringify(compileWash() + '\n' + wash)
    }
  }],
  server: { port: 5327, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 }
})
