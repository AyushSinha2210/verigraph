/**
 * Runs the Forge CLI's own manifest validators without logging in.
 * `forge lint` remains the final word, because it also checks scopes against each API call.
 */
const { createRequire } = require('node:module');

const fromCli = createRequire(require.resolve('@forge/cli/package.json'));
const manifest = fromCli('@forge/manifest');

/** The bundled schema is older than the one `forge lint` uses and does not know this required field yet. */
const isKnownGap = ({ message }) => message === "app should NOT have additional property 'rovo'";

const processors = Object.entries(manifest).filter(([name]) => /^(Basic|Full)ValidationProcessor$/.test(name));

async function main() {
  if (processors.length === 0) throw new Error('This version of @forge/manifest exposes no validators');
  let failed = false;
  for (const [, Processor] of processors) {
    const quiet = { info() {}, warn: console.warn, debug() {}, error: console.error, trace() {} };
    const result = await new Processor(quiet).process('./manifest.yml');
    const errors = (result.errors ?? []).filter((error) => !isKnownGap(error));
    for (const { level = 'error', message, line } of errors) console.log(`${level} line ${line ?? '?'}: ${message}`);
    failed ||= errors.some(({ level = 'error' }) => level === 'error');
  }
  console.log(failed ? 'manifest.yml has errors' : 'manifest.yml is valid');
  process.exitCode = failed ? 1 : 0;
}

main();
