import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Fingerprint, Pencil, Trash2 } from 'lucide-react'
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
  createEnrollment,
  deleteEnrollment,
  describeFingerprintsError,
  listEnrollments,
  updateEnrollment,
} from '../../services/fingerprints'
import { listStudents } from '../../services/people'
import type {
  EnrollmentStatus,
  FingerprintEnrollment,
  FingerprintEnrollmentInput,
} from '../../types/fingerprints'
import type { Student } from '../../types/people'

const statuses: EnrollmentStatus[] = ['pending', 'enrolled', 'disabled']

interface EnrollmentForm {
  student_id: string
  sensor_template_id: string
  sensor_device_id: string
  status: EnrollmentStatus
}

interface EnrollmentFilters {
  q: string
  status: EnrollmentStatus | ''
  student_id: string
}

const emptyForm: EnrollmentForm = {
  student_id: '',
  sensor_template_id: '',
  sensor_device_id: '',
  status: 'pending',
}

function statusTone(status: EnrollmentStatus): 'green' | 'amber' | 'red' {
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

/** Administrator screen for sensor template enrolment metadata (never raw images). */
export default function AdminFingerprintPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<FingerprintEnrollment[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<EnrollmentStatus | ''>('')
  const [studentFilter, setStudentFilter] = useState('')
  const [filters, setFilters] = useState<EnrollmentFilters>({
    q: '',
    status: '',
    student_id: '',
  })
  const [students, setStudents] = useState<Student[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<EnrollmentForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listEnrollments({
        q: filters.q || undefined,
        status: filters.status || undefined,
        student_id: filters.student_id ? Number(filters.student_id) : undefined,
        limit: 100,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (caught) {
      setError(describeFingerprintsError(caught))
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
        if (active) notify(describeFingerprintsError(caught))
      })
    return () => {
      active = false
    }
  }, [notify])

  const openForm = (enrollment?: FingerprintEnrollment) => {
    const nextForm: EnrollmentForm = enrollment
      ? {
          student_id: String(enrollment.student_id),
          sensor_template_id: enrollment.sensor_template_id,
          sensor_device_id: enrollment.sensor_device_id ?? '',
          status: enrollment.status,
        }
      : emptyForm
    setEditingId(enrollment?.id ?? null)
    setForm(nextForm)
    setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload: FingerprintEnrollmentInput = {
        student_id: Number(form.student_id),
        sensor_template_id: form.sensor_template_id.trim(),
        sensor_device_id: form.sensor_device_id.trim() || null,
        status: form.status,
      }
      if (editingId !== null) {
        await updateEnrollment(editingId, {
          sensor_template_id: payload.sensor_template_id,
          sensor_device_id: payload.sensor_device_id,
          status: payload.status,
        })
        notify('Enrolment updated.', 'success')
      } else {
        await createEnrollment(payload)
        notify('Fingerprint template enrolled.', 'success')
      }
      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm)
      await load()
    } catch (caught) {
      notify(describeFingerprintsError(caught))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (enrollment: FingerprintEnrollment) => {
    if (deleteId !== enrollment.id) {
      setDeleteId(enrollment.id)
      return
    }
    try {
      await deleteEnrollment(enrollment.id)
      notify('Enrolment removed.', 'success')
      setDeleteId(null)
      await load()
    } catch (caught) {
      notify(describeFingerprintsError(caught))
      setDeleteId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Fingerprint"
        subtitle="Sensor template enrolment metadata — raw fingerprint images are never stored"
        actions={<Button type="button" onClick={() => openForm()}>+ Enrol student</Button>}
      />

      <Card className="p-4">
        <p className="text-xs text-slate-600">
          The AS608 sensor matches fingerprints on the device. SchoolMove stores only the matched
          template ID, an optional device ID, status and timestamps. No biometric image or template
          data leaves the sensor.
        </p>
      </Card>

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">
            {editingId === null ? 'Enrol a student template' : 'Edit enrolment'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <SelectField
              id="enrollment_student"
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
              label="Sensor template ID"
              id="enrollment_template"
              required
              value={form.sensor_template_id}
              onChange={(event) =>
                setForm({ ...form, sensor_template_id: event.target.value })
              }
            />
            <Field
              label="Sensor device ID"
              id="enrollment_device"
              placeholder="e.g. DEV-01"
              value={form.sensor_device_id}
              onChange={(event) =>
                setForm({ ...form, sensor_device_id: event.target.value })
              }
            />
            <SelectField
              id="enrollment_status"
              label="Status"
              value={form.status}
              onChange={(value) => setForm({ ...form, status: value as EnrollmentStatus })}
            >
              {statuses.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </SelectField>
            <div className="flex items-end gap-2 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                {editingId === null ? 'Enrol template' : 'Save changes'}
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
          aria-label="Enrolment filters"
        >
          <Field
            label="Search enrolments"
            id="enrollment_search"
            placeholder="Student or template"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-48"
          />
          <SelectField
            id="enrollment_filter_status"
            label="Filter status"
            value={status}
            onChange={(value) => setStatus(value as EnrollmentStatus | '')}
            className="min-w-32"
          >
            <option value="">All</option>
            {statuses.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </SelectField>
          <SelectField
            id="enrollment_filter_student"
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
            {total} enrolment{total === 1 ? '' : 's'}
          </p>
        </form>

        {error && (
          <p role="alert" className="px-5 py-3 text-xs font-medium text-brand-red">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading enrolments…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Fingerprint size={20} aria-hidden="true" />}
            title="No enrolments found"
            description="Enrol a student template or change the filters above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Student</th>
                  <th className="px-5 py-3 font-semibold">Template ID</th>
                  <th className="px-5 py-3 font-semibold">Device</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Enrolled at</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((enrollment) => (
                  <tr key={enrollment.id}>
                    <td className="px-5 py-3">
                      <span className="font-medium">
                        {enrollment.student.first_name} {enrollment.student.last_name}
                      </span>
                      <span className="block font-mono text-xs text-slate-500">
                        {enrollment.student.student_code}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs">{enrollment.sensor_template_id}</td>
                    <td className="px-5 py-3 text-slate-600">
                      {enrollment.sensor_device_id ?? '—'}
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={statusTone(enrollment.status)}>{enrollment.status}</Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {enrollment.enrolled_at ?? '—'}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openForm(enrollment)}
                        >
                          <Pencil size={14} aria-hidden="true" /> Edit
                        </Button>
                        {deleteId === enrollment.id ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              onClick={() => void handleDelete(enrollment)}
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
                            onClick={() => void handleDelete(enrollment)}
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
