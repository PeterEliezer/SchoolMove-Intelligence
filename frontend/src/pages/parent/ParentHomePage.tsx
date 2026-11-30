import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, BusFront, MapPinned, Users } from 'lucide-react'
import { DemoBanner } from '../../components/DemoBanner'
import {
  Badge,
  buttonClasses,
  Card,
  EmptyState,
  PageHeader,
  Spinner,
} from '../../components/ui'
import { describePeopleError, listStudents } from '../../services/people'
import type { Student } from '../../types/people'

export default function ParentHomePage() {
  const [children, setChildren] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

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

  return (
    <>
      <PageHeader title="My children" subtitle="Transport status and alerts" />
      <DemoBanner context="Parent home screen" />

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
