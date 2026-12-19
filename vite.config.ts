import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { ASSET } from './src/room/assets';

const preload = () => ({
  name: 'room-preload',
  transformIndexHtml: { order: 'pre' as const, handler: (html: string): string => html.replace('%PRELOAD%', JSON.stringify(['room.glb', 'avatar.vrm'].map(n => [n, ASSET[n]]))) }
});

export default defineConfig({
  base: './',
  plugins: [react(), preload()],
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 1200 },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true }
});
