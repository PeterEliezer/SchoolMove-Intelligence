import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type PreviewRole = 'admin' | 'driver' | 'parent'

const STORAGE_KEY = 'schoolmove.preview.role'

interface AuthPreviewValue {
  role: PreviewRole | null
  signInPreview: (role: PreviewRole) => void
  signOutPreview: () => void
}

const AuthPreviewContext = createContext<AuthPreviewValue | null>(null)

function readStoredRole(): PreviewRole | null {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY)
    return value === 'admin' || value === 'driver' || value === 'parent' ? value : null
  } catch {
    return null
  }
}

/**
 * UI-only role state for the Phase 2 preview.
 * This is NOT authentication: no credentials, JWTs or passwords are involved.
 * Real JWT authentication is implemented in Phase 3.
 */
export function AuthPreviewProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<PreviewRole | null>(readStoredRole)

  const signInPreview = useCallback((nextRole: PreviewRole) => {
    setRole(nextRole)
    try {
      sessionStorage.setItem(STORAGE_KEY, nextRole)
    } catch {
      // sessionStorage can be unavailable in restricted browsers; preview still works.
    }
  }, [])

  const signOutPreview = useCallback(() => {
    setRole(null)
    try {
      sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore storage failures.
    }
  }, [])

  const value = useMemo(
    () => ({ role, signInPreview, signOutPreview }),
    [role, signInPreview, signOutPreview],
  )

  return <AuthPreviewContext.Provider value={value}>{children}</AuthPreviewContext.Provider>
}

export function useAuthPreview(): AuthPreviewValue {
  const context = useContext(AuthPreviewContext)
  if (!context) throw new Error('useAuthPreview must be used inside AuthPreviewProvider')
  return context
}
