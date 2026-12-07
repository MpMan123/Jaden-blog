import pg from 'pg';

const schema = `
  CREATE TABLE IF NOT EXISTS posts (
    slug TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('writeup', 'note')),
    status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
    "updatedAt" TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS posts_public_listing
    ON posts (type, "updatedAt" DESC, slug) WHERE status = 'published';
  CREATE TABLE IF NOT EXISTS sessions (
    digest TEXT PRIMARY KEY,
    "expiresAt" BIGINT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cms_login_throttle (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    attempts INTEGER NOT NULL,
    "expiresAt" BIGINT NOT NULL
  );
`;

async function readPosts(path) {
  const { DatabaseSync } = await import('node:sqlite');
  const source = new DatabaseSync(path, { readOnly: true });
  try {
    return source.prepare('SELECT slug, title, body, type, status, updatedAt FROM posts ORDER BY slug').all();
  } finally {
    source.close();
  }
}

async function setup() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--from-sqlite' || !args[1])) {
    console.error('Usage: npm run cms:setup-neon -- [--from-sqlite path/to/posts.sqlite]');
    process.exitCode = 2;
    return;
  }
  if (!process.env.DATABASE_URL) {
    console.error('Set DATABASE_URL to the target Neon PostgreSQL database.');
    process.exitCode = 2;
    return;
  }

  const posts = args.length ? await readPosts(args[1]) : [];
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10_000 });
  try {
    await client.connect();
    await client.query('BEGIN');
    await client.query(schema);
    let imported = 0;
    for (const post of posts) {
      const result = await client.query(`
        INSERT INTO posts (slug, title, body, type, status, "updatedAt") VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (slug) DO NOTHING
      `, [post.slug, post.title, post.body, post.type, post.status, post.updatedAt]);
      imported += result.rowCount;
    }
    await client.query('COMMIT');
    console.log(`PostgreSQL schema ready. Imported ${imported} posts and skipped ${posts.length - imported} existing slugs.`);
  } finally {
    // Closing a connection rolls back an unfinished transaction after a failure.
    await client.end();
  }
}

try {
  await setup();
} catch (error) {
  console.error('Database setup failed.', error.code ?? error.name);
  process.exitCode = 1;
}
