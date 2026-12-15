import { type Plugin, defineConfig } from 'vite';

/** Folds the script and styles into the page, so an auditor gets one file that works offline. */
function singleFile(): Plugin {
  return {
    name: 'verigraph-single-file',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle['verify.html'];
      if (page?.type !== 'asset') throw new Error('verify.html was not built');
      let html = String(page.source).replace(/<script type="module"[^>]*><\/script>|<link rel="stylesheet"[^>]*>/g, '');
      for (const [name, file] of Object.entries(bundle)) {
        if (file.type === 'chunk') {
          const code = file.code.replaceAll('</script', '<\\/script');
          html = html.replace('</body>', () => `<script type="module">${code}</script></body>`);
        } else if (name.endsWith('.css')) {
          html = html.replace('</head>', () => `<style>${String(file.source)}</style></head>`);
        } else continue;
        delete bundle[name];
      }
      page.source = html;
    }
  };
}

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  publicDir: false,
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  plugins: [singleFile()],
  build: {
    target: 'es2022',
    emptyOutDir: false,
    modulePreload: false,
    rolldownOptions: { input: `${import.meta.dirname}/verify.html` }
  }
});
