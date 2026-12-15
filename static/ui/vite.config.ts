import { defineConfig } from 'vite';

/** Relative asset paths are required because Forge serves the files from a nested URL. */
export default defineConfig({
  root: import.meta.dirname,
  base: './',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: {
    target: 'es2022',
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    rolldownOptions: { input: [`${import.meta.dirname}/project.html`, `${import.meta.dirname}/panel.html`] }
  }
});
