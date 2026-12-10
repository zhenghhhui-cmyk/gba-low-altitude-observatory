import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { localEnterprisePreview } from './src/services/localPreviewPlugin.ts'

export default defineConfig({
  plugins: [react(), localEnterprisePreview()],
  server: {
    fs: { strict: true },
  },
  build: {
    sourcemap: false,
  },
})
