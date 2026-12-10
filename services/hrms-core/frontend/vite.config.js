import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// /api goes to the HRMS backend. Default: the Docker stack on port 8000.
// For the empty company-setup stack use VITE_API_PROXY_TARGET=http://localhost:8001 (in .env.local).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET || 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
  };
});
