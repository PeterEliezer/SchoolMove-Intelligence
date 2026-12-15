import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import {
  describeBoardingError,
  getPassengerManifest,
  listBoardingEvents,
  recordBoarding,
  recordExiting,
  updateBoardingEvent,
} from '../services/boarding'
import { listStudents } from '../services/people'
import { describeTripsError, listTrips } from '../services/trips'
import type {
  BoardingEvent,
  BoardingEventList,
  PassengerManifest,
} from '../types/boarding'
import type { Student } from '../types/people'
import type { Trip } from '../types/trips'
import AdminBoardingPage from './admin/AdminBoardingPage'
import DriverPassengersPage from './driver/DriverPassengersPage'

vi.mock('../services/boarding', () => ({
  describeBoardingError: vi.fn((error: unknown) => String(error)),
  getPassengerManifest: vi.fn(),
  listBoardingEvents: vi.fn(),
  recordBoarding: vi.fn(),
  recordExiting: vi.fn(),
  updateBoardingEvent: vi.fn(),
}))
vi.mock('../services/people', () => ({
  describePeopleError: vi.fn((error: unknown) => String(error)),
  listStudents: vi.fn(),
}))
vi.mock('../services/trips', () => ({
  describeTripsError: vi.fn((error: unknown) => String(error)),
  listTrips: vi.fn(),
}))

const student: Student = {
  id: 1,
  student_code: 'STU-001',
  first_name: 'Aline',
  last_name: 'Uwimana',
  class_name: 'P4',
  date_of_birth: '2016-05-12',
  status: 'active',
  created_at: '2026-11-30T00:00:00',
  guardians: [],
}

const trip: Trip = {
  id: 7,
  route_id: 3,
  bus_id: 2,
  driver_id: 4,
  trip_type: 'morning',
  scheduled_start: '2026-12-02T07:00:00',
  actual_start: '2026-12-02T07:02:00',
  actual_end: null,
  status: 'active',
  created_at: '2026-12-01T00:00:00',
  route: { id: 3, name: 'Morning Loop', status: 'active' },
  bus: { id: 2, registration_number: 'RAD-123', name: 'Bus A', status: 'active' },
  driver: { id: 4, driver_code: 'DRV-1', name: 'Eric Driver', status: 'active' },
}

const event: BoardingEvent = {
  id: 11,
  student_id: student.id,
  trip_id: trip.id,
  bus_id: trip.bus_id,
  event_type: 'boarding',
  event_timestamp: '2026-12-02T07:05:00',
  latitude: null,
  longitude: null,
  verification_method: 'manual',
  device_id: null,
  status: 'recorded',
  student: {
    id: student.id,
    student_code: student.student_code,
    first_name: student.first_name,
    last_name: student.last_name,
    class_name: student.class_name,
    status: student.status,
  },
  trip: {
    id: trip.id,
    route_name: trip.route.name,
    bus_registration_number: trip.bus.registration_number,
    scheduled_start: trip.scheduled_start,
    status: trip.status,
  },
}

function eventList(items: BoardingEvent[]): BoardingEventList {
  return { items, total: items.length, limit: 100, offset: 0 }
}

function manifest(): PassengerManifest {
  return {
    trip,
    expected: 1,
    boarded: 1,
    exited: 0,
    items: [
      {
        student: event.student,
        assignment_id: 21,
        pickup_stop: null,
        dropoff_stop: null,
        boarding: event,
        exiting: null,
        state: 'boarded',
      },
    ],
  }
}

function renderPage(page: ReactNode) {
  return render(
    <MemoryRouter>
      <ToastProvider>{page}</ToastProvider>
    </MemoryRouter>,
  )
}

describe('Boarding screens', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listBoardingEvents).mockResolvedValue(eventList([event]))
    vi.mocked(listTrips).mockResolvedValue({ items: [trip], total: 1, limit: 100, offset: 0 })
    vi.mocked(listStudents).mockResolvedValue({ items: [student], total: 1, limit: 100, offset: 0 })
    vi.mocked(recordBoarding).mockResolvedValue(event)
    vi.mocked(recordExiting).mockResolvedValue({ ...event, id: 12, event_type: 'exiting' })
    vi.mocked(updateBoardingEvent).mockResolvedValue({ ...event, status: 'corrected' })
    vi.mocked(getPassengerManifest).mockResolvedValue(manifest())
  })

  it('lists recorded events with verification details on the admin screen', async () => {
    renderPage(<AdminBoardingPage />)

    expect(await screen.findByText('Morning Loop')).toBeInTheDocument()
    expect(screen.getAllByText('Aline Uwimana').length).toBeGreaterThan(0)
    expect(screen.getByText('manual')).toBeInTheDocument()
    expect(screen.getByText(/card secrets and biometric\s+data are never accepted or stored/)).toBeInTheDocument()
    expect(listBoardingEvents).toHaveBeenCalled()
  })

  it('records a manual boarding event from the admin form', async () => {
    const user = userEvent.setup()
    renderPage(<AdminBoardingPage />)

    await user.click(await screen.findByRole('button', { name: /Record event/ }))
    await user.selectOptions(screen.getByLabelText('Trip'), String(trip.id))
    await user.selectOptions(screen.getByLabelText('Student'), String(student.id))
    await user.click(screen.getByRole('button', { name: 'Record event' }))

    expect(recordBoarding).toHaveBeenCalledWith({
      student_id: student.id,
      trip_id: trip.id,
      verification_method: 'manual',
      device_id: null,
      latitude: null,
      longitude: null,
    })
    expect(await screen.findByText('Boarding recorded.')).toBeInTheDocument()
  })

  it('voids an event after a second confirmation click', async () => {
    const user = userEvent.setup()
    renderPage(<AdminBoardingPage />)

    await user.click(await screen.findByRole('button', { name: /Void/ }))
    expect(updateBoardingEvent).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Confirm void' }))
    expect(updateBoardingEvent).toHaveBeenCalledWith(event.id, { status: 'void' })
  })

  it('shows the driver manifest and records boarding for a passenger', async () => {
    const user = userEvent.setup()
    vi.mocked(getPassengerManifest).mockResolvedValue({
      ...manifest(),
      boarded: 0,
      items: [{ ...manifest().items[0], boarding: null, state: 'pending' }],
    })
    renderPage(<DriverPassengersPage />)

    expect(await screen.findByText('Morning Loop · RAD-123 · active')).toBeInTheDocument()
    expect(await screen.findByText('Expected')).toBeInTheDocument()
    expect(screen.getByText('pending')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Board/ }))

    await waitFor(() =>
      expect(recordBoarding).toHaveBeenCalledWith({
        student_id: student.id,
        trip_id: trip.id,
        verification_method: 'manual',
        device_id: null,
      }),
    )
    expect(await screen.findByText('Boarding recorded.')).toBeInTheDocument()
  })

  it('exposes the boarding service contract', () => {
    expect(recordExiting).toBeTypeOf('function')
    expect(describeBoardingError).toBeTypeOf('function')
    expect(describeTripsError).toBeTypeOf('function')
  })
})
