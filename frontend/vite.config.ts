import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 开发态:/api 代理到本地 FastAPI;生产态由 FastAPI 托管 dist,无需代理
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
