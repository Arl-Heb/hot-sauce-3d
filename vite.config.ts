import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { SMALL } from './src/config.ts'

// Normally the browser finds the 3D code only after running the first file, and the
// pictures only after running that. On a phone signal each wait hurts, so list them all
// in the page and they download together
const early = (): Plugin => ({
  name: 'early', apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(_, { bundle }) {
      const files = Object.keys(bundle ?? {}), find = (re: RegExp) => files.filter((f) => re.test(f)).map((f) => '/' + f)
      return [
        ...find(/holtwood.*400.*woff2$|besley-latin-wght.*woff2$/).map((href) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href }, injectTo: 'head' as const })),
        ...find(/stage-.*js$/).map((href) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href }, injectTo: 'head' as const })),
        ...find(/(label|neck|wood|sauce)-small.*webp$/).map((href) => ({ tag: 'link', attrs: { rel: 'preload', as: 'image', type: 'image/webp', crossorigin: '', media: SMALL, href }, injectTo: 'head' as const })),
      ]
    },
  },
})

// npm run build makes normal separate files, which load faster and get cached.
// npm run build:single packs everything into one HTML file you can double click
export default defineConfig(({ mode }) => mode === 'single'
  ? { base: './', plugins: [viteSingleFile()], build: { outDir: 'dist-single', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000 } }
  : { plugins: [early()], build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 } })
