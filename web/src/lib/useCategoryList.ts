import { useEffect, useState } from 'react';
import { apiFetch } from './api';
import type { Category } from './types';

// Categories for pages that only need them for icons. A failed request leaves the
// list empty and the page falls back to name-based icons.
export function useCategoryList(): Category[] {
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    let cancelled = false;
    apiFetch<Category[]>('/categories?include_inactive=true')
      .then((list) => {
        if (!cancelled) setCategories(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return categories;
}
