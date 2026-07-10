import { useCallback, useEffect, useState } from 'react';
import { applyTheme, getStoredTheme, toggleTheme, type Theme } from '@/utils/theme';

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => getStoredTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const switchTheme = useCallback(() => {
    setTheme((prev) => toggleTheme(prev));
  }, []);

  return { theme, switchTheme, isDark: theme === 'dark' };
}
