import { defineConfig, type Plugin } from 'vite';

/** Inlines JS and CSS so dist/index.html is one file that also runs from file://. */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') return;
      let html = String(page.source);
      for (const [name, item] of Object.entries(bundle)) {
        if (item.type === 'chunk') {
          const code = item.code.replaceAll('</script', '<\\/script');
          html = html
            .replace(new RegExp(`\\s*<script[^>]*src="[^"]*${item.fileName}"[^>]*></script>`), '')
            .replace('</body>', () => `<script type="module">${code}</script>\n</body>`);
          delete bundle[name];
        } else if (name.endsWith('.css')) {
          const css = String(item.source);
          html = html.replace(
            new RegExp(`<link[^>]*href="[^"]*${item.fileName}"[^>]*>`),
            () => `<style>${css}</style>`,
          );
          delete bundle[name];
        }
      }
      page.source = html;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [singleFile()],
  build: { chunkSizeWarningLimit: 900, modulePreload: false },
});
