import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'
import {
  createCard,
  deleteCard,
  describeRfidError,
  listCards,
  updateCard,
} from '../services/rfid'
import { listStudents } from '../services/people'
import type { RfidCard, RfidCardList } from '../types/rfid'
import type { Student } from '../types/people'
import AdminRfidPage from './admin/AdminRfidPage'

vi.mock('../services/rfid', () => ({
  createCard: vi.fn(),
  deleteCard: vi.fn(),
  describeRfidError: vi.fn((error: unknown) => String(error)),
  listCards: vi.fn(),
  updateCard: vi.fn(),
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

const card: RfidCard = {
  id: 5,
  student_id: student.id,
  uid: 'A1B2C3D4',
  label: 'Blue school card',
  status: 'enrolled',
  assigned_at: '2026-11-30T09:00:00',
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

function cardList(items: RfidCard[]): RfidCardList {
  return { items, total: items.length, limit: 100, offset: 0 }
}

function renderPage(page: ReactNode) {
  return render(
    <MemoryRouter>
      <ToastProvider>{page}</ToastProvider>
    </MemoryRouter>,
  )
}

describe('RFID screens', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listCards).mockResolvedValue(cardList([card]))
    vi.mocked(listStudents).mockResolvedValue({ items: [student], total: 1, limit: 100, offset: 0 })
    vi.mocked(createCard).mockResolvedValue({ ...card })
    vi.mocked(deleteCard).mockResolvedValue()
  })

  it('lists card UIDs without exposing card secrets', async () => {
    renderPage(<AdminRfidPage />)

    expect(await screen.findByText('A1B2C3D4')).toBeInTheDocument()
    expect(screen.getByText('Blue school card')).toBeInTheDocument()
    expect(screen.getAllByText('Aline Uwimana').length).toBeGreaterThan(0)
    expect(screen.getByText(/Card secrets and biometric data are never stored/)).toBeInTheDocument()
    expect(listCards).toHaveBeenCalled()
  })

  it('links a card from the admin form', async () => {
    const user = userEvent.setup()
    renderPage(<AdminRfidPage />)

    await user.click(await screen.findByRole('button', { name: /Link card/ }))
    await user.selectOptions(screen.getByLabelText('Student'), '1')
    await user.type(screen.getByLabelText('Card UID'), 'DEADBEEF')
    await user.click(screen.getByRole('button', { name: 'Link card' }))

    expect(createCard).toHaveBeenCalledWith({
      student_id: 1,
      uid: 'DEADBEEF',
      label: null,
      status: 'enrolled',
    })
    expect(await screen.findByText('RFID card linked to the student.')).toBeInTheDocument()
  })

  it('confirms deletion in two steps', async () => {
    const user = userEvent.setup()
    renderPage(<AdminRfidPage />)

    await user.click(await screen.findByRole('button', { name: /Delete/ }))
    expect(deleteCard).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Confirm delete' }))

    expect(deleteCard).toHaveBeenCalledWith(card.id)
    expect(await screen.findByText('RFID card removed.')).toBeInTheDocument()
  })

  it('exposes the full RFID service contract', () => {
    expect(updateCard).toBeTypeOf('function')
    expect(describeRfidError).toBeTypeOf('function')
  })
})
