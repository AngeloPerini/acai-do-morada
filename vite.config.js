import { cpSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = resolve(process.cwd(), 'dist');
const output = resolve(root, 'site');

export default defineConfig({
  root,
  base: process.env.VITE_BASE_PATH || './',
  publicDir: false,
  build: {
    outDir: output,
    emptyOutDir: true,
    rollupOptions: {
      output: {
        assetFileNames: asset => {
          const name = asset.names?.[0] || '';
          if (name === 'logo-acai-do-morada.png') return 'images/[name]-[hash][extname]';
          if (['favicon.ico', 'favicon.png', 'apple-touch-icon.png'].includes(name)) return '[name][extname]';
          if (name.endsWith('.png')) return 'images/[name][extname]';
          if (name.endsWith('.woff2')) return 'fonts/[name][extname]';
          return 'assets/[name]-[hash][extname]';
        }
      }
    }
  },
  plugins: [{
    name: 'preserve-original-static-assets',
    closeBundle() {
      for (const directory of ['images', 'fonts']) cpSync(resolve(root, directory), resolve(output, directory), { recursive: true });
      for (const file of ['favicon.ico', 'favicon.png', 'apple-touch-icon.png']) cpSync(resolve(root, file), resolve(output, file));
      cpSync(resolve(root, '.nojekyll'), resolve(output, '.nojekyll'));
    }
  }]
});
