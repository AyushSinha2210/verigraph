import { resolve } from 'node:path';
import { type Plugin, defineConfig } from 'vite';

const shim = (name: string) => resolve(import.meta.dirname, `shims/${name}.ts`);
