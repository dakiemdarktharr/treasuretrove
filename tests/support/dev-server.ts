/**
 * Runs the app against an empty in-memory database. Data is lost when the server stops.
 *   npm run dev:memory -- --port 4300           (next dev)
 *   npm run build && npm run dev:memory -- start --port 4300
 */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const mode = args[0] === 'start' ? 'start' : 'dev';
const flag = args.indexOf('--port');
const port = flag >= 0 ? args[flag + 1] : process.env.PORT || '3000';
const preload = pathToFileURL(join(__dirname, 'preload.ts')).href;
const child = spawn(
  process.execPath,
  [require.resolve('next/dist/bin/next'), mode, '--hostname', '127.0.0.1', '--port', port],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      // Child processes inherit this, so whichever one serves requests gets the fake.
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import tsx --import ${preload}`,
      // Belt and braces: a real connection string from .env files must never be used here.
      MONGODB_URI: 'mongodb://127.0.0.1:1/unused',
    },
  },
);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 0));
