import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import {
  createIncident,
  listIncidents,
  updateIncident,
} from '../services/incidents'
import {
  createTripInspection,
  getTripInspection,
  listInspections,
} from '../services/inspections'
import {
  listNotifications,
  markAllNotificationsRead,
  setNotificationRead,
} from '../services/notifications'
import { listBuses } from '../services/fleet'
import { listStudents } from '../services/people'
import { listTrips } from '../services/trips'
import type { Incident, IncidentList } from '../types/incidents'
import type { Inspection, InspectionList } from '../types/inspections'
import type {
  AppNotification,
  NotificationList,
} from '../types/notifications'
import type { Trip } from '../types/trips'
import AdminNotificationsPage from './admin/AdminNotificationsPage'
import AdminSafetyPage from './admin/AdminSafetyPage'
import DriverIncidentsPage from './driver/DriverIncidentsPage'
import ParentNotificationsPage from './parent/ParentNotificationsPage'

vi.mock('../services/incidents', () => ({
  createIncident: vi.fn(),
  describeIncidentsError: vi.fn((error: unknown) => String(error)),
  listIncidents: vi.fn(),
  updateIncident: vi.fn(),
}))
vi.mock('../services/inspections', () => ({
  createTripInspection: vi.fn(),
  describeInspectionsError: vi.fn((error: unknown) => String(error)),
  getTripInspection: vi.fn(),
  listInspections: vi.fn(),
}))
vi.mock('../services/notifications', () => ({
  createNotification: vi.fn(),
  describeNotificationsError: vi.fn((error: unknown) => String(error)),
  listNotifications: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  setNotificationRead: vi.fn(),
}))
vi.mock('../services/fleet', () => ({
  describeFleetError: vi.fn((error: unknown) => String(error)),
  listBuses: vi.fn(),
}))
vi.mock('../services/trips', () => ({
  describeTripsError: vi.fn((error: unknown) => String(error)),
  listTrips: vi.fn(),
}))
vi.mock('../services/people', () => ({
  describePeopleError: vi.fn((error: unknown) => String(error)),
  listStudents: vi.fn(),
}))

const trip: Trip = {
  id: 7,
  route_id: 3,
  bus_id: 2,
  driver_id: 4,
  trip_type: 'morning',
  scheduled_start: '2026-12-02T07:00:00',
  actual_start: '2026-12-02T07:02:00',
  actual_end: '2026-12-02T07:45:00',
  status: 'completed',
  created_at: '2026-12-01T00:00:00',
  route: { id: 3, name: 'Morning Loop', status: 'active' },
  bus: { id: 2, registration_number: 'RAD-123', name: 'Bus A', status: 'active' },
  driver: { id: 4, driver_code: 'DRV-1', name: 'Eric Driver', status: 'active' },
}

const incident: Incident = {
  id: 11,
  trip_id: trip.id,
  bus_id: trip.bus_id,
  driver_id: trip.driver_id,
  incident_type: 'vehicle_breakdown',
  description: 'The bus lost hydraulic pressure near the school gate.',
  latitude: null,
  longitude: null,
  reported_at: '2026-12-02T07:20:00',
  status: 'open',
  trip: {
    id: trip.id,
    route_name: trip.route.name,
    bus_registration_number: trip.bus.registration_number,
    scheduled_start: trip.scheduled_start,
    status: trip.status,
  },
  bus: {
    id: trip.bus.id,
    registration_number: trip.bus.registration_number,
    name: trip.bus.name,
    status: trip.bus.status,
  },
  driver: { id: 4, driver_code: 'DRV-1', name: 'Eric Driver', status: 'active' },
}

const notification: AppNotification = {
  id: 21,
  guardian_id: 5,
  student_id: 1,
  trip_id: trip.id,
  notification_type: 'boarding',
  message: 'Aline Uwimana boarded RAD-123 on Morning Loop.',
  created_at: '2026-12-02T07:05:00',
  delivery_status: 'simulated',
  read_at: null,
  guardian: {
    id: 5,
    name: 'Demo Parent',
    phone: '0788000100',
    email: 'parent@example.test',
  },
  student: {
    id: 1,
    student_code: 'STU-001',
    first_name: 'Aline',
    last_name: 'Uwimana',
    class_name: 'P4',
    status: 'active',
  },
  trip: {
    id: trip.id,
    route_name: trip.route.name,
    bus_registration_number: trip.bus.registration_number,
    status: trip.status,
  },
}

function incidentList(items: Incident[]): IncidentList {
  return { items, total: items.length, limit: 100, offset: 0 }
}

function inspectionList(items: Inspection[]): InspectionList {
  return { items, total: items.length, limit: 100, offset: 0 }
}

function notificationList(
  items: AppNotification[],
  unread = items.filter((item) => item.read_at === null).length,
): NotificationList {
  return { items, total: items.length, limit: 100, offset: 0, unread }
}

const emptyInspection: Inspection = {
  id: 31,
  trip_id: trip.id,
  driver_id: 4,
  passenger_reconciled: true,
  bus_physically_inspected: true,
  discrepancy_reported: false,
  notes: null,
  completed_at: '2026-12-02T07:50:00',
  trip: incident.trip!,
  driver: { id: 4, driver_code: 'DRV-1', name: 'Eric Driver', status: 'active' },
}

function renderPage(page: ReactNode) {
  return render(
    <MemoryRouter>
      <ToastProvider>{page}</ToastProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listTrips).mockResolvedValue({
    items: [trip],
    total: 1,
    limit: 100,
    offset: 0,
  })
  vi.mocked(listBuses).mockResolvedValue({
    items: [
      {
        id: 2,
        registration_number: 'RAD-123',
        name: 'Bus A',
        capacity: 40,
        device_id: null,
        status: 'active',
        drivers: [],
      },
    ],
    total: 1,
    limit: 100,
    offset: 0,
  })
  vi.mocked(listInspections).mockResolvedValue(inspectionList([]))
  vi.mocked(getTripInspection).mockResolvedValue(null)
  vi.mocked(listStudents).mockResolvedValue({
    items: [
      {
        ...notification.student,
        date_of_birth: null,
        created_at: '2026-01-01T00:00:00',
        guardians: [],
      },
    ],
    total: 1,
    limit: 100,
    offset: 0,
  })
  vi.mocked(listIncidents).mockResolvedValue(incidentList([incident]))
  vi.mocked(listNotifications).mockResolvedValue(notificationList([notification]))
  vi.mocked(markAllNotificationsRead).mockResolvedValue({ updated: 1 })
  vi.mocked(setNotificationRead).mockResolvedValue({
    ...notification,
    read_at: '2026-12-02T08:00:00',
  })
  vi.mocked(updateIncident).mockResolvedValue({ ...incident, status: 'resolved' })
  vi.mocked(createIncident).mockResolvedValue(incident)
  vi.mocked(createTripInspection).mockResolvedValue(emptyInspection)
})

describe('safety centre', () => {
  it('triages an incident through the administrator safety centre', async () => {
    const user = userEvent.setup()
    renderPage(<AdminSafetyPage />)

    expect(
      await screen.findByText('The bus lost hydraulic pressure near the school gate.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Triage incident' }))
    const statusSelectors = screen.getAllByLabelText('Status')
    const triageStatus = statusSelectors[statusSelectors.length - 1]
    await user.selectOptions(triageStatus, 'resolved')
    await user.click(screen.getByRole('button', { name: /save triage/i }))

    await waitFor(() => {
      expect(updateIncident).toHaveBeenCalledWith(11, {
        status: 'resolved',
        description: undefined,
      })
    })
  })

  it('reports an incident from the driver safety workspace', async () => {
    const user = userEvent.setup()
    renderPage(<DriverIncidentsPage />)

    expect(await screen.findByText('My reported incidents')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /report incident/i }))
    await user.type(
      screen.getByLabelText('Description'),
      'A car clipped the wing mirror on the narrow bend.',
    )
    await user.click(screen.getByRole('button', { name: /submit report/i }))

    await waitFor(() => {
      expect(createIncident).toHaveBeenCalledWith(
        expect.objectContaining({
          incident_type: 'vehicle_breakdown',
          description: 'A car clipped the wing mirror on the narrow bend.',
        }),
      )
    })
  })

  it('records an end-of-trip inspection for a completed trip', async () => {
    const user = userEvent.setup()
    renderPage(<DriverIncidentsPage />)

    expect(await screen.findByText('End-of-trip inspections')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /record inspection/i }))
    await user.click(
      screen.getByLabelText(/I reconciled every passenger against the manifest/i),
    )
    await user.click(
      screen.getByLabelText(/I physically checked the bus for left-behind students/i),
    )
    await user.click(screen.getByRole('button', { name: 'Record inspection' }))

    await waitFor(() => {
      expect(createTripInspection).toHaveBeenCalledWith(7, {
        passenger_reconciled: true,
        bus_physically_inspected: true,
        discrepancy_reported: false,
        notes: null,
      })
    })
  })
})

describe('guardian alerts', () => {
  it('shows unread alerts and marks one as read', async () => {
    const user = userEvent.setup()
    renderPage(<ParentNotificationsPage />)

    expect(
      await screen.findByText('Aline Uwimana boarded RAD-123 on Morning Loop.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mark read' }))

    await waitFor(() => {
      expect(setNotificationRead).toHaveBeenCalledWith(21, true)
    })
  })

  it('marks all alerts read', async () => {
    const user = userEvent.setup()
    renderPage(<ParentNotificationsPage />)

    await screen.findByText('1 unread alert')
    await user.click(screen.getByRole('button', { name: /mark all read/i }))

    await waitFor(() => {
      expect(markAllNotificationsRead).toHaveBeenCalled()
    })
  })
})

describe('administrator notification centre', () => {
  it('lists the delivery log with simulated status', async () => {
    renderPage(<AdminNotificationsPage />)

    expect(await screen.findByText('Notification history')).toBeInTheDocument()
    expect(screen.getByText('simulated')).toBeInTheDocument()
    expect(
      screen.getByText(/Aline Uwimana boarded RAD-123 on Morning Loop./),
    ).toBeInTheDocument()
  })
})
