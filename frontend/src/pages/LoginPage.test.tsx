import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import { AuthProvider } from '../features/auth/AuthContext'
import { fetchCurrentUser, signIn } from '../services/auth'
import { getMeta } from '../services/meta'
import type { AuthUser } from '../types/auth'
import type { MetaResponse } from '../types/meta'
import LoginPage from './LoginPage'

vi.mock('../services/auth', () => ({ signIn: vi.fn(), fetchCurrentUser: vi.fn() }))
vi.mock('../services/meta', () => ({ getMeta: vi.fn() }))

const meta: MetaResponse = {
  app: 'SchoolMove Intelligence API',
  version: '0.1.0',
  phase: 3,
  phase_name: 'Authentication and access control',
  modules: [],
}

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/admin" element={<div>Admin workspace</div>} />
            <Route path="/driver" element={<div>Driver workspace</div>} />
            <Route path="/parent" element={<div>Parent workspace</div>} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

function userFor(role: AuthUser['role']): AuthUser {
  return { id: 7, username: role, email: `${role}@example.test`, role, is_active: true }
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Username'), 'admin')
  await user.type(screen.getByLabelText('Password'), 'admin123')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('Login screen', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.mocked(signIn).mockReset()
    vi.mocked(fetchCurrentUser).mockReset()
    vi.mocked(getMeta).mockReset()
    vi.mocked(getMeta).mockResolvedValue(meta)
  })

  it('signs in and opens the workspace for the returned role', async () => {
    const browser = userEvent.setup()
    const admin = userFor('admin')
    vi.mocked(signIn).mockResolvedValue(admin)
    vi.mocked(fetchCurrentUser).mockResolvedValue(admin)
    renderLogin()

    await fillAndSubmit(browser)

    expect(signIn).toHaveBeenCalledWith('admin', 'admin123')
    expect(await screen.findByText('Admin workspace')).toBeInTheDocument()
  })

  it('opens the parent workspace for a guardian account', async () => {
    const browser = userEvent.setup()
    const guardian = userFor('guardian')
    vi.mocked(signIn).mockResolvedValue(guardian)
    vi.mocked(fetchCurrentUser).mockResolvedValue(guardian)
    renderLogin()

    await fillAndSubmit(browser)

    expect(await screen.findByText('Parent workspace')).toBeInTheDocument()
  })

  it('shows a clear error when credentials are rejected', async () => {
    const browser = userEvent.setup()
    const unauthorized = Object.assign(new AxiosError('Unauthorized'), {
      response: { status: 401 },
    })
    vi.mocked(signIn).mockRejectedValue(unauthorized)
    renderLogin()

    await fillAndSubmit(browser)

    expect(await screen.findByText('Incorrect username or password.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('shows the backend phase reported by the API', async () => {
    renderLogin()
    expect(await screen.findByText(/Backend phase 3/)).toBeInTheDocument()
  })
})
