import { defineConfig } from 'vite'
import { config } from 'dotenv'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'
export default defineConfig(() => {
  const env = config({ quiet: true, processEnv: {} }).parsed ?? {}
  return {
    root: resolve('apps/web'),
    plugins: [react(), tailwindcss()],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'calendar', test: /[\\/](@js-temporal|jsbi)[\\/]/ },
              { name: 'validation', test: /[\\/]zod[\\/]/ },
            ],
          },
        },
      },
    },
    server: {
      host: '127.0.0.1',
      port: Number(process.env.APP_PORT || env.APP_PORT || 4317),
      strictPort: true,
      fs: { allow: [resolve('apps/web'), resolve('packages/shared'), resolve('node_modules')] },
      proxy: { '/api': 'http://127.0.0.1:' + (process.env.API_PORT || env.API_PORT || 4318) },
    },
  }
})
