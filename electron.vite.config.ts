import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {},
  renderer: { build: { minify: true } } // Phaser ships 6.9 MB unminified; minified loads faster
})
