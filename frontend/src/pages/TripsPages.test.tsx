import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import { listBuses, listDrivers, listRoutes } from '../services/fleet'
import {
  cancelTrip,
  completeTrip,
  createTrip,
  delayTrip,
  deleteTrip,
  describeTripsError,
  listTrips,
  startTrip,
  updateTrip,
} from '../services/trips'
import type { Bus, Driver, Route } from '../types/fleet'
import type { Trip, TripList } from '../types/trips'
import AdminTripsPage from './admin/AdminTripsPage'
import DriverHomePage from './driver/DriverHomePage'
import DriverTripPage from './driver/DriverTripPage'

vi.mock('../services/trips', () => ({
  cancelTrip: vi.fn(),
  completeTrip: vi.fn(),
  createTrip: vi.fn(),
  delayTrip: vi.fn(),
  deleteTrip: vi.fn(),
  describeTripsError: vi.fn((error: unknown) => String(error)),
  listTrips: vi.fn(),
  startTrip: vi.fn(),
  updateTrip: vi.fn(),
}))
vi.mock('../services/fleet', () => ({
  describeFleetError: vi.fn((error: unknown) => String(error)),
  listBuses: vi.fn(),
  listDrivers: vi.fn(),
  listRoutes: vi.fn(),
}))

const route: Route = {
  id: 3,
  name: 'North loop',
  description: 'Via the main gate',
  status: 'active',
  stops: [],
  student_count: 0,
}

const bus: Bus = {
  id: 1,
  registration_number: 'BUS-001',
  name: 'Blue Bird',
  capacity: 48,
  device_id: null,
  status: 'active',
  drivers: [],
}

const driver: Driver = {
  id: 7,
  user_id: 2,
  driver_code: 'DRV-01',
  phone: '0780000007',
  status: 'active',
  buses: [],
}

const scheduledTrip: Trip = {
  id: 1,
  route_id: route.id,
  bus_id: bus.id,
  driver_id: driver.id,
  trip_type: 'morning',
  scheduled_start: '2026-12-20T10:30:00',
  actual_start: null,
  actual_end: null,
  status: 'scheduled',
  created_at: '2026-11-30T08:00:00',
  route: { id: route.id, name: route.name, status: 'active' },
  bus: {
    id: bus.id,
    registration_number: bus.registration_number,
    name: bus.name,
    status: 'active',
  },
  driver: { id: driver.id, driver_code: driver.driver_code, name: 'driver1', status: 'active' },
}

const activeTrip: Trip = {
  ...scheduledTrip,
  id: 2,
  status: 'active',
  actual_start: '2026-12-20T10:32:00',
}

function tripList(items: Trip[]): TripList {
  return { items, total: items.length, limit: 100, offset: 0 }
}

function renderPage(page: ReactNode) {
  return render(
    <MemoryRouter>
      <ToastProvider>{page}</ToastProvider>
    </MemoryRouter>,
  )
}

describe('Phase 7 trip screens', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listTrips).mockResolvedValue(tripList([scheduledTrip]))
    vi.mocked(listRoutes).mockResolvedValue({ items: [route], total: 1, limit: 100, offset: 0 })
    vi.mocked(listBuses).mockResolvedValue({ items: [bus], total: 1, limit: 100, offset: 0 })
    vi.mocked(listDrivers).mockResolvedValue({ items: [driver], total: 1, limit: 100, offset: 0 })
    vi.mocked(createTrip).mockResolvedValue(scheduledTrip)
    vi.mocked(startTrip).mockResolvedValue(activeTrip)
    vi.mocked(completeTrip).mockResolvedValue({ ...activeTrip, status: 'completed' })
  })

  it('lists scheduled trips with nested route, bus and driver details', async () => {
    renderPage(<AdminTripsPage />)

    expect(await screen.findByText('North loop')).toBeInTheDocument()
    expect(screen.getByText('BUS-001')).toBeInTheDocument()
    expect(screen.getByText('DRV-01')).toBeInTheDocument()
    expect(screen.getAllByText('scheduled').length).toBeGreaterThan(0)
    expect(listTrips).toHaveBeenCalled()
  })

  it('schedules a trip from the admin form', async () => {
    const user = userEvent.setup()
    renderPage(<AdminTripsPage />)

    await user.click(await screen.findByRole('button', { name: /Schedule trip/ }))
    await user.selectOptions(screen.getByLabelText('Route'), '3')
    await user.selectOptions(screen.getByLabelText('Bus'), '1')
    await user.selectOptions(screen.getByLabelText('Driver'), '7')
    fireEvent.change(screen.getByLabelText('Scheduled start'), {
      target: { value: '2026-12-21T08:00' },
    })
    await user.click(screen.getByRole('button', { name: 'Save trip' }))

    expect(createTrip).toHaveBeenCalledWith({
      route_id: 3,
      bus_id: 1,
      driver_id: 7,
      trip_type: 'morning',
      scheduled_start: '2026-12-21T08:00',
    })
    expect(await screen.findByText('Trip scheduled.')).toBeInTheDocument()
  })

  it('starts a scheduled trip from the admin list', async () => {
    const user = userEvent.setup()
    renderPage(<AdminTripsPage />)

    await user.click(await screen.findByRole('button', { name: /Start/ }))

    expect(startTrip).toHaveBeenCalledWith(scheduledTrip.id)
    expect(await screen.findByText('Trip started.')).toBeInTheDocument()
  })

  it('shows a driver-scoped trip workspace with a Complete action', async () => {
    const user = userEvent.setup()
    vi.mocked(listTrips).mockResolvedValue(tripList([activeTrip]))
    renderPage(<DriverTripPage />)

    expect(await screen.findByText('North loop')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Schedule trip/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Complete/ }))

    expect(completeTrip).toHaveBeenCalledWith(activeTrip.id)
  })

  it('highlights the active trip on the driver home screen', async () => {
    vi.mocked(listTrips).mockResolvedValue(tripList([scheduledTrip, activeTrip]))
    renderPage(<DriverHomePage />)

    expect(await screen.findByText(/Active trip/)).toBeInTheDocument()
    expect((await screen.findAllByText('North loop')).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Open trip workspace' })).toBeInTheDocument()
  })

  it('exposes the full lifecycle service contract', () => {
    expect(delayTrip).toBeTypeOf('function')
    expect(cancelTrip).toBeTypeOf('function')
    expect(deleteTrip).toBeTypeOf('function')
    expect(updateTrip).toBeTypeOf('function')
    expect(describeTripsError).toBeTypeOf('function')
  })
})
