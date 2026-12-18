if (process.argv[2] === undefined) {
  process.argv[2] = 'start';
}
await import('./src/cli.js');

export {};
