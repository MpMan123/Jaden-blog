import { legacyPosts } from '../../features/search/legacyPosts.js';
import { searchPosts, searchQueryLimit } from '../../features/search/searchPosts.js';
import { cmsDatabase } from './database.js';
import { CmsError, json } from './http.js';

export async function searchPublished(request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('q') ?? '').trim();
  const type = searchParams.get('type');
  const limit = searchParams.get('limit') ?? '8';

  if (query.length > searchQueryLimit) throw new CmsError(400, `Query must be at most ${searchQueryLimit} characters.`);
  if (type !== null && type !== 'note' && type !== 'writeup') throw new CmsError(400, 'Type must be writeup or note.');
  if (!/^[1-9]\d*$/.test(limit)) throw new CmsError(400, 'Limit must be a positive integer.');
  if (!query) return json({ results: [] });

  const posts = await cmsDatabase().searchPublished();
  const published = posts.map((post) => ({
    ...post,
    url: `/posts/${encodeURIComponent(post.slug)}/`,
  }));
  const results = searchPosts([...legacyPosts, ...published], query, {
    type,
    limit: Math.min(Number(limit), 25),
    basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '',
  });
  return json({ results });
}
