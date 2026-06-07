import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  // 相对路径产物：itch.io / 本地双击 / 任意子路径托管都能正确加载 assets
  base: './',
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // 仓库根目录的美术资源（在 game/ 之外，单一来源，不复制）
      '@art': fileURLToPath(new URL('../art', import.meta.url)),
      // 仓库根目录的音频资源（在 game/ 之外，与 @art 同源策略，不复制）
      '@audio': fileURLToPath(new URL('../audio', import.meta.url)),
    },
  },
  server: {
    fs: {
      // 允许 dev server 读取仓库根目录（含 art/，位于 game/ 之上）
      allow: [fileURLToPath(new URL('..', import.meta.url))],
    },
  },
})
