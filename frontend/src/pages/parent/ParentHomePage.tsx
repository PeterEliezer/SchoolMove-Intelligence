import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, MapPinned, Users } from 'lucide-react'
import { SimulationBanner } from '../../components/SimulationBanner'
import {
  Badge,
  buttonClasses,
  Card,
  EmptyState,
  PageHeader,
  Spinner,
} from '../../components/ui'
import { describePeopleError, listStudents } from '../../services/people'
import { listNotifications } from '../../services/notifications'
import type { Student } from '../../types/people'
import type { AppNotification } from '../../types/notifications'

export default function ParentHomePage() {
  const [children, setChildren] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [latestAlert, setLatestAlert] = useState<AppNotification | null>(null)
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    let active = true
    listStudents({ limit: 100 })
      .then((data) => {
        if (active) setChildren(data.items)
      })
      .catch((caught) => {
        if (active) setError(describePeopleError(caught))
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
    listNotifications({ limit: 1 })
      .then((data) => {
        if (!active) return
        setLatestAlert(data.items[0] ?? null)
        setUnread(data.unread)
      })
      .catch(() => {
        // The home screen still works without the supplementary alert card.
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <PageHeader title="My children" subtitle="Transport status and alerts" />
      <SimulationBanner context="Parent home screen" />

      <Card>
        {error ? (
          <p role="alert" className="px-5 py-4 text-xs font-medium text-brand-red">{error}</p>
        ) : loading ? (
          <EmptyState icon={<Spinner />} title="Loading children" description="Contacting the API…" />
        ) : children.length === 0 ? (
          <EmptyState
            icon={<Users size={20} aria-hidden="true" />}
            title="No linked children yet"
            description="An administrator must register a student and link your guardian account before they appear here."
          >
            <Link to="/parent/children" className={buttonClasses('secondary', 'sm')}>
              View children
            </Link>
          </EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {children.slice(0, 3).map((child) => (
              <li key={child.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div>
                  <p className="text-sm font-semibold">
                    {child.first_name} {child.last_name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <span className="font-mono">{child.student_code}</span>
                    {child.class_name ? ` · Class ${child.class_name}` : ''}
                  </p>
                </div>
                <Badge tone={child.status === 'active' ? 'green' : 'amber'}>{child.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell size={18} className="text-teal" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Latest alert</h2>
          </div>
          <Badge tone={unread > 0 ? 'amber' : 'green'}>
            {unread > 0 ? `${unread} UNREAD` : 'ALL READ'}
          </Badge>
        </div>
        {latestAlert ? (
          <>
            <p className="mt-3 text-xs leading-relaxed text-slate-600">{latestAlert.message}</p>
            <p className="mt-2 text-[11px] text-slate-500">
              {latestAlert.student.first_name} {latestAlert.student.last_name} ·{' '}
              {new Date(latestAlert.created_at).toLocaleString()}
            </p>
          </>
        ) : (
          <p className="mt-3 text-xs leading-relaxed text-slate-600">
            Boarding, trip and safety updates will appear here as soon as they are recorded.
            Delivery is simulated in-app while no SMS or push provider is connected.
          </p>
        )}
        <Link
          to="/parent/notifications"
          className={`${buttonClasses('secondary', 'sm')} mt-3`}
        >
          <Bell size={14} aria-hidden="true" /> Open alerts
        </Link>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/parent/children" className={buttonClasses('secondary', 'md')}>
          <Users size={16} aria-hidden="true" /> My children
        </Link>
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
