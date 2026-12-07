import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { CmsError } from './http.js';

let repository;

export function cmsDatabase() {
  if (repository) return repository;

  const databaseUrl = process.env.DATABASE_URL;
  if (process.env.VERCEL === '1' && !databaseUrl) {
    throw new CmsError(503, 'The CMS database is not configured.');
  }

  const query = databaseUrl ? postgresQuery(databaseUrl) : sqliteQuery();
  const metadata = 'slug, title, type, status, "updatedAt"';
  const fullPost = `${metadata}, body`;
  const first = async (text, values) => (await query(text, values))[0];

  repository = {
    listPosts: () => query(`SELECT ${fullPost} FROM posts ORDER BY "updatedAt" DESC, slug`),
    listPublished: (type) => query(`
      SELECT ${metadata} FROM posts WHERE status = 'published' AND type = $1
      ORDER BY "updatedAt" DESC, slug
    `, [type]),
    getPublished: (slug) => first(`SELECT ${fullPost} FROM posts WHERE slug = $1 AND status = 'published'`, [slug]),
    searchPublished: () => query("SELECT slug, title, body, type FROM posts WHERE status = 'published'"),
    createPost: ({ slug, title, body, type, status, updatedAt }) => first(`
      INSERT INTO posts (slug, title, body, type, status, "updatedAt") VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (slug) DO NOTHING RETURNING ${fullPost}
    `, [slug, title, body, type, status, updatedAt]),
    updatePost: ({ slug, title, body, type, status, updatedAt }, version) => first(`
      UPDATE posts SET title = $1, body = $2, type = $3, status = $4, "updatedAt" = $5
      WHERE slug = $6 AND "updatedAt" = $7 RETURNING ${fullPost}
    `, [title, body, type, status, updatedAt, slug, version]),
    createSession: (digest, expiresAt) => query('INSERT INTO sessions (digest, "expiresAt") VALUES ($1, $2)', [digest, expiresAt]),
    getSession: (digest, now) => first('SELECT 1 FROM sessions WHERE digest = $1 AND "expiresAt" > $2', [digest, now]),
    deleteSession: (digest) => query('DELETE FROM sessions WHERE digest = $1', [digest]),
    deleteExpiredSessions: (now) => query('DELETE FROM sessions WHERE "expiresAt" <= $1', [now]),
    reserveLoginAttempt: (now, expiresAt, limit) => first(`
      INSERT INTO cms_login_throttle (id, attempts, "expiresAt") VALUES (1, 1, $1)
      ON CONFLICT (id) DO UPDATE SET
        attempts = CASE WHEN cms_login_throttle."expiresAt" <= $2 THEN 1 ELSE cms_login_throttle.attempts + 1 END,
        "expiresAt" = CASE WHEN cms_login_throttle."expiresAt" <= $2 THEN excluded."expiresAt" ELSE cms_login_throttle."expiresAt" END
      WHERE cms_login_throttle."expiresAt" <= $2 OR cms_login_throttle.attempts < $3
      RETURNING attempts
    `, [expiresAt, now, limit]),
    clearLoginAttempts: () => query('DELETE FROM cms_login_throttle WHERE id = 1'),
  };
  return repository;
}

function postgresQuery(connectionString) {
  const pool = new pg.Pool({
    connectionString,
    max: 2,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  });
  pool.on('error', (error) => console.error('Idle CMS database connection failed.', error.code ?? error.name));
  return async (text, values) => (await pool.query(text, values)).rows;
}

function sqliteQuery() {

  const path = resolve(process.env.CMS_DB_PATH || '.cms-data/posts.sqlite');
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);

  try {
    db.exec(`
      PRAGMA busy_timeout = 1000;
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS posts (
        slug TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('writeup', 'note')),
        status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
        updatedAt TEXT NOT NULL
      ) STRICT;

      CREATE INDEX IF NOT EXISTS posts_public_listing
        ON posts (type, updatedAt DESC, slug) WHERE status = 'published';

      CREATE TABLE IF NOT EXISTS sessions (
        digest TEXT PRIMARY KEY,
        expiresAt INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS cms_login_throttle (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        attempts INTEGER NOT NULL,
        expiresAt INTEGER NOT NULL
      ) STRICT;
    `);
  } catch (error) {
    db.close();
    throw error;
  }

  const statements = new Map();
  return (text, values = []) => {
    if (!statements.has(text)) {
      const positions = [];
      const sqliteText = text.replace(/\$(\d+)/g, (_, index) => {
        positions.push(Number(index) - 1);
        return '?';
      });
      statements.set(text, { positions, statement: db.prepare(sqliteText) });
    }
    const { positions, statement } = statements.get(text);
    return statement.all(...positions.map((position) => values[position]));
  };
}
