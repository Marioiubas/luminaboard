import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';
import type { Plugin } from 'vite';

/**
 * Serves Excalidraw's fonts from our own site (/excalidraw-assets/fonts/…) instead of a CDN.
 * Xiaolai (13 MB of Chinese glyphs) is left out; the canvas falls back to the CDN for it.
 */
function excalidrawFonts(): Plugin {
  const src = path.resolve(__dirname, 'node_modules/@excalidraw/excalidraw/dist/prod/fonts');
  const prefix = '/excalidraw-assets/fonts/';
  const list = (): string[] => {
    if (!fs.existsSync(src)) return [];
    return fs
      .readdirSync(src)
      .filter((family) => family !== 'Xiaolai')
      .flatMap((family) => fs.readdirSync(path.join(src, family)).map((f) => `${family}/${f}`));
  };
  return {
    name: 'excalidraw-fonts',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url || '').split('?')[0];
        if (!url.startsWith(prefix)) return next();
        const rel = decodeURIComponent(url.slice(prefix.length));
        const file = path.join(src, rel);
        if (!file.startsWith(src + path.sep) || rel.startsWith('Xiaolai/') || !fs.existsSync(file)) return next();
        res.setHeader('Content-Type', 'font/woff2');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        fs.createReadStream(file).pipe(res);
      });
    },
    generateBundle() {
      for (const rel of list()) {
        this.emitFile({
          type: 'asset',
          fileName: `excalidraw-assets/fonts/${rel}`,
          source: fs.readFileSync(path.join(src, rel)),
        });
      }
    },
  };
}

// Split deployments (static site on Vercel, API + WebSockets on Render) set BACKEND_URL once;
// expose it to the client bundle so live sync can connect straight to the backend.
if (process.env.BACKEND_URL && !process.env.VITE_BACKEND_URL) {
  process.env.VITE_BACKEND_URL = process.env.BACKEND_URL;
}

export default defineConfig({
  plugins: [react(), excalidrawFonts()],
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
