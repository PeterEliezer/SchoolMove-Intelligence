import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Bell,
  BusFront,
  CalendarDays,
  ClipboardCheck,
  HeartHandshake,
  MapPinned,
  Route as RouteIcon,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react'
import { Badge, Card, EmptyState, PageHeader, Spinner, buttonClasses } from '../../components/ui'
import { MetricCard } from '../../components/design/MetricCard'
import { SectionHeading } from '../../components/design/SectionHeading'
import { StatusPill } from '../../components/design/StatusPill'
import { useMeta } from '../../hooks/useMeta'
import { useHardwareStatus } from '../../hooks/useHardwareStatus'
import { listBuses, listDrivers, listRoutes } from '../../services/fleet'
import { getLatestGpsPositions } from '../../services/gps'
import { listIncidents } from '../../services/incidents'
import { listNotifications } from '../../services/notifications'
import { listGuardians, listStudents } from '../../services/people'
import { listTrips } from '../../services/trips'
import type { Incident } from '../../types/incidents'
import type { AppNotification } from '../../types/notifications'

interface OverviewCounts {
  students?: number
  guardians?: number
  buses?: number
  drivers?: number
  routes?: number
  activeTrips?: number
  openIncidents?: number
  unreadAlerts?: number
}

function formatTime(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

export default function AdminOverviewPage() {
  const meta = useMeta()
  const hardware = useHardwareStatus()
  const [counts, setCounts] = useState<OverviewCounts>({})
  const [latestPositions, setLatestPositions] = useState<number | null>(null)
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    Promise.all([
      listStudents({ limit: 1 }).catch(() => null),
      listGuardians({ limit: 1 }).catch(() => null),
      listBuses({ limit: 1 }).catch(() => null),
      listDrivers({ limit: 1, status: 'active' }).catch(() => null),
      listRoutes({ limit: 1 }).catch(() => null),
      listTrips({ status: 'active', limit: 1 }).catch(() => null),
      listIncidents({ status: 'open', limit: 3 }).catch(() => null),
      listNotifications({ unread: true, limit: 3 }).catch(() => null),
      getLatestGpsPositions().catch(() => null),
    ])
      .then(
        ([
          students,
          guardians,
          buses,
          drivers,
          routes,
          trips,
          incidentData,
          notificationData,
          gpsData,
        ]) => {
          if (!active) return
          setCounts({
            ...(students ? { students: students.total } : {}),
            ...(guardians ? { guardians: guardians.total } : {}),
            ...(buses ? { buses: buses.total } : {}),
            ...(drivers ? { drivers: drivers.total } : {}),
            ...(routes ? { routes: routes.total } : {}),
            ...(trips ? { activeTrips: trips.total } : {}),
            ...(incidentData ? { openIncidents: incidentData.total } : {}),
            ...(notificationData ? { unreadAlerts: notificationData.unread } : {}),
          })
          setIncidents(incidentData?.items ?? [])
          setNotifications(notificationData?.items ?? [])
          setLatestPositions(gpsData?.count ?? null)
        },
      )
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <PageHeader
        title="Operations overview"
        subtitle="A single command center for the school's transportation operation"
        actions={
          meta.kind === 'success' ? (
            <Badge tone="teal">BACKEND v{meta.data.version}</Badge>
          ) : meta.kind === 'loading' ? (
            <Spinner />
          ) : (
            <Badge tone="red">BACKEND OFFLINE</Badge>
          )
        }
      />

      <section aria-label="Key figures" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Registered students"
          value={counts.students ?? '—'}
          caption="From the API"
          icon={Users}
          tone="teal"
          loading={loading}
        />
        <MetricCard
          label="Guardians"
          value={counts.guardians ?? '—'}
          caption="Linked family contacts"
          icon={UserRound}
          tone="navy"
          loading={loading}
        />
        <MetricCard
          label="Active trips"
          value={counts.activeTrips ?? '—'}
          caption="On the road right now"
          icon={CalendarDays}
          tone="green"
          loading={loading}
        />
        <MetricCard
          label="Open incidents"
          value={counts.openIncidents ?? '—'}
          caption="Awaiting triage"
          icon={AlertTriangle}
          tone={(counts.openIncidents ?? 0) > 0 ? 'red' : 'green'}
          loading={loading}
        />
        <MetricCard
          label="Buses in fleet"
          value={counts.buses ?? '—'}
          caption="Registered vehicles"
          icon={BusFront}
          tone="navy"
          loading={loading}
        />
        <MetricCard
          label="Active drivers"
          value={counts.drivers ?? '—'}
          caption="Ready for assignment"
          icon={HeartHandshake}
          tone="teal"
          loading={loading}
        />
        <MetricCard
          label="Routes"
          value={counts.routes ?? '—'}
          caption="Configured with stops"
          icon={RouteIcon}
          tone="navy"
          loading={loading}
        />
        <MetricCard
          label="Unread alerts"
          value={counts.unreadAlerts ?? '—'}
          caption="Guardian inbox"
          icon={Bell}
          tone={(counts.unreadAlerts ?? 0) > 0 ? 'amber' : 'green'}
          loading={loading}
        />
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <SectionHeading
            eyebrow="Monitoring"
            title="Fleet map"
            description={
              hardware.connected
                ? `${hardware.devicesOnline} vehicle device${hardware.devicesOnline === 1 ? '' : 's'} online. Device rows are live; manual and simulated rows stay labelled.`
                : 'Latest position per visible bus. No GPS hardware is connected; positions are manual or simulated.'
            }
            actions={
              <Badge tone={hardware.connected ? 'green' : 'amber'}>
                {hardware.connected ? 'HARDWARE LIVE' : 'SIMULATION MODE'}
              </Badge>
            }
          />
          <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--teal-wash)] text-[var(--teal-ink)]">
              <MapPinned size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[var(--text)]">
                {latestPositions === null
                  ? 'Position feed unavailable'
                  : `${latestPositions} bus${latestPositions === 1 ? '' : 'es'} reporting`}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Open the map to inspect source labels, record a simulated point or review history.
              </p>
            </div>
            <Link to="/admin/live-map" className={buttonClasses('secondary', 'sm')}>
              Open map
            </Link>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <ShieldCheck size={15} aria-hidden="true" />
            Passenger reconciliation and a physical bus check are required after every trip.
            <Link to="/admin/safety" className="font-semibold text-teal hover:underline">
              Safety centre
            </Link>
          </div>
        </Card>

        <Card className="p-5">
          <SectionHeading
            eyebrow="Activity"
            title="Recent safety activity"
            description="Newest untriaged incidents and unread guardian alerts."
            actions={
              <Activity size={18} className="text-teal" aria-hidden="true" />
            }
          />

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
              <Spinner /> Loading activity…
            </div>
          ) : incidents.length === 0 && notifications.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck size={20} aria-hidden="true" />}
              title="All quiet"
              description="Open incidents and unread guardian alerts will appear here."
            />
          ) : (
            <div className="mt-4 space-y-4">
              {incidents.length > 0 && (
                <div>
                  <p className="ds-eyebrow mb-2">Open incidents</p>
                  <ul className="space-y-2">
                    {incidents.map((incident) => (
                      <li
                        key={`incident-${incident.id}`}
                        className="rounded-lg border border-[var(--border)] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-[var(--text)]">
                            {incident.incident_type.replaceAll('_', ' ')}
                          </p>
                          <StatusPill tone="red">open</StatusPill>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                          {incident.description}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {notifications.length > 0 && (
                <div>
                  <p className="ds-eyebrow mb-2">Unread guardian alerts</p>
                  <ul className="space-y-2">
                    {notifications.map((item) => (
                      <li
                        key={`notification-${item.id}`}
                        className="rounded-lg border border-[var(--border)] p-3"
                      >
                        <p className="line-clamp-2 text-xs text-[var(--text)]">{item.message}</p>
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          {formatTime(item.created_at)} · {item.student.first_name}{' '}
                          {item.student.last_name}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Link to="/admin/safety" className={buttonClasses('secondary', 'sm')}>
                  Safety centre
                </Link>
                <Link to="/admin/notifications" className={buttonClasses('ghost', 'sm')}>
                  All notifications
                </Link>
              </div>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
