export class CmsError extends Error {
  constructor(status, message, headers) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

export function json(data, status = 200, headers) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Cache-Control', 'no-store');
  return Response.json(data, { status, headers: responseHeaders });
}

export async function readJson(request, maxBytes) {
  const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    throw new CmsError(415, 'Content-Type must be application/json.');
  }
  if (Number(request.headers.get('content-length')) > maxBytes) {
    throw new CmsError(413, 'Request body is too large.');
  }
  if (!request.body) throw new CmsError(400, 'Expected a JSON object.');

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        // The client may still be uploading when this response is sent.
        throw new CmsError(413, 'Request body is too large.', { Connection: 'close' });
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    const data = JSON.parse(chunks.join(''));
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new CmsError(400, 'Expected a JSON object.');
    }
    return data;
  } catch (error) {
    // Cancelling a request stream may fail if the client already disconnected.
    void reader.cancel().catch(() => {});
    if (error instanceof CmsError) throw error;
    throw new CmsError(400, 'Invalid JSON request body.');
  } finally {
    reader.releaseLock();
  }
}

function permitsOrigin(url) {
  return url.protocol === 'https:' || (
    process.env.NODE_ENV !== 'production' && url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  );
}

export function requireSameOrigin(request) {
  const configured = process.env.CMS_ORIGIN;
  const url = URL.parse(configured ?? request.url);
  if (configured !== undefined && (
    !url || !permitsOrigin(url) || url.username || url.password ||
    (configured !== url.origin && configured !== `${url.origin}/`)
  )) {
    throw new CmsError(503, 'CMS origin is misconfigured.');
  }
  if (!url || !permitsOrigin(url) || request.headers.get('origin') !== url.origin) {
    throw new CmsError(403, 'A trusted same-origin request is required.');
  }
}
