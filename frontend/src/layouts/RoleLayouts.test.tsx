import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { ToastProvider } from '../components/ui'
import { AuthProvider } from '../features/auth/AuthContext'
import { fetchCurrentUser } from '../services/auth'
import { getMeta } from '../services/meta'
import type { BackendRole } from '../types/auth'
import type { MetaResponse } from '../types/meta'

vi.mock('../services/auth', () => ({ signIn: vi.fn(), fetchCurrentUser: vi.fn() }))
vi.mock('../services/meta', () => ({ getMeta: vi.fn() }))
vi.mock('../pages/LoginPage', () => ({
  default: () => <h2>Sign in</h2>,
}))

const meta: MetaResponse = {
  app: 'SchoolMove Intelligence API',
  version: '0.1.0',
  phase: 3,
  phase_name: 'Authentication and access control',
  modules: [
    { key: 'ui', name: 'UI foundation', phase: 2, status: 'available' },
    { key: 'students', name: 'Student management', phase: 4, status: 'planned' },
    { key: 'gps', name: 'GPS and live map', phase: 10, status: 'planned' },
  ],
}

function mockSession(role: BackendRole) {
  sessionStorage.setItem('schoolmove.access.token', 'test-token')
  vi.mocked(fetchCurrentUser).mockResolvedValue({
    id: 1,
    username: role,
    email: `${role}@example.test`,
    role,
    is_active: true,
  })
}

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

describe('Role layouts and guard', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.mocked(fetchCurrentUser).mockReset()
    vi.mocked(getMeta).mockReset()
    vi.mocked(getMeta).mockResolvedValue(meta)
  })

  it('shows the administrator sidebar and backend-driven placeholder phase', async () => {
    mockSession('admin')
    renderApp('/admin/students')

    expect(
      await screen.findByRole('navigation', { name: 'Administrator navigation' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Live fleet map' })).toBeInTheDocument()
    expect(await screen.findByText('This module is not implemented yet')).toBeInTheDocument()
    expect(await screen.findByText(/scheduled for Phase 4/)).toBeInTheDocument()
  })

  it('shows driver bottom navigation', async () => {
    mockSession('driver')
    renderApp('/driver')

    const nav = await screen.findByRole('navigation', { name: 'Driver navigation' })
    expect(within(nav).getByRole('link', { name: 'Passengers' })).toBeInTheDocument()
    expect(screen.getByText('No active trip')).toBeInTheDocument()
  })

  it('shows parent bottom navigation for a guardian account', async () => {
    mockSession('guardian')
    renderApp('/parent')

    const nav = await screen.findByRole('navigation', { name: 'Parent navigation' })
    expect(within(nav).getByRole('link', { name: 'Bus map' })).toBeInTheDocument()
    expect(screen.getByText('No linked children yet')).toBeInTheDocument()
  })

  it('redirects to login when no token is stored', async () => {
    renderApp('/admin')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('redirects to login when the token role does not match the workspace', async () => {
    mockSession('driver')
    renderApp('/admin')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })
})
