import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: 'race-assets',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/three/examples/')) return 'loaders';
          if (id.includes('/three/build/')) return 'three';
        }
      }
    }
  },
  server: { port: 5173, open: true }
});
