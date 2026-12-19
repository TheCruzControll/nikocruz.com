import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { files } from './site/routes.mjs'

export default defineConfig({
  plugins: [tailwindcss()],
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '**/*.{crt,pem}',
        '**/.git/**',
        '**/server/**',
        '**/planning/**',
        '**/lab/**',
        '**/review/**',
        '**/archive/**',
      ],
    },
  },
  build: { assetsInlineLimit: 0, rolldownOptions: { input: [...files, 'edit.html'] } },
})
