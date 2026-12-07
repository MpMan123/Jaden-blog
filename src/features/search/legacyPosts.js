const sources = {
  archive: { path: '/archive/', type: 'note' },
  AdventOfPwn2025: { path: '/writeup/AdventOfPwn2025/', type: 'writeup' },
  ApoorvCtf: { path: '/writeup/ApoorvCtf2026/', type: 'writeup' },
  PwnCollege: { path: '/writeup/PwnCollege/', type: 'writeup' },
};

// Match the direct Markdown children rendered by the legacy views.
const markdown = import.meta.webpackContext('../../content', {
  recursive: true,
  regExp: /^\.\/(archive|AdventOfPwn2025|ApoorvCtf|PwnCollege)\/[^/]+\.md$/,
});

export const legacyPosts = markdown.keys().map((key) => {
  const [, group, file] = key.split('/');
  const id = file.slice(0, -3);
  const { path, type } = sources[group];
  const content = markdown(key);
  const contents = content.default ?? content;
  const frontmatter = contents.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  const body = frontmatter ? contents.slice(frontmatter[0].length) : contents;
  const title = frontmatter?.[1].match(/^title:[ \t]*(.+)$/m)?.[1].trim().replace(/^(["'])(.*)\1$/, '$2') ||
    body.match(/^#[ \t]+(.+)$/m)?.[1].trim() || id.replace(/[-_]/g, ' ');

  return { title, body, type, url: `${path}#${encodeURIComponent(id)}` };
});
