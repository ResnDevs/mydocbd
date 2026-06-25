import { useEffect } from 'react';

type PageMeta = {
  title: string;
  description?: string;
  /** Path for og:url, e.g. `/blood/knock-us` */
  path?: string;
};

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  const prev = el.content;
  el.content = content;
  return { el, prev };
}

/** Sets document title, meta description, and Open Graph tags; restores on unmount. */
export function usePageMeta({ title, description, path }: PageMeta) {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = title;

    const managed: { el: HTMLMetaElement; prev: string; created: boolean }[] = [];
    const track = (attr: 'name' | 'property', key: string, content: string) => {
      const existing = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      const { el, prev } = upsertMeta(attr, key, content);
      managed.push({ el, prev, created: !existing });
    };

    if (description) {
      track('name', 'description', description);
      track('property', 'og:description', description);
    }
    track('property', 'og:title', title);
    track('property', 'og:type', 'website');
    const url = path ? `${window.location.origin}${path}` : window.location.href;
    track('property', 'og:url', url);

    return () => {
      document.title = prevTitle;
      for (const { el, prev, created } of managed) {
        if (created) {
          el.remove();
        } else {
          el.content = prev;
        }
      }
    };
  }, [title, description, path]);
}

/** @deprecated Prefer usePageMeta for public pages with social sharing. */
export function useDocumentTitle(title: string) {
  usePageMeta({ title });
}
