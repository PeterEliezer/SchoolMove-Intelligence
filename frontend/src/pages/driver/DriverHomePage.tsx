import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BusFront, CalendarDays, ClipboardList, ShieldAlert, Users } from 'lucide-react'
import { SimulationBanner } from '../../components/SimulationBanner'
import { Badge, buttonClasses, Card, EmptyState, PageHeader, Spinner } from '../../components/ui'
import { describeFleetError, listBuses } from '../../services/fleet'
import { describeTripsError, listTrips } from '../../services/trips'
import type { Bus } from '../../types/fleet'
import type { Trip, TripStatus } from '../../types/trips'

function tripTone(status: TripStatus): 'green' | 'amber' | 'teal' {
  if (status === 'active') return 'green'
  if (status === 'delayed') return 'amber'
  return 'teal'
}

export default function DriverHomePage() {
  const [buses, setBuses] = useState<Bus[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tripsLoading, setTripsLoading] = useState(true)
  const [tripError, setTripError] = useState('')

  useEffect(() => {
    let active = true
    listBuses({ status: 'active', limit: 100 })
      .then((data) => {
        if (active) setBuses(data.items)
      })
      .catch((caught) => {
        if (active) setError(describeFleetError(caught))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    // The backend scopes this list to the signed-in driver's own trips.
    listTrips({ limit: 100 })
      .then((data) => {
        if (active) setTrips(data.items)
      })
      .catch((caught) => {
        if (active) setTripError(describeTripsError(caught))
      })
      .finally(() => {
        if (active) setTripsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const activeTrip = trips.find((trip) => trip.status === 'active')
  const nextTrip = trips
    .filter((trip) => trip.status === 'scheduled' || trip.status === 'delayed')
    .sort((left, right) => left.scheduled_start.localeCompare(right.scheduled_start))[0]
  const headlineTrip = activeTrip ?? nextTrip

  const assignments = [
    {
      label: 'Assigned bus',
      value: activeTrip?.bus.registration_number ?? buses[0]?.registration_number ?? '—',
      detail: 'From your assigned buses and trips',
    },
    {
      label: 'Assigned route',
      value: headlineTrip?.route.name ?? '—',
      detail: 'Route on your current or next trip',
    },
    {
      label: 'Next departure',
      value: nextTrip?.scheduled_start ?? '—',
      detail: 'Scheduled trip from the trip API',
    },
    {
      label: 'Students onboard',
      value: '—',
      detail: 'Open the passenger manifest for the current count',
    },
  ]

  return (
    <>
      <PageHeader title="Driver home" subtitle="Your transport duties at a glance" />
      <SimulationBanner context="Driver home screen" />

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BusFront size={18} className="text-teal" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Current assignment</h2>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-4">
          {assignments.map((item) => (
            <div key={item.label}>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {item.label}
              </dt>
              <dd className="mt-1 text-lg font-bold text-slate-400">{item.value}</dd>
              <p className="text-[11px] text-slate-400">{item.detail}</p>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BusFront size={18} className="text-teal" aria-hidden="true" />
            <h2 className="text-sm font-semibold">My assigned buses</h2>
          </div>
          <Badge tone={buses.length > 0 ? 'green' : 'amber'}>
            {buses.length > 0 ? `${buses.length} active` : 'None active'}
          </Badge>
        </div>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
            <Spinner /> Loading assigned buses…
          </div>
        ) : error ? (
          <p role="alert" className="mt-4 text-xs font-medium text-brand-red">{error}</p>
        ) : buses.length === 0 ? (
          <EmptyState
            icon={<BusFront size={20} aria-hidden="true" />}
            title="No active buses assigned"
            description="Ask the school office to link your driver profile to a bus."
          />
        ) : (
          <ul className="mt-4 space-y-2">
            {buses.map((bus) => (
              <li
                key={bus.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <span className="font-mono font-semibold">{bus.registration_number}</span>
                <span className="text-slate-600">{bus.name ?? 'Unnamed bus'}</span>
                <span className="text-slate-500">{bus.capacity} seats</span>
                <span className="text-slate-500">
                  {bus.device_id ? `Device ${bus.device_id}` : 'No device assigned'}
                </span>
                <Badge tone={bus.status === 'active' ? 'green' : 'amber'}>{bus.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarDays size={18} className="text-teal" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Current trip</h2>
          </div>
          <Badge tone={headlineTrip ? tripTone(headlineTrip.status) : 'amber'}>
            {headlineTrip ? headlineTrip.status : 'None scheduled'}
          </Badge>
        </div>
        {tripsLoading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
            <Spinner /> Loading trips…
          </div>
        ) : tripError ? (
          <p role="alert" className="mt-4 text-xs font-medium text-brand-red">{tripError}</p>
        ) : headlineTrip === undefined ? (
          <EmptyState
            icon={<ClipboardList size={20} aria-hidden="true" />}
            title="No active or scheduled trip"
            description="Trips assigned to you will appear here once the school schedules them."
          >
            <Link to="/driver/trip" className={buttonClasses('secondary', 'sm')}>
              Open trip workspace
            </Link>
          </EmptyState>
        ) : (
          <div className="mt-4 rounded-lg border border-slate-200 px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold">{headlineTrip.route.name}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeTrip ? 'Active trip' : 'Next scheduled trip'} · {headlineTrip.trip_type} ·
                  Trip #{headlineTrip.id}
                </p>
              </div>
              <Badge tone={tripTone(headlineTrip.status)}>{headlineTrip.status}</Badge>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="font-semibold uppercase tracking-wide text-slate-500">Bus</dt>
                <dd className="mt-0.5 font-mono text-navy">
                  {headlineTrip.bus.registration_number}
                </dd>
              </div>
              <div>
                <dt className="font-semibold uppercase tracking-wide text-slate-500">Scheduled</dt>
                <dd className="mt-0.5 font-mono text-navy">{headlineTrip.scheduled_start}</dd>
              </div>
            </dl>
            <Link
              to="/driver/trip"
              className={`${buttonClasses('secondary', 'sm')} mt-3`}
            >
              Open trip workspace
            </Link>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/driver/passengers" className={buttonClasses('secondary', 'md')}>
          <Users size={16} aria-hidden="true" /> Passengers
        </Link>
        <Link to="/driver/incidents" className={buttonClasses('secondary', 'md')}>
          <ShieldAlert size={16} aria-hidden="true" /> Report incident
        </Link>
      </div>

      <p className="rounded-xl bg-navy/5 px-4 py-3 text-xs leading-relaxed text-slate-600">
        <strong>Safety note:</strong> Manual interactions will be restricted to stationary
        situations. This app must never encourage phone use while driving.
      </p>
    </>
  )
}
