/** Light/dark, remembered per browser. `system` follows the OS until changed. */
export type ThemePreference = 'system' | 'light' | 'dark';

export function currentTheme(): 'light' | 'dark' {
  if (import.meta.env.SSR || typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function systemTheme(): 'light' | 'dark' {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function paint(resolved: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#10121b' : '#f8f9fc');
}

export function applyTheme(theme: 'light' | 'dark'): void {
  paint(theme);
  try {
    localStorage.setItem('nc-theme', theme);
    localStorage.setItem('nc-theme-preference', theme);
  } catch { /* nothing to remember in private mode */ }
}

export function applyThemePreference(preference: ThemePreference): void {
  const resolved = preference === 'system' ? systemTheme() : preference;
  paint(resolved);
  try {
    localStorage.setItem('nc-theme-preference', preference);
    localStorage.setItem('nc-theme', resolved);
  } catch { /* private mode */ }
}

export function themePreference(): ThemePreference {
  if (typeof localStorage === 'undefined') return 'system';
  try {
    const value = localStorage.getItem('nc-theme-preference') || localStorage.getItem('nc-theme');
    return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
  } catch { return 'system'; }
}

export function toggleTheme(): 'light' | 'dark' {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  return next;
}

let systemListenerAttached = false;
export function initializeTheme(): void {
  if (typeof window === 'undefined') return;
  const preference = themePreference();
  paint(preference === 'system' ? systemTheme() : preference);
  if (!systemListenerAttached) {
    systemListenerAttached = true;
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (themePreference() === 'system') paint(systemTheme());
    });
  }
}
