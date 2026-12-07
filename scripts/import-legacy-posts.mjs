import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../src/content/', import.meta.url));
const apply = process.argv.includes('--apply');

function collectPosts() {
  const posts = [];
  for (const group of readdirSync(root, { withFileTypes: true })) {
    if (!group.isDirectory()) continue;
    const folder = join(root, group.name);
    for (const file of readdirSync(folder, { withFileTypes: true })) {
      if (!file.isFile() || !file.name.endsWith('.md')) continue;
      const source = group.name + '/' + file.name;
      const body = readFileSync(join(folder, file.name), 'utf8');
      if (body.includes('\0') || Buffer.byteLength(body, 'utf8') > 256 * 1024) {
        throw new Error('Unsupported Markdown file: ' + source);
      }
      const name = file.name.slice(0, -3);
      const label = (group.name + '-' + name).toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
        .slice(0, 72).replace(/-+$/g, '');
      const digest = createHash('sha256').update(source).digest('hex').slice(0, 12);
      const slug = ['legacy', label, digest].filter(Boolean).join('-');
      const heading = body.match(/^# +(.+?)\s*$/m)?.[1]?.trim();
      const title = Array.from(heading || name).slice(0, 200).join('');
      const type = group.name === 'archive' ? 'note' : 'writeup';
      posts.push({ source, slug, title, type, body });
    }
  }
  return posts;
}

const posts = collectPosts();
if (!apply) {
  console.table(posts.map(({ source, slug, type }) => ({ source, slug, type })));
  console.log(posts.length + ' candidate drafts. No database was opened.');
} else {
  const { cmsDatabase } = await import('../src/server/cms/database.js');
  const { createPost } = cmsDatabase();
  let added = 0;
  for (const post of posts) {
    const result = await createPost({ ...post, status: 'draft', updatedAt: new Date().toISOString() });
    if (result) added += 1;
  }
  console.log('Imported ' + added + ' drafts. Skipped ' + (posts.length - added) + ' existing slugs.');
}
