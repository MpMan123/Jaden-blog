import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PostMarkdown from './PostMarkdown';

const enabled = process.env.NEXT_PUBLIC_CMS_ENABLED === '1';
const endpoint = (process.env.NEXT_PUBLIC_BASE_PATH ?? '') + '/api/cms/public';

function usePublishedContent(url) {
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
        if (response.status === 404) {
          setResult({ url, missing: true });
          return;
        }
        if (!response.ok) throw new Error('Request failed');
        const data = await response.json();
        if (!controller.signal.aborted) setResult({ url, data });
      } catch {
        if (!controller.signal.aborted) setResult({ url, failed: true });
      }
    }

    load();
    return () => controller.abort();
  }, [url]);

  return result?.url === url ? result : null;
}

export function PublishedPosts({ type }) {
  const result = usePublishedContent(enabled ? endpoint + '/?type=' + type : null);
  if (!enabled) return null;
  if (!result) return <p role="status">Loading recent posts…</p>;
  if (result.failed || result.missing) return <p role="status">Recent posts could not be loaded.</p>;
  if (!result.data.posts.length) return null;

  return (
    <section aria-labelledby="recent-posts" className="mb-8">
      <h3 id="recent-posts">Recent posts</h3>
      <ul>
        {result.data.posts.map((post) => (
          <li key={post.slug}>
            <Link to={'/posts/' + post.slug}>{post.title}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CmsArticle() {
  const { slug } = useParams();
  const result = usePublishedContent(endpoint + '/' + encodeURIComponent(slug) + '/');

  if (!result) return <p role="status">Loading post…</p>;
  if (result.missing) return <h1 className="text-2xl font-semibold">Post not found</h1>;
  if (result.failed) return <p role="alert">The post could not be loaded. Try refreshing.</p>;

  const { post } = result.data;
  const isWriteUp = post.type === 'writeup';
  return (
    <article className="max-w-3xl">
      <Link className="text-primary hover:underline" to={isWriteUp ? '/writeup' : '/archive'}>
        {isWriteUp ? 'All write-ups' : 'All study notes'}
      </Link>
      <h1 className="my-6 break-words font-headline-lg text-3xl font-semibold">{post.title}</h1>
      <PostMarkdown body={post.body} />
    </article>
  );
}
