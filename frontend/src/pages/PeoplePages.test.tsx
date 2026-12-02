import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import { listTransportAssignments } from '../services/assignments'
import {
  createGuardian,
  createStudent,
  deleteGuardian,
  deleteStudent,
  describePeopleError,
  getMyGuardianProfile,
  linkGuardian,
  listGuardians,
  listStudentGuardians,
  listStudents,
  unlinkGuardian,
  updateGuardian,
  updateStudent,
} from '../services/people'
import type { Guardian, Student } from '../types/people'
import AdminGuardiansPage from './admin/AdminGuardiansPage'
import AdminStudentsPage from './admin/AdminStudentsPage'
import ParentChildrenPage from './parent/ParentChildrenPage'

vi.mock('../services/assignments', () => ({
  listTransportAssignments: vi.fn(),
}))

vi.mock('../services/fingerprints', () => ({
  listEnrollments: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 100, offset: 0 }),
}))

vi.mock('../services/people', () => ({
  createGuardian: vi.fn(),
  createStudent: vi.fn(),
  deleteGuardian: vi.fn(),
  deleteStudent: vi.fn(),
  describePeopleError: vi.fn(),
  getMyGuardianProfile: vi.fn(),
  linkGuardian: vi.fn(),
  listGuardians: vi.fn(),
  listStudentGuardians: vi.fn(),
  listStudents: vi.fn(),
  unlinkGuardian: vi.fn(),
  updateGuardian: vi.fn(),
  updateStudent: vi.fn(),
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

const guardian: Guardian = {
  id: 2,
  user_id: null,
  name: 'Mother',
  phone: '0780000001',
  email: 'mother@example.test',
  created_at: '2026-11-30T00:00:00',
  students: [
    {
      id: 1,
      student_code: 'STU-001',
      first_name: 'Aline',
      last_name: 'Uwimana',
      class_name: 'P4',
      status: 'active',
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

describe('Phase 4 people screens', () => {
  beforeEach(() => {
    vi.mocked(listTransportAssignments).mockReset().mockResolvedValue({
      items: [],
      total: 0,
      limit: 50,
      offset: 0,
    })
    vi.mocked(listStudents).mockReset().mockResolvedValue({
      items: [student],
      total: 1,
      limit: 50,
      offset: 0,
    })
    vi.mocked(listGuardians).mockReset().mockResolvedValue({
      items: [guardian],
      total: 1,
      limit: 50,
      offset: 0,
    })
    vi.mocked(listStudentGuardians).mockReset().mockResolvedValue(student.guardians)
    vi.mocked(createStudent).mockReset().mockResolvedValue(student)
    vi.mocked(updateStudent).mockReset().mockResolvedValue(student)
    vi.mocked(deleteStudent).mockReset().mockResolvedValue(undefined)
    vi.mocked(createGuardian).mockReset().mockResolvedValue(guardian)
    vi.mocked(updateGuardian).mockReset().mockResolvedValue(guardian)
    vi.mocked(deleteGuardian).mockReset().mockResolvedValue(undefined)
    vi.mocked(linkGuardian).mockReset().mockResolvedValue(student.guardians[0])
    vi.mocked(unlinkGuardian).mockReset().mockResolvedValue(undefined)
    vi.mocked(getMyGuardianProfile).mockReset().mockResolvedValue(guardian)
    vi.mocked(describePeopleError).mockReset().mockReturnValue('Request failed')
  })

  it('lists students with their linked guardians', async () => {
    renderPage(<AdminStudentsPage />)

    expect(await screen.findByText('STU-001')).toBeInTheDocument()
    expect(screen.getByText('Aline Uwimana')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1 guardian' })).toBeInTheDocument()
  })

  it('creates a student from the form', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminStudentsPage />)
    await browser.click(screen.getByRole('button', { name: /Register student/ }))

    await browser.type(screen.getByLabelText('Student code'), 'STU-002')
    await browser.type(screen.getByLabelText('First name'), 'Jean')
    await browser.type(screen.getByLabelText('Last name'), 'Nzeyimana')
    await browser.click(screen.getByRole('button', { name: 'Save student' }))

    await vi.waitFor(() =>
      expect(createStudent).toHaveBeenCalledWith({
        student_code: 'STU-002',
        first_name: 'Jean',
        last_name: 'Nzeyimana',
        class_name: null,
        date_of_birth: null,
        status: 'active',
      }),
    )
    expect(await screen.findByText('Student registered.')).toBeInTheDocument()
  })

  it('asks twice before deleting a student', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminStudentsPage />)
    await screen.findByText('STU-001')

    await browser.click(screen.getByRole('button', { name: 'Delete' }))
    expect(deleteStudent).not.toHaveBeenCalled()
    await browser.click(screen.getByRole('button', { name: 'Confirm delete' }))

    await vi.waitFor(() => expect(deleteStudent).toHaveBeenCalledWith(1))
  })

  it('links a guardian from the expanded student row', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminStudentsPage />)
    await browser.click(await screen.findByRole('button', { name: '1 guardian' }))

    await browser.selectOptions(screen.getByLabelText('Guardian'), '2')
    await browser.type(screen.getByLabelText('Relationship'), 'mother')
    await browser.click(screen.getByRole('button', { name: 'Link guardian' }))

    await vi.waitFor(() =>
      expect(linkGuardian).toHaveBeenCalledWith(1, {
        guardian_id: 2,
        relationship_label: 'mother',
        is_primary: false,
      }),
    )
  })

  it('lists guardians and their linked students', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminGuardiansPage />)

    expect(await screen.findByText('Mother')).toBeInTheDocument()
    await browser.click(screen.getByRole('button', { name: '1 linked' }))
    expect(await screen.findByText('STU-001')).toBeInTheDocument()
  })

  it('creates a guardian from the form', async () => {
    const browser = userEvent.setup()
    renderPage(<AdminGuardiansPage />)
    await browser.click(screen.getByRole('button', { name: /Register guardian/ }))

    await browser.type(screen.getByLabelText('Full name'), 'Father')
    await browser.type(screen.getByLabelText('Phone'), '0781111111')
    await browser.click(screen.getByRole('button', { name: 'Save guardian' }))

    await vi.waitFor(() =>
      expect(createGuardian).toHaveBeenCalledWith({
        name: 'Father',
        phone: '0781111111',
        email: null,
      }),
    )
  })

  it('shows only the API-scoped children in the parent workspace', async () => {
    renderPage(<ParentChildrenPage />)

    expect(await screen.findByText('Aline Uwimana')).toBeInTheDocument()
    expect(screen.getByText(/Guardians on record/)).toBeInTheDocument()
    expect(screen.getByText('Mother · primary · mother')).toBeInTheDocument()
    expect(listStudents).toHaveBeenCalledWith({ limit: 100 })
  })

  it('shows an empty state when no children are linked', async () => {
    vi.mocked(listStudents).mockResolvedValue({
      items: [],
      total: 0,
      limit: 50,
      offset: 0,
    })
    renderPage(<ParentChildrenPage />)

    expect(await screen.findByText('No linked children yet')).toBeInTheDocument()
  })
})
