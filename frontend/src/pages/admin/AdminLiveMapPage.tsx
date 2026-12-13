import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { MapPinned, Radio, RefreshCw, Satellite } from 'lucide-react'
import { FleetMap } from '../../components/FleetMap'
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
import { listBuses } from '../../services/fleet'
import {
  describeGpsError,
  getLatestGpsPositions,
  recordGpsPosition,
} from '../../services/gps'
import { listTrips } from '../../services/trips'
import { useHardwareStatus } from '../../hooks/useHardwareStatus'
import type { Bus } from '../../types/fleet'
import type { GpsPosition, GpsSource } from '../../types/gps'
import type { Trip } from '../../types/trips'

const formSources: GpsSource[] = ['manual', 'simulation']

interface PositionForm {
  bus_id: string
  trip_id: string
  source: GpsSource
  latitude: string
  longitude: string
  accuracy: string
}

const emptyForm: PositionForm = {
  bus_id: '',
  trip_id: '',
  source: 'manual',
  latitude: '-1.503',
  longitude: '29.65',
  accuracy: '',
}

function sourceTone(source: GpsSource): 'green' | 'amber' | 'teal' {
  if (source === 'device') return 'green'
  if (source === 'simulation') return 'amber'
  return 'teal'
}

function sourceLabel(source: GpsSource): string {
  return source === 'simulation' ? 'simulated' : source
}

interface SelectFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
  required?: boolean
  className?: string
}

function SelectField({
  id,
  label,
  value,
  onChange,
  children,
  required = false,
  className = 'w-full',
}: SelectFieldProps) {
  return (
    <label className="block" htmlFor={id}>
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</span>
      <select
        id={id}
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20 ${className}`}
      >
        {children}
      </select>
    </label>
  )
}

/** Administrator fleet map: latest positions plus manual/simulated reporting. */
export default function AdminLiveMapPage() {
  const { notify } = useToast()
  const hardware = useHardwareStatus()
  const [positions, setPositions] = useState<GpsPosition[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [buses, setBuses] = useState<Bus[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<PositionForm>(emptyForm)
  const [saving, setSaving] = useState(false)

  const loadLatest = async () => {
    try {
      const data = await getLatestGpsPositions()
      setPositions(data.items)
      setLastUpdated(new Date())
      setError('')
    } catch (caught) {
      setError(describeGpsError(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadLatest()
    const timer = window.setInterval(() => void loadLatest(), 30000)
    return () => window.clearInterval(timer)
    // loadLatest only writes state, so the mount-time closure stays valid.
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([listBuses({ limit: 100 }), listTrips({ limit: 100 })])
      .then(([busData, tripData]) => {
        if (!active) return
        setBuses(busData.items)
        setTrips(tripData.items)
      })
      .catch((caught) => {
        if (active) notify(describeGpsError(caught))
      })
    return () => {
      active = false
    }
  }, [notify])

  const tripOptions = form.bus_id
    ? trips.filter((trip) => trip.bus_id === Number(form.bus_id))
    : []

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      await recordGpsPosition({
        bus_id: Number(form.bus_id),
        trip_id: form.trip_id ? Number(form.trip_id) : null,
        source: form.source,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        accuracy: form.accuracy.trim() === '' ? null : Number(form.accuracy),
      })
      notify('GPS position recorded.', 'success')
      setShowForm(false)
      setForm(emptyForm)
      await loadLatest()
    } catch (caught) {
      notify(describeGpsError(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Fleet map"
        subtitle="Latest reported bus positions, labelled by data source"
        actions={
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadLatest()}
              disabled={loading}
            >
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </Button>
            <Button type="button" onClick={() => setShowForm(true)}>
              + Record position
            </Button>
          </div>
        }
      />

      <Card
        className={
          hardware.connected
            ? 'border-teal/30 bg-teal/10 p-4'
            : 'border-brand-amber/30 bg-brand-amber/10 p-4'
        }
      >
        <p className="text-xs text-navy">
          {hardware.connected ? (
            <>
              <strong>DEVICE GPS ACTIVE</strong> · {hardware.devicesOnline} vehicle device
              {hardware.devicesOnline === 1 ? '' : 's'} online. Positions labelled{' '}
              <em>device</em> come from the vehicle unit; manual and simulated rows stay labelled.
            </>
          ) : (
            <>
              <strong>SIMULATION MODE</strong> · No GPS hardware is connected. Positions are
              recorded manually or simulated and every row is labelled with its source; nothing
              here is live vehicle tracking yet.
            </>
          )}
        </p>
      </Card>

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">Record a GPS position</h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <SelectField
              id="gps_bus"
              label="Bus"
              value={form.bus_id}
              onChange={(busId) => setForm({ ...form, bus_id: busId, trip_id: '' })}
              required
            >
              <option value="">Select bus</option>
              {buses.map((bus) => (
                <option key={bus.id} value={bus.id}>
                  {bus.registration_number}
                  {bus.name ? ` · ${bus.name}` : ''}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="gps_trip"
              label="Trip (optional)"
              value={form.trip_id}
              onChange={(tripId) => setForm({ ...form, trip_id: tripId })}
            >
              <option value="">No trip</option>
              {tripOptions.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  #{trip.id} · {trip.route.name} · {trip.status}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="gps_source"
              label="Source"
              value={form.source}
              onChange={(value) => setForm({ ...form, source: value as GpsSource })}
            >
              {formSources.map((source) => (
                <option key={source} value={source}>
                  {source}
                </option>
              ))}
            </SelectField>
            <Field
              label="Accuracy (metres, optional)"
              id="gps_accuracy"
              type="number"
              min="0"
              step="any"
              value={form.accuracy}
              onChange={(event) => setForm({ ...form, accuracy: event.target.value })}
            />
            <Field
              label="Latitude"
              id="gps_latitude"
              type="number"
              step="any"
              required
              value={form.latitude}
              onChange={(event) => setForm({ ...form, latitude: event.target.value })}
            />
            <Field
              label="Longitude"
              id="gps_longitude"
              type="number"
              step="any"
              required
              value={form.longitude}
              onChange={(event) => setForm({ ...form, longitude: event.target.value })}
            />
            <div className="flex items-end gap-2 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                Save position
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowForm(false)
                  setForm(emptyForm)
                }}
              >
                Cancel
              </Button>
            </div>
            <p className="text-xs text-slate-500 sm:col-span-2">
              Administrators can record any bus. Drivers record positions for their own bus or
              trip through the API. Simulated rows are always labelled as simulated.
            </p>
          </form>
        </Card>
      )}

      {error && (
        <Card className="border-brand-red/30 p-4">
          <p role="alert" className="text-xs font-medium text-brand-red">
            {error}
          </p>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 p-4">
          <Radio size={18} className="text-teal" aria-hidden="true" />
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Buses reporting</p>
            <p className="text-lg font-bold">{positions.length}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <Satellite size={18} className="text-slate-500" aria-hidden="true" />
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Last refresh</p>
            <p className="text-lg font-bold">
              {lastUpdated ? lastUpdated.toLocaleTimeString() : '—'}
            </p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <MapPinned size={18} className="text-brand-amber" aria-hidden="true" />
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">GPS hardware</p>
            <p className="text-lg font-bold">
              {hardware.connected ? `${hardware.devicesOnline} online` : 'Not connected'}
            </p>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Latest position per bus</h2>
          <p className="text-xs text-slate-500">Refreshes every 30 seconds</p>
        </div>
        <div className="mt-4">
          <FleetMap positions={positions} />
        </div>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
            <Spinner /> Loading positions…
          </div>
        ) : positions.length === 0 ? (
          <EmptyState
            icon={<MapPinned size={20} aria-hidden="true" />}
            title="No GPS positions yet"
            description="Record a manual or simulated position to see a bus on the map."
          />
        ) : null}
      </Card>

      {positions.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Bus</th>
                  <th className="px-5 py-3 font-semibold">Trip</th>
                  <th className="px-5 py-3 font-semibold">Coordinates</th>
                  <th className="px-5 py-3 font-semibold">Source</th>
                  <th className="px-5 py-3 font-semibold">Accuracy</th>
                  <th className="px-5 py-3 font-semibold">Recorded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {positions.map((position) => (
                  <tr key={position.id}>
                    <td className="px-5 py-3">
                      <span className="font-mono font-medium">
                        {position.bus.registration_number}
                      </span>
                      {position.bus.name && (
                        <span className="block text-xs text-slate-500">{position.bus.name}</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {position.trip ? (
                        <>
                          <span>{position.trip.route_name}</span>
                          <span className="block text-xs text-slate-500">
                            #{position.trip.id} · {position.trip.status}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">No trip</span>
                      )}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">
                      {position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={sourceTone(position.source)}>
                        {sourceLabel(position.source)}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {position.accuracy === null ? '—' : `${position.accuracy} m`}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">
                      {position.recorded_at}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  )
}
