import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ClipboardList, Fingerprint, LogIn, LogOut, Users } from 'lucide-react'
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
  describeBoardingError,
  getPassengerManifest,
  recordBoarding,
  recordExiting,
} from '../../services/boarding'
import { describeTripsError, listTrips } from '../../services/trips'
import type {
  PassengerManifest,
  PassengerManifestEntry,
  PassengerState,
  VerificationMethod,
} from '../../types/boarding'
import type { Trip } from '../../types/trips'

function stateTone(state: PassengerState): 'neutral' | 'teal' | 'green' {
  if (state === 'exited') return 'green'
  if (state === 'boarded') return 'teal'
  return 'neutral'
}

function stopLabel(entry: PassengerManifestEntry): string {
  const stop = entry.dropoff_stop ?? entry.pickup_stop
  return stop ? stop.name : 'No stop assigned'
}

/** Driver passenger manifest: record boarding and exiting for the active trip. */
export default function DriverPassengersPage() {
  const { notify } = useToast()
  const [trips, setTrips] = useState<Trip[]>([])
  const [manifest, setManifest] = useState<PassengerManifest | null>(null)
  const [tripId, setTripId] = useState<number | null>(null)
  const [verification, setVerification] = useState<VerificationMethod>('manual')
  const [deviceId, setDeviceId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyStudent, setBusyStudent] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listTrips({ limit: 100 })
      .then((data) => {
        if (!active) return
        const visible = data.items
          .filter((trip) => trip.status === 'active' || trip.status === 'delayed')
          .sort((a, b) => {
            if (a.status === 'active' && b.status !== 'active') return -1
            if (b.status === 'active' && a.status !== 'active') return 1
            return a.scheduled_start.localeCompare(b.scheduled_start)
          })
        setTrips(visible)
        setTripId(visible[0]?.id ?? null)
      })
      .catch((caught) => {
        if (active) setError(describeTripsError(caught))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const loadManifest = async (id: number) => {
    setLoading(true)
    setError('')
    try {
      setManifest(await getPassengerManifest(id))
    } catch (caught) {
      setError(describeBoardingError(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (tripId === null) {
      setManifest(null)
      return
    }
    void loadManifest(tripId)
  }, [tripId])

  const selectedTrip = trips.find((trip) => trip.id === tripId) ?? null
  const tripActive = selectedTrip?.status === 'active'

  const handleRecord = async (entry: PassengerManifestEntry, type: 'boarding' | 'exiting') => {
    if (tripId === null) return
    setBusyStudent(entry.student.id)
    try {
      const payload = {
        student_id: entry.student.id,
        trip_id: tripId,
        verification_method: verification,
        device_id: deviceId.trim() || null,
      }
      if (type === 'boarding') await recordBoarding(payload)
      else await recordExiting(payload)
      notify(`${type === 'boarding' ? 'Boarding' : 'Exiting'} recorded.`, 'success')
      await loadManifest(tripId)
    } catch (caught) {
      notify(describeBoardingError(caught))
    } finally {
      setBusyStudent(null)
    }
  }

  return (
    <>
      <PageHeader title="Passengers" subtitle="Trip manifest with boarding and exiting events" />
      <SimulationBanner context="Driver passenger manifest" />

      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-brand-red/10 px-4 py-3 text-xs font-medium text-brand-red">
          {error}
        </p>
      )}

      {trips.length === 0 && !loading ? (
        <Card>
          <EmptyState
            icon={<ClipboardList size={20} aria-hidden="true" />}
            title="No active trip"
            description="Start a trip from the Trip tab before recording passengers."
          >
            <Link to="/driver/trip" className={buttonClasses('secondary', 'sm')}>
              Go to trips
            </Link>
          </EmptyState>
        </Card>
      ) : (
        <>
          <Card className="p-4">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600" htmlFor="passenger_trip">
              Trip
            </label>
            <select
              id="passenger_trip"
              value={tripId ?? ''}
              onChange={(event) => setTripId(Number(event.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
            >
              {trips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.route.name} · {trip.bus.registration_number} · {trip.status}
                </option>
              ))}
            </select>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Verification
                <select
                  value={verification}
                  onChange={(event) => setVerification(event.target.value as VerificationMethod)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
                >
                  <option value="manual">manual</option>
                  <option value="fingerprint">fingerprint</option>
                </select>
              </label>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Device ID
                <input
                  value={deviceId}
                  onChange={(event) => setDeviceId(event.target.value)}
                  placeholder="Required for fingerprint"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-navy placeholder:text-slate-400 focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
                />
              </label>
            </div>
            {verification === 'fingerprint' && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                <Fingerprint size={14} aria-hidden="true" />
                The sensor matches the fingerprint; only the verification method is sent.
              </p>
            )}
            {!tripActive && selectedTrip && (
              <p className="mt-2 text-xs font-medium text-brand-amber">
                This trip is not active yet — events can only be recorded on an active trip.
              </p>
            )}
          </Card>

          <Card className="mt-3 overflow-hidden">
            {manifest && (
              <div className="grid grid-cols-3 gap-3 border-b border-slate-200 p-4 text-center">
                <div>
                  <p className="text-lg font-bold text-navy">{manifest.expected}</p>
                  <p className="text-[11px] uppercase tracking-wide text-slate-500">Expected</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-teal">{manifest.boarded}</p>
                  <p className="text-[11px] uppercase tracking-wide text-slate-500">Boarded</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-brand-green">{manifest.exited}</p>
                  <p className="text-[11px] uppercase tracking-wide text-slate-500">Exited</p>
                </div>
              </div>
            )}

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                <Spinner /> Loading manifest…
              </div>
            ) : !manifest || manifest.items.length === 0 ? (
              <EmptyState
                icon={<Users size={20} aria-hidden="true" />}
                title="No passengers on this trip"
                description="Assign students to this trip's route to build the manifest."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {manifest.items.map((entry) => (
                  <li key={entry.assignment_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-navy">
                        {entry.student.first_name} {entry.student.last_name}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {entry.student.student_code} · {stopLabel(entry)}
                      </p>
                    </div>
                    <Badge tone={stateTone(entry.state)}>{entry.state}</Badge>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={
                          !tripActive || entry.state !== 'pending' || busyStudent !== null
                        }
                        onClick={() => void handleRecord(entry, 'boarding')}
                      >
                        <LogIn size={14} aria-hidden="true" /> Board
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={
                          !tripActive || entry.state !== 'boarded' || busyStudent !== null
                        }
                        onClick={() => void handleRecord(entry, 'exiting')}
                      >
                        <LogOut size={14} aria-hidden="true" /> Exit
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </>
  )
}
