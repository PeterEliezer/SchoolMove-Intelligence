import { useEffect, useState } from 'react'
import { Clock3, MapPinned, RefreshCw } from 'lucide-react'
import { FleetMap } from '../../components/FleetMap'
import { Badge, Button, Card, EmptyState, PageHeader, Spinner } from '../../components/ui'
import { describeGpsError, getLatestGpsPositions } from '../../services/gps'
import { useHardwareStatus } from '../../hooks/useHardwareStatus'
import type { GpsPosition, GpsSource } from '../../types/gps'

function sourceTone(source: GpsSource): 'green' | 'amber' | 'teal' {
  if (source === 'device') return 'green'
  if (source === 'simulation') return 'amber'
  return 'teal'
}

function sourceLabel(source: GpsSource): string {
  return source === 'simulation' ? 'simulated' : source
}

/** Guardian read-only map scoped to buses used by their linked children. */
export default function ParentBusMapPage() {
  const hardware = useHardwareStatus()
  const [positions, setPositions] = useState<GpsPosition[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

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
  }, [])

  return (
    <>
      <PageHeader
        title="Bus map"
        subtitle="Latest bus positions for your linked children"
        actions={
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadLatest()}
            disabled={loading}
          >
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </Button>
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
              <strong>DEVICE GPS ACTIVE</strong> · Vehicle units are reporting. Markers labelled{' '}
              <em>device</em> are live; any manual or simulated row stays labelled. Alert delivery
              is still in-app only.
            </>
          ) : (
            <>
              <strong>SIMULATION MODE</strong> · No GPS hardware is connected. Positions are
              reported manually or simulated, and every marker is labelled with its source. This
              is not live vehicle tracking yet.
            </>
          )}
        </p>
      </Card>

      {error && (
        <Card className="border-brand-red/30 p-4">
          <p role="alert" className="text-xs font-medium text-brand-red">
            {error}
          </p>
        </Card>
      )}

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Buses for your children</h2>
          <p className="text-xs text-slate-500">
            {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : 'Refreshes every 30 seconds'}
          </p>
        </div>
        <div className="mt-4">
          <FleetMap positions={positions} />
        </div>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
            <Spinner /> Loading bus positions…
          </div>
        ) : positions.length === 0 ? (
          <EmptyState
            icon={<MapPinned size={20} aria-hidden="true" />}
            title="No bus position yet"
            description="Positions for the buses used by your children will appear here once a trip reports GPS data."
          />
        ) : null}
      </Card>

      {positions.length > 0 && (
        <div className="space-y-3">
          {positions.map((position) => (
            <Card key={position.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-bold">
                    {position.bus.registration_number}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {position.bus.name ?? 'School bus'}
                  </p>
                </div>
                <Badge tone={sourceTone(position.source)}>
                  {sourceLabel(position.source)}
                </Badge>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="font-semibold uppercase tracking-wide text-slate-500">Trip</dt>
                  <dd className="mt-0.5 text-navy">
                    {position.trip ? position.trip.route_name : 'No trip linked'}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold uppercase tracking-wide text-slate-500">
                    Last seen
                  </dt>
                  <dd className="mt-0.5 flex items-center gap-1 font-mono text-navy">
                    <Clock3 size={12} aria-hidden="true" />
                    {position.recorded_at}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-semibold uppercase tracking-wide text-slate-500">
                    Coordinates
                  </dt>
                  <dd className="mt-0.5 font-mono text-navy">
                    {position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}
                  </dd>
                </div>
              </dl>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
