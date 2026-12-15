import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Ban, CheckCircle2, ClipboardCheck } from 'lucide-react'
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
  describeBoardingError,
  listBoardingEvents,
  recordBoarding,
  recordExiting,
  updateBoardingEvent,
} from '../../services/boarding'
import { listTrips } from '../../services/trips'
import { listStudents } from '../../services/people'
import type {
  BoardingEvent,
  BoardingEventInput,
  BoardingEventType,
  EventStatus,
  VerificationMethod,
} from '../../types/boarding'
import type { Student } from '../../types/people'
import type { Trip } from '../../types/trips'

const eventTypes: BoardingEventType[] = ['boarding', 'exiting']
const eventStatuses: EventStatus[] = ['recorded', 'corrected', 'void']
const verificationMethods: VerificationMethod[] = ['manual', 'rfid']

interface BoardingForm {
  trip_id: string
  student_id: string
  event_type: BoardingEventType
  verification_method: VerificationMethod
  device_id: string
  latitude: string
  longitude: string
}

interface BoardingFilters {
  q: string
  event_type: BoardingEventType | ''
  status: EventStatus | ''
}

const emptyForm: BoardingForm = {
  trip_id: '',
  student_id: '',
  event_type: 'boarding',
  verification_method: 'manual',
  device_id: '',
  latitude: '',
  longitude: '',
}

function eventTone(eventType: BoardingEventType): 'teal' | 'amber' {
  return eventType === 'boarding' ? 'teal' : 'amber'
}

function statusTone(status: EventStatus): 'green' | 'amber' | 'red' {
  if (status === 'recorded') return 'green'
  if (status === 'corrected') return 'amber'
  return 'red'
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

/** Administrator screen for recording and auditing boarding/exiting events. */
export default function AdminBoardingPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<BoardingEvent[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [eventType, setEventType] = useState<BoardingEventType | ''>('')
  const [statusFilter, setStatusFilter] = useState<EventStatus | ''>('')
  const [filters, setFilters] = useState<BoardingFilters>({
    q: '',
    event_type: '',
    status: '',
  })
  const [trips, setTrips] = useState<Trip[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<BoardingForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [voidId, setVoidId] = useState<number | null>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listBoardingEvents({
        q: filters.q || undefined,
        event_type: filters.event_type || undefined,
        status: filters.status || undefined,
        limit: 100,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (caught) {
      setError(describeBoardingError(caught))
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
    Promise.all([listTrips({ limit: 100 }), listStudents({ limit: 100 })])
      .then(([tripData, studentData]) => {
        if (!active) return
        setTrips(tripData.items)
        setStudents(studentData.items)
      })
      .catch((caught) => {
        if (active) notify(describeBoardingError(caught))
      })
    return () => {
      active = false
    }
  }, [notify])

  const activeTrips = trips.filter((trip) => trip.status === 'active')

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload: BoardingEventInput = {
        student_id: Number(form.student_id),
        trip_id: Number(form.trip_id),
        verification_method: form.verification_method,
        device_id: form.device_id.trim() || null,
        latitude: form.latitude.trim() === '' ? null : Number(form.latitude),
        longitude: form.longitude.trim() === '' ? null : Number(form.longitude),
      }
      if (form.event_type === 'boarding') {
        await recordBoarding(payload)
        notify('Boarding recorded.', 'success')
      } else {
        await recordExiting(payload)
        notify('Exiting recorded.', 'success')
      }
      setShowForm(false)
      setForm(emptyForm)
      await load()
    } catch (caught) {
      notify(describeBoardingError(caught))
    } finally {
      setSaving(false)
    }
  }

  const handleCorrect = async (event: BoardingEvent) => {
    try {
      await updateBoardingEvent(event.id, { status: 'corrected' })
      notify('Event marked corrected.', 'success')
      await load()
    } catch (caught) {
      notify(describeBoardingError(caught))
    }
  }

  const handleVoid = async (event: BoardingEvent) => {
    if (voidId !== event.id) {
      setVoidId(event.id)
      return
    }
    try {
      await updateBoardingEvent(event.id, { status: 'void' })
      notify('Event voided.', 'success')
      setVoidId(null)
      await load()
    } catch (caught) {
      notify(describeBoardingError(caught))
      setVoidId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Boarding"
        subtitle="Boarding and exiting events with a trip passenger manifest"
        actions={
          <Button type="button" onClick={() => setShowForm(true)}>
            + Record event
          </Button>
        }
      />

      <Card className="p-4">
        <p className="text-xs text-slate-600">
          Administrators and the assigned driver record events on an active trip. RFID
          verification requires an active card linked to the student; card secrets and biometric
          data are never accepted or stored.
        </p>
      </Card>

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">Record a boarding or exiting event</h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <SelectField
              id="boarding_trip"
              label="Trip"
              value={form.trip_id}
              onChange={(tripId) => setForm({ ...form, trip_id: tripId })}
              required
            >
              <option value="">Select an active trip</option>
              {activeTrips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.route.name} · {trip.bus.registration_number} · #{trip.id}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="boarding_student"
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
              id="boarding_event_type"
              label="Event type"
              value={form.event_type}
              onChange={(value) =>
                setForm({ ...form, event_type: value as BoardingEventType })
              }
            >
              {eventTypes.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </SelectField>
            <SelectField
              id="boarding_verification"
              label="Verification"
              value={form.verification_method}
              onChange={(value) =>
                setForm({ ...form, verification_method: value as VerificationMethod })
              }
            >
              {verificationMethods.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </SelectField>
            <Field
              label="Device ID"
              id="boarding_device"
              placeholder="e.g. DEV-01"
              value={form.device_id}
              onChange={(event) => setForm({ ...form, device_id: event.target.value })}
            />
            <div className="grid grid-cols-2 gap-4">
              <Field
                label="Latitude"
                id="boarding_latitude"
                type="number"
                step="any"
                placeholder="-1.503"
                value={form.latitude}
                onChange={(event) => setForm({ ...form, latitude: event.target.value })}
              />
              <Field
                label="Longitude"
                id="boarding_longitude"
                type="number"
                step="any"
                placeholder="29.65"
                value={form.longitude}
                onChange={(event) => setForm({ ...form, longitude: event.target.value })}
              />
            </div>
            <div className="flex items-end gap-2 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                Record event
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowForm(false)
                  setForm(emptyForm)
                }}
              >
                Cancel
              </Button>
            </div>
            {activeTrips.length === 0 && (
              <p className="text-xs font-medium text-brand-amber sm:col-span-2">
                Start a trip first — events can only be recorded while a trip is active.
              </p>
            )}
          </form>
        </Card>
      )}

      <Card className="overflow-hidden">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setFilters({
              q: query.trim(),
              event_type: eventType,
              status: statusFilter,
            })
          }}
          className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4"
          aria-label="Boarding filters"
        >
          <Field
            label="Search events"
            id="boarding_search"
            placeholder="Student, route or device"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-52"
          />
          <SelectField
            id="boarding_filter_event_type"
            label="Filter event"
            value={eventType}
            onChange={(value) => setEventType(value as BoardingEventType | '')}
            className="min-w-32"
          >
            <option value="">All</option>
            {eventTypes.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </SelectField>
          <SelectField
            id="boarding_filter_status"
            label="Filter status"
            value={statusFilter}
            onChange={(value) => setStatusFilter(value as EventStatus | '')}
            className="min-w-32"
          >
            <option value="">All</option>
            {eventStatuses.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </SelectField>
          <Button type="submit" variant="secondary">Apply filters</Button>
          <p className="ml-auto text-xs text-slate-500">
            {total} event{total === 1 ? '' : 's'}
          </p>
        </form>

        {error && (
          <p role="alert" className="px-5 py-3 text-xs font-medium text-brand-red">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading events…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck size={20} aria-hidden="true" />}
            title="No boarding events yet"
            description="Record a manual event or wait for an active trip to report passengers."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Student</th>
                  <th className="px-5 py-3 font-semibold">Event</th>
                  <th className="px-5 py-3 font-semibold">Trip</th>
                  <th className="px-5 py-3 font-semibold">Verification</th>
                  <th className="px-5 py-3 font-semibold">Timestamp</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((event) => (
                  <tr key={event.id}>
                    <td className="px-5 py-3">
                      <span className="font-medium">
                        {event.student.first_name} {event.student.last_name}
                      </span>
                      <span className="block font-mono text-xs text-slate-500">
                        {event.student.student_code}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={eventTone(event.event_type)}>{event.event_type}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <span className="font-medium">{event.trip.route_name}</span>
                      <span className="block font-mono text-xs text-slate-500">
                        {event.trip.bus_registration_number} · #{event.trip.id}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="capitalize">{event.verification_method}</span>
                      {event.device_id && (
                        <span className="block font-mono text-xs text-slate-500">
                          {event.device_id}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{event.event_timestamp}</td>
                    <td className="px-5 py-3">
                      <Badge tone={statusTone(event.status)}>{event.status}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {event.status === 'recorded' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleCorrect(event)}
                          >
                            <CheckCircle2 size={14} aria-hidden="true" /> Correct
                          </Button>
                        )}
                        {event.status !== 'void' && (
                          voidId === event.id ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                onClick={() => void handleVoid(event)}
                              >
                                Confirm void
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => setVoidId(null)}
                              >
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleVoid(event)}
                            >
                              <Ban size={14} aria-hidden="true" /> Void
                            </Button>
                          )
                        )}
                        {event.status === 'void' && (
                          <span className="text-xs text-slate-400">No actions</span>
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
