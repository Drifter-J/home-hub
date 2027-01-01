import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  server: { hmr: process.env.COVERAGE !== '1' },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'supabase/functions/**/*.test.ts', 'scripts/**/*.test.mjs'],
    coverage: {
      provider: 'custom',
      customProviderModule: 'tests/coverage/provider.mjs',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.stories.tsx', 'src/**/*.d.ts'],
      thresholds: { 100: true },
      reportsDirectory: 'coverage/report',
      reporter: ['text', 'json'],
    },
  },
})
