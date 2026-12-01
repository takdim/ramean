import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const serverPort = process.env.PORT ?? '3001';
const proxyTarget = `http://localhost:${serverPort}`;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@games': path.resolve(__dirname, '../../games'),
      '@games-mabar': path.resolve(__dirname, '../../games-mabar'),
    },
  },
  server: {
    host: true,
    port: Number(process.env.WEB_PORT ?? 5173),
    fs: {
      allow: [path.resolve(__dirname, '../..')],
    },
    proxy: {
      '/socket.io': {
        target: proxyTarget,
        ws: true,
      },
      '/api': {
        target: proxyTarget,
      },
    },
  },
});
