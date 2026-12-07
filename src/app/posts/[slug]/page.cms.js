import { notFound } from 'next/navigation';
import ClientAppWrapper from '../../ClientAppWrapper';
import { cmsDatabase } from '@/server/cms/database';

export const dynamic = 'force-dynamic';

export default async function PublishedArticlePage({ params }) {
  const { slug } = await params;
  if (!await cmsDatabase().getPublished(slug)) notFound();
  return <ClientAppWrapper />;
}
