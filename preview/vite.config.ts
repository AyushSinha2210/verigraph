import { resolve } from 'node:path';
import { type Plugin, defineConfig } from 'vite';

const shim = (name: string) => resolve(import.meta.dirname, `shims/${name}.ts`);

/** Sends browser calls to the real resolver, loaded through Vite with only the Forge SDK replaced. */
function backend(): Plugin {
  return {
    name: 'verigraph-preview-backend',
    configureServer(server) {
      server.middlewares.use('/preview-api', async (request, response) => {
        let body = '';
        for await (const chunk of request) body += chunk;
        try {
          const { handle } = await server.ssrLoadModule(resolve(import.meta.dirname, 'server.ts'));
          response.end(JSON.stringify((await handle(JSON.parse(body))) ?? null));
        } catch (error) {
          console.error(error);
          response.statusCode = 500;
          response.end(JSON.stringify({ ok: false, error: 'The preview backend failed. See the terminal.' }));
        }
      });
    }
  };
}

export default defineConfig({
  root: resolve(import.meta.dirname, '../static/ui'),
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  resolve: {
    alias: {
      '@forge/api': shim('api'),
      '@forge/kvs': shim('kvs'),
      '@forge/sql': shim('sql'),
      '@forge/events': shim('events'),
      '@forge/resolver': shim('resolver'),
      '@forge/bridge': shim('bridge')
    }
  },
  plugins: [backend()],
  server: { port: 5199, strictPort: true, host: '127.0.0.1' }
});
