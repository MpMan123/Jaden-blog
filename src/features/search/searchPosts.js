export const searchQueryLimit = 120;

function normalize(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
}

function plainBody(body) {
  return body.normalize('NFC')
    .replace(/!?\[([^[\]\n]*)\]\([^\n()]*\)/g, '$1')
    .replace(/<\/?[a-z][^<>\n]*>/gi, ' ')
    .replace(/^[ \t]*(?:#{1,6}[ \t]+|```[^\n]*|~~~[^\n]*)/gm, '')
    .replace(/\s+/g, ' ').trim();
}

function excerptFor(body, position) {
  const start = Math.max(0, position - 55);
  const end = start + 155;
  return `${start ? '…' : ''}${body.slice(start, end).trim()}${end < body.length ? '…' : ''}`;
}

export function searchPosts(posts, query, { type, limit, basePath }) {
  const phrase = normalize(query.trim()).replace(/\s+/g, ' ');
  if (!phrase) return [];

  const words = [...new Set(phrase.split(' '))];
  const matches = [];

  for (const post of posts) {
    if (type && post.type !== type) continue;
    const title = normalize(post.title);
    const body = plainBody(post.body);
    const normalizedBody = normalize(body);
    const titleMatches = words.every((word) => title.includes(word));
    if (!titleMatches && !words.every((word) => title.includes(word) || normalizedBody.includes(word))) continue;

    const phrasePosition = normalizedBody.indexOf(phrase);
    const firstWord = words.find((word) => normalizedBody.includes(word));
    const position = phrasePosition >= 0 ? phrasePosition : firstWord ? normalizedBody.indexOf(firstWord) : 0;
    const rank = title === phrase ? 0 : title.includes(phrase) ? 1 : titleMatches ? 2 : phrasePosition >= 0 ? 3 : 4;
    matches.push({ post, body, position, rank });
  }

  return matches.sort((a, b) => a.rank - b.rank || a.post.title.localeCompare(b.post.title, 'en') ||
    a.post.url.localeCompare(b.post.url, 'en')).slice(0, limit).map(({ post, body, position }) => ({
    title: post.title,
    excerpt: excerptFor(body, position),
    type: post.type,
    url: basePath + post.url,
  }));
}
