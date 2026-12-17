import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'

// relative base, so the built folder also works under a sub-path such as GitHub Pages
export default defineConfig({ base: './', plugins: [preact()], build: { chunkSizeWarningLimit: 1500 } })
