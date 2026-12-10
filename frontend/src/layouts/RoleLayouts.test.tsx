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
vi.mock('../services/people', () => ({
  listStudents: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 50, offset: 0 }),
  listGuardians: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 50, offset: 0 }),
}))
vi.mock('../services/assignments', () => ({
  createTransportAssignment: vi.fn(),
  deleteTransportAssignment: vi.fn(),
  describeAssignmentsError: vi.fn((error: unknown) => String(error)),
  listTransportAssignments: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 50, offset: 0 }),
  updateTransportAssignment: vi.fn(),
}))
vi.mock('../services/fleet', () => ({
  createBus: vi.fn(),
  createDriver: vi.fn(),
  createRoute: vi.fn(),
  createStop: vi.fn(),
  deleteBus: vi.fn(),
  deleteDriver: vi.fn(),
  deleteRoute: vi.fn(),
  deleteStop: vi.fn(),
  describeFleetError: vi.fn((error: unknown) => String(error)),
  getMyDriverProfile: vi.fn(),
  linkDriver: vi.fn(),
  listBuses: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 50, offset: 0 }),
  listBusDrivers: vi.fn(),
  listDriverUsers: vi.fn().mockResolvedValue([]),
  listDrivers: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 50, offset: 0 }),
  listRouteStops: vi.fn(),
  listRoutes: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 50, offset: 0 }),
  unlinkDriver: vi.fn(),
  updateBus: vi.fn(),
  updateDriver: vi.fn(),
  updateRoute: vi.fn(),
  updateStop: vi.fn(),
}))
vi.mock('../services/trips', () => ({
  cancelTrip: vi.fn(),
  completeTrip: vi.fn(),
  createTrip: vi.fn(),
  delayTrip: vi.fn(),
  deleteTrip: vi.fn(),
  describeTripsError: vi.fn((error: unknown) => String(error)),
  listTrips: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 50, offset: 0 }),
  startTrip: vi.fn(),
  updateTrip: vi.fn(),
}))
vi.mock('../services/gps', () => ({
  describeGpsError: vi.fn((error: unknown) => String(error)),
  getGpsPosition: vi.fn(),
  getLatestGpsPositions: vi.fn().mockResolvedValue({ items: [], count: 0 }),
  getTripTrack: vi.fn(),
  listGpsPositions: vi.fn(),
  recordGpsPosition: vi.fn(),
}))
vi.mock('../services/notifications', () => ({
  createNotification: vi.fn(),
  describeNotificationsError: vi.fn((error: unknown) => String(error)),
  getNotification: vi.fn(),
  listNotifications: vi.fn().mockResolvedValue({ items: [], total: 0, unread: 0 }),
  markAllNotificationsRead: vi.fn(),
  setNotificationRead: vi.fn(),
}))
vi.mock('../services/reports', () => ({
  describeReportsError: vi.fn((error: unknown) => String(error)),
  getAttendanceReport: vi.fn().mockResolvedValue({
    items: [],
    total: 0,
    limit: 10,
    offset: 0,
    since: null,
    until: null,
  }),
  getChildrenHistory: vi.fn().mockResolvedValue({
    children: [],
    since: null,
    until: null,
  }),
  getIncidentReport: vi.fn().mockResolvedValue({
    generated_at: '2026-12-07T08:00:00',
    since: null,
    until: null,
    total: 0,
    open: 0,
    investigating: 0,
    resolved: 0,
    closed: 0,
    by_type: {},
    by_status: {},
  }),
  getReportOverview: vi.fn().mockResolvedValue({
    generated_at: '2026-12-07T08:00:00',
    since: null,
    until: null,
    totals: {
      students: 0,
      guardians: 0,
      buses: 0,
      drivers: 0,
      routes: 0,
      trips: 0,
      notifications: 0,
      incidents: 0,
      inspections: 0,
    },
    trips_by_status: {},
    incidents_by_type: {},
    incidents_by_status: {},
    attendance: {
      boarding_events: 0,
      exiting_events: 0,
      completed_trips: 0,
      trips_with_inspection: 0,
      trips_missing_inspection: 0,
      inspections_with_discrepancy: 0,
    },
  }),
  getTripHistory: vi.fn().mockResolvedValue({
    items: [],
    total: 0,
    limit: 15,
    offset: 0,
    since: null,
    until: null,
  }),
}))
vi.mock('../components/FleetMap', () => ({
  FleetMap: () => <div data-testid="fleet-map" />,
}))
vi.mock('../pages/LoginPage', () => ({
  default: () => <h2>Sign in</h2>,
}))

const meta: MetaResponse = {
  app: 'SchoolMove Intelligence API',
  version: '1.0.0',
  modules: [
    { key: 'ui', name: 'UI foundation', status: 'available' },
    { key: 'students', name: 'Student management', status: 'available' },
    { key: 'guardians', name: 'Guardian management', status: 'available' },
    { key: 'fingerprint', name: 'Fingerprint enrolment', status: 'available' },
    { key: 'fleet', name: 'Fleet management', status: 'available' },
    { key: 'drivers', name: 'Driver management', status: 'available' },
    { key: 'routes', name: 'Route management', status: 'available' },
    {
      key: 'assignments',
      name: 'Student transport assignment management',
      status: 'available',
    },
    { key: 'trips', name: 'Trip management', status: 'available' },
    { key: 'boarding', name: 'Boarding and exiting', status: 'available' },
    { key: 'gps', name: 'GPS and live map', status: 'available' },
    { key: 'reports', name: 'Reports', status: 'available' },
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

  it('opens the real reports screen instead of a placeholder', async () => {
    mockSession('admin')
    renderApp('/admin/reports')

    expect(
      await screen.findByRole('navigation', { name: 'Administrator navigation' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Fleet map' })).toBeInTheDocument()
    expect(
      (await screen.findAllByRole('heading', { name: 'Reports' })).length,
    ).toBeGreaterThan(0)
    expect(await screen.findByText('Trip history')).toBeInTheDocument()
  })

  it('opens the real fleet map instead of a placeholder', async () => {
    mockSession('admin')
    renderApp('/admin/live-map')

    expect(
      (await screen.findAllByRole('heading', { name: 'Fleet map' })).length,
    ).toBeGreaterThan(0)
    expect(screen.getByText(/SIMULATION MODE/)).toBeInTheDocument()
    expect(await screen.findByTestId('fleet-map')).toBeInTheDocument()
  })

  it('opens the real students screen instead of a placeholder', async () => {
    mockSession('admin')
    renderApp('/admin/students')

    expect((await screen.findAllByRole('heading', { name: 'Students' })).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Register student/ })).toBeInTheDocument()
  })

  it('shows driver bottom navigation', async () => {
    mockSession('driver')
    renderApp('/driver')

    const nav = await screen.findByRole('navigation', { name: 'Driver navigation' })
    expect(within(nav).getByRole('link', { name: 'Passengers' })).toBeInTheDocument()
    expect(await screen.findByText('No active or scheduled trip')).toBeInTheDocument()
  })

  it('shows parent bottom navigation for a guardian account', async () => {
    mockSession('guardian')
    renderApp('/parent')

    const nav = await screen.findByRole('navigation', { name: 'Parent navigation' })
    expect(within(nav).getByRole('link', { name: 'Bus map' })).toBeInTheDocument()
    expect(await screen.findByText('No linked children yet')).toBeInTheDocument()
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
