import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { searchPosts, searchQueryLimit } from './searchPosts.js';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const cmsEnabled = process.env.NEXT_PUBLIC_CMS_ENABLED === '1';
const limit = 8;

async function loadResults(query, signal) {
  if (!cmsEnabled) {
    const { legacyPosts } = await import('./legacyPosts.js');
    return searchPosts(legacyPosts, query, { limit, basePath });
  }

  const params = new URLSearchParams({ q: query, limit: String(limit) });
  const response = await fetch(`${basePath}/api/cms/search/?${params}`, { signal, credentials: 'omit' });
  if (!response.ok) throw new Error('Search request failed.');
  return (await response.json()).results;
}

export default function BlogSearch() {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [active, setActive] = useState(-1);
  const activeOption = useRef(null);
  const listId = useId();
  const navigate = useNavigate();
  const query = value.trim();
  const expanded = open && Boolean(query);
  const current = result?.query === query ? result : null;
  const items = current?.items ?? [];

  useEffect(() => {
    if (!expanded) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const items = await loadResults(query, controller.signal);
        if (!controller.signal.aborted) setResult({ query, items });
      } catch {
        if (!controller.signal.aborted) setResult({ query, failed: true });
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [expanded, query]);

  useEffect(() => {
    activeOption.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function close() {
    setOpen(false);
    setActive(-1);
    setResult(null);
  }

  function select() {
    close();
    setValue('');
  }

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!query) return;
      event.preventDefault();
      setOpen(true);
      if (items.length) {
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        const start = active < 0 && direction < 0 ? 0 : active;
        setActive((start + direction + items.length) % items.length);
      }
    } else if (event.key === 'Enter' && expanded && items.length) {
      event.preventDefault();
      navigate(items[Math.max(active, 0)].url.slice(basePath.length));
      select();
    }
  }

  const status = !current ? 'Searching…' : current.failed ? 'Search is unavailable. Try again.' :
    items.length ? `${items.length} ${items.length === 1 ? 'result' : 'results'}` : 'No posts found.';

  return (
    <div role="search" className="relative min-w-0 w-44" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <input
        type="text"
        role="combobox"
        aria-label="Search blog posts"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && items[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        maxLength={searchQueryLimit}
        placeholder="Search posts…"
        value={value}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          if (query !== event.target.value.trim()) setResult(null);
          setValue(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={handleKeyDown}
        className="w-full rounded-sm border border-outline-variant bg-surface-container-low px-2 py-2 font-label-code text-xs text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline focus:outline-primary motion-safe:transition-colors"
      />
      {expanded && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(25rem,calc(100vw-2rem))] rounded-sm border border-outline-variant bg-surface-container-low p-1 shadow-xl">
          <p role="status" className={`px-3 py-2 text-xs text-on-surface-variant ${items.length ? 'sr-only' : ''}`}>
            {status}
          </p>
          <div id={listId} role="listbox" aria-label="Search results" aria-busy={!current}
            className="max-h-[min(23rem,55vh)] overflow-y-auto">
            {items.map((item, index) => (
              <Link
                key={item.url}
                id={`${listId}-${index}`}
                ref={index === active ? activeOption : null}
                role="option"
                aria-selected={index === active}
                tabIndex={-1}
                to={item.url.slice(basePath.length)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) select();
                }}
                className="block border-l-2 border-transparent px-3 py-2 hover:bg-surface-container-high aria-selected:border-primary aria-selected:bg-surface-container-high motion-safe:transition-colors motion-safe:duration-150"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-semibold text-on-surface">{item.title}</span>
                  <span className="shrink-0 font-label-code text-xs text-primary">{item.type === 'note' ? 'Note' : 'Write-up'}</span>
                </div>
                {item.excerpt && <p className="mt-1 line-clamp-2 break-words text-xs text-on-surface-variant">{item.excerpt}</p>}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
