import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Theme = 'dark' | 'light'
const ThemeCtx = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'dark', toggle: () => {} })

const next = (t: Theme): Theme => (t === 'dark' ? 'light' : 'dark')
export const themeLabel = (t: Theme) => (t === 'dark' ? 'Dark' : 'Light')

const initial = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initial)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    if ((window as unknown as { __mwThemeFromUrl?: boolean }).__mwThemeFromUrl) return
    try { localStorage.setItem('mw-theme', theme) } catch { /* private mode */ }
  }, [theme])
  return <ThemeCtx.Provider value={{ theme, toggle: () => setTheme(next) }}>{children}</ThemeCtx.Provider>
}

export const useTheme = () => useContext(ThemeCtx)
export { next as nextTheme }

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
