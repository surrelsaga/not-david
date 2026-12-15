import { defineConfig } from 'electron-vite'
import { loadEnv } from 'vite'

export default defineConfig(({ mode }) => ({
  main: {},
  renderer: {
    build: { minify: true }, // Phaser ships 6.9 MB unminified; minified loads faster
    plugins: [{
      name: 'multiplayer-csp',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          const env = loadEnv(mode, process.cwd(), 'RENDERER_VITE_')
          const url = new URL(env.RENDERER_VITE_SERVER_URL || 'wss://statue-heist.onrender.com')
          if (url.protocol !== 'ws:' && url.protocol !== 'wss:') {
            throw new Error('RENDERER_VITE_SERVER_URL must use ws:// or wss://')
          }
          return html.replace('__ROOM_SERVER_ORIGIN__', url.origin)
        }
      }
    }]
  }
}))
