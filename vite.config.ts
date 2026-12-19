import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          graph: ['@xyflow/react', '@dnd-kit/core', '@dnd-kit/sortable'],
          document: ['yaml', 'zod'],
          markdown: ['react-markdown', 'remark-gfm', 'remark-parse'],
        },
      },
    },
  },
})
