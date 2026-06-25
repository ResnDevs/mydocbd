import { useNavigate } from 'react-router-dom';
import { useCallback } from 'react';

export function useGlobalSearch(basePath: string) {
  const navigate = useNavigate();
  return useCallback(
    (query: string) => {
      const q = query.trim();
      if (q.length >= 2) {
        navigate(`${basePath}?q=${encodeURIComponent(q)}`);
      }
    },
    [navigate, basePath],
  );
}
