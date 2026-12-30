import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const iframeHeaders = {
  'Permissions-Policy': 'camera=*, microphone=*',
  'Content-Security-Policy': 'frame-ancestors *',
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    headers: iframeHeaders,
  },
  preview: {
    port: 4173,
    headers: iframeHeaders,
  },
});
