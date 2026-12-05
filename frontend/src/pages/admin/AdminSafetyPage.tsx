import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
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
import { MetricCard } from '../../components/design/MetricCard'
import { SectionHeading } from '../../components/design/SectionHeading'
import { StatusPill } from '../../components/design/StatusPill'
import {
  createIncident,
  describeIncidentsError,
  listIncidents,
  updateIncident,
} from '../../services/incidents'
import {
  listInspections,
} from '../../services/inspections'
import { listBuses } from '../../services/fleet'
import { listTrips } from '../../services/trips'
import type { Bus } from '../../types/fleet'
import type {
  Incident,
  IncidentStatus,
  IncidentType,
} from '../../types/incidents'
import type { Inspection } from '../../types/inspections'
import type { Trip } from '../../types/trips'

const incidentTypes: IncidentType[] = [
  'vehicle_breakdown',
  'delayed_trip',
  'accident',
  'route_deviation',
  'student_safety_concern',
  'hardware_failure',
  'other',
]

const incidentStatuses: IncidentStatus[] = [
  'open',
  'investigating',
  'resolved',
  'closed',
]

const incidentTypeLabels: Record<IncidentType, string> = {
  vehicle_breakdown: 'Vehicle breakdown',
  delayed_trip: 'Delayed trip',
  accident: 'Accident',
  route_deviation: 'Route deviation',
  student_safety_concern: 'Student safety concern',
  hardware_failure: 'Hardware failure',
  other: 'Other',
}

function statusTone(status: IncidentStatus): 'red' | 'amber' | 'green' | 'neutral' {
  if (status === 'open') return 'red'
  if (status === 'investigating') return 'amber'
  if (status === 'resolved') return 'green'
  return 'neutral'
}

function formatTime(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

interface SelectFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
  className?: string
}

function SelectField({
  id,
  label,
  value,
  onChange,
  children,
  className = '',
}: SelectFieldProps) {
  return (
    <label className={`block ${className}`} htmlFor={id}>
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
        {label}
      </span>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
      >
        {children}
      </select>
    </label>
  )
}

interface IncidentForm {
  incident_type: IncidentType
  description: string
  target: string
  latitude: string
  longitude: string
}

const emptyForm: IncidentForm = {
  incident_type: 'other',
  description: '',
  target: '',
  latitude: '',
  longitude: '',
}

/** Administrator safety centre: incident triage plus end-of-trip inspection audit. */
export default function AdminSafetyPage() {
  const { notify } = useToast()
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [incidentsTotal, setIncidentsTotal] = useState(0)
  const [inspections, setInspections] = useState<Inspection[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [buses, setBuses] = useState<Bus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<IncidentType | ''>('')
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | ''>('')
  const [filters, setFilters] = useState({ q: '', incident_type: '', status: '' })
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<IncidentForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [triagingId, setTriagingId] = useState<number | null>(null)
  const [triageStatus, setTriageStatus] = useState<IncidentStatus>('open')
  const [triageNote, setTriageNote] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [incidentData, inspectionData] = await Promise.all([
        listIncidents({
          q: filters.q || undefined,
          incident_type: (filters.incident_type || undefined) as
            | IncidentType
            | undefined,
          status: (filters.status || undefined) as IncidentStatus | undefined,
          limit: 100,
        }),
        listInspections({ limit: 100 }),
      ])
      setIncidents(incidentData.items)
      setIncidentsTotal(incidentData.total)
      setInspections(inspectionData.items)
    } catch (caught) {
      setError(describeIncidentsError(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // `filters` changes only when the search form is submitted.
  }, [filters])

  useEffect(() => {
    let active = true
    Promise.all([listTrips({ limit: 100 }), listBuses({ limit: 100 })])
      .then(([tripData, busData]) => {
        if (!active) return
        setTrips(tripData.items)
        setBuses(busData.items)
      })
      .catch(() => {
        if (active) notify('Could not load trips and buses for targeting.')
      })
    return () => {
      active = false
    }
  }, [notify])

  const openCount = useMemo(
    () => incidents.filter((incident) => incident.status === 'open').length,
    [incidents],
  )
  const investigatingCount = useMemo(
    () => incidents.filter((incident) => incident.status === 'investigating').length,
    [incidents],
  )
  const discrepancyCount = useMemo(
    () => inspections.filter((inspection) => inspection.discrepancy_reported).length,
    [inspections],
  )

  const submitFilters = (event: FormEvent) => {
    event.preventDefault()
    setFilters({ q: query.trim(), incident_type: typeFilter, status: statusFilter })
  }

  const resetFilters = () => {
    setQuery('')
    setTypeFilter('')
    setStatusFilter('')
    setFilters({ q: '', incident_type: '', status: '' })
  }

  const submitIncident = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      const [kind, rawId] = form.target.split(':')
      const targetId = rawId ? Number(rawId) : null
      await createIncident({
        incident_type: form.incident_type,
        description: form.description.trim(),
        trip_id: kind === 'trip' ? targetId : null,
        bus_id: kind === 'bus' ? targetId : null,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
      })
      notify('Incident reported and guardians notified.', 'success')
      setForm(emptyForm)
      setShowForm(false)
      await load()
    } catch (caught) {
      notify(describeIncidentsError(caught))
    } finally {
      setSaving(false)
    }
  }

  const startTriage = (incident: Incident) => {
    setTriagingId(incident.id)
    setTriageStatus(incident.status)
    setTriageNote(incident.description)
  }

  const saveTriage = async (incident: Incident) => {
    setSaving(true)
    try {
      await updateIncident(incident.id, {
        status: triageStatus,
        description: triageNote.trim() === incident.description ? undefined : triageNote.trim(),
      })
      notify('Incident updated.', 'success')
      setTriagingId(null)
      await load()
    } catch (caught) {
      notify(describeIncidentsError(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Safety centre"
        subtitle="Report, triage and audit safety events across the fleet"
        actions={
          <Button type="button" onClick={() => setShowForm((value) => !value)}>
            {showForm ? <X size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            {showForm ? 'Close form' : 'Report incident'}
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          label="Open incidents"
          value={openCount}
          caption="Awaiting first response"
          icon={AlertTriangle}
          tone="red"
          loading={loading}
        />
        <MetricCard
          label="Investigating"
          value={investigatingCount}
          caption="Active triage in progress"
          icon={Search}
          tone="amber"
          loading={loading}
        />
        <MetricCard
          label="Inspections"
          value={inspections.length}
          caption="Completed end-of-trip checks"
          icon={ClipboardCheck}
          tone="teal"
          loading={loading}
        />
        <MetricCard
          label="Discrepancies"
          value={discrepancyCount}
          caption="Inspections needing follow-up"
          icon={ShieldCheck}
          tone={discrepancyCount > 0 ? 'red' : 'green'}
          loading={loading}
        />
      </div>

      {error && (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-brand-red/10 px-4 py-3 text-xs font-medium text-brand-red"
        >
          {error}
        </p>
      )}

      {showForm && (
        <Card className="mb-5 p-5">
          <SectionHeading
            eyebrow="New report"
            title="Report an incident"
            description="Guardians linked to the affected trip or bus receive a simulated in-app alert."
          />
          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={submitIncident}>
            <SelectField
              id="incident-type"
              label="Incident type"
              value={form.incident_type}
              onChange={(value) =>
                setForm((current) => ({
                  ...current,
                  incident_type: value as IncidentType,
                }))
              }
            >
              {incidentTypes.map((type) => (
                <option key={type} value={type}>
                  {incidentTypeLabels[type]}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="incident-target"
              label="Affected trip or bus"
              value={form.target}
              onChange={(value) => setForm((current) => ({ ...current, target: value }))}
            >
              <option value="">No specific target</option>
              {trips.map((trip) => (
                <option key={`trip-${trip.id}`} value={`trip:${trip.id}`}>
                  Trip #{trip.id} · {trip.route.name} · {trip.bus.registration_number}
                </option>
              ))}
              {buses.map((bus) => (
                <option key={`bus-${bus.id}`} value={`bus:${bus.id}`}>
                  Bus {bus.registration_number}
                  {bus.name ? ` · ${bus.name}` : ''}
                </option>
              ))}
            </SelectField>
            <label className="block sm:col-span-2" htmlFor="incident-description">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Description
              </span>
              <textarea
                id="incident-description"
                required
                minLength={5}
                maxLength={2000}
                rows={3}
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy placeholder:text-slate-400 focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
              />
            </label>
            <Field
              id="incident-latitude"
              label="Latitude (optional)"
              type="number"
              step="0.000001"
              min={-90}
              max={90}
              value={form.latitude}
              onChange={(event) =>
                setForm((current) => ({ ...current, latitude: event.target.value }))
              }
            />
            <Field
              id="incident-longitude"
              label="Longitude (optional)"
              type="number"
              step="0.000001"
              min={-180}
              max={180}
              value={form.longitude}
              onChange={(event) =>
                setForm((current) => ({ ...current, longitude: event.target.value }))
              }
            />
            <div className="flex items-center gap-2 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : <Plus size={15} aria-hidden="true" />}
                Submit report
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowForm(false)
                  setForm(emptyForm)
                }}
              >
                Discard
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="mb-5 p-5">
        <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]" onSubmit={submitFilters}>
          <label className="block" htmlFor="incident-search">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Search
            </span>
            <input
              id="incident-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search incident details"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy placeholder:text-slate-400 focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
            />
          </label>
          <SelectField
            id="incident-type-filter"
            label="Type"
            value={typeFilter}
            onChange={(value) => setTypeFilter(value as IncidentType | '')}
          >
            <option value="">All types</option>
            {incidentTypes.map((type) => (
              <option key={type} value={type}>
                {incidentTypeLabels[type]}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="incident-status-filter"
            label="Status"
            value={statusFilter}
            onChange={(value) => setStatusFilter(value as IncidentStatus | '')}
          >
            <option value="">All statuses</option>
            {incidentStatuses.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </SelectField>
          <div className="flex items-end gap-2">
            <Button type="submit" variant="secondary">
              Apply
            </Button>
            <Button type="button" variant="ghost" onClick={resetFilters}>
              <RefreshCw size={14} aria-hidden="true" /> Reset
            </Button>
          </div>
        </form>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <SectionHeading
            eyebrow="Incident log"
            title="Reported incidents"
            description={`${incidentsTotal} matching record${incidentsTotal === 1 ? '' : 's'} · newest first`}
          />
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Spinner /> Loading incidents…
            </div>
          ) : incidents.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={20} aria-hidden="true" />}
              title="No incidents reported"
              description="When a driver or administrator reports a safety event it will appear here for triage."
            />
          ) : (
            <ul className="mt-4 space-y-3">
              {incidents.map((incident) => (
                <li
                  key={incident.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text)]">
                        {incidentTypeLabels[incident.incident_type]}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {formatTime(incident.reported_at)} · Incident #{incident.id}
                      </p>
                    </div>
                    <StatusPill tone={statusTone(incident.status)} dot>
                      {incident.status}
                    </StatusPill>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[var(--text)]">
                    {incident.description}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-[var(--text-muted)]">
                    {incident.trip && (
                      <Badge tone="teal">
                        {incident.trip.route_name} · {incident.trip.bus_registration_number}
                      </Badge>
                    )}
                    {!incident.trip && incident.bus && (
                      <Badge tone="neutral">Bus {incident.bus.registration_number}</Badge>
                    )}
                    {incident.driver && (
                      <Badge tone="neutral">
                        {incident.driver.name} · {incident.driver.driver_code}
                      </Badge>
                    )}
                    {incident.latitude !== null && incident.longitude !== null && (
                      <span className="ds-mono">
                        {incident.latitude.toFixed(4)}, {incident.longitude.toFixed(4)}
                      </span>
                    )}
                  </div>

                  {triagingId === incident.id ? (
                    <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                      <div className="grid gap-3 sm:grid-cols-[160px_minmax(0,1fr)]">
                        <SelectField
                          id={`triage-status-${incident.id}`}
                          label="Status"
                          value={triageStatus}
                          onChange={(value) => setTriageStatus(value as IncidentStatus)}
                        >
                          {incidentStatuses.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </SelectField>
                        <label className="block" htmlFor={`triage-notes-${incident.id}`}>
                          <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                            Description
                          </span>
                          <textarea
                            id={`triage-notes-${incident.id}`}
                            rows={2}
                            value={triageNote}
                            onChange={(event) => setTriageNote(event.target.value)}
                            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
                          />
                        </label>
                      </div>
                      <div className="mt-2 flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={saving}
                          onClick={() => void saveTriage(incident)}
                        >
                          <CheckCircle2 size={14} aria-hidden="true" /> Save triage
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setTriagingId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="mt-3"
                      onClick={() => startTriage(incident)}
                    >
                      Triage incident
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionHeading
            eyebrow="Reconciliation"
            title="End-of-trip inspections"
            description="Driver-submitted checks recorded after a trip is completed."
          />
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Spinner /> Loading inspections…
            </div>
          ) : inspections.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck size={20} aria-hidden="true" />}
              title="No inspections yet"
              description="Drivers record passenger reconciliation and a physical bus check at the end of each trip."
            />
          ) : (
            <ul className="mt-4 divide-y divide-[var(--border)]">
              {inspections.map((inspection) => (
                <li key={inspection.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[var(--text)]">
                        {inspection.trip.route_name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {inspection.trip.bus_registration_number} · {inspection.driver.name}
                      </p>
                    </div>
                    <StatusPill
                      tone={inspection.discrepancy_reported ? 'red' : 'green'}
                    >
                      {inspection.discrepancy_reported ? 'discrepancy' : 'clear'}
                    </StatusPill>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>
                      Passengers {inspection.passenger_reconciled ? 'reconciled' : 'not reconciled'}
                    </span>
                    <span>·</span>
                    <span>
                      Bus {inspection.bus_physically_inspected ? 'inspected' : 'not inspected'}
                    </span>
                  </div>
                  {inspection.notes && (
                    <p className="mt-2 text-[11px] leading-relaxed text-[var(--text)]">
                      {inspection.notes}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
