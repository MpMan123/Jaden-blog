import Link from 'next/link';
import Admin from '@/features/cms/Admin';
import styles from '@/features/cms/Admin.module.css';

export const metadata = { title: 'Admin | Jaden Blog', robots: { index: false, follow: true } };

export default function AdminPage() {
  const enabled = process.env.NEXT_PUBLIC_CMS_ENABLED === '1';

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <nav className={styles.navigation} aria-label="Admin navigation">
          <div className={styles.breadcrumb}>
            <Link className={styles.brand} href="/">jaden.blog</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Admin</span>
          </div>
          <Link className={styles.backLink} href="/">
            <span aria-hidden="true">←</span> Back to blog
          </Link>
        </nav>
      </header>
      <main className={styles.content}>
        {enabled ? <Admin /> : (
          <section className={styles.signIn} aria-labelledby="cms-unavailable">
            <h1 className={styles.heading} id="cms-unavailable"><span aria-hidden="true">&gt;</span> Admin</h1>
            <p className={styles.muted}>
              Sign in on the server-hosted version of Jaden Blog to write and publish posts.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
