import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface DbClient {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<{ rows: T[]; rowCount: number }>;
  exec(sql: string): Promise<void>;
}

export interface DbPool {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<{ rows: T[]; rowCount: number }>;
  exec(sql: string): Promise<void>;
  withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const g = globalThis as unknown as {
  __eduCrmDb?: Promise<DbPool>;
};

async function createPglitePool(): Promise<DbPool> {
  const { PGlite } = await import('@electric-sql/pglite');
  const dataDir = process.env.PGLITE_DATA_DIR || path.join(process.cwd(), '.data', 'pg');
  fs.mkdirSync(dataDir, { recursive: true });
  const pg = new PGlite(dataDir);
  await pg.waitReady;

  const client: DbClient = {
    async query<T extends Record<string, unknown> = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ) {
      const res = await pg.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    async exec(sql: string) {
      await pg.exec(sql);
    },
  };

  return {
    query: client.query,
    exec: client.exec,
    async withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      return pg.transaction(async (trx) => {
        const txClient: DbClient = {
          async query<R extends Record<string, unknown> = Record<string, unknown>>(
            sql: string,
            params: unknown[] = []
          ) {
            const res = await trx.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          },
          async exec(sql: string) {
            await trx.exec(sql);
          },
        };
        return fn(txClient);
      });
    },
    async close() {
      await pg.close();
    },
  };
}

async function createPgPool(connectionString: string): Promise<DbPool> {
  const { Pool } = await import('pg');
  const url = new URL(connectionString);
  const local = ['localhost', '127.0.0.1'].includes(url.hostname) || process.env.DATABASE_PRIVATE === '1'; // same machine, private network
  // Always encrypt to a hosted database. With DATABASE_CA (the provider's certificate) the server's identity is checked too.
  url.searchParams.delete('sslmode');
  const ca = process.env.DATABASE_CA?.replace(/\\n/g, '\n');
  const pool = new Pool({ connectionString: url.toString(), max: process.env.SEED_LIVE ? 10 : 5, ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false } });
  // Without this, a dropped idle connection would crash the server.
  pool.on('error', (err) => console.error('[db] idle connection error:', err.message));

  return {
    async query<T extends Record<string, unknown> = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ) {
      const res = await pool.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const txClient: DbClient = {
          async query<R extends Record<string, unknown> = Record<string, unknown>>(
            sql: string,
            params: unknown[] = []
          ) {
            const res = await client.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
          },
          async exec(sql: string) {
            await client.query(sql);
          },
        };
        const result = await fn(txClient);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

export function getDb(): Promise<DbPool> {
  if (!g.__eduCrmDb) {
    const dbUrl = process.env.DATABASE_URL;
    g.__eduCrmDb = dbUrl ? createPgPool(dbUrl) : createPglitePool();
  }
  return g.__eduCrmDb;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function sha256Base64Url(value: string | Buffer): string {
  return crypto.createHash('sha256').update(value).digest('base64url');
}

export function randomToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('base64url');
}
