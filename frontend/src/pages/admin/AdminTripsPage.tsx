import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Pencil,
  Play,
  Trash2,
} from 'lucide-react'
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
import { listBuses, listDrivers, listRoutes } from '../../services/fleet'
import {
  cancelTrip,
  completeTrip,
  createTrip,
  delayTrip,
  deleteTrip,
  describeTripsError,
  listTrips,
  startTrip,
  updateTrip,
} from '../../services/trips'
import type { Bus, Driver, Route } from '../../types/fleet'
import type { Trip, TripInput, TripStatus, TripType } from '../../types/trips'

const statuses: TripStatus[] = ['scheduled', 'active', 'completed', 'cancelled', 'delayed']
const tripTypes: TripType[] = ['morning', 'afternoon', 'other']

interface TripForm {
  route_id: string
  bus_id: string
  driver_id: string
  trip_type: TripType
  scheduled_start: string
}

interface TripFilters {
  q: string
  status: TripStatus | ''
  trip_type: TripType | ''
}

const emptyForm: TripForm = {
  route_id: '',
  bus_id: '',
  driver_id: '',
  trip_type: 'morning',
  scheduled_start: '',
}

function tripTone(status: TripStatus): 'green' | 'amber' | 'teal' | 'red' | 'neutral' {
  if (status === 'active') return 'green'
  if (status === 'delayed') return 'amber'
  if (status === 'scheduled') return 'teal'
  if (status === 'cancelled') return 'red'
  return 'neutral'
}

function canStart(status: TripStatus): boolean {
  return status === 'scheduled' || status === 'delayed'
}

function canComplete(status: TripStatus): boolean {
  return status === 'active'
}

function canDelay(status: TripStatus): boolean {
  return status === 'scheduled'
}

function canCancel(status: TripStatus): boolean {
  return status === 'scheduled' || status === 'delayed'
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

/** Administrator CRUD and lifecycle screen for scheduled trips. */
export default function AdminTripsPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<Trip[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<TripStatus | ''>('')
  const [tripType, setTripType] = useState<TripType | ''>('')
  const [filters, setFilters] = useState<TripFilters>({ q: '', status: '', trip_type: '' })
  const [routes, setRoutes] = useState<Route[]>([])
  const [buses, setBuses] = useState<Bus[]>([])
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<TripForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [actionId, setActionId] = useState<number | null>(null)
  const [cancelId, setCancelId] = useState<number | null>(null)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listTrips({
        q: filters.q || undefined,
        status: filters.status || undefined,
        trip_type: filters.trip_type || undefined,
        limit: 100,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (caught) {
      setError(describeTripsError(caught))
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
    Promise.all([listRoutes({ limit: 100 }), listBuses({ limit: 100 }), listDrivers({ limit: 100 })])
      .then(([routeData, busData, driverData]) => {
        if (!active) return
        setRoutes(routeData.items)
        setBuses(busData.items)
        setDrivers(driverData.items)
      })
      .catch((caught) => {
        if (active) notify(describeTripsError(caught))
      })
    return () => {
      active = false
    }
  }, [notify])

  const openForm = (trip?: Trip) => {
    setEditingId(trip?.id ?? null)
    setForm(
      trip
        ? {
            route_id: String(trip.route_id),
            bus_id: String(trip.bus_id),
            driver_id: String(trip.driver_id),
            trip_type: trip.trip_type,
            // datetime-local expects the raw local YYYY-MM-DDTHH:mm value.
            scheduled_start: trip.scheduled_start.slice(0, 16),
          }
        : emptyForm,
    )
    setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      // FastAPI accepts the naive local datetime string from the datetime-local input.
      const payload: TripInput = {
        route_id: Number(form.route_id),
        bus_id: Number(form.bus_id),
        driver_id: Number(form.driver_id),
        trip_type: form.trip_type,
        scheduled_start: form.scheduled_start,
      }
      if (editingId !== null) {
        await updateTrip(editingId, payload)
        notify('Trip updated.', 'success')
      } else {
        await createTrip(payload)
        notify('Trip scheduled.', 'success')
      }
      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm)
      await load()
    } catch (caught) {
      notify(describeTripsError(caught))
    } finally {
      setSaving(false)
    }
  }

  const runLifecycleAction = async (
    trip: Trip,
    action: 'start' | 'complete' | 'delay',
  ) => {
    setActionId(trip.id)
    try {
      if (action === 'start') await startTrip(trip.id)
      if (action === 'complete') await completeTrip(trip.id)
      if (action === 'delay') await delayTrip(trip.id)
      notify(
        action === 'start'
          ? 'Trip started.'
          : action === 'complete'
            ? 'Trip completed.'
            : 'Trip delayed.',
        'success',
      )
      await load()
    } catch (caught) {
      notify(describeTripsError(caught))
    } finally {
      setActionId(null)
    }
  }

  const handleCancel = async (trip: Trip) => {
    if (cancelId !== trip.id) {
      setCancelId(trip.id)
      return
    }
    setActionId(trip.id)
    try {
      await cancelTrip(trip.id)
      notify('Trip cancelled.', 'success')
      setCancelId(null)
      await load()
    } catch (caught) {
      notify(describeTripsError(caught))
      setCancelId(null)
    } finally {
      setActionId(null)
    }
  }

  const handleDelete = async (trip: Trip) => {
    if (deleteId !== trip.id) {
      setDeleteId(trip.id)
      return
    }
    setActionId(trip.id)
    try {
      await deleteTrip(trip.id)
      notify('Trip deleted.', 'success')
      setDeleteId(null)
      await load()
    } catch (caught) {
      notify(describeTripsError(caught))
      setDeleteId(null)
    } finally {
      setActionId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Trips"
        subtitle="Schedule routes, buses and drivers, and manage trip statuses"
        actions={<Button type="button" onClick={() => openForm()}>+ Schedule trip</Button>}
      />

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">
            {editingId === null ? 'New trip' : 'Edit trip'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <SelectField
              id="trip_route"
              label="Route"
              value={form.route_id}
              onChange={(routeId) => setForm({ ...form, route_id: routeId })}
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
              id="trip_bus"
              label="Bus"
              value={form.bus_id}
              onChange={(busId) => setForm({ ...form, bus_id: busId })}
              required
            >
              <option value="">Select bus</option>
              {buses.map((bus) => (
                <option key={bus.id} value={bus.id}>
                  {bus.registration_number}
                  {bus.name ? ` · ${bus.name}` : ''}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="trip_driver"
              label="Driver"
              value={form.driver_id}
              onChange={(driverId) => setForm({ ...form, driver_id: driverId })}
              required
            >
              <option value="">Select driver</option>
              {drivers.map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.driver_code} · User #{driver.user_id}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="trip_type"
              label="Trip type"
              value={form.trip_type}
              onChange={(value) => setForm({ ...form, trip_type: value as TripType })}
              required
            >
              {tripTypes.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </SelectField>
            <Field
              label="Scheduled start"
              id="trip_scheduled_start"
              type="datetime-local"
              required
              value={form.scheduled_start}
              onChange={(event) => setForm({ ...form, scheduled_start: event.target.value })}
            />
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                {editingId === null ? 'Save trip' : 'Save changes'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowForm(false)
                  setEditingId(null)
                }}
              >
                Close form
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="overflow-hidden">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setFilters({ q: query.trim(), status, trip_type: tripType })
          }}
          className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4"
          aria-label="Trip filters"
        >
          <Field
            label="Search trips"
            id="trip_search"
            placeholder="Route, bus or driver"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-48"
          />
          <SelectField
            id="trip_filter_status"
            label="Filter status"
            value={status}
            onChange={(value) => setStatus(value as TripStatus | '')}
            className="min-w-32"
          >
            <option value="">All</option>
            {statuses.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </SelectField>
          <SelectField
            id="trip_filter_type"
            label="Filter trip type"
            value={tripType}
            onChange={(value) => setTripType(value as TripType | '')}
            className="min-w-32"
          >
            <option value="">All</option>
            {tripTypes.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </SelectField>
          <Button type="submit" variant="secondary">Apply filters</Button>
          <p className="ml-auto text-xs text-slate-500">
            {total} trip{total === 1 ? '' : 's'}
          </p>
        </form>

        {error && (
          <p role="alert" className="px-5 py-3 text-xs font-medium text-brand-red">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading trips…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<CalendarDays size={20} aria-hidden="true" />}
            title="No trips found"
            description="Schedule a trip or change the filters above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Trip</th>
                  <th className="px-5 py-3 font-semibold">Route</th>
                  <th className="px-5 py-3 font-semibold">Bus</th>
                  <th className="px-5 py-3 font-semibold">Driver</th>
                  <th className="px-5 py-3 font-semibold">Scheduled start</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((trip) => (
                  <tr key={trip.id}>
                    <td className="px-5 py-3">
                      <span className="font-medium">{trip.trip_type}</span>
                      <span className="block font-mono text-xs text-slate-500">#{trip.id}</span>
                    </td>
                    <td className="px-5 py-3">{trip.route.name}</td>
                    <td className="px-5 py-3 text-slate-600">
                      <span className="font-mono">{trip.bus.registration_number}</span>
                      {trip.bus.name ? (
                        <span className="block text-xs">{trip.bus.name}</span>
                      ) : null}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      <span className="font-mono">{trip.driver.driver_code}</span>
                      <span className="block text-xs">{trip.driver.name}</span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">
                      {trip.scheduled_start}
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={tripTone(trip.status)}>{trip.status}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={!canStart(trip.status) || actionId !== null}
                          onClick={() => void runLifecycleAction(trip, 'start')}
                        >
                          <Play size={14} aria-hidden="true" /> Start
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={!canComplete(trip.status) || actionId !== null}
                          onClick={() => void runLifecycleAction(trip, 'complete')}
                        >
                          <CheckCircle2 size={14} aria-hidden="true" /> Complete
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={!canDelay(trip.status) || actionId !== null}
                          onClick={() => void runLifecycleAction(trip, 'delay')}
                        >
                          <Clock3 size={14} aria-hidden="true" /> Delay
                        </Button>
                        {cancelId === trip.id ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              disabled={actionId !== null}
                              onClick={() => void handleCancel(trip)}
                            >
                              Confirm cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setCancelId(null)}
                            >
                              Keep trip
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={!canCancel(trip.status) || actionId !== null}
                            onClick={() => void handleCancel(trip)}
                          >
                            <Ban size={14} aria-hidden="true" /> Cancel trip
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={actionId !== null}
                          onClick={() => openForm(trip)}
                        >
                          <Pencil size={14} aria-hidden="true" /> Edit
                        </Button>
                        {deleteId === trip.id ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              disabled={actionId !== null}
                              onClick={() => void handleDelete(trip)}
                            >
                              Confirm delete
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setDeleteId(null)}
                            >
                              Keep trip
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={actionId !== null}
                            onClick={() => void handleDelete(trip)}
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
