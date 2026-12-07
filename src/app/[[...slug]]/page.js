import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import ClientAppWrapper from '../ClientAppWrapper';

export function generateStaticParams() {
  const paths = ['', 'home', 'archive', 'project', 'writeup', 'about']
    .map((route) => ({ slug: route ? [route] : [] }));
  const directory = join(process.cwd(), 'src/pages/WriteUp');

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.jsx')) {
      const name = entry.name.slice(0, -4);
      paths.push({ slug: ['writeup', name] }, { slug: ['WriteUp', name] });
    }
  }

  return paths;
}

export default function BlogPage() {
  return <ClientAppWrapper />;
}
