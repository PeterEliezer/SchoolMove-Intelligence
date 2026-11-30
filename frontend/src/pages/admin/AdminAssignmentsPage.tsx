import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link2, Pencil, Trash2 } from 'lucide-react'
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
  createTransportAssignment,
  deleteTransportAssignment,
  describeAssignmentsError,
  listTransportAssignments,
  updateTransportAssignment,
} from '../../services/assignments'
import { listBuses, listRouteStops, listRoutes } from '../../services/fleet'
import { listStudents } from '../../services/people'
import type { Assignment, AssignmentInput, AssignmentStatus } from '../../types/assignments'
import type { Bus, Route, Stop } from '../../types/fleet'
import type { Student } from '../../types/people'

const statuses: AssignmentStatus[] = ['active', 'inactive']

interface AssignmentForm {
  student_id: string
  route_id: string
  bus_id: string
  pickup_stop_id: string
  dropoff_stop_id: string
  effective_date: string
  status: AssignmentStatus
}

interface AssignmentFilters {
  q: string
  status: AssignmentStatus | ''
  student_id: string
  route_id: string
}

const emptyForm: AssignmentForm = {
  student_id: '',
  route_id: '',
  bus_id: '',
  pickup_stop_id: '',
  dropoff_stop_id: '',
  effective_date: '',
  status: 'active',
}

function assignmentTone(status: AssignmentStatus): 'green' | 'amber' {
  return status === 'active' ? 'green' : 'amber'
}

interface SelectFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
  required?: boolean
  className?: string
}

function SelectField({
  id,
  label,
  value,
  onChange,
  children,
  required = false,
  className = 'w-full',
}: SelectFieldProps) {
  return (
    <label className="block" htmlFor={id}>
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</span>
      <select
        id={id}
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20 ${className}`}
      >
        {children}
      </select>
    </label>
  )
}

/** Administrator CRUD screen for student route, bus and stop assignments. */
export default function AdminAssignmentsPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<Assignment[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<AssignmentStatus | ''>('')
  const [studentFilter, setStudentFilter] = useState('')
  const [routeFilter, setRouteFilter] = useState('')
  const [filters, setFilters] = useState<AssignmentFilters>({
    q: '',
    status: '',
    student_id: '',
    route_id: '',
  })
  const [students, setStudents] = useState<Student[]>([])
  const [routes, setRoutes] = useState<Route[]>([])
  const [buses, setBuses] = useState<Bus[]>([])
  const [stops, setStops] = useState<Stop[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<AssignmentForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listTransportAssignments({
        q: filters.q || undefined,
        status: filters.status || undefined,
        student_id: filters.student_id ? Number(filters.student_id) : undefined,
        route_id: filters.route_id ? Number(filters.route_id) : undefined,
        limit: 100,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (caught) {
      setError(describeAssignmentsError(caught))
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
    Promise.all([listStudents({ limit: 100 }), listRoutes({ limit: 100 }), listBuses({ limit: 100 })])
      .then(([studentData, routeData, busData]) => {
        if (!active) return
        setStudents(studentData.items)
        setRoutes(routeData.items)
        setBuses(busData.items)
      })
      .catch((caught) => {
        if (active) notify(describeAssignmentsError(caught))
      })
    return () => {
      active = false
    }
  }, [notify])

  const loadStops = async (routeId: string) => {
    if (!routeId) {
      setStops([])
      return
    }
    try {
      setStops(await listRouteStops(Number(routeId)))
    } catch (caught) {
      setStops([])
      notify(describeAssignmentsError(caught))
    }
  }

  const handleRouteChange = (routeId: string) => {
    // Stops belong to one route, so a different route invalidates previous selections.
    setForm({ ...form, route_id: routeId, pickup_stop_id: '', dropoff_stop_id: '' })
    void loadStops(routeId)
  }

  const openForm = (assignment?: Assignment) => {
    const nextForm: AssignmentForm = assignment
      ? {
          student_id: String(assignment.student_id),
          route_id: String(assignment.route_id),
          bus_id: assignment.bus_id === null ? '' : String(assignment.bus_id),
          pickup_stop_id: assignment.pickup_stop_id === null ? '' : String(assignment.pickup_stop_id),
          dropoff_stop_id:
            assignment.dropoff_stop_id === null ? '' : String(assignment.dropoff_stop_id),
          effective_date: assignment.effective_date,
          status: assignment.status,
        }
      : emptyForm
    setEditingId(assignment?.id ?? null)
    setForm(nextForm)
    setShowForm(true)
    void loadStops(nextForm.route_id)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload: AssignmentInput = {
        student_id: Number(form.student_id),
        route_id: Number(form.route_id),
        bus_id: form.bus_id ? Number(form.bus_id) : null,
        pickup_stop_id: form.pickup_stop_id ? Number(form.pickup_stop_id) : null,
        dropoff_stop_id: form.dropoff_stop_id ? Number(form.dropoff_stop_id) : null,
        effective_date: form.effective_date,
        status: form.status,
      }
      if (editingId !== null) {
        await updateTransportAssignment(editingId, payload)
        notify('Assignment updated.', 'success')
      } else {
        await createTransportAssignment(payload)
        notify('Student assigned.', 'success')
      }
      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm)
      setStops([])
      await load()
    } catch (caught) {
      notify(describeAssignmentsError(caught))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (assignment: Assignment) => {
    if (deleteId !== assignment.id) {
      setDeleteId(assignment.id)
      return
    }
    try {
      await deleteTransportAssignment(assignment.id)
      notify('Assignment deleted.', 'success')
      setDeleteId(null)
      await load()
    } catch (caught) {
      notify(describeAssignmentsError(caught))
      setDeleteId(null)
    }
  }

  const sortedStops = [...stops].sort((a, b) => a.sequence_number - b.sequence_number)

  return (
    <>
      <PageHeader
        title="Assignments"
        subtitle="Student transport assignments to routes, buses and stops"
        actions={<Button type="button" onClick={() => openForm()}>+ Assign student</Button>}
      />

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">
            {editingId === null ? 'New assignment' : 'Edit assignment'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <SelectField
              id="assignment_student"
              label="Student"
              value={form.student_id}
              onChange={(studentId) => setForm({ ...form, student_id: studentId })}
              required
            >
              <option value="">Select student</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.student_code} · {student.first_name} {student.last_name}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="assignment_route"
              label="Route"
              value={form.route_id}
              onChange={handleRouteChange}
              required
            >
              <option value="">Select route</option>
              {routes.map((route) => (
                <option key={route.id} value={route.id}>
                  {route.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="assignment_bus"
              label="Bus"
              value={form.bus_id}
              onChange={(busId) => setForm({ ...form, bus_id: busId })}
            >
              <option value="">No bus</option>
              {buses.map((bus) => (
                <option key={bus.id} value={bus.id}>
                  {bus.registration_number}
                  {bus.name ? ` · ${bus.name}` : ''}
                </option>
              ))}
            </SelectField>
            <Field
              label="Effective date"
              id="assignment_effective_date"
              type="date"
              required
              value={form.effective_date}
              onChange={(event) => setForm({ ...form, effective_date: event.target.value })}
            />
            <SelectField
              id="assignment_pickup_stop"
              label="Pickup stop"
              value={form.pickup_stop_id}
              onChange={(pickupStopId) => setForm({ ...form, pickup_stop_id: pickupStopId })}
            >
              <option value="">No pickup stop</option>
              {sortedStops.map((stop) => (
                <option key={stop.id} value={stop.id}>
                  {stop.sequence_number}. {stop.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="assignment_dropoff_stop"
              label="Dropoff stop"
              value={form.dropoff_stop_id}
              onChange={(dropoffStopId) => setForm({ ...form, dropoff_stop_id: dropoffStopId })}
            >
              <option value="">No dropoff stop</option>
              {sortedStops.map((stop) => (
                <option key={stop.id} value={stop.id}>
                  {stop.sequence_number}. {stop.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="assignment_status"
              label="Status"
              value={form.status}
              onChange={(nextStatus) =>
                setForm({ ...form, status: nextStatus as AssignmentStatus })
              }
            >
              {statuses.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </SelectField>
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                {editingId === null ? 'Save assignment' : 'Save changes'}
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
              route_id: routeFilter,
            })
          }}
          className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4"
          aria-label="Assignment filters"
        >
          <Field
            label="Search assignments"
            id="assignment_search"
            placeholder="Student, route or bus"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-48"
          />
          <SelectField
            id="assignment_filter_status"
            label="Filter status"
            value={status}
            onChange={(value) => setStatus(value as AssignmentStatus | '')}
            className="min-w-32"
          >
            <option value="">All</option>
            {statuses.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </SelectField>
          <SelectField
            id="assignment_filter_student"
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
          <SelectField
            id="assignment_filter_route"
            label="Filter route"
            value={routeFilter}
            onChange={setRouteFilter}
            className="min-w-40"
          >
            <option value="">All routes</option>
            {routes.map((route) => (
              <option key={route.id} value={route.id}>
                {route.name}
              </option>
            ))}
          </SelectField>
          <Button type="submit" variant="secondary">Apply filters</Button>
          <p className="ml-auto text-xs text-slate-500">
            {total} assignment{total === 1 ? '' : 's'}
          </p>
        </form>

        {error && (
          <p role="alert" className="px-5 py-3 text-xs font-medium text-brand-red">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading assignments…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Link2 size={20} aria-hidden="true" />}
            title="No assignments found"
            description="Assign a student to a route or change the filters above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Student</th>
                  <th className="px-5 py-3 font-semibold">Route</th>
                  <th className="px-5 py-3 font-semibold">Bus</th>
                  <th className="px-5 py-3 font-semibold">Pickup</th>
                  <th className="px-5 py-3 font-semibold">Dropoff</th>
                  <th className="px-5 py-3 font-semibold">Effective date</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((assignment) => (
                  <tr key={assignment.id}>
                    <td className="px-5 py-3">
                      <span className="font-medium">
                        {assignment.student.first_name} {assignment.student.last_name}
                      </span>
                      <span className="block font-mono text-xs text-slate-500">
                        {assignment.student.student_code}
                      </span>
                    </td>
                    <td className="px-5 py-3">{assignment.route.name}</td>
                    <td className="px-5 py-3 text-slate-600">
                      {assignment.bus ? assignment.bus.registration_number : '—'}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {assignment.pickup_stop ? assignment.pickup_stop.name : '—'}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {assignment.dropoff_stop ? assignment.dropoff_stop.name : '—'}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{assignment.effective_date}</td>
                    <td className="px-5 py-3">
                      <Badge tone={assignmentTone(assignment.status)}>{assignment.status}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => openForm(assignment)}
                        >
                          <Pencil size={14} aria-hidden="true" /> Edit
                        </Button>
                        {deleteId === assignment.id ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              onClick={() => void handleDelete(assignment)}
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
                            onClick={() => void handleDelete(assignment)}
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
