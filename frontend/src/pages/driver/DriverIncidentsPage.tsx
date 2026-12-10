import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react'
import { SimulationBanner } from '../../components/SimulationBanner'
import {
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
} from '../../services/incidents'
import {
  createTripInspection,
  describeInspectionsError,
  getTripInspection,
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
}

function SelectField({ id, label, value, onChange, children }: SelectFieldProps) {
  return (
    <label className="block" htmlFor={id}>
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

interface IncidentDraft {
  incident_type: IncidentType
  description: string
  target: string
  latitude: string
  longitude: string
}

const emptyIncident: IncidentDraft = {
  incident_type: 'vehicle_breakdown',
  description: '',
  target: '',
  latitude: '',
  longitude: '',
}

interface InspectionDraft {
  passenger_reconciled: boolean
  bus_physically_inspected: boolean
  discrepancy_reported: boolean
  notes: string
}

const emptyInspection: InspectionDraft = {
  passenger_reconciled: false,
  bus_physically_inspected: false,
  discrepancy_reported: false,
  notes: '',
}

/** Driver safety workspace: report incidents and file end-of-trip inspections. */
export default function DriverIncidentsPage() {
  const { notify } = useToast()
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [completedTrips, setCompletedTrips] = useState<Trip[]>([])
  const [inspections, setInspections] = useState<Record<number, Inspection | null>>({})
  const [buses, setBuses] = useState<Bus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showIncidentForm, setShowIncidentForm] = useState(false)
  const [incidentDraft, setIncidentDraft] = useState<IncidentDraft>(emptyIncident)
  const [savingIncident, setSavingIncident] = useState(false)
  const [inspectionTrip, setInspectionTrip] = useState<number | null>(null)
  const [inspectionDraft, setInspectionDraft] =
    useState<InspectionDraft>(emptyInspection)
  const [savingInspection, setSavingInspection] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [incidentData, tripData, busData] = await Promise.all([
        listIncidents({ limit: 100 }),
        listTrips({ limit: 100 }),
        listBuses({ limit: 100 }),
      ])
      setIncidents(incidentData.items)
      setTrips(tripData.items)
      const completed = tripData.items
        .filter((trip) => trip.status === 'completed')
        .sort((a, b) => b.scheduled_start.localeCompare(a.scheduled_start))
      setCompletedTrips(completed)
      setBuses(busData.items)
      const results = await Promise.all(
        completed.map(async (trip) => {
          const inspection = await getTripInspection(trip.id)
          return [trip.id, inspection] as const
        }),
      )
      setInspections(Object.fromEntries(results))
    } catch (caught) {
      setError(describeInspectionsError(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const pendingInspections = useMemo(
    () => completedTrips.filter((trip) => inspections[trip.id] == null),
    [completedTrips, inspections],
  )
  const openIncidents = useMemo(
    () => incidents.filter((incident) => incident.status === 'open').length,
    [incidents],
  )

  const submitIncident = async (event: FormEvent) => {
    event.preventDefault()
    setSavingIncident(true)
    try {
      const [kind, rawId] = incidentDraft.target.split(':')
      const targetId = rawId ? Number(rawId) : null
      await createIncident({
        incident_type: incidentDraft.incident_type,
        description: incidentDraft.description.trim(),
        trip_id: kind === 'trip' ? targetId : null,
        bus_id: kind === 'bus' ? targetId : null,
        latitude: incidentDraft.latitude ? Number(incidentDraft.latitude) : null,
        longitude: incidentDraft.longitude ? Number(incidentDraft.longitude) : null,
      })
      notify('Incident reported to the safety centre.', 'success')
      setIncidentDraft(emptyIncident)
      setShowIncidentForm(false)
      await load()
    } catch (caught) {
      notify(describeIncidentsError(caught))
    } finally {
      setSavingIncident(false)
    }
  }

  const startInspection = (trip: Trip) => {
    setInspectionTrip(trip.id)
    setInspectionDraft(emptyInspection)
  }

  const submitInspection = async (event: FormEvent, trip: Trip) => {
    event.preventDefault()
    setSavingInspection(true)
    try {
      await createTripInspection(trip.id, {
        passenger_reconciled: inspectionDraft.passenger_reconciled,
        bus_physically_inspected: inspectionDraft.bus_physically_inspected,
        discrepancy_reported: inspectionDraft.discrepancy_reported,
        notes: inspectionDraft.notes.trim() || null,
      })
      notify('End-of-trip inspection recorded.', 'success')
      setInspectionTrip(null)
      setInspectionDraft(emptyInspection)
      await load()
    } catch (caught) {
      notify(describeInspectionsError(caught))
    } finally {
      setSavingInspection(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Safety"
        subtitle="Report incidents and complete end-of-trip checks"
        actions={
          <Button type="button" onClick={() => setShowIncidentForm((value) => !value)}>
            {showIncidentForm ? <X size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            {showIncidentForm ? 'Close' : 'Report incident'}
          </Button>
        }
      />
      <SimulationBanner context="Driver safety workspace" />

      {error && (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-brand-red/10 px-4 py-3 text-xs font-medium text-brand-red"
        >
          {error}
        </p>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3">
        <MetricCard
          label="Open incidents"
          value={openIncidents}
          caption="Reported and awaiting triage"
          icon={AlertTriangle}
          tone={openIncidents > 0 ? 'red' : 'green'}
          loading={loading}
        />
        <MetricCard
          label="Inspections due"
          value={pendingInspections.length}
          caption="Completed trips without a check"
          icon={ClipboardCheck}
          tone={pendingInspections.length > 0 ? 'amber' : 'green'}
          loading={loading}
        />
      </div>

      {showIncidentForm && (
        <Card className="mb-5 p-5">
          <SectionHeading
            eyebrow="New report"
            title="Report a safety incident"
            description="Guardians linked to the selected trip or bus receive a simulated in-app alert."
          />
          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={submitIncident}>
            <SelectField
              id="driver-incident-type"
              label="Incident type"
              value={incidentDraft.incident_type}
              onChange={(value) =>
                setIncidentDraft((current) => ({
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
              id="driver-incident-target"
              label="Trip or bus"
              value={incidentDraft.target}
              onChange={(value) =>
                setIncidentDraft((current) => ({ ...current, target: value }))
              }
            >
              <option value="">General report (no trip or bus)</option>
              {trips.map((trip) => (
                <option key={`trip-${trip.id}`} value={`trip:${trip.id}`}>
                  Trip #{trip.id} · {trip.route.name} · {trip.status}
                </option>
              ))}
              {buses.map((bus) => (
                <option key={`bus-${bus.id}`} value={`bus:${bus.id}`}>
                  Bus {bus.registration_number}
                  {bus.name ? ` · ${bus.name}` : ''}
                </option>
              ))}
            </SelectField>
            <label className="block sm:col-span-2" htmlFor="driver-incident-description">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Description
              </span>
              <textarea
                id="driver-incident-description"
                required
                minLength={5}
                maxLength={2000}
                rows={3}
                value={incidentDraft.description}
                onChange={(event) =>
                  setIncidentDraft((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy placeholder:text-slate-400 focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
              />
            </label>
            <Field
              id="driver-incident-latitude"
              label="Latitude (optional)"
              type="number"
              step="0.000001"
              min={-90}
              max={90}
              value={incidentDraft.latitude}
              onChange={(event) =>
                setIncidentDraft((current) => ({
                  ...current,
                  latitude: event.target.value,
                }))
              }
            />
            <Field
              id="driver-incident-longitude"
              label="Longitude (optional)"
              type="number"
              step="0.000001"
              min={-180}
              max={180}
              value={incidentDraft.longitude}
              onChange={(event) =>
                setIncidentDraft((current) => ({
                  ...current,
                  longitude: event.target.value,
                }))
              }
            />
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" disabled={savingIncident}>
                {savingIncident ? <Spinner /> : <ShieldCheck size={15} aria-hidden="true" />}
                Submit report
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowIncidentForm(false)
                  setIncidentDraft(emptyIncident)
                }}
              >
                Discard
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <SectionHeading
            eyebrow="Incident log"
            title="My reported incidents"
            description="Only incidents linked to your driver profile, trips or buses."
          />
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Spinner /> Loading incidents…
            </div>
          ) : incidents.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={20} aria-hidden="true" />}
              title="No incidents reported"
              description="Anything you report from the road will appear here with its triage status."
            />
          ) : (
            <ul className="mt-4 space-y-3">
              {incidents.map((incident) => (
                <li
                  key={incident.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-bold text-[var(--text)]">
                      {incidentTypeLabels[incident.incident_type]}
                    </p>
                    <StatusPill tone={statusTone(incident.status)} dot>
                      {incident.status}
                    </StatusPill>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text)]">
                    {incident.description}
                  </p>
                  <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                    {formatTime(incident.reported_at)}
                    {incident.trip
                      ? ` · ${incident.trip.route_name} · ${incident.trip.bus_registration_number}`
                      : incident.bus
                        ? ` · Bus ${incident.bus.registration_number}`
                        : ' · General report'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionHeading
            eyebrow="Reconciliation"
            title="End-of-trip inspections"
            description="Every completed trip needs passenger reconciliation and a physical bus check."
          />
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Spinner /> Loading trips…
            </div>
          ) : completedTrips.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck size={20} aria-hidden="true" />}
              title="No completed trips yet"
              description="Complete a trip from the Trip tab, then record its end-of-trip inspection here."
            />
          ) : (
            <ul className="mt-4 space-y-3">
              {completedTrips.map((trip) => {
                const inspection = inspections[trip.id]
                return (
                  <li
                    key={trip.id}
                    className="rounded-xl border border-[var(--border)] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[var(--text)]">
                          {trip.route.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {trip.bus.registration_number} · {formatTime(trip.scheduled_start)}
                        </p>
                      </div>
                      <StatusPill
                        tone={
                          inspection
                            ? inspection.discrepancy_reported
                              ? 'red'
                              : 'green'
                            : 'amber'
                        }
                      >
                        {inspection
                          ? inspection.discrepancy_reported
                            ? 'discrepancy'
                            : 'inspection clear'
                          : 'inspection due'}
                      </StatusPill>
                    </div>

                    {inspection ? (
                      <div className="mt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
                        <p>
                          Passengers {inspection.passenger_reconciled ? 'reconciled' : 'not reconciled'} ·
                          Bus {inspection.bus_physically_inspected ? 'inspected' : 'not inspected'}
                        </p>
                        {inspection.notes && (
                          <p className="mt-1 text-[var(--text)]">{inspection.notes}</p>
                        )}
                      </div>
                    ) : inspectionTrip === trip.id ? (
                      <form className="mt-3 space-y-3" onSubmit={(event) => void submitInspection(event, trip)}>
                        <div className="space-y-2 text-xs text-[var(--text)]">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={inspectionDraft.passenger_reconciled}
                              onChange={(event) =>
                                setInspectionDraft((current) => ({
                                  ...current,
                                  passenger_reconciled: event.target.checked,
                                }))
                              }
                            />
                            I reconciled every passenger against the manifest
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={inspectionDraft.bus_physically_inspected}
                              onChange={(event) =>
                                setInspectionDraft((current) => ({
                                  ...current,
                                  bus_physically_inspected: event.target.checked,
                                }))
                              }
                            />
                            I physically checked the bus for left-behind students
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={inspectionDraft.discrepancy_reported}
                              onChange={(event) =>
                                setInspectionDraft((current) => ({
                                  ...current,
                                  discrepancy_reported: event.target.checked,
                                }))
                              }
                            />
                            There is a discrepancy to report
                          </label>
                        </div>
                        <label className="block" htmlFor={`inspection-notes-${trip.id}`}>
                          <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                            Notes (optional)
                          </span>
                          <textarea
                            id={`inspection-notes-${trip.id}`}
                            rows={2}
                            maxLength={2000}
                            value={inspectionDraft.notes}
                            onChange={(event) =>
                              setInspectionDraft((current) => ({
                                ...current,
                                notes: event.target.value,
                              }))
                            }
                            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
                          />
                        </label>
                        <div className="flex gap-2">
                          <Button type="submit" size="sm" disabled={savingInspection}>
                            {savingInspection ? <Spinner /> : <CheckCircle2 size={14} aria-hidden="true" />}
                            Record inspection
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setInspectionTrip(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="mt-3"
                        onClick={() => startInspection(trip)}
                      >
                        <ClipboardCheck size={14} aria-hidden="true" /> Record inspection
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
