import { Activity, MapPinned, ShieldCheck } from 'lucide-react'
import { Badge, Card, EmptyState, PageHeader, Spinner } from '../../components/ui'
import { useMeta } from '../../hooks/useMeta'

const stats = [
  { label: 'Registered students', availableIn: 4 },
  { label: 'Buses in fleet', availableIn: 5 },
  { label: 'Active drivers', availableIn: 5 },
  { label: 'Active trips', availableIn: 7 },
  { label: 'Students on buses', availableIn: 9 },
  { label: 'Trips completed today', availableIn: 7 },
]

export default function AdminOverviewPage() {
  const meta = useMeta()

  return (
    <>
      <PageHeader
        title="Operations overview"
        subtitle="A single command center for the school's transportation operation"
        actions={
          meta.kind === 'success' ? (
            <Badge tone="teal">BACKEND PHASE {meta.data.phase}</Badge>
          ) : meta.kind === 'loading' ? (
            <Spinner />
          ) : (
            <Badge tone="red">BACKEND OFFLINE</Badge>
          )
        }
      />

      <section aria-label="Key figures" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((stat) => (
          <Card key={stat.label} className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {stat.label}
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-400">—</p>
            <p className="mt-1 text-xs text-slate-500">Connected in Phase {stat.availableIn}</p>
          </Card>
        ))}
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <MapPinned size={18} className="text-teal" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Live fleet map</h2>
            </div>
            <Badge tone="amber">PHASE 10</Badge>
          </div>
          <div className="bg-slate-50">
            <EmptyState
              icon={<MapPinned size={20} aria-hidden="true" />}
              title="Map unavailable in preview"
              description="Bus markers will use real or clearly labelled simulated GPS positions from Phase 10."
            />
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Activity size={18} className="text-teal" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Recent activity</h2>
            </div>
            <Badge tone="amber">PHASE 9</Badge>
          </div>
          <EmptyState
            icon={<Activity size={20} aria-hidden="true" />}
            title="No activity yet"
            description="Boarding, exiting, incidents and notifications appear here once event processing is built."
          />
        </Card>
      </div>

      <Card className="flex items-start gap-3 p-5">
        <ShieldCheck size={20} className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold">Safety-first design</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            The final system will never assume a student exited safely just because a trip ended.
            Passenger reconciliation and a physical bus inspection will be required.
          </p>
        </div>
      </Card>
    </>
  )
}
