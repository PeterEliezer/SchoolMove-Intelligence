import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { getHealth } from '../services/api'
import type { HealthResponse } from '../types/health'
import { SimulationBanner } from './SimulationBanner'

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api')>()
  return { ...actual, getHealth: vi.fn() }
})

const healthyResponse: HealthResponse = {
  status: 'ok',
  app: 'SchoolMove Intelligence API',
  version: '1.0.0',
  timestamp: '2026-01-01T00:00:00Z',
  database: { status: 'ok', backend: 'sqlite', detail: 'connection verified' },
  hardware_connected: false,
  devices_online: 0,
}

describe('Hardware status banner', () => {
  it('reports live devices only when the backend has a recent heartbeat', async () => {
    vi.mocked(getHealth).mockResolvedValue({
      ...healthyResponse,
      hardware_connected: true,
      devices_online: 2,
    })

    render(<SimulationBanner context="Fleet map" />)

    expect(await screen.findByText(/HARDWARE CONNECTED/)).toBeInTheDocument()
    expect(screen.getByText(/2 vehicle devices online/)).toBeInTheDocument()
  })
})
