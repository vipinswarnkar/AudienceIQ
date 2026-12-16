import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // Same default as the backend README and frontend/.env.example.
      '/api': 'http://127.0.0.1:8001',
    },
  },
})
