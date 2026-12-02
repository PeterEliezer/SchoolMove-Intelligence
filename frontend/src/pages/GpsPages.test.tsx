import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import { listBuses } from '../services/fleet'
import {
  describeGpsError,
  getLatestGpsPositions,
  getTripTrack,
  recordGpsPosition,
} from '../services/gps'
import { listTrips } from '../services/trips'
import type { Bus } from '../types/fleet'
import type { GpsPosition } from '../types/gps'
import type { Trip } from '../types/trips'
import AdminLiveMapPage from './admin/AdminLiveMapPage'
import ParentBusMapPage from './parent/ParentBusMapPage'

vi.mock('../components/FleetMap', () => ({
  FleetMap: ({ positions }: { positions: GpsPosition[] }) => (
    <div data-testid="fleet-map">{positions.length} markers</div>
  ),
}))
vi.mock('../services/fleet', () => ({
  listBuses: vi.fn(),
}))
vi.mock('../services/trips', () => ({
  listTrips: vi.fn(),
}))
vi.mock('../services/gps', () => ({
  describeGpsError: vi.fn((error: unknown) => String(error)),
  getGpsPosition: vi.fn(),
  getLatestGpsPositions: vi.fn(),
  getTripTrack: vi.fn(),
  listGpsPositions: vi.fn(),
  recordGpsPosition: vi.fn(),
}))

const bus: Bus = {
  id: 2,
  registration_number: 'RAD-123',
  name: 'Bus A',
  capacity: 40,
  device_id: 'DEV-01',
  status: 'active',
  drivers: [],
}

const trip: Trip = {
  id: 7,
  route_id: 3,
  bus_id: bus.id,
  driver_id: 4,
  trip_type: 'morning',
  scheduled_start: '2026-12-02T07:00:00',
  actual_start: '2026-12-02T07:02:00',
  actual_end: null,
  status: 'active',
  created_at: '2026-12-01T00:00:00',
  route: { id: 3, name: 'Morning Loop', status: 'active' },
  bus: {
    id: bus.id,
    registration_number: bus.registration_number,
    name: bus.name,
    status: bus.status,
  },
  driver: { id: 4, driver_code: 'DRV-1', name: 'Eric Driver', status: 'active' },
}

const position: GpsPosition = {
  id: 5,
  bus_id: bus.id,
  trip_id: trip.id,
  latitude: -1.503,
  longitude: 29.65,
  recorded_at: '2026-12-02T07:05:00',
  source: 'simulation',
  accuracy: 4,
  bus: trip.bus,
  trip: { id: trip.id, route_name: trip.route.name, status: trip.status },
}

function renderPage(page: ReactNode) {
  return render(
    <MemoryRouter>
      <ToastProvider>{page}</ToastProvider>
    </MemoryRouter>,
  )
}

describe('Phase 10 GPS screens', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getLatestGpsPositions).mockResolvedValue({ items: [position], count: 1 })
    vi.mocked(listBuses).mockResolvedValue({
      items: [bus],
      total: 1,
      limit: 100,
      offset: 0,
    })
    vi.mocked(listTrips).mockResolvedValue({
      items: [trip],
      total: 1,
      limit: 100,
      offset: 0,
    })
    vi.mocked(recordGpsPosition).mockResolvedValue(position)
  })

  it('shows the latest admin positions with honest source labels', async () => {
    renderPage(<AdminLiveMapPage />)

    expect(await screen.findByRole('heading', { name: 'Live fleet map' })).toBeInTheDocument()
    expect(await screen.findByText('RAD-123')).toBeInTheDocument()
    expect(screen.getByText('Morning Loop')).toBeInTheDocument()
    expect(screen.getByText('DEMO · simulation')).toBeInTheDocument()
    expect(screen.getByTestId('fleet-map')).toHaveTextContent('1 markers')
    expect(screen.getByText(/No GPS hardware is connected/)).toBeInTheDocument()
    expect(screen.getByText('Not connected')).toBeInTheDocument()
  })

  it('records a simulated position from the admin form', async () => {
    const user = userEvent.setup()
    renderPage(<AdminLiveMapPage />)

    await user.click(await screen.findByRole('button', { name: /Record position/ }))
    await user.selectOptions(screen.getByLabelText('Bus'), String(bus.id))
    await user.selectOptions(screen.getByLabelText('Trip (optional)'), String(trip.id))
    await user.selectOptions(screen.getByLabelText('Source'), 'simulation')
    await user.type(screen.getByLabelText('Accuracy (metres, optional)'), '3.5')
    await user.click(screen.getByRole('button', { name: 'Save position' }))

    expect(recordGpsPosition).toHaveBeenCalledWith({
      bus_id: bus.id,
      trip_id: trip.id,
      source: 'simulation',
      latitude: -1.503,
      longitude: 29.65,
      accuracy: 3.5,
    })
    expect(await screen.findByText('GPS position recorded.')).toBeInTheDocument()
  })

  it('shows the guardian read-only bus map', async () => {
    renderPage(<ParentBusMapPage />)

    expect(await screen.findByRole('heading', { name: 'Bus map' })).toBeInTheDocument()
    expect(await screen.findByText('RAD-123')).toBeInTheDocument()
    expect(screen.getByText('Morning Loop')).toBeInTheDocument()
    expect(screen.getByText('DEMO · simulation')).toBeInTheDocument()
    expect(screen.getByTestId('fleet-map')).toHaveTextContent('1 markers')
    expect(screen.getByText(/not live vehicle tracking/)).toBeInTheDocument()
  })

  it('shows an honest empty state when no position is reported', async () => {
    vi.mocked(getLatestGpsPositions).mockResolvedValue({ items: [], count: 0 })
    renderPage(<ParentBusMapPage />)

    expect(await screen.findByText('No bus position yet')).toBeInTheDocument()
    expect(screen.queryByText('RAD-123')).not.toBeInTheDocument()
  })

  it('exposes the GPS service contract', () => {
    expect(getTripTrack).toBeTypeOf('function')
    expect(describeGpsError).toBeTypeOf('function')
    expect(getLatestGpsPositions).toBeTypeOf('function')
  })
})
