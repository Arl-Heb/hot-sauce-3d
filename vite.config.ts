import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
// Packs everything into one HTML file, so you can open it with a double click
export default defineConfig({ base: './', plugins: [viteSingleFile()], build: { assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000 } })
