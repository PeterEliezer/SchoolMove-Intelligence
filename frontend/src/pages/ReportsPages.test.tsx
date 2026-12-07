import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import {
  getAttendanceReport,
  getChildrenHistory,
  getIncidentReport,
  getReportOverview,
  getTripHistory,
} from '../services/reports'
import type {
  AttendanceReport,
  ChildrenHistory,
  IncidentReport,
  ReportOverview,
  TripHistory,
} from '../types/reports'
import AdminReportsPage from './admin/AdminReportsPage'
import DriverHistoryPage from './driver/DriverHistoryPage'
import ParentHistoryPage from './parent/ParentHistoryPage'

vi.mock('../services/reports', () => ({
  describeReportsError: vi.fn((error: unknown) => String(error)),
  getAttendanceReport: vi.fn(),
  getChildrenHistory: vi.fn(),
  getIncidentReport: vi.fn(),
  getReportOverview: vi.fn(),
  getTripHistory: vi.fn(),
}))

const overview: ReportOverview = {
  generated_at: '2026-12-07T08:00:00',
  since: null,
  until: null,
  totals: {
    students: 2,
    guardians: 1,
    buses: 1,
    drivers: 1,
    routes: 1,
    trips: 2,
    notifications: 3,
    incidents: 1,
    inspections: 1,
  },
  trips_by_status: {
    scheduled: 0,
    active: 1,
    completed: 1,
    cancelled: 0,
    delayed: 0,
  },
  incidents_by_type: {
    vehicle_breakdown: 0,
    delayed_trip: 1,
    accident: 0,
    route_deviation: 0,
    student_safety_concern: 0,
    hardware_failure: 0,
    other: 0,
  },
  incidents_by_status: {
    open: 0,
    investigating: 0,
    resolved: 1,
    closed: 0,
  },
  attendance: {
    boarding_events: 1,
    exiting_events: 1,
    completed_trips: 1,
    trips_with_inspection: 1,
    trips_missing_inspection: 0,
    inspections_with_discrepancy: 0,
  },
}

const incidentReport: IncidentReport = {
  generated_at: '2026-12-07T08:00:00',
  since: null,
  until: null,
  total: 1,
  open: 0,
  investigating: 0,
  resolved: 1,
  closed: 0,
  by_type: overview.incidents_by_type,
  by_status: overview.incidents_by_status,
}

const tripHistory: TripHistory = {
  items: [
    {
      id: 7,
      route_id: 3,
      bus_id: 2,
      driver_id: 4,
      route_name: 'Morning Loop',
      bus_registration_number: 'RAD-123',
      driver_name: 'Eric Driver',
      trip_type: 'morning',
      scheduled_start: '2026-12-02T07:00:00',
      actual_start: '2026-12-02T07:02:00',
      actual_end: '2026-12-02T07:45:00',
      status: 'completed',
      expected_passengers: 2,
      boarded: 1,
      exited: 1,
      inspection_completed: true,
      inspection_discrepancy: false,
      inspection_completed_at: '2026-12-02T07:50:00',
    },
    {
      id: 8,
      route_id: 3,
      bus_id: 2,
      driver_id: 4,
      route_name: 'Afternoon Loop',
      bus_registration_number: 'RAD-123',
      driver_name: 'Eric Driver',
      trip_type: 'afternoon',
      scheduled_start: '2026-12-02T16:00:00',
      actual_start: null,
      actual_end: null,
      status: 'completed',
      expected_passengers: 2,
      boarded: 0,
      exited: 0,
      inspection_completed: false,
      inspection_discrepancy: false,
      inspection_completed_at: null,
    },
  ],
  total: 2,
  limit: 100,
  offset: 0,
  since: null,
  until: null,
}

const attendanceReport: AttendanceReport = {
  items: [
    {
      student: {
        id: 1,
        student_code: 'DEMO-001',
        first_name: 'Aline',
        last_name: 'Uwimana',
        class_name: 'P4',
        status: 'active',
      },
      trips: 1,
      boarding_events: 1,
      exiting_events: 1,
      last_event_at: '2026-12-02T07:05:00',
    },
  ],
  total: 1,
  limit: 10,
  offset: 0,
  since: null,
  until: null,
}

const childrenHistory: ChildrenHistory = {
  children: [
    {
      student: {
        id: 1,
        student_code: 'DEMO-001',
        first_name: 'Aline',
        last_name: 'Uwimana',
        class_name: 'P4',
        status: 'active',
      },
      trips: 1,
      items: [
        {
          trip_id: 7,
          route_name: 'Morning Loop',
          bus_registration_number: 'RAD-123',
          scheduled_start: '2026-12-02T07:00:00',
          status: 'completed',
          boarded_at: '2026-12-02T07:05:00',
          exited_at: '2026-12-02T07:40:00',
          state: 'exited',
        },
      ],
    },
  ],
  since: null,
  until: null,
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
  vi.mocked(getReportOverview).mockResolvedValue(overview)
  vi.mocked(getIncidentReport).mockResolvedValue(incidentReport)
  vi.mocked(getTripHistory).mockResolvedValue(tripHistory)
  vi.mocked(getAttendanceReport).mockResolvedValue(attendanceReport)
  vi.mocked(getChildrenHistory).mockResolvedValue(childrenHistory)
})

describe('administrator reports', () => {
  it('renders trip, incident and attendance reporting', async () => {
    renderPage(<AdminReportsPage />)

    expect(await screen.findByText('Trip history')).toBeInTheDocument()
    expect(await screen.findByText('Morning Loop')).toBeInTheDocument()
    expect(screen.getByText('Incident breakdown')).toBeInTheDocument()
    expect(screen.getByText('Most active students')).toBeInTheDocument()
    expect(screen.getByText('Aline Uwimana')).toBeInTheDocument()
    expect(screen.getAllByText('inspected').length).toBeGreaterThan(0)
  })

  it('requests a preset date range', async () => {
    const user = userEvent.setup()
    renderPage(<AdminReportsPage />)

    await screen.findByText('Trip history')
    await user.click(screen.getByRole('button', { name: /last 7 days/i }))

    await waitFor(() => {
      expect(getReportOverview).toHaveBeenLastCalledWith(
        expect.objectContaining({
          since: expect.any(String),
          until: expect.any(String),
        }),
      )
    })
  })
})

describe('driver history', () => {
  it('shows the signed-in driver trip history and inspection backlog', async () => {
    renderPage(<DriverHistoryPage />)

    expect(await screen.findByText('All my trips')).toBeInTheDocument()
    expect(screen.getAllByText('Morning Loop').length).toBeGreaterThan(0)
    expect(screen.getAllByText('inspection due').length).toBeGreaterThan(0)
    expect(screen.getByText('Passengers boarded')).toBeInTheDocument()
  })
})

describe('guardian history', () => {
  it('shows each child journey with boarding state', async () => {
    renderPage(<ParentHistoryPage />)

    expect(await screen.findByText('Aline Uwimana')).toBeInTheDocument()
    expect(screen.getByText('Morning Loop')).toBeInTheDocument()
    expect(screen.getByText('exited')).toBeInTheDocument()
  })
})
