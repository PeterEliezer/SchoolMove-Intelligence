import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Play,
} from 'lucide-react'
import { SimulationBanner } from '../../components/SimulationBanner'
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  EmptyState,
  PageHeader,
  Spinner,
  useToast,
} from '../../components/ui'
import {
  cancelTrip,
  completeTrip,
  delayTrip,
  describeTripsError,
  listTrips,
  startTrip,
} from '../../services/trips'
import type { Trip, TripStatus } from '../../types/trips'

function tripTone(status: TripStatus): 'green' | 'amber' | 'teal' {
  if (status === 'active') return 'green'
  if (status === 'delayed') return 'amber'
  return 'teal'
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

/** Driver-only workspace: scoped trips plus the lifecycle actions allowed to a driver. */
export default function DriverTripPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<Trip[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionId, setActionId] = useState<number | null>(null)
  const [cancelId, setCancelId] = useState<number | null>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      // The backend scopes this list to the signed-in driver's own profile.
      const data = await listTrips({ limit: 100 })
      setItems(data.items)
    } catch (caught) {
      setError(describeTripsError(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const visibleTrips = items
    .filter((trip) => ['scheduled', 'delayed', 'active'].includes(trip.status))
    .sort((a, b) => {
      if (a.status === 'active' && b.status !== 'active') return -1
      if (b.status === 'active' && a.status !== 'active') return 1
      return a.scheduled_start.localeCompare(b.scheduled_start)
    })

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

  return (
    <>
      <PageHeader title="My trips" subtitle="Your scheduled and active trips" />
      <SimulationBanner context="Driver trip workspace" />

      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-brand-red/10 px-4 py-3 text-xs font-medium text-brand-red">
          {error}
        </p>
      )}

      {loading ? (
        <Card className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
          <Spinner /> Loading trips…
        </Card>
      ) : visibleTrips.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarDays size={20} aria-hidden="true" />}
            title="No trips scheduled"
            description="New trips assigned to you will appear here."
          >
            <Link to="/driver" className={buttonClasses('secondary', 'sm')}>
              Back to home
            </Link>
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleTrips.map((trip) => (
            <Card
              key={trip.id}
              className={
                trip.status === 'active'
                  ? 'border-teal/40 bg-teal/5 p-5'
                  : 'p-5'
              }
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold">{trip.route.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {trip.trip_type} · Trip #{trip.id}
                  </p>
                </div>
                <Badge tone={tripTone(trip.status)}>{trip.status}</Badge>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="font-semibold uppercase tracking-wide text-slate-500">Bus</dt>
                  <dd className="mt-0.5 font-mono text-navy">
                    {trip.bus.registration_number}
                    {trip.bus.name ? ` · ${trip.bus.name}` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold uppercase tracking-wide text-slate-500">Driver</dt>
                  <dd className="mt-0.5 text-navy">
                    {trip.driver.name} · {trip.driver.driver_code}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold uppercase tracking-wide text-slate-500">
                    Scheduled
                  </dt>
                  <dd className="mt-0.5 font-mono text-navy">{trip.scheduled_start}</dd>
                </div>
                <div>
                  <dt className="font-semibold uppercase tracking-wide text-slate-500">
                    Actual start
                  </dt>
                  <dd className="mt-0.5 font-mono text-navy">{trip.actual_start ?? '—'}</dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!canStart(trip.status) || actionId !== null}
                  onClick={() => void runLifecycleAction(trip, 'start')}
                >
                  <Play size={14} aria-hidden="true" /> Start
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!canComplete(trip.status) || actionId !== null}
                  onClick={() => void runLifecycleAction(trip, 'complete')}
                >
                  <CheckCircle2 size={14} aria-hidden="true" /> Complete
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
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
                    variant="secondary"
                    disabled={!canCancel(trip.status) || actionId !== null}
                    onClick={() => void handleCancel(trip)}
                  >
                    <Ban size={14} aria-hidden="true" /> Cancel trip
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
