import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { fetchCurrentUser, signIn as apiSignIn } from '../../services/auth'
import { clearAccessToken, getAccessToken } from '../../services/token'
import { appRoleFor, type AppRole, type AuthUser } from '../../types/auth'

type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

interface AuthValue {
  status: AuthStatus
  user: AuthUser | null
  role: AppRole | null
  signIn: (username: string, password: string) => Promise<AuthUser>
  signOut: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

/** Real JWT-backed session state, shared by all role layouts and route guards. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(() =>
    getAccessToken() ? 'loading' : 'anonymous',
  )
  const [user, setUser] = useState<AuthUser | null>(null)

  useEffect(() => {
    if (!getAccessToken()) return
    let active = true
    fetchCurrentUser()
      .then((current) => {
        if (!active) return
        setUser(current)
        setStatus('authenticated')
      })
      .catch(() => {
        if (!active) return
        setUser(null)
        setStatus('anonymous')
      })
    return () => {
      active = false
    }
  }, [])

  const signIn = useCallback(async (username: string, password: string) => {
    await apiSignIn(username, password)
    try {
      const current = await fetchCurrentUser()
      setUser(current)
      setStatus('authenticated')
      return current
    } catch (error) {
      clearAccessToken()
      setUser(null)
      setStatus('anonymous')
      throw error
    }
  }, [])

  const signOut = useCallback(() => {
    clearAccessToken()
    setUser(null)
    setStatus('anonymous')
  }, [])

  const value = useMemo(
    () => ({ status, user, role: user ? appRoleFor(user.role) : null, signIn, signOut }),
    [status, user, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
