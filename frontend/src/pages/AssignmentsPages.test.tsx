import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import {
  createTransportAssignment,
  deleteTransportAssignment,
  describeAssignmentsError,
  listTransportAssignments,
  updateTransportAssignment,
} from '../services/assignments'
import { listBuses, listRouteStops, listRoutes } from '../services/fleet'
import { listStudents } from '../services/people'
import type { Assignment } from '../types/assignments'
import type { Bus, Route, Stop } from '../types/fleet'
import type { Student } from '../types/people'
import AdminAssignmentsPage from './admin/AdminAssignmentsPage'
import ParentChildrenPage from './parent/ParentChildrenPage'

vi.mock('../services/assignments', () => ({
  createTransportAssignment: vi.fn(),
  deleteTransportAssignment: vi.fn(),
  describeAssignmentsError: vi.fn(),
  listTransportAssignments: vi.fn(),
  updateTransportAssignment: vi.fn(),
}))
vi.mock('../services/fleet', () => ({
  listBuses: vi.fn(),
  listRouteStops: vi.fn(),
  listRoutes: vi.fn(),
}))
vi.mock('../services/people', () => ({
  describePeopleError: vi.fn(),
  listStudents: vi.fn(),
}))
vi.mock('../services/fingerprints', () => ({
  listEnrollments: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 100, offset: 0 }),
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
  guardians: [
    { id: 2, name: 'Mother', phone: '0780000001', relationship_label: 'mother', is_primary: true },
  ],
}

const otherStudent: Student = {
  id: 4,
  student_code: 'STU-004',
  first_name: 'Jean',
  last_name: 'Nzeyimana',
  class_name: 'P5',
  date_of_birth: '2015-02-10',
  status: 'active',
  created_at: '2026-11-30T00:00:00',
  guardians: [],
}

const route: Route = {
  id: 3,
  name: 'North loop',
  description: 'Via the main gate',
  status: 'active',
  student_count: 12,
  stops: [],
}

const pickupStop: Stop = {
  id: 10,
  route_id: 3,
  name: 'Gate 1',
  latitude: -1.94,
  longitude: 30.06,
  sequence_number: 1,
}

const dropoffStop: Stop = {
  id: 11,
  route_id: 3,
  name: 'Market',
  latitude: -1.95,
  longitude: 30.07,
  sequence_number: 2,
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

const assignment: Assignment = {
  id: 1,
  student_id: student.id,
  route_id: route.id,
  bus_id: bus.id,
  pickup_stop_id: pickupStop.id,
  dropoff_stop_id: dropoffStop.id,
  effective_date: '2026-09-01',
  status: 'active',
  student: {
    id: student.id,
    student_code: student.student_code,
    first_name: student.first_name,
    last_name: student.last_name,
    class_name: student.class_name,
    status: student.status,
  },
  route: { id: route.id, name: route.name, status: route.status },
  bus: {
    id: bus.id,
    registration_number: bus.registration_number,
    name: bus.name,
    status: bus.status,
  },
  pickup_stop: {
    id: pickupStop.id,
    name: pickupStop.name,
    sequence_number: pickupStop.sequence_number,
  },
  dropoff_stop: {
    id: dropoffStop.id,
    name: dropoffStop.name,
    sequence_number: dropoffStop.sequence_number,
  },
}

const otherAssignment: Assignment = {
  ...assignment,
  id: 2,
  student_id: otherStudent.id,
  route_id: 5,
  bus_id: null,
  pickup_stop_id: null,
  dropoff_stop_id: null,
  effective_date: '2026-11-01',
  student: {
    id: otherStudent.id,
    student_code: otherStudent.student_code,
    first_name: otherStudent.first_name,
    last_name: otherStudent.last_name,
    class_name: otherStudent.class_name,
    status: otherStudent.status,
  },
  route: { id: 5, name: 'South loop', status: 'active' },
  bus: null,
  pickup_stop: null,
  dropoff_stop: null,
}

const inactiveAssignment: Assignment = {
  ...assignment,
  id: 3,
  route: { id: 9, name: 'Old loop', status: 'inactive' },
  status: 'inactive',
}

function renderPage(page: ReactNode) {
  return render(
    <MemoryRouter>
      <ToastProvider>{page}</ToastProvider>
    </MemoryRouter>,
  )
}

function cardFor(name: string): HTMLElement {
  const card = screen.getByText(name).closest('.rounded-2xl')
  if (!(card instanceof HTMLElement)) throw new Error(`No card found for ${name}`)
  return card
}

describe('Phase 6 assignment screens', () => {
  beforeEach(() => {
    vi.mocked(listTransportAssignments).mockReset().mockResolvedValue({
      items: [assignment, otherAssignment, inactiveAssignment],
      total: 3,
      limit: 100,
      offset: 0,
    })
    vi.mocked(createTransportAssignment).mockReset().mockResolvedValue(assignment)
    vi.mocked(updateTransportAssignment).mockReset().mockResolvedValue(assignment)
    vi.mocked(deleteTransportAssignment).mockReset().mockResolvedValue(undefined)
    vi.mocked(describeAssignmentsError).mockReset().mockReturnValue('Request failed')
    vi.mocked(listStudents).mockReset().mockResolvedValue({
      items: [student, otherStudent],
      total: 2,
      limit: 100,
      offset: 0,
    })
    vi.mocked(listRoutes).mockReset().mockResolvedValue({
      items: [route],
      total: 1,
      limit: 100,
      offset: 0,
    })
    vi.mocked(listBuses).mockReset().mockResolvedValue({
      items: [bus],
      total: 1,
      limit: 100,
      offset: 0,
    })
    vi.mocked(listRouteStops).mockReset().mockResolvedValue([pickupStop, dropoffStop])
  })

  it('lists assignments with nested student, route, bus and stop names', async () => {
    renderPage(<AdminAssignmentsPage />)

    expect(await screen.findAllByText('Aline Uwimana')).not.toHaveLength(0)
    expect(screen.getAllByText('STU-001').length).toBeGreaterThan(0)
    expect(screen.getAllByText('North loop').length).toBeGreaterThan(0)
    expect(screen.getAllByText('BUS-001').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Gate 1').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Market').length).toBeGreaterThan(0)
    expect(screen.getAllByText('2026-09-01').length).toBeGreaterThan(0)
    expect(screen.getByText('3 assignments')).toBeInTheDocument()
    expect(listTransportAssignments).toHaveBeenCalledWith({
      q: undefined,
      status: undefined,
      student_id: undefined,
      route_id: undefined,
      limit: 100,
    })
  })

  it('creates an assignment from the form', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminAssignmentsPage />)
    await browser.click(screen.getByRole('button', { name: /Assign student/ }))

    await browser.selectOptions(screen.getByLabelText('Student'), '1')
    await browser.selectOptions(screen.getByLabelText('Route'), '3')
    await vi.waitFor(() => expect(listRouteStops).toHaveBeenCalledWith(3))
    await browser.selectOptions(screen.getByLabelText('Bus'), '1')
    await browser.type(screen.getByLabelText('Effective date'), '2026-10-01')
    await browser.selectOptions(screen.getByLabelText('Pickup stop'), '10')
    await browser.selectOptions(screen.getByLabelText('Dropoff stop'), '11')

    await browser.click(screen.getByRole('button', { name: 'Save assignment' }))

    await vi.waitFor(() =>
      expect(createTransportAssignment).toHaveBeenCalledWith({
        student_id: 1,
        route_id: 3,
        bus_id: 1,
        pickup_stop_id: 10,
        dropoff_stop_id: 11,
        effective_date: '2026-10-01',
        status: 'active',
      }),
    )
    expect(await screen.findByText('Student assigned.')).toBeInTheDocument()
  })

  it('asks twice before deleting an assignment', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminAssignmentsPage />)
    await screen.findAllByText('STU-001')

    await browser.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    expect(deleteTransportAssignment).not.toHaveBeenCalled()
    await browser.click(screen.getByRole('button', { name: 'Confirm delete' }))

    await vi.waitFor(() => expect(deleteTransportAssignment).toHaveBeenCalledWith(1))
  })

  it('shows each child only their own active assignment on the parent screen', async () => {
    renderPage(<ParentChildrenPage />)

    expect(await screen.findByText('Aline Uwimana')).toBeInTheDocument()
    expect(screen.getByText('Jean Nzeyimana')).toBeInTheDocument()
    expect(listTransportAssignments).toHaveBeenCalledWith({ limit: 100 })

    const alineCard = cardFor('Aline Uwimana')
    expect(within(alineCard).getByText('North loop')).toBeInTheDocument()
    expect(within(alineCard).getByText('BUS-001')).toBeInTheDocument()
    expect(within(alineCard).getByText('Gate 1')).toBeInTheDocument()
    expect(within(alineCard).getByText('Market')).toBeInTheDocument()
    expect(within(alineCard).getByText('2026-09-01')).toBeInTheDocument()
    expect(within(alineCard).queryByText('South loop')).not.toBeInTheDocument()
    expect(within(alineCard).queryByText('Old loop')).not.toBeInTheDocument()

    const jeanCard = cardFor('Jean Nzeyimana')
    expect(within(jeanCard).getByText('South loop')).toBeInTheDocument()
    expect(within(jeanCard).queryByText('North loop')).not.toBeInTheDocument()
  })
})
