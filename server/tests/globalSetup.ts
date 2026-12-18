import { spawn } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

function runCmd(cmd: string, args: string[], env: Record<string, string>) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: 'inherit',
      shell: true,
      env: { ...process.env, ...env },
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with ${code}`));
    });
  });
}

export async function setup() {
  const testDbUrl =
    'postgresql://postgres:postgres@127.0.0.1:5433/postgres?schema=public&sslmode=disable&connection_limit=1';

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = testDbUrl;
  process.env.ALLOW_DEV_MOCKS = 'true';
  process.env.OPENAI_API_KEY = '';
  process.env.HINDSIGHT_API_URL = '';

  const db = new PGlite('memory://');
  await db.waitReady;

  const server = new PGLiteSocketServer({
    db,
    port: 5433,
    host: '127.0.0.1',
    debug: false,
  });

  await server.start();

  await runCmd('npx.cmd', ['prisma', 'db', 'push', '--skip-generate', '--accept-data-loss'], {
    DATABASE_URL: testDbUrl,
  });

  return async () => {
    await server.stop();
    await db.close();
  };
}
