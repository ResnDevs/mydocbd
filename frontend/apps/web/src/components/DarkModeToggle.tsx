import { Moon, Sun } from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';
import { isAndroidApp } from '../lib/android-app';

/** Floating theme toggle — hidden in Android app (theme lives in Account/Settings). */
export function DarkModeToggle() {
  const { dark, toggle } = useDarkMode();

  if (isAndroidApp()) return null;

  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={toggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      style={{ position: 'fixed', bottom: 20, right: 20, zIndex: 100, boxShadow: 'var(--shadow-card)' }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
