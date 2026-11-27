import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { ToastProvider } from '../components/ui'
import { AuthPreviewProvider } from '../features/auth/AuthPreviewContext'
import { getMeta } from '../services/meta'
import type { MetaResponse } from '../types/meta'

vi.mock('../services/meta', () => ({ getMeta: vi.fn() }))

const meta: MetaResponse = {
  app: 'SchoolMove Intelligence API',
  version: '0.1.0',
  phase: 2,
  phase_name: 'UI foundation',
  modules: [
    { key: 'ui', name: 'UI foundation', phase: 2, status: 'available' },
    { key: 'students', name: 'Student management', phase: 4, status: 'planned' },
    { key: 'gps', name: 'GPS and live map', phase: 10, status: 'planned' },
  ],
}

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AuthPreviewProvider>
          <App />
        </AuthPreviewProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

describe('Role layouts and guard', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.mocked(getMeta).mockReset()
    vi.mocked(getMeta).mockResolvedValue(meta)
  })

  it('shows the administrator sidebar and backend-driven placeholder phase', async () => {
    sessionStorage.setItem('schoolmove.preview.role', 'admin')
    renderApp('/admin/students')

    expect(screen.getByRole('navigation', { name: 'Administrator navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Live fleet map' })).toBeInTheDocument()
    expect(await screen.findByText('This module is not implemented yet')).toBeInTheDocument()
    expect(await screen.findByText(/scheduled for Phase 4/)).toBeInTheDocument()
  })

  it('shows driver bottom navigation', () => {
    sessionStorage.setItem('schoolmove.preview.role', 'driver')
    renderApp('/driver')

    const nav = screen.getByRole('navigation', { name: 'Driver navigation' })
    expect(nav).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Passengers' })).toBeInTheDocument()
    expect(screen.getByText('No active trip')).toBeInTheDocument()
  })

  it('shows parent bottom navigation and status unavailable', () => {
    sessionStorage.setItem('schoolmove.preview.role', 'parent')
    renderApp('/parent')

    const nav = screen.getByRole('navigation', { name: 'Parent navigation' })
    expect(nav).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Bus map' })).toBeInTheDocument()
    expect(screen.getByText('No linked children yet')).toBeInTheDocument()
  })

  it('redirects to login when no preview role is selected', async () => {
    renderApp('/admin')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })
})
