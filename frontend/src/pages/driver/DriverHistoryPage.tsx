import { useEffect, useMemo, useState } from 'react'
import {
  ClipboardCheck,
  History,
  LogIn,
  LogOut,
  RefreshCw,
  Route as RouteIcon,
} from 'lucide-react'
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  Spinner,
  useToast,
} from '../../components/ui'
import { MetricCard } from '../../components/design/MetricCard'
import { SectionHeading } from '../../components/design/SectionHeading'
import { StatusPill } from '../../components/design/StatusPill'
import {
  describeReportsError,
  getTripHistory,
} from '../../services/reports'
import type { TripHistory } from '../../types/reports'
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

/** Driver-scoped trip history with boarding reconciliation and inspections. */
export default function DriverHistoryPage() {
  const { notify } = useToast()
  const [history, setHistory] = useState<TripHistory | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      setHistory(await getTripHistory({ limit: 100 }))
    } catch (caught) {
      setError(describeReportsError(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const summary = useMemo(() => {
    const items = history?.items ?? []
    return {
      trips: items.length,
      completed: items.filter((trip) => trip.status === 'completed').length,
      boarded: items.reduce((total, trip) => total + trip.boarded, 0),
      exited: items.reduce((total, trip) => total + trip.exited, 0),
      missingInspections: items.filter(
        (trip) => trip.status === 'completed' && !trip.inspection_completed,
      ).length,
    }
  }, [history])

  return (
    <>
      <PageHeader
        title="History"
        subtitle="Your completed trips, passenger counts and inspections"
        actions={
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={loading}
            onClick={() => {
              void load()
              notify('Trip history refreshed.', 'success')
            }}
          >
            {loading ? <Spinner /> : <RefreshCw size={14} aria-hidden="true" />}
            Refresh
          </Button>
        }
      />

      {error && (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-brand-red/10 px-4 py-3 text-xs font-medium text-brand-red"
        >
          {error}
        </p>
      )}

      <section aria-label="My trip key figures" className="grid grid-cols-2 gap-3">
        <MetricCard
          label="Completed trips"
          value={summary.completed}
          caption={`${summary.trips} trips on record`}
          icon={RouteIcon}
          tone="teal"
          loading={loading}
        />
        <MetricCard
          label="Inspections due"
          value={summary.missingInspections}
          caption="Completed trips without a check"
          icon={ClipboardCheck}
          tone={summary.missingInspections > 0 ? 'amber' : 'green'}
          loading={loading}
        />
        <MetricCard
          label="Passengers boarded"
          value={summary.boarded}
          caption="Valid non-void boarding events"
          icon={LogIn}
          tone="navy"
          loading={loading}
        />
        <MetricCard
          label="Passengers exited"
          value={summary.exited}
          caption="Valid non-void exiting events"
          icon={LogOut}
          tone="green"
          loading={loading}
        />
      </section>

      <Card className="mt-5 p-5">
        <SectionHeading
          eyebrow="Trip log"
          title="All my trips"
          description="Only trips assigned to your driver profile are listed."
        />
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading history…
          </div>
        ) : !history || history.items.length === 0 ? (
          <EmptyState
            icon={<History size={20} aria-hidden="true" />}
            title="No trips yet"
            description="Once you start and complete a trip it will appear here with its passenger and inspection counts."
          />
        ) : (
          <ul className="mt-4 space-y-3">
            {history.items.map((trip) => (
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
                      {trip.bus_registration_number} · {formatTime(trip.scheduled_start)}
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
                        ? 'inspection due'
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
      </Card>
    </>
  )
}
