import path from 'node:path';
import { spawn } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

function runCommand(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: 'inherit',
      shell: true,
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
  });
}

async function main() {
  const dataDir = path.resolve(process.cwd(), '.pglite-data');
  const db = new PGlite(dataDir);
  await db.waitReady;

  const server = new PGLiteSocketServer({
    db,
    port: 5432,
    host: '127.0.0.1',
    debug: false,
  });

  await server.start();
  console.log('Local PGlite PostgreSQL server ready on 127.0.0.1:5432');

  try {
    await runCommand('npx.cmd', ['prisma', 'db', 'push', '--accept-data-loss']);
    await runCommand('node', ['node_modules/tsx/dist/cli.mjs', 'prisma/seed.ts']);
  } finally {
    await server.stop();
    await db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
