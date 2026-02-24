import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: {
      entry: './src/content/index.js',
      name: 'Streamizer',
      formats: ['iife'],
      fileName: () => 'content.js'
    },
    outDir: 'dist',
    rollupOptions: {
      treeshake: {
        // Preserve all module-level side effects (required for pixi.js/unsafe-eval patch)
        moduleSideEffects: true
      }
    }
  }
})
