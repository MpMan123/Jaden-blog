import { cmsDatabase } from './database.js';
import { CmsError, json, readJson, requireSameOrigin } from './http.js';
import { isAuthenticated, signIn, signOut } from './session.js';
import { searchPublished } from './search.js';

const postTypes = ['writeup', 'note'];
const postStatuses = ['draft', 'published'];
const routes = {
  session: { GET: getSession, POST: createSession, DELETE: deleteSession },
  posts: { GET: listPosts },
  'posts/:slug': { PUT: putPost },
  public: { GET: listPublished },
  'public/:slug': { GET: getPublished },
  search: { GET: searchPublished },
};

function validSlug(slug) {
  return slug.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

async function requireAdmin(request) {
  if (!await isAuthenticated(request)) throw new CmsError(401, 'Authentication required.');
}

async function getSession(request) {
  return json({ authenticated: await isAuthenticated(request) });
}

async function createSession(request) {
  return json({ authenticated: true }, 200, { 'Set-Cookie': await signIn(request) });
}

async function deleteSession(request) {
  return json({ authenticated: false }, 200, { 'Set-Cookie': await signOut(request) });
}

async function listPosts(request) {
  await requireAdmin(request);
  return json({ posts: await cmsDatabase().listPosts() });
}

async function listPublished(request) {
  const types = new URL(request.url).searchParams.getAll('type');
  if (types.length !== 1 || !postTypes.includes(types[0])) {
    throw new CmsError(400, 'Type must be writeup or note.');
  }
  return json({ posts: await cmsDatabase().listPublished(types[0]) });
}

async function getPublished(request, slug) {
  const post = await cmsDatabase().getPublished(slug);
  if (!post) throw new CmsError(404, 'Post not found.');
  return json({ post });
}

function readPrecondition(headers) {
  const ifNoneMatch = headers.get('if-none-match');
  const ifMatch = headers.get('if-match');
  if (ifNoneMatch === null && ifMatch === null) {
    throw new CmsError(428, 'Send If-None-Match: * to create or If-Match with a quoted updatedAt to update.');
  }
  if (ifNoneMatch === '*' && ifMatch === null) return null;

  if (ifNoneMatch === null && /^"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z"$/.test(ifMatch)) {
    const version = ifMatch.slice(1, -1);
    const time = Date.parse(version);
    if (Number.isFinite(time) && new Date(time).toISOString() === version) return version;
  }
  throw new CmsError(400, 'Invalid write precondition.');
}

function validText(value) {
  return typeof value === 'string' && value.isWellFormed() && !value.includes('\0');
}

async function putPost(request, slug) {
  await requireAdmin(request);
  const version = readPrecondition(request.headers);
  const { title, body, type, status } = await readJson(request, 2 * 1024 * 1024);
  if (!validText(title) || !title.trim() || Array.from(title.trim()).length > 200) {
    throw new CmsError(400, 'Title must contain 1 to 200 characters.');
  }
  if (!validText(body)) throw new CmsError(400, 'Body must be valid text.');
  if (Buffer.byteLength(body, 'utf8') > 256 * 1024) {
    throw new CmsError(413, 'Post body must be at most 256 KiB of UTF-8.');
  }
  if (!postTypes.includes(type)) throw new CmsError(400, 'Type must be writeup or note.');
  if (!postStatuses.includes(status)) throw new CmsError(400, 'Status must be draft or published.');

  const db = cmsDatabase();
  // Each accepted update advances the version even if two writes share a clock tick.
  const timestamp = version === null ? Date.now() : Math.max(Date.now(), Date.parse(version) + 1);
  const update = { slug, title: title.trim(), body, type, status, updatedAt: new Date(timestamp).toISOString() };
  const post = version === null
    ? await db.createPost(update)
    : await db.updatePost(update, version);
  if (!post) throw new CmsError(412, 'Post write precondition failed.');
  return json({ post }, version === null ? 201 : 200, { ETag: `"${post.updatedAt}"` });
}

export async function handleCmsRequest(request, { params }) {
  let response;
  try {
    const { action } = await params;
    const [resource, slug] = action ?? [];
    const routeKey = action?.length === 2 ? `${resource}/:slug` : resource;
    if (!action?.length || action.length > 2 || resource.includes('/') || !Object.hasOwn(routes, routeKey) ||
      (slug !== undefined && !validSlug(slug))) {
      throw new CmsError(404, 'CMS endpoint not found.');
    }

    const route = routes[routeKey];
    const method = request.method === 'HEAD' ? 'GET' : request.method;
    if (!Object.hasOwn(route, method)) {
      const allow = Object.keys(route).flatMap((verb) => verb === 'GET' ? ['GET', 'HEAD'] : verb);
      throw new CmsError(405, 'Method not allowed.', { Allow: allow.join(', ') });
    }
    if (method !== 'GET') requireSameOrigin(request);
    response = await route[method](request, slug);
  } catch (error) {
    if (error instanceof CmsError) {
      response = json({ error: error.message }, error.status, error.headers);
    } else if (error.code === 'ERR_SQLITE_ERROR' && [5, 6].includes(error.errcode & 0xff)) {
      response = json({ error: 'CMS database is busy.' }, 503, { 'Retry-After': '1' });
    } else {
      console.error('CMS request failed.', error.code ?? error.name);
      response = json({ error: 'Internal CMS error.' }, 500);
    }
  }
  if (request.method === 'HEAD') {
    return new Response(null, { status: response.status, headers: response.headers });
  }
  return response;
}
