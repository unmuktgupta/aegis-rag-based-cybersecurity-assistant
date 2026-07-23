import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      // The Aegis RAG service (rag_server.py, run from the repo root).
      '/api': {
        target: 'http://localhost:8300',
        changeOrigin: true,
      },
    },
  },
})
