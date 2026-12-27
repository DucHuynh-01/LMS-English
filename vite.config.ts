import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Chạy thử trên máy: `npm run dev:api` mở Pages Functions ở cổng 8788.
    proxy: { '/api': 'http://localhost:8788' },
  },
})
