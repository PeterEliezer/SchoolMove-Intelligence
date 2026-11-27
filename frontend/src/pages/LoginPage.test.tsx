import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import { AuthPreviewProvider } from '../features/auth/AuthPreviewContext'
import { getMeta } from '../services/meta'
import type { MetaResponse } from '../types/meta'
import LoginPage from './LoginPage'

vi.mock('../services/meta', () => ({ getMeta: vi.fn() }))

const meta: MetaResponse = {
  app: 'SchoolMove Intelligence API',
  version: '0.1.0',
  phase: 2,
  phase_name: 'UI foundation',
  modules: [],
}

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <ToastProvider>
        <AuthPreviewProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/admin" element={<div>Admin workspace</div>} />
            <Route path="/driver" element={<div>Driver workspace</div>} />
            <Route path="/parent" element={<div>Parent workspace</div>} />
          </Routes>
        </AuthPreviewProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

describe('Login preview screen', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.mocked(getMeta).mockReset()
    vi.mocked(getMeta).mockResolvedValue(meta)
  })

  it('navigates to the selected role workspace in preview mode', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.click(screen.getByRole('radio', { name: 'Administrator' }))
    await user.click(screen.getByRole('button', { name: /Continue in preview/ }))

    expect(await screen.findByText('Admin workspace')).toBeInTheDocument()
    expect(sessionStorage.getItem('schoolmove.preview.role')).toBe('admin')
  })

  it('shows an error when no role is selected', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.click(screen.getByRole('button', { name: /Continue in preview/ }))

    expect(await screen.findByText('Choose a role to preview.')).toBeInTheDocument()
  })

  it('shows the backend phase reported by the API', async () => {
    renderLogin()
    expect(await screen.findByText(/Backend phase 2/)).toBeInTheDocument()
  })
})
