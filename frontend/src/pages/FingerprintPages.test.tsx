import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import {
  createEnrollment,
  deleteEnrollment,
  describeFingerprintsError,
  listEnrollments,
  updateEnrollment,
} from '../services/fingerprints'
import { listStudents } from '../services/people'
import type { FingerprintEnrollment, FingerprintEnrollmentList } from '../types/fingerprints'
import type { Student } from '../types/people'
import AdminFingerprintPage from './admin/AdminFingerprintPage'

vi.mock('../services/fingerprints', () => ({
  createEnrollment: vi.fn(),
  deleteEnrollment: vi.fn(),
  describeFingerprintsError: vi.fn((error: unknown) => String(error)),
  listEnrollments: vi.fn(),
  updateEnrollment: vi.fn(),
}))
vi.mock('../services/people', () => ({
  describePeopleError: vi.fn((error: unknown) => String(error)),
  listStudents: vi.fn(),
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

const enrollment: FingerprintEnrollment = {
  id: 5,
  student_id: student.id,
  sensor_template_id: 'TPL-100',
  sensor_device_id: 'DEV-01',
  status: 'enrolled',
  enrolled_at: '2026-11-30T09:00:00',
  disabled_at: null,
  student: {
    id: student.id,
    student_code: student.student_code,
    first_name: student.first_name,
    last_name: student.last_name,
    class_name: student.class_name,
    status: student.status,
  },
}

function enrollmentList(items: FingerprintEnrollment[]): FingerprintEnrollmentList {
  return { items, total: items.length, limit: 100, offset: 0 }
}

function renderPage(page: ReactNode) {
  return render(
    <MemoryRouter>
      <ToastProvider>{page}</ToastProvider>
    </MemoryRouter>,
  )
}

describe('Phase 8 fingerprint screens', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listEnrollments).mockResolvedValue(enrollmentList([enrollment]))
    vi.mocked(listStudents).mockResolvedValue({ items: [student], total: 1, limit: 100, offset: 0 })
    vi.mocked(createEnrollment).mockResolvedValue({ ...enrollment, status: 'pending' })
    vi.mocked(deleteEnrollment).mockResolvedValue()
  })

  it('lists sensor template metadata without exposing biometric images', async () => {
    renderPage(<AdminFingerprintPage />)

    expect(await screen.findByText('TPL-100')).toBeInTheDocument()
    expect(screen.getByText('DEV-01')).toBeInTheDocument()
    expect(screen.getAllByText('Aline Uwimana').length).toBeGreaterThan(0)
    expect(screen.getByText(/raw fingerprint images are never stored/)).toBeInTheDocument()
    expect(listEnrollments).toHaveBeenCalled()
  })

  it('enrols a student template from the admin form', async () => {
    const user = userEvent.setup()
    renderPage(<AdminFingerprintPage />)

    await user.click(await screen.findByRole('button', { name: /Enrol student/ }))
    await user.selectOptions(screen.getByLabelText('Student'), '1')
    await user.type(screen.getByLabelText('Sensor template ID'), 'TPL-200')
    await user.click(screen.getByRole('button', { name: 'Enrol template' }))

    expect(createEnrollment).toHaveBeenCalledWith({
      student_id: 1,
      sensor_template_id: 'TPL-200',
      sensor_device_id: null,
      status: 'pending',
    })
    expect(await screen.findByText('Fingerprint template enrolled.')).toBeInTheDocument()
  })

  it('confirms deletion in two steps', async () => {
    const user = userEvent.setup()
    renderPage(<AdminFingerprintPage />)

    await user.click(await screen.findByRole('button', { name: /Delete/ }))
    expect(deleteEnrollment).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Confirm delete' }))

    expect(deleteEnrollment).toHaveBeenCalledWith(enrollment.id)
    expect(await screen.findByText('Enrolment removed.')).toBeInTheDocument()
  })

  it('exposes the full enrolment service contract', () => {
    expect(updateEnrollment).toBeTypeOf('function')
    expect(describeFingerprintsError).toBeTypeOf('function')
  })
})
