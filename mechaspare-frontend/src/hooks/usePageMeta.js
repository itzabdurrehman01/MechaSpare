// src/hooks/usePageMeta.js
// Lets a page set its own <title> and description (App sets route defaults first).
import { useEffect } from 'react';

export const usePageMeta = (meta) => {
  const title = meta?.title;
  const desc = meta?.desc;
  useEffect(() => {
    if (!title) return undefined;
    // After App's route-level defaults, which run in a parent effect.
    const t = setTimeout(() => {
      document.title = title;
      if (desc) document.querySelector('meta[name="description"]')?.setAttribute('content', desc);
    }, 0);
    return () => clearTimeout(t);
  }, [title, desc]);
};

export default usePageMeta;
