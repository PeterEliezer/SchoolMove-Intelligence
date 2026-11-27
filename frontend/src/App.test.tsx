import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { getHealth } from './services/api'
import type { HealthResponse } from './types/health'

vi.mock('./services/api', () => ({
  getHealth: vi.fn(),
  API_BASE_URL: 'http://127.0.0.1:8000',
  describeApiError: vi.fn((error: unknown) => String(error)),
}))

const healthyResponse: HealthResponse = {
  status: 'ok',
  app: 'SchoolMove Intelligence API',
  version: '0.1.0',
  phase: 1,
  timestamp: '2026-01-01T00:00:00Z',
  database: { status: 'ok', backend: 'sqlite', detail: 'connection verified' },
  hardware_connected: false,
}

describe('Phase 1 foundation screen', () => {
  beforeEach(() => {
    vi.mocked(getHealth).mockReset()
  })

  it('shows a connected state when the backend responds', async () => {
    vi.mocked(getHealth).mockResolvedValue(healthyResponse)
    render(<App />)

    expect(await screen.findByText('Backend connected')).toBeInTheDocument()
    expect(screen.getByText('SQLITE')).toBeInTheDocument()
    expect(screen.getByText('Not connected')).toBeInTheDocument()
  })

  it('shows an error state when the backend is unreachable', async () => {
    vi.mocked(getHealth).mockRejectedValue(new Error('network down'))
    render(<App />)

    expect(await screen.findByText('Backend unavailable')).toBeInTheDocument()
  })
})
