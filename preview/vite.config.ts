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
