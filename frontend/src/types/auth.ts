/** Roles as stored in the backend `users` table. */
export type BackendRole = 'admin' | 'driver' | 'guardian'

/** Roles used by the frontend routes (`guardian` is presented as `parent`). */
export type AppRole = 'admin' | 'driver' | 'parent'

export interface AuthUser {
  id: number
  username: string
  email: string
  role: BackendRole
  is_active: boolean
}

export interface LoginResponse {
  access_token: string
  token_type: string
  expires_in: number
  user: AuthUser
}

export function appRoleFor(role: BackendRole): AppRole {
  return role === 'guardian' ? 'parent' : role
}
