import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base 支持子路径部署:VITE_BASE=/resume-greeter/ 时,构建产物的资源引用、
// 路由 basename、API 请求前缀都挂在该路径下;默认 '/' 保持根路径部署。
// 日常子路径构建直接用 npm run build:subpath(--base 参数优先级最高)。
export default defineConfig({
  base: process.env.VITE_BASE || '/',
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
