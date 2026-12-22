import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// npm run build makes normal separate files, which load faster and get cached.
// npm run build:single packs everything into one HTML file you can double click
export default defineConfig(({ mode }) => mode === 'single'
  ? { base: './', plugins: [viteSingleFile()], build: { outDir: 'dist-single', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000 } }
  : { build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 } })
