import { api } from './api'
import { clearAccessToken, setAccessToken } from './token'
import type { AuthUser, LoginResponse } from '../types/auth'

/** Exchange credentials for a JWT and keep it for subsequent requests. */
export async function signIn(username: string, password: string): Promise<AuthUser> {
  try {
    const { data } = await api.post<LoginResponse>('/api/auth/login', { username, password })
    setAccessToken(data.access_token)
    return data.user
  } catch (error) {
    clearAccessToken()
    throw error
  }
}

/** Restore the user behind a stored token, or clear it if the token is invalid. */
export async function fetchCurrentUser(): Promise<AuthUser> {
  try {
    const { data } = await api.get<AuthUser>('/api/auth/me')
    return data
  } catch (error) {
    clearAccessToken()
    throw error
  }
}
