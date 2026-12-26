import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, rollupOptions: { output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' }, input: ['index.html', 'chevrotine.html', 'saignee.html', 'cafards.html', 'menteur.html', 'doigts.html', 'veille.html', 'standard.html', 'puits.html', 'ensemble.html', 'ruelle.html'] } },
});
