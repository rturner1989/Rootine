import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    // Allow the Tailscale Serve hostname (https://<machine>.<tailnet>.ts.net)
    // through Vite's host check, so mobile/remote access gets a secure
    // origin — required for geolocation + a real PWA install.
    allowedHosts: ['.ts.net'],
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://api:3000',
        changeOrigin: true,
        ws: true,
      },
      // ActiveStorage blob URLs (rails_blob_url only_path: true) are served
      // by Rails at /rails/active_storage/... — proxy them like /api so
      // uploaded photos render in dev.
      '/rails': {
        target: process.env.VITE_API_URL || 'http://api:3000',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './tests/setup.ts',
    // Component/unit tests live in tests/ mirroring the src/ layout
    // (e.g. src/components/ui/Action.tsx → tests/components/ui/Action.test.tsx).
    include: ['tests/**/*.test.{ts,tsx}'],
    css: false,
  },
})
