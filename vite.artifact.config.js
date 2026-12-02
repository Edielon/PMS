// Single self-contained HTML build for the claude.ai artifact preview (design D19).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  base: './',
  build: { outDir: 'dist-artifact', emptyOutDir: true, chunkSizeWarningLimit: 8000 },
});
