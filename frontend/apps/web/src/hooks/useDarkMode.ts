import { useEffect, useState } from 'react';

const KEY = 'cc_dark_mode';

export function useDarkMode() {
  const [dark, setDark] = useState(() => localStorage.getItem(KEY) === '1');

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem(KEY, dark ? '1' : '0');
  }, [dark]);

  return { dark, toggle: () => setDark((d) => !d) };
}
