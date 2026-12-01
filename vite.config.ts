import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';   
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  server: {
    port: 3000,
    open: true,
  },
  plugins: [tailwindcss()],  
});
