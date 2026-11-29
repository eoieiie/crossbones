import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In local mode the dev server proxies /api to the local server (127.0.0.1 only).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${process.env.CROSSBONES_PORT ?? '4317'}`,
        changeOrigin: true,
      },
      '/auth': {
        target: `http://127.0.0.1:${process.env.CROSSBONES_PORT ?? '4317'}`,
        changeOrigin: true,
      },
    },
  },
});
