import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const dataDir = path.resolve(process.cwd(), '.pglite-data');
const port = Number(process.env.LOCAL_PG_PORT || 5432);
const host = process.env.LOCAL_PG_HOST || '127.0.0.1';

async function main() {
  // Remove stale postmaster.pid if left behind by an abrupt Windows process termination
  const pidFile = path.join(dataDir, 'postmaster.pid');
  if (fs.existsSync(pidFile)) {
    fs.unlinkSync(pidFile);
  }

  const db = new PGlite(dataDir);
  await db.waitReady;

  const server = new PGLiteSocketServer({
    db,
    port,
    host,
  });

  server.addEventListener('error', (event) => {
    const err = (event as CustomEvent).detail as { code?: string };
    if (err?.code !== 'ECONNRESET') {
      console.error('Local PGlite socket error:', err);
    }
  });

  process.on('uncaughtException', (err: NodeJS.ErrnoException) => {
    if (err?.code === 'ECONNRESET') return;
    console.error('Uncaught exception in local-pg:', err);
    process.exit(1);
  });

  await server.start();
  console.log(`Local PostgreSQL (PGlite) listening on ${host}:${port} (data: ${dataDir})`);

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    console.log('Shutting down local PostgreSQL cleanly...');
    await server.stop();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.stdin.resume();
  process.stdin.on('data', (chunk) => {
    if (chunk.toString().trim() === 'quit') {
      void shutdown();
    }
  });
}

main().catch((err) => {
  console.error('Failed to start local PostgreSQL:', err);
  process.exit(1);
});
