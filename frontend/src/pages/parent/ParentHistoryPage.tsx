import { useEffect, useState } from 'react'
import { BusFront, Clock3, History, UserRound } from 'lucide-react'
import { Card, EmptyState, PageHeader, Spinner } from '../../components/ui'
import { SectionHeading } from '../../components/design/SectionHeading'
import { StatusPill } from '../../components/design/StatusPill'
import {
  describeReportsError,
  getChildrenHistory,
} from '../../services/reports'
import type { ChildrenHistory } from '../../types/reports'

function formatTime(value: string | null): string {
  if (!value) return '—'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

const stateTone: Record<
  'pending' | 'boarded' | 'exited',
  'amber' | 'teal' | 'green'
> = {
  pending: 'amber',
  boarded: 'teal',
  exited: 'green',
}

/** Guardian-scoped trip history for each linked child. */
export default function ParentHistoryPage() {
  const [history, setHistory] = useState<ChildrenHistory | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getChildrenHistory({ limit: 20 })
      .then((data) => {
        if (active) setHistory(data)
      })
      .catch((caught) => {
        if (active) setError(describeReportsError(caught))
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
      <PageHeader
        title="History"
        subtitle="Recent journeys for your children"
      />

      {error && (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-brand-red/10 px-4 py-3 text-xs font-medium text-brand-red"
        >
          {error}
        </p>
      )}

      {loading ? (
        <Card className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Spinner /> Loading journey history…
        </Card>
      ) : !history || history.children.length === 0 ? (
        <Card>
          <EmptyState
            icon={<History size={20} aria-hidden="true" />}
            title="No children linked yet"
            description="Ask the school office to link your guardian account to your children. Their journeys will then appear here."
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {history.children.map((child) => (
            <Card key={child.student.id} className="p-5">
              <SectionHeading
                eyebrow={child.student.class_name ?? 'Student'}
                title={`${child.student.first_name} ${child.student.last_name}`}
                description={`${child.student.student_code} · ${child.trips} recorded trip${
                  child.trips === 1 ? '' : 's'
                }`}
                actions={<UserRound size={18} className="text-teal" aria-hidden="true" />}
              />
              {child.items.length === 0 ? (
                <EmptyState
                  icon={<BusFront size={20} aria-hidden="true" />}
                  title="No journeys recorded"
                  description="Trips appear here once they are scheduled on your child's route."
                />
              ) : (
                <ul className="mt-4 space-y-2">
                  {child.items.map((entry) => (
                    <li
                      key={entry.trip_id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/30 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text)]">
                          {entry.route_name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {entry.bus_registration_number} ·{' '}
                          {formatTime(entry.scheduled_start)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill tone={stateTone[entry.state]} dot>
                          {entry.state}
                        </StatusPill>
                        <span className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                          <Clock3 size={12} aria-hidden="true" />
                          {entry.state === 'pending'
                            ? 'Awaiting boarding'
                            : `In ${formatTime(entry.boarded_at)} · Out ${formatTime(
                                entry.exited_at,
                              )}`}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
