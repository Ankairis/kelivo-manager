import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup-blob.ts', './test/test-utils.ts'],
    globals: true,
  },
  build: { outDir: 'dist' },
})
