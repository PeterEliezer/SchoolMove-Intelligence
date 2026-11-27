import { Link } from 'react-router-dom'
import { Bell, BusFront, MapPinned, Users } from 'lucide-react'
import { DemoBanner } from '../../components/DemoBanner'
import { Badge, buttonClasses, Card, EmptyState, PageHeader } from '../../components/ui'

export default function ParentHomePage() {
  return (
    <>
      <PageHeader title="My children" subtitle="Transport status and alerts" />
      <DemoBanner context="Parent home screen" />

      <Card>
        <EmptyState
          icon={<Users size={20} aria-hidden="true" />}
          title="No linked children yet"
          description="Student and guardian records are created in Phase 4. Parents will then only see children linked to their own account."
        >
          <Link to="/parent/children" className={buttonClasses('secondary', 'sm')}>
            View children module
          </Link>
        </EmptyState>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BusFront size={18} className="text-teal" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Transport status</h2>
          </div>
          <Badge tone="amber">UNAVAILABLE</Badge>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-slate-600">
          Statuses such as <strong>Awaiting pickup</strong>, <strong>Boarded</strong>,{' '}
          <strong>On the bus</strong> and <strong>Exited</strong> will be derived from real boarding
          and exiting records in Phase 9 — never from hardcoded text.
        </p>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/parent/map" className={buttonClasses('secondary', 'md')}>
          <MapPinned size={16} aria-hidden="true" /> Bus map
        </Link>
        <Link to="/parent/notifications" className={buttonClasses('secondary', 'md')}>
          <Bell size={16} aria-hidden="true" /> Alerts
        </Link>
      </div>
    </>
  )
}
