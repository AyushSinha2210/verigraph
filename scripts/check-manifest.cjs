/**
 * Runs the Forge CLI's own manifest validators without logging in.
 * `forge lint` remains the final word, because it also checks scopes against each API call.
 */
const { createRequire } = require('node:module');

const fromCli = createRequire(require.resolve('@forge/cli/package.json'));
const manifest = fromCli('@forge/manifest');

const processors = Object.entries(manifest).filter(([name]) => /^(Basic|Full)ValidationProcessor$/.test(name));
