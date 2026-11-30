/** Bearer token storage. sessionStorage keeps the session scoped to the browser tab. */

export const TOKEN_STORAGE_KEY = 'schoolmove.access.token'

export function getAccessToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setAccessToken(token: string): void {
  try {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
  } catch {
    // Restricted browsers can block storage; the in-memory session still works.
  }
}

export function clearAccessToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // Ignore storage failures.
  }
}
