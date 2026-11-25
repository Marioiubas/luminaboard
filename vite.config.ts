import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// Split deployments (static site on Vercel, API + WebSockets on Render) set BACKEND_URL once;
// expose it to the client bundle so live sync can connect straight to the backend.
if (process.env.BACKEND_URL && !process.env.VITE_BACKEND_URL) {
  process.env.VITE_BACKEND_URL = process.env.BACKEND_URL;
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'shared'),
      '@': path.resolve(__dirname, 'client/src'),
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:3001',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
