'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import PostMarkdown from './PostMarkdown.jsx';
import styles from './Admin.module.css';

const apiBase = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api/cms`;
const slugPattern = '[a-z0-9]+(-[a-z0-9]+)*';
const slugMaxLength = 100;
const emptyDraft = { slug: '', title: '', body: '', type: 'writeup' };

function slugFromTitle(title) {
  return title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-/, '').slice(0, slugMaxLength).replace(/-$/, '');
}

async function request(path, { method = 'GET', body, headers, signal } = {}) {
  const response = await fetch(`${apiBase}${path}/`, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const error = new Error(data?.error || `Request failed (${response.status}).`);
    error.status = response.status;
    error.path = path;
    throw error;
  }

  return data;
}

function Status({ status }) {
  return (
    <span className={status === 'published' ? styles.published : styles.muted}>
      {status === 'published' ? 'Published' : 'Draft'}
    </span>
  );
}

export default function Admin() {
  const [authenticated, setAuthenticated] = useState(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [posts, setPosts] = useState(null);
  const [savedPost, setSavedPost] = useState(null);
  const [form, setForm] = useState(null);
  const [customSlug, setCustomSlug] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [pending, setPending] = useState('Checking session…');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const editorHeading = useRef(null);
  const busy = Boolean(pending);
  const baseline = savedPost ?? emptyDraft;
  const dirty = Boolean(form && Object.keys(emptyDraft).some((field) => form[field] !== baseline[field]));

  const loadPosts = useCallback(async (signal) => {
    const data = await request('/posts', { signal });
    if (!signal?.aborted) setPosts(data.posts);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    request('/session', { signal })
      .then(async (session) => {
        if (signal.aborted) return;
        setAuthenticated(session.authenticated);
        if (session.authenticated) {
          setPending('Loading posts…');
          await loadPosts(signal);
        }
      })
      .catch((failure) => {
        if (signal.aborted) return;
        if (failure.status === 401) setAuthenticated(false);
        setError(failure.message);
      })
      .finally(() => {
        if (!signal.aborted) setPending('');
      });
    return () => controller.abort();
  }, [loadPosts]);

  useEffect(() => {
    if (!dirty) return;

    function warnBeforeLeaving(event) {
      event.preventDefault();
      event.returnValue = true;
    }

    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [dirty]);

  async function runAction(message, action) {
    if (busy) return;

    setPending(message);
    setError('');
    setSuccess('');
    try {
      await action();
    } catch (failure) {
      if (failure.status === 401 && (authenticated || failure.path !== '/session')) {
        setAuthenticated(false);
        setPosts(null);
        setError(`Sign in again to continue. ${failure.message}`);
      } else if (failure.status === 412 && failure.path?.startsWith('/posts/')) {
        const recovery = savedPost ? 'Refresh posts and reopen this post to load the latest version.'
          : 'Choose a different slug to create this draft.';
        setError(`${failure.message} ${recovery}`);
      } else {
        setError(failure.message);
      }
    } finally {
      setPending('');
    }
  }

  function signIn(event) {
    event.preventDefault();
    runAction('Signing in…', async () => {
      await request('/session', { method: 'POST', body: { username: username.trim(), password } });
      setPassword('');
      setAuthenticated(true);
      setPending('Loading posts…');
      await loadPosts();
    });
  }

  function canLeaveEditor() {
    return !dirty || window.confirm('Discard your unsaved changes?');
  }

  function signOut() {
    if (!canLeaveEditor()) return;

    runAction('Signing out…', async () => {
      await request('/session', { method: 'DELETE' });
      setAuthenticated(false);
      setPosts(null);
      setSavedPost(null);
      setForm(null);
      setSuccess('Signed out.');
    });
  }

  function openEditor(post) {
    if (post && post.slug === savedPost?.slug && post.updatedAt === savedPost.updatedAt) {
      editorHeading.current?.focus();
      return;
    }
    if (!canLeaveEditor()) return;

    setSavedPost(post);
    setForm(post ?? emptyDraft);
    setCustomSlug(false);
    setShowPreview(false);
    setError('');
    setSuccess('');
    window.requestAnimationFrame(() => editorHeading.current?.focus());
  }

  function changeTitle(title) {
    setForm((current) => ({
      ...current,
      title,
      slug: savedPost || customSlug ? current.slug : slugFromTitle(title),
    }));
  }

  function savePost(event) {
    event.preventDefault();
    const status = event.nativeEvent.submitter?.value || savedPost?.status || 'draft';
    const { slug, title, body, type } = form;
    if (!title.trim()) {
      setError('Enter a post title.');
      setSuccess('');
      event.currentTarget.elements.title.focus();
      return;
    }

    const statusChanged = savedPost && status !== savedPost.status;
    const publishing = status === 'published';
    const message = statusChanged ? (publishing ? 'Publishing…' : 'Unpublishing…') : 'Saving…';
    runAction(message, async () => {
      const { post } = await request(`/posts/${encodeURIComponent(slug)}`, {
        method: 'PUT',
        headers: savedPost ? { 'If-Match': `"${savedPost.updatedAt}"` } : { 'If-None-Match': '*' },
        body: { title, body, type, status },
      });
      setSavedPost(post);
      setForm(post);
      setPosts((current) => {
        const list = current ?? [];
        return list.some((item) => item.slug === post.slug)
          ? list.map((item) => item.slug === post.slug ? post : item)
          : [post, ...list];
      });
      setSuccess(statusChanged ? (publishing ? 'Post published.' : 'Post unpublished.') : 'Post saved.');
    });
  }

  if (!authenticated) {
    return (
      <section className={styles.signIn} aria-labelledby="cms-sign-in">
        <div>
          <h1 className={styles.heading} id="cms-sign-in"><span aria-hidden="true">&gt;</span> Admin sign in</h1>
          <p className={styles.muted}>Sign in to write, edit, and publish posts.</p>
        </div>
        <form className={styles.signInForm} onSubmit={signIn}>
          <label className={styles.field} htmlFor="cms-username">
            Username
            <input id="cms-username" name="username" autoComplete="username" autoCapitalize="none"
              spellCheck={false} maxLength={128} required value={username}
              onChange={(event) => setUsername(event.target.value)} />
          </label>
          <label className={styles.field} htmlFor="cms-password">
            Password
            <input id="cms-password" name="password" type="password" autoComplete="current-password"
              required value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          <button className={styles.primary} type="submit" disabled={busy}>Sign in</button>
        </form>
        {(pending || success) && <p className={styles.muted} role="status">{pending || success}</p>}
        {error && <p className={styles.signInError} role="alert">{error}</p>}
      </section>
    );
  }

  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.heading}><span aria-hidden="true">&gt;</span> Blog admin</h1>
        <button type="button" disabled={busy} onClick={signOut}>Sign out</button>
      </header>

      <div className={styles.feedback}>
        <p role="status">{pending || success}</p>
        {error && <p role="alert">{error}</p>}
      </div>

      <div className={styles.workspace}>
          <aside className={styles.panel} aria-labelledby="cms-posts">
            <div className={styles.sectionHeader}>
              <h2 id="cms-posts">Posts</h2>
              <button className={styles.primary} type="button" onClick={() => openEditor(null)}
                disabled={busy}>New draft</button>
            </div>
            <button type="button" disabled={busy}
              onClick={() => runAction('Loading posts…', () => loadPosts())}>Refresh posts</button>
            {posts?.length === 0 && <p className={styles.muted}>No posts yet.</p>}
            {posts?.length > 0 && (
              <ul className={styles.postList}>
                {posts.map((post) => (
                  <li key={post.slug}>
                    <button type="button" className={styles.postButton} disabled={busy}
                      aria-current={savedPost?.slug === post.slug ? 'true' : undefined}
                      onClick={() => openEditor(post)}>
                      <span>{post.title || post.slug}</span>
                      <small><Status status={post.status} /></small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          <section className={styles.panel} aria-labelledby="cms-editor">
            <div className={styles.sectionHeader}>
              <h2 id="cms-editor" ref={editorHeading} tabIndex={-1}>
                {form && !savedPost ? 'New draft' : 'Post editor'}
              </h2>
              {form && <Status status={savedPost?.status} />}
              {savedPost?.status === 'published' && (
                <Link href={`/posts/${encodeURIComponent(savedPost.slug)}/`} target="_blank"
                  rel="noopener noreferrer" aria-label="View public article (opens in a new tab)">
                  View public article ↗
                </Link>
              )}
            </div>
            {!form ? <p className={styles.muted}>Select a post or create a draft.</p> : (
              <form onSubmit={savePost}>
                <fieldset className={styles.fields} disabled={busy}>
                  <label className={styles.field} htmlFor="cms-title">
                    Title
                    <input id="cms-title" name="title" value={form.title} required
                      onChange={(event) => changeTitle(event.target.value)} />
                  </label>
                  <div className={styles.metadata}>
                    <label className={styles.field} htmlFor="cms-slug">
                      Slug
                      <input id="cms-slug" value={form.slug} readOnly={Boolean(savedPost)}
                        required pattern={slugPattern} maxLength={slugMaxLength} spellCheck={false}
                        aria-describedby={savedPost ? undefined : 'cms-slug-help'}
                        onChange={(event) => {
                          setCustomSlug(true);
                          setForm({ ...form, slug: event.target.value });
                        }} />
                      {!savedPost && <small id="cms-slug-help">Lowercase letters, numbers, and hyphens. Fixed after saving.</small>}
                    </label>
                    <label className={styles.field} htmlFor="cms-type">
                      Type
                      <select id="cms-type" value={form.type}
                        onChange={(event) => setForm({ ...form, type: event.target.value })}>
                        <option value="writeup">Write-up</option>
                        <option value="note">Note</option>
                      </select>
                    </label>
                  </div>
                  <div className={styles.sectionHeader}>
                    <label htmlFor="cms-body">Markdown</label>
                    <button type="button" aria-expanded={showPreview} aria-controls="cms-preview"
                      onClick={() => setShowPreview(!showPreview)}>
                      {showPreview ? 'Hide preview' : 'Show preview'}
                    </button>
                  </div>
                  <div className={showPreview ? styles.split : undefined}>
                    <textarea id="cms-body" value={form.body} rows={14} spellCheck={false}
                      onChange={(event) => setForm({ ...form, body: event.target.value })} />
                    <section id="cms-preview" hidden={!showPreview} className={styles.preview}
                      aria-labelledby="cms-preview-title">
                      <h3 id="cms-preview-title">Preview</h3>
                      {showPreview && (form.body.trim() ? <PostMarkdown body={form.body} />
                        : <p className={styles.muted}>Write some Markdown to preview it here.</p>)}
                    </section>
                  </div>
                  <div className={styles.actions}>
                    <button className={styles.primary} type="submit" value={savedPost?.status ?? 'draft'}>
                      {savedPost?.status === 'published' ? 'Save changes' : 'Save draft'}
                    </button>
                    {savedPost && (
                      <button type="submit" value={savedPost.status === 'published' ? 'draft' : 'published'}>
                        {savedPost.status === 'published' ? 'Unpublish' : 'Publish'}
                      </button>
                    )}
                    {dirty && <small className={styles.muted}>Unsaved changes</small>}
                  </div>
                </fieldset>
              </form>
            )}
          </section>
      </div>
    </>
  );
}
