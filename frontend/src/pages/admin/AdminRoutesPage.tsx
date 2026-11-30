import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { Pencil, Route as RouteIcon, Trash2 } from 'lucide-react'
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
  createRoute,
  createStop,
  deleteRoute,
  deleteStop,
  describeFleetError,
  listRouteStops,
  listRoutes,
  updateRoute,
} from '../../services/fleet'
import type { Route, RouteInput, RouteStatus, Stop } from '../../types/fleet'

const statuses: RouteStatus[] = ['active', 'inactive', 'archived']

interface RouteForm {
  name: string
  description: string
  status: RouteStatus
}

interface StopForm {
  name: string
  latitude: string
  longitude: string
  sequence_number: string
}

const emptyRouteForm: RouteForm = { name: '', description: '', status: 'active' }
const emptyStopForm: StopForm = {
  name: '',
  latitude: '',
  longitude: '',
  sequence_number: '',
}

function routeTone(status: RouteStatus): 'green' | 'amber' | 'neutral' {
  if (status === 'active') return 'green'
  if (status === 'archived') return 'amber'
  return 'neutral'
}

/** Administrator CRUD screen for routes, including their ordered stops. */
export default function AdminRoutesPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<Route[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<RouteStatus | ''>('')
  const [filters, setFilters] = useState<{ q: string; status: RouteStatus | '' }>({
    q: '',
    status: '',
  })
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<RouteForm>(emptyRouteForm)
  const [saving, setSaving] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [stops, setStops] = useState<Stop[]>([])
  const [stopForm, setStopForm] = useState<StopForm>(emptyStopForm)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listRoutes({
        q: filters.q || undefined,
        status: filters.status || undefined,
        limit: 100,
      })
      setItems(data.items)
      setTotal(data.total)
    } catch (caught) {
      setError(describeFleetError(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // Filter state changes through the `filters` object set by the search form.
  }, [filters])

  const toggleStops = async (route: Route) => {
    if (expandedId === route.id) {
      setExpandedId(null)
      setStops([])
      return
    }
    setExpandedId(route.id)
    setStopForm(emptyStopForm)
    setStops(route.stops)
    try {
      setStops(await listRouteStops(route.id))
    } catch (caught) {
      notify(describeFleetError(caught))
    }
  }

  const openForm = (route?: Route) => {
    setEditingId(route?.id ?? null)
    setForm(
      route
        ? {
            name: route.name,
            description: route.description ?? '',
            status: route.status,
          }
        : emptyRouteForm,
    )
    setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload: RouteInput = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        status: form.status,
      }
      if (editingId !== null) {
        await updateRoute(editingId, payload)
        notify('Route updated.', 'success')
      } else {
        await createRoute(payload)
        notify('Route registered.', 'success')
      }
      setShowForm(false)
      setEditingId(null)
      setForm(emptyRouteForm)
      await load()
    } catch (caught) {
      notify(describeFleetError(caught))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (route: Route) => {
    if (deleteId !== route.id) {
      setDeleteId(route.id)
      return
    }
    try {
      await deleteRoute(route.id)
      notify('Route deleted.', 'success')
      setDeleteId(null)
      if (expandedId === route.id) setExpandedId(null)
      await load()
    } catch (caught) {
      notify(describeFleetError(caught))
      setDeleteId(null)
    }
  }

  const handleAddStop = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (
      expandedId === null ||
      !stopForm.name.trim() ||
      !stopForm.latitude.trim() ||
      !stopForm.longitude.trim() ||
      !stopForm.sequence_number.trim()
    ) {
      return
    }
    try {
      await createStop(expandedId, {
        name: stopForm.name.trim(),
        latitude: Number(stopForm.latitude),
        longitude: Number(stopForm.longitude),
        sequence_number: Number(stopForm.sequence_number),
      })
      notify('Stop added.', 'success')
      setStops(await listRouteStops(expandedId))
      setStopForm(emptyStopForm)
      await load()
    } catch (caught) {
      notify(describeFleetError(caught))
    }
  }

  const handleDeleteStop = async (stop: Stop) => {
    if (expandedId === null) return
    try {
      await deleteStop(stop.id)
      notify('Stop deleted.', 'success')
      setStops(await listRouteStops(expandedId))
      await load()
    } catch (caught) {
      notify(describeFleetError(caught))
    }
  }

  return (
    <>
      <PageHeader
        title="Routes"
        subtitle="Service routes and their ordered stops"
        actions={<Button type="button" onClick={() => openForm()}>+ Register route</Button>}
      />

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">
            {editingId === null ? 'Register route' : 'Edit route'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field
              label="Route name"
              id="route_name"
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <Field
              label="Description"
              id="route_description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
            <label className="block" htmlFor="route_status">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Status</span>
              <select
                id="route_status"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value as RouteStatus })}
              >
                {statuses.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                {editingId === null ? 'Save route' : 'Save changes'}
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
            setFilters({ q: query.trim(), status })
          }}
          className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4"
          aria-label="Route filters"
        >
          <Field
            label="Search routes"
            id="route_search"
            placeholder="Name or description"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-48"
          />
          <label className="block" htmlFor="route_filter_status">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Filter status</span>
            <select
              id="route_filter_status"
              className="mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
              value={status}
              onChange={(event) => setStatus(event.target.value as RouteStatus | '')}
            >
              <option value="">All</option>
              {statuses.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="secondary">Apply filters</Button>
          <p className="ml-auto text-xs text-slate-500">{total} route{total === 1 ? '' : 's'}</p>
        </form>

        {error && (
          <p role="alert" className="px-5 py-3 text-xs font-medium text-brand-red">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading routes…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<RouteIcon size={20} aria-hidden="true" />}
            title="No routes found"
            description="Register a route or change the filters above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Name</th>
                  <th className="px-5 py-3 font-semibold">Description</th>
                  <th className="px-5 py-3 font-semibold">Students</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Stops</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((route) => (
                  <Fragment key={route.id}>
                    <tr>
                      <td className="px-5 py-3 font-medium">{route.name}</td>
                      <td className="px-5 py-3 text-slate-600">{route.description ?? '—'}</td>
                      <td className="px-5 py-3 text-slate-600">{route.student_count}</td>
                      <td className="px-5 py-3">
                        <Badge tone={routeTone(route.status)}>{route.status}</Badge>
                      </td>
                      <td className="px-5 py-3">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void toggleStops(route)}
                        >
                          {expandedId === route.id
                            ? 'Hide'
                            : `${route.stops.length} stop${route.stops.length === 1 ? '' : 's'}`}
                        </Button>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button type="button" size="sm" variant="ghost" onClick={() => openForm(route)}>
                            <Pencil size={14} aria-hidden="true" /> Edit
                          </Button>
                          {deleteId === route.id ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                onClick={() => void handleDelete(route)}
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
                              onClick={() => void handleDelete(route)}
                            >
                              <Trash2 size={14} aria-hidden="true" /> Delete
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expandedId === route.id && (
                      <tr className="bg-slate-50">
                        <td colSpan={6} className="px-5 py-4">
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Ordered stops
                          </p>
                          {stops.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500">No stops on this route yet.</p>
                          ) : (
                            <ol className="mt-2 space-y-1">
                              {[...stops]
                                .sort((a, b) => a.sequence_number - b.sequence_number)
                                .map((stop) => (
                                  <li
                                    key={stop.id}
                                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                                  >
                                    <span className="font-mono font-semibold text-teal">
                                      #{stop.sequence_number}
                                    </span>
                                    <span className="font-medium">{stop.name}</span>
                                    <span className="text-slate-500">
                                      {stop.latitude}, {stop.longitude}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteStop(stop)}
                                      className="ml-auto text-brand-red hover:underline"
                                      aria-label={`Delete stop ${stop.name}`}
                                    >
                                      Delete stop
                                    </button>
                                  </li>
                                ))}
                            </ol>
                          )}
                          <form onSubmit={(event) => void handleAddStop(event)} className="mt-3 flex flex-wrap items-end gap-2">
                            <Field
                              label="Stop name"
                              id={`stop_name-${route.id}`}
                              placeholder="e.g. Main gate"
                              value={stopForm.name}
                              onChange={(event) => setStopForm({ ...stopForm, name: event.target.value })}
                              className="w-40"
                              required
                            />
                            <Field
                              label="Latitude"
                              id={`stop_latitude-${route.id}`}
                              type="number"
                              step="any"
                              value={stopForm.latitude}
                              onChange={(event) => setStopForm({ ...stopForm, latitude: event.target.value })}
                              className="w-32"
                              required
                            />
                            <Field
                              label="Longitude"
                              id={`stop_longitude-${route.id}`}
                              type="number"
                              step="any"
                              value={stopForm.longitude}
                              onChange={(event) => setStopForm({ ...stopForm, longitude: event.target.value })}
                              className="w-32"
                              required
                            />
                            <Field
                              label="Sequence number"
                              id={`stop_sequence-${route.id}`}
                              type="number"
                              min={1}
                              value={stopForm.sequence_number}
                              onChange={(event) =>
                                setStopForm({ ...stopForm, sequence_number: event.target.value })
                              }
                              className="w-32"
                              required
                            />
                            <Button type="submit" size="sm" variant="secondary">Add stop</Button>
                          </form>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
