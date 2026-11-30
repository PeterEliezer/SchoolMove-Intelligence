import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { Spinner } from '../../components/ui'
import type { AppRole } from '../../types/auth'
import { useAuth } from './AuthContext'

/** Blocks role workspaces until a valid token is resolved and the role matches. */
export function RoleGuard({ role, children }: { role: AppRole; children: ReactNode }) {
  const { status, role: currentRole } = useAuth()

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-slate-500">
        <Spinner /> Checking your session…
      </div>
    )
  }

  if (status !== 'authenticated' || currentRole !== role) {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}
