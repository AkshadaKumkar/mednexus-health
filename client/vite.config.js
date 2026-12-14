import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Keep the dev proxy in sync with server/.env PORT, so changing the API port
// in one place is enough.
function apiPort() {
  try {
    const env = fs.readFileSync(new URL('../server/.env', import.meta.url), 'utf8');
    const m = env.match(/^\s*PORT\s*=\s*(\d+)/m);
    if (m) return m[1];
  } catch {}
  return process.env.PORT || 5000;
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': { target: `http://localhost:${apiPort()}`, changeOrigin: true } },
  },
});
