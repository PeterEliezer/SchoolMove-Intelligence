import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuthPreview, type PreviewRole } from './AuthPreviewContext'

/** Structural preview of role protection; real authorization arrives in Phase 3. */
export function RoleGuard({ role, children }: { role: PreviewRole; children: ReactNode }) {
  const { role: currentRole } = useAuthPreview()
  if (currentRole !== role) return <Navigate to="/login" replace />
  return <>{children}</>
}
