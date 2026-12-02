import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { Moon, Sun } from 'lucide-react'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'schoolmove.theme'
const TRANSITION_CLASS = 'theme-transition'
const TRANSITION_MS = 360

function systemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light'
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Read the theme chosen by the pre-render script, storage or the OS. */
export function getInitialTheme(): Theme {
  if (typeof document === 'undefined') return 'light'
  const attribute = document.documentElement.dataset.theme
  if (attribute === 'light' || attribute === 'dark') return attribute
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // Storage can be unavailable in hardened browsers; fall back to the OS.
  }
  return systemTheme()
}

function applyTheme(theme: Theme, animate: boolean) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (animate) {
    root.classList.add(TRANSITION_CLASS)
    window.setTimeout(() => root.classList.remove(TRANSITION_CLASS), TRANSITION_MS)
  }
  root.dataset.theme = theme
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'dark' ? '#080f1a' : '#f8fafc')
  try {
    window.localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // The theme still applies for this session when storage is blocked.
  }
}

interface ThemeValue {
  theme: Theme
  toggle: () => void
  setTheme: (theme: Theme) => void
}

const ThemeContext = createContext<ThemeValue | null>(null)

const defaultThemeValue: ThemeValue = {
  theme: 'light',
  toggle: () => undefined,
  setTheme: () => undefined,
}

/** App-wide theme state, persisted to localStorage and applied to <html>. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme)

  useEffect(() => {
    applyTheme(theme, false)
  }, [theme])

  const setTheme = useCallback((next: Theme) => {
    applyTheme(next, true)
    setThemeState(next)
  }, [])

  const toggle = useCallback(() => {
    setThemeState((current) => {
      const next: Theme = current === 'dark' ? 'light' : 'dark'
      applyTheme(next, true)
      return next
    })
  }, [])

  const value = useMemo(() => ({ theme, toggle, setTheme }), [theme, toggle, setTheme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

/** Safe outside a provider so isolated screen tests still render. */
export function useTheme(): ThemeValue {
  return useContext(ThemeContext) ?? defaultThemeValue
}

/**
 * Accessible light/dark switch with a sliding thumb and reduced-motion support.
 * It works both inside ThemeProvider and as a standalone control.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const context = useContext(ThemeContext)
  const [standaloneTheme, setStandaloneTheme] = useState<Theme>(getInitialTheme)
  const theme = context?.theme ?? standaloneTheme
  const isDark = theme === 'dark'

  const toggle = () => {
    if (context) {
      context.toggle()
      return
    }
    const next: Theme = isDark ? 'light' : 'dark'
    applyTheme(next, true)
    setStandaloneTheme(next)
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggle}
      className={`group relative inline-flex h-9 w-[68px] shrink-0 items-center rounded-full border p-1 shadow-inner transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${
        isDark ? 'border-teal/40 bg-slate-800' : 'border-slate-300 bg-slate-100'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-between px-2.5"
      >
        <Sun
          size={14}
          className={isDark ? 'text-slate-500' : 'text-brand-amber'}
          strokeWidth={2.4}
        />
        <Moon
          size={14}
          className={isDark ? 'text-teal' : 'text-slate-400'}
          strokeWidth={2.4}
        />
      </span>
      <span
        aria-hidden="true"
        className={`theme-toggle-knob relative z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-300 ease-out ${
          isDark ? 'translate-x-[30px] bg-slate-950' : 'translate-x-0'
        }`}
      >
        {isDark ? (
          <Moon size={12} className="text-teal" strokeWidth={2.5} />
        ) : (
          <Sun size={12} className="text-brand-amber" strokeWidth={2.5} />
        )}
      </span>
    </button>
  )
}
