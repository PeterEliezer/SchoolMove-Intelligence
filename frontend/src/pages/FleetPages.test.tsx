import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import {
  createBus,
  createDriver,
  createRoute,
  createStop,
  deleteBus,
  deleteRoute,
  deleteStop,
  describeFleetError,
  getMyDriverProfile,
  linkDriver,
  listBuses,
  listBusDrivers,
  listDriverUsers,
  listDrivers,
  listRouteStops,
  listRoutes,
  unlinkDriver,
  updateBus,
  updateDriver,
  updateRoute,
  updateStop,
} from '../services/fleet'
import type { AuthUser } from '../types/auth'
import type { Bus, Driver, DriverLink, Route } from '../types/fleet'
import AdminDriversPage from './admin/AdminDriversPage'
import AdminFleetPage from './admin/AdminFleetPage'
import AdminRoutesPage from './admin/AdminRoutesPage'

vi.mock('../services/fleet', () => ({
  createBus: vi.fn(),
  createDriver: vi.fn(),
  createRoute: vi.fn(),
  createStop: vi.fn(),
  deleteBus: vi.fn(),
  deleteDriver: vi.fn(),
  deleteRoute: vi.fn(),
  deleteStop: vi.fn(),
  describeFleetError: vi.fn(),
  getMyDriverProfile: vi.fn(),
  linkDriver: vi.fn(),
  listBuses: vi.fn(),
  listBusDrivers: vi.fn(),
  listDriverUsers: vi.fn(),
  listDrivers: vi.fn(),
  listRouteStops: vi.fn(),
  listRoutes: vi.fn(),
  unlinkDriver: vi.fn(),
  updateBus: vi.fn(),
  updateDriver: vi.fn(),
  updateRoute: vi.fn(),
  updateStop: vi.fn(),
}))

const driverLink: DriverLink = {
  id: 7,
  driver_code: 'DRV-01',
  name: 'driver1',
  effective_date: '2026-09-01',
  status: 'active',
}

const bus: Bus = {
  id: 1,
  registration_number: 'BUS-001',
  name: 'Blue Bird',
  capacity: 48,
  device_id: 'DEV-001',
  status: 'active',
  drivers: [driverLink],
}

const driver: Driver = {
  id: 7,
  user_id: 2,
  driver_code: 'DRV-01',
  phone: '0780000007',
  status: 'active',
  buses: [
    {
      id: 1,
      registration_number: 'BUS-001',
      name: 'Blue Bird',
      status: 'active',
      effective_date: '2026-09-01',
    },
  ],
}

const driverUser: AuthUser = {
  id: 2,
  username: 'driver1',
  email: 'driver1@example.test',
  role: 'driver',
  is_active: true,
}

const route: Route = {
  id: 3,
  name: 'North loop',
  description: 'Via the main gate',
  status: 'active',
  student_count: 12,
  stops: [
    {
      id: 10,
      route_id: 3,
      name: 'Gate 1',
      latitude: -1.94,
      longitude: 30.06,
      sequence_number: 1,
    },
  ],
}

function renderPage(page: ReactNode) {
  return render(
    <MemoryRouter>
      <ToastProvider>{page}</ToastProvider>
    </MemoryRouter>,
  )
}

describe('Phase 5 fleet screens', () => {
  beforeEach(() => {
    vi.mocked(listBuses).mockReset().mockResolvedValue({
      items: [bus],
      total: 1,
      limit: 100,
      offset: 0,
    })
    vi.mocked(listBusDrivers).mockReset().mockResolvedValue([driverLink])
    vi.mocked(listDrivers).mockReset().mockResolvedValue({
      items: [driver],
      total: 1,
      limit: 100,
      offset: 0,
    })
    vi.mocked(listDriverUsers).mockReset().mockResolvedValue([driverUser])
    vi.mocked(listRoutes).mockReset().mockResolvedValue({
      items: [route],
      total: 1,
      limit: 100,
      offset: 0,
    })
    vi.mocked(listRouteStops).mockReset().mockResolvedValue(route.stops)
    vi.mocked(createBus).mockReset().mockResolvedValue(bus)
    vi.mocked(createDriver).mockReset().mockResolvedValue(driver)
    vi.mocked(createRoute).mockReset().mockResolvedValue(route)
    vi.mocked(createStop).mockReset().mockResolvedValue(route.stops[0])
    vi.mocked(updateBus).mockReset().mockResolvedValue(bus)
    vi.mocked(updateDriver).mockReset().mockResolvedValue(driver)
    vi.mocked(updateRoute).mockReset().mockResolvedValue(route)
    vi.mocked(updateStop).mockReset().mockResolvedValue(route.stops[0])
    vi.mocked(deleteBus).mockReset().mockResolvedValue(undefined)
    vi.mocked(deleteRoute).mockReset().mockResolvedValue(undefined)
    vi.mocked(deleteStop).mockReset().mockResolvedValue(undefined)
    vi.mocked(linkDriver).mockReset().mockResolvedValue(driverLink)
    vi.mocked(unlinkDriver).mockReset().mockResolvedValue(undefined)
    vi.mocked(getMyDriverProfile).mockReset().mockResolvedValue(driver)
    vi.mocked(describeFleetError).mockReset().mockReturnValue('Request failed')
  })

  it('lists buses with their assigned drivers', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminFleetPage />)

    expect(await screen.findByText('BUS-001')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1 driver' })).toBeInTheDocument()
    await browser.click(screen.getByRole('button', { name: '1 driver' }))

    expect(await screen.findByText('DRV-01')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unlink driver1' })).toBeInTheDocument()
  })

  it('creates a bus from the form', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminFleetPage />)
    await browser.click(screen.getByRole('button', { name: /Register bus/ }))

    await browser.type(screen.getByLabelText('Registration number'), 'BUS-002')
    await browser.type(screen.getByLabelText('Name'), 'Green Bus')
    await browser.type(screen.getByLabelText('Capacity'), '52')
    await browser.type(screen.getByLabelText('Device ID'), 'DEV-002')
    await browser.click(screen.getByRole('button', { name: 'Save bus' }))

    await vi.waitFor(() =>
      expect(createBus).toHaveBeenCalledWith({
        registration_number: 'BUS-002',
        name: 'Green Bus',
        capacity: 52,
        device_id: 'DEV-002',
        status: 'active',
      }),
    )
    expect(await screen.findByText('Bus registered.')).toBeInTheDocument()
  })

  it('links a driver from the expanded bus row', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminFleetPage />)
    await browser.click(await screen.findByRole('button', { name: '1 driver' }))

    await browser.selectOptions(screen.getByLabelText('Driver'), '7')
    await browser.type(screen.getByLabelText('Effective date'), '2026-10-01')
    await browser.click(screen.getByRole('button', { name: 'Link driver' }))

    await vi.waitFor(() =>
      expect(linkDriver).toHaveBeenCalledWith(1, {
        driver_id: 7,
        effective_date: '2026-10-01',
      }),
    )
  })

  it('asks twice before deleting a bus', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminFleetPage />)
    await screen.findByText('BUS-001')

    await browser.click(screen.getByRole('button', { name: 'Delete' }))
    expect(deleteBus).not.toHaveBeenCalled()
    await browser.click(screen.getByRole('button', { name: 'Confirm delete' }))

    await vi.waitFor(() => expect(deleteBus).toHaveBeenCalledWith(1))
  })

  it('lists drivers with their assigned buses', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminDriversPage />)

    expect(await screen.findByText('DRV-01')).toBeInTheDocument()
    await browser.click(screen.getByRole('button', { name: '1 bus' }))

    expect(await screen.findByText('BUS-001')).toBeInTheDocument()
  })

  it('creates a driver from the form', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminDriversPage />)
    await browser.click(screen.getByRole('button', { name: /Register driver/ }))

    await browser.selectOptions(await screen.findByLabelText('User'), '2')
    await browser.type(screen.getByLabelText('Driver code'), 'DRV-02')
    await browser.type(screen.getByLabelText('Phone'), '0780000008')
    await browser.click(screen.getByRole('button', { name: 'Save driver' }))

    await vi.waitFor(() =>
      expect(createDriver).toHaveBeenCalledWith({
        user_id: 2,
        driver_code: 'DRV-02',
        phone: '0780000008',
        status: 'active',
      }),
    )
  })

  it('lists routes, shows ordered stops and adds a stop', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminRoutesPage />)

    expect(await screen.findByText('North loop')).toBeInTheDocument()
    await browser.click(screen.getByRole('button', { name: '1 stop' }))
    expect(await screen.findByText('Gate 1')).toBeInTheDocument()

    await browser.type(screen.getByLabelText('Stop name'), 'Main gate')
    await browser.type(screen.getByLabelText('Latitude'), '-1.95')
    await browser.type(screen.getByLabelText('Longitude'), '30.07')
    await browser.type(screen.getByLabelText('Sequence number'), '2')
    await browser.click(screen.getByRole('button', { name: 'Add stop' }))

    await vi.waitFor(() =>
      expect(createStop).toHaveBeenCalledWith(3, {
        name: 'Main gate',
        latitude: -1.95,
        longitude: 30.07,
        sequence_number: 2,
      }),
    )
  })

  it('creates a route from the form', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminRoutesPage />)
    await browser.click(screen.getByRole('button', { name: /Register route/ }))

    await browser.type(screen.getByLabelText('Route name'), 'South loop')
    await browser.type(screen.getByLabelText('Description'), 'Via the market')
    await browser.click(screen.getByRole('button', { name: 'Save route' }))

    await vi.waitFor(() =>
      expect(createRoute).toHaveBeenCalledWith({
        name: 'South loop',
        description: 'Via the market',
        status: 'active',
      }),
    )
  })

  it('asks twice before deleting a route', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminRoutesPage />)
    await screen.findByText('North loop')

    await browser.click(screen.getByRole('button', { name: 'Delete' }))
    expect(deleteRoute).not.toHaveBeenCalled()
    await browser.click(screen.getByRole('button', { name: 'Confirm delete' }))

    await vi.waitFor(() => expect(deleteRoute).toHaveBeenCalledWith(3))
  })
})
