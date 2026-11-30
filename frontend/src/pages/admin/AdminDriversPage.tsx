import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { HeartHandshake, Pencil, Trash2 } from 'lucide-react'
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
  createDriver,
  deleteDriver,
  describeFleetError,
  listDriverUsers,
  listDrivers,
  updateDriver,
} from '../../services/fleet'
import type { Driver, DriverUser } from '../../types/fleet'
import type { PersonStatus } from '../../types/people'

const statuses: PersonStatus[] = ['active', 'inactive', 'suspended', 'archived']

interface DriverForm {
  user_id: string
  driver_code: string
  phone: string
  status: PersonStatus
}

const emptyForm: DriverForm = {
  user_id: '',
  driver_code: '',
  phone: '',
  status: 'active',
}

function personTone(status: PersonStatus): 'green' | 'amber' | 'neutral' {
  if (status === 'active') return 'green'
  if (status === 'inactive' || status === 'archived') return 'neutral'
  return 'amber'
}

/** Administrator CRUD screen for driver records and their assigned buses. */
export default function AdminDriversPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<Driver[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<PersonStatus | ''>('')
  const [filters, setFilters] = useState<{ q: string; status: PersonStatus | '' }>({
    q: '',
    status: '',
  })
  const [users, setUsers] = useState<DriverUser[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<DriverForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listDrivers({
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

  useEffect(() => {
    let active = true
    listDriverUsers()
      .then((driverUsers) => {
        if (active) setUsers(driverUsers)
      })
      .catch((caught) => {
        if (active) notify(describeFleetError(caught))
      })
    return () => {
      active = false
    }
  }, [notify])

  const openForm = (driver?: Driver) => {
    setEditingId(driver?.id ?? null)
    setForm(
      driver
        ? {
            user_id: String(driver.user_id),
            driver_code: driver.driver_code,
            phone: driver.phone,
            status: driver.status,
          }
        : emptyForm,
    )
    setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload = {
        user_id: Number(form.user_id),
        driver_code: form.driver_code.trim(),
        phone: form.phone.trim(),
        status: form.status,
      }
      if (editingId !== null) {
        await updateDriver(editingId, payload)
        notify('Driver updated.', 'success')
      } else {
        await createDriver(payload)
        notify('Driver registered.', 'success')
      }
      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm)
      await load()
    } catch (caught) {
      notify(describeFleetError(caught))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (driver: Driver) => {
    if (deleteId !== driver.id) {
      setDeleteId(driver.id)
      return
    }
    try {
      await deleteDriver(driver.id)
      notify('Driver deleted.', 'success')
      setDeleteId(null)
      if (expandedId === driver.id) setExpandedId(null)
      await load()
    } catch (caught) {
      notify(describeFleetError(caught))
      setDeleteId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Drivers"
        subtitle="Driver profiles and their assigned buses"
        actions={<Button type="button" onClick={() => openForm()}>+ Register driver</Button>}
      />

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">
            {editingId === null ? 'Register driver' : 'Edit driver'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block" htmlFor="driver_user">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">User</span>
              <select
                id="driver_user"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
                value={form.user_id}
                onChange={(event) => setForm({ ...form, user_id: event.target.value })}
                required
              >
                <option value="">Select driver account</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.username} · {user.email}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Driver code"
              id="driver_code"
              required
              value={form.driver_code}
              onChange={(event) => setForm({ ...form, driver_code: event.target.value })}
            />
            <Field
              label="Phone"
              id="driver_phone"
              required
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
            />
            <label className="block" htmlFor="driver_status">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Status</span>
              <select
                id="driver_status"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value as PersonStatus })}
              >
                {statuses.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                {editingId === null ? 'Save driver' : 'Save changes'}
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
          aria-label="Driver filters"
        >
          <Field
            label="Search drivers"
            id="driver_search"
            placeholder="Code or phone"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-48"
          />
          <label className="block" htmlFor="driver_filter_status">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Filter status</span>
            <select
              id="driver_filter_status"
              className="mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
              value={status}
              onChange={(event) => setStatus(event.target.value as PersonStatus | '')}
            >
              <option value="">All</option>
              {statuses.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="secondary">Apply filters</Button>
          <p className="ml-auto text-xs text-slate-500">{total} driver{total === 1 ? '' : 's'}</p>
        </form>

        {error && (
          <p role="alert" className="px-5 py-3 text-xs font-medium text-brand-red">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading drivers…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<HeartHandshake size={20} aria-hidden="true" />}
            title="No drivers found"
            description="Register a driver or change the filters above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Code</th>
                  <th className="px-5 py-3 font-semibold">Phone</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Buses</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((driver) => (
                  <Fragment key={driver.id}>
                    <tr>
                      <td className="px-5 py-3 font-mono text-xs text-slate-500">
                        {driver.driver_code}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{driver.phone}</td>
                      <td className="px-5 py-3">
                        <Badge tone={personTone(driver.status)}>{driver.status}</Badge>
                      </td>
                      <td className="px-5 py-3">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setExpandedId((current) => current === driver.id ? null : driver.id)}
                        >
                          {expandedId === driver.id
                            ? 'Hide'
                            : `${driver.buses.length} bus${driver.buses.length === 1 ? '' : 'es'}`}
                        </Button>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button type="button" size="sm" variant="ghost" onClick={() => openForm(driver)}>
                            <Pencil size={14} aria-hidden="true" /> Edit
                          </Button>
                          {deleteId === driver.id ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                onClick={() => void handleDelete(driver)}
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
                              onClick={() => void handleDelete(driver)}
                            >
                              <Trash2 size={14} aria-hidden="true" /> Delete
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expandedId === driver.id && (
                      <tr className="bg-slate-50">
                        <td colSpan={5} className="px-5 py-4">
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Assigned buses
                          </p>
                          {driver.buses.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500">
                              No buses assigned yet — use the Fleet screen to link this driver.
                            </p>
                          ) : (
                            <ul className="mt-2 flex flex-wrap gap-2">
                              {driver.buses.map((bus) => (
                                <li
                                  key={bus.id}
                                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                                >
                                  <span className="font-mono font-semibold">{bus.registration_number}</span>
                                  <span className="text-slate-500">{bus.name ?? 'Unnamed bus'}</span>
                                  <span className="text-slate-500">from {bus.effective_date}</span>
                                  <Badge tone={bus.status === 'active' ? 'green' : 'amber'}>
                                    {bus.status}
                                  </Badge>
                                </li>
                              ))}
                            </ul>
                          )}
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
