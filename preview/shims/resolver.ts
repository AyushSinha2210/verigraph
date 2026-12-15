import { createRequire } from 'node:module';
import type Resolver from '@forge/resolver';

/** The real resolver. Node exposes its CommonJS default one level deeper than Forge's bundler does. */
const module = createRequire(import.meta.url)('@forge/resolver') as { default: typeof Resolver };

export default module.default;
