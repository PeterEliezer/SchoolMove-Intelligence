import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarRange,
  ClipboardCheck,
  RefreshCw,
  Route as RouteIcon,
  TrendingUp,
  Users,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Spinner,
} from '../../components/ui'
import { MetricCard } from '../../components/design/MetricCard'
import { SectionHeading } from '../../components/design/SectionHeading'
import { StatusPill } from '../../components/design/StatusPill'
import {
  describeReportsError,
  getAttendanceReport,
  getIncidentReport,
  getReportOverview,
  getTripHistory,
} from '../../services/reports'
import type {
  AttendanceReport,
  IncidentReport,
  ReportOverview,
  TripHistory,
  TripHistoryItem,
} from '../../types/reports'
import type { TripStatus } from '../../types/trips'

const tripStatusTone: Record<
  TripStatus,
  'green' | 'amber' | 'teal' | 'red' | 'neutral'
> = {
  scheduled: 'teal',
  active: 'green',
  completed: 'neutral',
  cancelled: 'red',
  delayed: 'amber',
}

function formatTime(value: string | null): string {
  if (!value) return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

function daysAgo(days: number): string {
  const value = new Date()
  value.setDate(value.getDate() - days)
  return value.toISOString().slice(0, 10)
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

interface Range {
  since: string
  until: string
}

export default function AdminReportsPage() {
  const [draft, setDraft] = useState<Range>({ since: '', until: '' })
  const [range, setRange] = useState<Range>({ since: '', until: '' })
  const [overview, setOverview] = useState<ReportOverview | null>(null)
  const [incidents, setIncidents] = useState<IncidentReport | null>(null)
  const [trips, setTrips] = useState<TripHistory | null>(null)
  const [attendance, setAttendance] = useState<AttendanceReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const params = {
      since: range.since || undefined,
      until: range.until || undefined,
    }
    Promise.all([
      getReportOverview(params),
      getIncidentReport(params),
      getTripHistory({ ...params, limit: 15 }),
      getAttendanceReport({ ...params, limit: 10 }),
    ])
      .then(([overviewData, incidentData, tripData, attendanceData]) => {
        if (!active) return
        setOverview(overviewData)
        setIncidents(incidentData)
        setTrips(tripData)
        setAttendance(attendanceData)
      })
      .catch((caught) => {
        if (active) setError(describeReportsError(caught))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [range])

  const activeIncidentTypes = useMemo(
    () =>
      incidents
        ? Object.entries(incidents.by_type).filter(([, count]) => count > 0)
        : [],
    [incidents],
  )

  const applyRange = (next: Range) => {
    setDraft(next)
    setRange(next)
  }

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Attendance, trip and safety reporting for the school"
        actions={<Badge tone="teal">API DATA</Badge>}
      />

      {error && (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-brand-red/10 px-4 py-3 text-xs font-medium text-brand-red"
        >
          {error}
        </p>
      )}

      <Card className="mb-5 p-5">
        <SectionHeading
          eyebrow="Reporting period"
          title="Choose a date range"
          description="Leave both dates empty to report over every recorded trip. Dates are inclusive."
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => applyRange({ since: daysAgo(7), until: today() })}
              >
                Last 7 days
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => applyRange({ since: daysAgo(30), until: today() })}
              >
                Last 30 days
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => applyRange({ since: '', until: '' })}
              >
                All time
              </Button>
            </div>
          }
        />
        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
          <Field
            id="report-since"
            label="From"
            type="date"
            value={draft.since}
            onChange={(event) =>
              setDraft((current) => ({ ...current, since: event.target.value }))
            }
          />
          <Field
            id="report-until"
            label="To"
            type="date"
            value={draft.until}
            onChange={(event) =>
              setDraft((current) => ({ ...current, until: event.target.value }))
            }
          />
          <Button type="button" onClick={() => setRange(draft)}>
            {loading ? <Spinner /> : <CalendarRange size={15} aria-hidden="true" />}
            Apply
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => applyRange({ since: '', until: '' })}
          >
            <RefreshCw size={15} aria-hidden="true" /> Reset
          </Button>
        </div>
      </Card>

      <section aria-label="Report key figures" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Trips in period"
          value={overview?.totals.trips ?? '—'}
          caption={`${overview?.attendance.completed_trips ?? 0} completed`}
          icon={RouteIcon}
          tone="teal"
          loading={loading}
        />
        <MetricCard
          label="Boarding events"
          value={overview?.attendance.boarding_events ?? '—'}
          caption={`${overview?.attendance.exiting_events ?? 0} exits recorded`}
          icon={Users}
          tone="navy"
          loading={loading}
        />
        <MetricCard
          label="Missing inspections"
          value={overview?.attendance.trips_missing_inspection ?? '—'}
          caption="Completed trips without a check"
          icon={ClipboardCheck}
          tone={(overview?.attendance.trips_missing_inspection ?? 0) > 0 ? 'amber' : 'green'}
          loading={loading}
        />
        <MetricCard
          label="Open incidents"
          value={incidents?.open ?? '—'}
          caption={`${incidents?.total ?? 0} incidents in period`}
          icon={AlertTriangle}
          tone={(incidents?.open ?? 0) > 0 ? 'red' : 'green'}
          loading={loading}
        />
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card className="p-5">
          <SectionHeading
            eyebrow="Operations"
            title="Trip history"
            description="Boarding counts use valid non-void events. Expected passengers use active assignments for each trip's route and bus."
          />
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Spinner /> Building report…
            </div>
          ) : !trips || trips.items.length === 0 ? (
            <EmptyState
              icon={<RouteIcon size={20} aria-hidden="true" />}
              title="No trips in this period"
              description="Schedule and complete trips, then return here to review attendance and inspections."
            />
          ) : (
            <ul className="mt-4 space-y-3">
              {trips.items.map((trip: TripHistoryItem) => (
                <li
                  key={trip.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/30 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text)]">
                        {trip.route_name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {trip.bus_registration_number} · {trip.driver_name} ·{' '}
                        {formatTime(trip.scheduled_start)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={tripStatusTone[trip.status]} dot>
                        {trip.status}
                      </StatusPill>
                      <StatusPill
                        tone={
                          !trip.inspection_completed
                            ? 'amber'
                            : trip.inspection_discrepancy
                              ? 'red'
                              : 'green'
                        }
                      >
                        {!trip.inspection_completed
                          ? 'no inspection'
                          : trip.inspection_discrepancy
                            ? 'discrepancy'
                            : 'inspected'}
                      </StatusPill>
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-[var(--surface)] px-2 py-2">
                      <dt className="text-[10px] uppercase tracking-wide text-[var(--text-subtle)]">
                        Expected
                      </dt>
                      <dd className="ds-mono mt-0.5 text-sm font-bold text-[var(--text)]">
                        {trip.expected_passengers}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[var(--surface)] px-2 py-2">
                      <dt className="text-[10px] uppercase tracking-wide text-[var(--text-subtle)]">
                        Boarded
                      </dt>
                      <dd className="ds-mono mt-0.5 text-sm font-bold text-[var(--teal-ink)]">
                        {trip.boarded}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[var(--surface)] px-2 py-2">
                      <dt className="text-[10px] uppercase tracking-wide text-[var(--text-subtle)]">
                        Exited
                      </dt>
                      <dd className="ds-mono mt-0.5 text-sm font-bold text-[var(--text)]">
                        {trip.exited}
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          )}
          {trips && trips.total > trips.items.length && (
            <p className="mt-3 text-[11px] text-[var(--text-muted)]">
              Showing the newest {trips.items.length} of {trips.total} matching trips.
            </p>
          )}
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <SectionHeading
              eyebrow="Safety"
              title="Incident breakdown"
              description="Incidents reported during the selected period."
              actions={<TrendingUp size={18} className="text-teal" aria-hidden="true" />}
            />
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Spinner /> Loading…
              </div>
            ) : !incidents || incidents.total === 0 ? (
              <EmptyState
                icon={<AlertTriangle size={20} aria-hidden="true" />}
                title="No incidents reported"
                description="A quiet period. Incidents raised from the driver app or safety centre will appear here."
              />
            ) : (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <StatusPill tone="red">{incidents.open} open</StatusPill>
                  <StatusPill tone="amber">
                    {incidents.investigating} investigating
                  </StatusPill>
                  <StatusPill tone="green">{incidents.resolved} resolved</StatusPill>
                  <StatusPill tone="neutral">{incidents.closed} closed</StatusPill>
                </div>
                <ul className="space-y-2">
                  {activeIncidentTypes.map(([type, count]) => (
                    <li
                      key={type}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-xs"
                    >
                      <span className="text-[var(--text)]">
                        {type.replaceAll('_', ' ')}
                      </span>
                      <span className="ds-mono font-bold text-[var(--text)]">
                        {count}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <SectionHeading
              eyebrow="Attendance"
              title="Most active students"
              description="Ranked by recorded boarding events in the period."
            />
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Spinner /> Loading…
              </div>
            ) : !attendance || attendance.items.length === 0 ? (
              <EmptyState
                icon={<Users size={20} aria-hidden="true" />}
                title="No boarding activity"
                description="Record boarding or exiting events on an active trip to populate this report."
              />
            ) : (
              <ul className="mt-3 space-y-2">
                {attendance.items.map((item) => (
                  <li
                    key={item.student.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--text)]">
                        {item.student.first_name} {item.student.last_name}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        {item.student.class_name ?? 'No class'} · {item.trips}{' '}
                        trip{item.trips === 1 ? '' : 's'}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <StatusPill tone="teal">{item.boarding_events} in</StatusPill>
                      <StatusPill tone="neutral">{item.exiting_events} out</StatusPill>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
