import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const action = process.argv[2];
if (action !== 'check' && action !== 'doctor') {
  console.error('uso: bun scripts/yuzuha-cli.mjs <check|doctor> [args]');
  process.exit(2);
}

const cliUrl = pathToFileURL(resolve('node_modules/yuzuha/dist/cli/main.js')).href;
const { main, formatCLIError } = await import(cliUrl);

try {
  await main([action, ...process.argv.slice(3)]);
} catch (error) {
  console.error(formatCLIError(error, false));
  process.exitCode = 1;
}

setTimeout(() => {
  process.exit(process.exitCode ?? 0);
}, 0);
