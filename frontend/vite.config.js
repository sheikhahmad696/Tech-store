import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the React app (port 5173) talks to the API (port 5000) through this proxy.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // lets you open http://<your-pc-ip>:5173 from a phone on the same Wi-Fi
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
      '/uploads': 'http://localhost:5000',
    },
  },
});
