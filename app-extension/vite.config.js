import { fileURLToPath, URL } from 'node:url'
import { crx } from '@crxjs/vite-plugin'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import vuetify from 'vite-plugin-vuetify'
import manifest from './manifest.config.js'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  if (command === 'build' && !env.VITE_API_URL) {
    throw new Error('Falta VITE_API_URL. Copia .env.example como .env y completa la dirección del backend.')
  }

  return {
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    plugins: [vue(), vuetify({ autoImport: true }), crx({ manifest })],
    server: {
      cors: {
        origin: [/chrome-extension:\/\//],
      },
    },
  }
})
