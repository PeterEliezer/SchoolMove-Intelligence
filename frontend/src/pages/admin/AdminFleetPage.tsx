import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { BusFront, Pencil, Trash2 } from 'lucide-react'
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
  createBus,
  deleteBus,
  describeFleetError,
  linkDriver,
  listBuses,
  listBusDrivers,
  listDrivers,
  unlinkDriver,
  updateBus,
} from '../../services/fleet'
import type {
  Bus,
  BusInput,
  BusStatus,
  Driver,
  DriverLink,
} from '../../types/fleet'

const statuses: BusStatus[] = ['active', 'maintenance', 'inactive']

interface BusForm {
  registration_number: string
  name: string
  capacity: string
  device_id: string
  status: BusStatus
}

const emptyForm: BusForm = {
  registration_number: '',
  name: '',
  capacity: '',
  device_id: '',
  status: 'active',
}

function busTone(status: BusStatus): 'green' | 'amber' | 'neutral' {
  if (status === 'active') return 'green'
  if (status === 'maintenance') return 'amber'
  return 'neutral'
}

/** Administrator CRUD screen for buses, including their driver assignments. */
export default function AdminFleetPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<Bus[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<BusStatus | ''>('')
  const [filters, setFilters] = useState<{ q: string; status: BusStatus | '' }>({
    q: '',
    status: '',
  })
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<BusForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [links, setLinks] = useState<DriverLink[]>([])
  const [allDrivers, setAllDrivers] = useState<Driver[]>([])
  const [linkId, setLinkId] = useState('')
  const [effectiveDate, setEffectiveDate] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listBuses({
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

  const toggleLinks = async (bus: Bus) => {
    if (expandedId === bus.id) {
      setExpandedId(null)
      setLinks([])
      return
    }
    setExpandedId(bus.id)
    setLinkId('')
    setEffectiveDate('')
    try {
      const [assigned, driverList] = await Promise.all([
        listBusDrivers(bus.id),
        listDrivers({ limit: 100 }),
      ])
      setLinks(assigned)
      setAllDrivers(driverList.items)
    } catch (caught) {
      notify(describeFleetError(caught))
    }
  }

  const openForm = (bus?: Bus) => {
    setEditingId(bus?.id ?? null)
    setForm(
      bus
        ? {
            registration_number: bus.registration_number,
            name: bus.name ?? '',
            capacity: String(bus.capacity),
            device_id: bus.device_id ?? '',
            status: bus.status,
          }
        : emptyForm,
    )
    setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload: BusInput = {
        registration_number: form.registration_number.trim(),
        name: form.name.trim() || null,
        capacity: form.capacity.trim() ? Number(form.capacity) : undefined,
        device_id: form.device_id.trim() || null,
        status: form.status,
      }
      if (editingId !== null) {
        await updateBus(editingId, payload)
        notify('Bus updated.', 'success')
      } else {
        await createBus(payload)
        notify('Bus registered.', 'success')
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

  const handleDelete = async (bus: Bus) => {
    if (deleteId !== bus.id) {
      setDeleteId(bus.id)
      return
    }
    try {
      await deleteBus(bus.id)
      notify('Bus deleted.', 'success')
      setDeleteId(null)
      if (expandedId === bus.id) setExpandedId(null)
      await load()
    } catch (caught) {
      notify(describeFleetError(caught))
      setDeleteId(null)
    }
  }

  const handleLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (expandedId === null || !linkId || !effectiveDate) return
    try {
      await linkDriver(expandedId, {
        driver_id: Number(linkId),
        effective_date: effectiveDate,
      })
      notify('Driver linked.', 'success')
      setLinks(await listBusDrivers(expandedId))
      setLinkId('')
      setEffectiveDate('')
      await load()
    } catch (caught) {
      notify(describeFleetError(caught))
    }
  }

  const handleUnlink = async (driverId: number) => {
    if (expandedId === null) return
    try {
      await unlinkDriver(expandedId, driverId)
      notify('Driver unlinked.', 'success')
      setLinks(await listBusDrivers(expandedId))
      await load()
    } catch (caught) {
      notify(describeFleetError(caught))
    }
  }

  return (
    <>
      <PageHeader
        title="Fleet"
        subtitle="Buses, capacity and assigned drivers"
        actions={<Button type="button" onClick={() => openForm()}>+ Register bus</Button>}
      />

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">
            {editingId === null ? 'Register bus' : 'Edit bus'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field
              label="Registration number"
              id="bus_registration"
              required
              value={form.registration_number}
              onChange={(event) => setForm({ ...form, registration_number: event.target.value })}
            />
            <Field
              label="Name"
              id="bus_name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <Field
              label="Capacity"
              id="bus_capacity"
              type="number"
              min={1}
              value={form.capacity}
              onChange={(event) => setForm({ ...form, capacity: event.target.value })}
            />
            <Field
              label="Device ID"
              id="bus_device_id"
              value={form.device_id}
              onChange={(event) => setForm({ ...form, device_id: event.target.value })}
            />
            <label className="block" htmlFor="bus_status">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Status</span>
              <select
                id="bus_status"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value as BusStatus })}
              >
                {statuses.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                {editingId === null ? 'Save bus' : 'Save changes'}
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
          aria-label="Bus filters"
        >
          <Field
            label="Search buses"
            id="bus_search"
            placeholder="Registration or name"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-48"
          />
          <label className="block" htmlFor="bus_filter_status">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Filter status</span>
            <select
              id="bus_filter_status"
              className="mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
              value={status}
              onChange={(event) => setStatus(event.target.value as BusStatus | '')}
            >
              <option value="">All</option>
              {statuses.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="secondary">Apply filters</Button>
          <p className="ml-auto text-xs text-slate-500">{total} bus{total === 1 ? '' : 'es'}</p>
        </form>

        {error && (
          <p role="alert" className="px-5 py-3 text-xs font-medium text-brand-red">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading buses…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<BusFront size={20} aria-hidden="true" />}
            title="No buses found"
            description="Register a bus or change the filters above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Registration</th>
                  <th className="px-5 py-3 font-semibold">Name</th>
                  <th className="px-5 py-3 font-semibold">Capacity</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Drivers</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((bus) => (
                  <Fragment key={bus.id}>
                    <tr>
                      <td className="px-5 py-3 font-mono text-xs text-slate-500">
                        {bus.registration_number}
                      </td>
                      <td className="px-5 py-3 font-medium">{bus.name ?? '—'}</td>
                      <td className="px-5 py-3 text-slate-600">{bus.capacity}</td>
                      <td className="px-5 py-3">
                        <Badge tone={busTone(bus.status)}>{bus.status}</Badge>
                      </td>
                      <td className="px-5 py-3">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void toggleLinks(bus)}
                        >
                          {expandedId === bus.id
                            ? 'Hide'
                            : `${bus.drivers.length} driver${bus.drivers.length === 1 ? '' : 's'}`}
                        </Button>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button type="button" size="sm" variant="ghost" onClick={() => openForm(bus)}>
                            <Pencil size={14} aria-hidden="true" /> Edit
                          </Button>
                          {deleteId === bus.id ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                onClick={() => void handleDelete(bus)}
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
                              onClick={() => void handleDelete(bus)}
                            >
                              <Trash2 size={14} aria-hidden="true" /> Delete
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expandedId === bus.id && (
                      <tr className="bg-slate-50">
                        <td colSpan={6} className="px-5 py-4">
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Assigned drivers
                          </p>
                          {links.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500">
                              No drivers assigned to this bus yet.
                            </p>
                          ) : (
                            <ul className="mt-2 flex flex-wrap gap-2">
                              {links.map((link) => (
                                <li
                                  key={link.id}
                                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                                >
                                  <span className="font-semibold">{link.driver_code}</span>
                                  <span className="text-slate-500">{link.name}</span>
                                  <span className="text-slate-500">from {link.effective_date}</span>
                                  <Badge tone={link.status === 'active' ? 'green' : 'amber'}>
                                    {link.status}
                                  </Badge>
                                  <button
                                    type="button"
                                    onClick={() => void handleUnlink(link.id)}
                                    className="text-brand-red hover:underline"
                                    aria-label={`Unlink ${link.name}`}
                                  >
                                    Unlink
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                          <form onSubmit={(event) => void handleLink(event)} className="mt-3 flex flex-wrap items-end gap-2">
                            <label className="block" htmlFor={`driver-select-${bus.id}`}>
                              <span className="text-xs font-semibold text-slate-600">Driver</span>
                              <select
                                id={`driver-select-${bus.id}`}
                                value={linkId}
                                onChange={(event) => setLinkId(event.target.value)}
                                className="mt-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-navy"
                                required
                              >
                                <option value="">Select driver</option>
                                {allDrivers.map((driver) => (
                                  <option key={driver.id} value={driver.id}>
                                    {driver.driver_code} · {driver.user_id}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <Field
                              label="Effective date"
                              id={`effective-date-${bus.id}`}
                              type="date"
                              value={effectiveDate}
                              onChange={(event) => setEffectiveDate(event.target.value)}
                              className="w-40"
                              required
                            />
                            <Button type="submit" size="sm" variant="secondary">Link driver</Button>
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
