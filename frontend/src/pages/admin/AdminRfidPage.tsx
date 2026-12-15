import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { CreditCard, Pencil, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Spinner,
  useToast,
} from '../../components/ui'
import {
  createCard,
  deleteCard,
  describeRfidError,
  listCards,
  updateCard,
} from '../../services/rfid'
import { listStudents } from '../../services/people'
import type { RfidCard, RfidCardInput, RfidCardStatus } from '../../types/rfid'
import type { Student } from '../../types/people'

const statuses: RfidCardStatus[] = ['pending', 'enrolled', 'disabled']

interface CardForm {
  student_id: string
  uid: string
  label: string
  status: RfidCardStatus
}

interface CardFilters {
  q: string
  status: RfidCardStatus | ''
  student_id: string
}

const emptyForm: CardForm = {
  student_id: '',
  uid: '',
  label: '',
  status: 'enrolled',
}

function statusTone(status: RfidCardStatus): 'green' | 'amber' | 'red' {
  if (status === 'enrolled') return 'green'
  if (status === 'pending') return 'amber'
  return 'red'
}

interface SelectFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
  required?: boolean
  disabled?: boolean
  className?: string
}

function SelectField({
  id,
  label,
  value,
  onChange,
  children,
  required = false,
  disabled = false,
  className = 'w-full',
}: SelectFieldProps) {
  return (
    <label className="block" htmlFor={id}>
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</span>
      <select
        id={id}
        required={required}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${className}`}
      >
        {children}
      </select>
    </label>
  )
}

/** Administrator screen for linking RFID cards to students. */
export default function AdminRfidPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<RfidCard[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<RfidCardStatus | ''>('')
  const [studentFilter, setStudentFilter] = useState('')
  const [filters, setFilters] = useState<CardFilters>({
    q: '',
    status: '',
    student_id: '',
  })
  const [students, setStudents] = useState<Student[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<CardForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listCards({
        q: filters.q || undefined,
        status: filters.status || undefined,
        student_id: filters.student_id ? Number(filters.student_id) : undefined,
        limit: 100,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (caught) {
      setError(describeRfidError(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // Filter state changes through the `filters` object set by the search form.
  }, [filters])

  useEffect(() => {
    let active = true
    listStudents({ limit: 100 })
      .then((data) => {
        if (active) setStudents(data.items)
      })
      .catch((caught) => {
        if (active) notify(describeRfidError(caught))
      })
    return () => {
      active = false
    }
  }, [notify])

  const openForm = (card?: RfidCard) => {
    const nextForm: CardForm = card
      ? {
          student_id: String(card.student_id),
          uid: card.uid,
          label: card.label ?? '',
          status: card.status,
        }
      : emptyForm
    setEditingId(card?.id ?? null)
    setForm(nextForm)
    setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload: RfidCardInput = {
        student_id: Number(form.student_id),
        uid: form.uid.trim(),
        label: form.label.trim() || null,
        status: form.status,
      }
      if (editingId !== null) {
        await updateCard(editingId, {
          uid: payload.uid,
          label: payload.label,
          status: payload.status,
        })
        notify('RFID card updated.', 'success')
      } else {
        await createCard(payload)
        notify('RFID card linked to the student.', 'success')
      }
      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm)
      await load()
    } catch (caught) {
      notify(describeRfidError(caught))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (card: RfidCard) => {
    if (deleteId !== card.id) {
      setDeleteId(card.id)
      return
    }
    try {
      await deleteCard(card.id)
      notify('RFID card removed.', 'success')
      setDeleteId(null)
      await load()
    } catch (caught) {
      notify(describeRfidError(caught))
      setDeleteId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="RFID cards"
        subtitle="One card UID is linked to one student; unknown cards are rejected on the bus"
        actions={<Button type="button" onClick={() => openForm()}>+ Link card</Button>}
      />

      <Card className="p-4">
        <p className="text-xs text-slate-600">
          The RC522 reader sends only the normalised card UID. The backend matches that UID to a
          student and records boarding or exiting through the same rules as manual entry. Card
          secrets and biometric data are never stored.
        </p>
      </Card>

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">
            {editingId === null ? 'Link an RFID card' : 'Edit RFID card'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <SelectField
              id="rfid_student"
              label="Student"
              value={form.student_id}
              onChange={(studentId) => setForm({ ...form, student_id: studentId })}
              required
              disabled={editingId !== null}
            >
              <option value="">Select student</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.student_code} · {student.first_name} {student.last_name}
                </option>
              ))}
            </SelectField>
            <Field
              label="Card UID"
              id="rfid_uid"
              required
              placeholder="e.g. A1B2C3D4"
              value={form.uid}
              onChange={(event) => setForm({ ...form, uid: event.target.value })}
            />
            <Field
              label="Label"
              id="rfid_label"
              placeholder="e.g. Blue school card"
              value={form.label}
              onChange={(event) => setForm({ ...form, label: event.target.value })}
            />
            <SelectField
              id="rfid_status"
              label="Status"
              value={form.status}
              onChange={(value) => setForm({ ...form, status: value as RfidCardStatus })}
            >
              {statuses.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </SelectField>
            <div className="flex items-end gap-2 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                {editingId === null ? 'Link card' : 'Save changes'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowForm(false)
                  setEditingId(null)
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="overflow-hidden">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setFilters({
              q: query.trim(),
              status,
              student_id: studentFilter,
            })
          }}
          className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4"
          aria-label="RFID card filters"
        >
          <Field
            label="Search cards"
            id="rfid_search"
            placeholder="Student or UID"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-48"
          />
          <SelectField
            id="rfid_filter_status"
            label="Filter status"
            value={status}
            onChange={(value) => setStatus(value as RfidCardStatus | '')}
            className="min-w-32"
          >
            <option value="">All</option>
            {statuses.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </SelectField>
          <SelectField
            id="rfid_filter_student"
            label="Filter student"
            value={studentFilter}
            onChange={setStudentFilter}
            className="min-w-48"
          >
            <option value="">All students</option>
            {students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.student_code} · {student.first_name} {student.last_name}
              </option>
            ))}
          </SelectField>
          <Button type="submit" variant="secondary">Apply filters</Button>
          <p className="ml-auto text-xs text-slate-500">
            {total} card{total === 1 ? '' : 's'}
          </p>
        </form>

        {error && (
          <p role="alert" className="px-5 py-3 text-xs font-medium text-brand-red">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading RFID cards…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<CreditCard size={20} aria-hidden="true" />}
            title="No RFID cards found"
            description="Link a card or change the filters above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Student</th>
                  <th className="px-5 py-3 font-semibold">Card UID</th>
                  <th className="px-5 py-3 font-semibold">Label</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Assigned at</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((card) => (
                  <tr key={card.id}>
                    <td className="px-5 py-3">
                      <span className="font-medium">
                        {card.student.first_name} {card.student.last_name}
                      </span>
                      <span className="block font-mono text-xs text-slate-500">
                        {card.student.student_code}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs">{card.uid}</td>
                    <td className="px-5 py-3 text-slate-600">{card.label ?? '—'}</td>
                    <td className="px-5 py-3">
                      <Badge tone={statusTone(card.status)}>{card.status}</Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{card.assigned_at ?? '—'}</td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openForm(card)}
                        >
                          <Pencil size={14} aria-hidden="true" /> Edit
                        </Button>
                        {deleteId === card.id ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              onClick={() => void handleDelete(card)}
                            >
                              Confirm delete
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setDeleteId(null)}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleDelete(card)}
                          >
                            <Trash2 size={14} aria-hidden="true" /> Delete
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
