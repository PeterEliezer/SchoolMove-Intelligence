import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  BusFront,
  CheckCircle2,
  Clock3,
  LogIn,
  LogOut,
  MailOpen,
} from 'lucide-react'
import { DemoBanner } from '../../components/DemoBanner'
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  Spinner,
  useToast,
} from '../../components/ui'
import { SectionHeading } from '../../components/design/SectionHeading'
import { StatusPill } from '../../components/design/StatusPill'
import {
  describeNotificationsError,
  listNotifications,
  markAllNotificationsRead,
  setNotificationRead,
} from '../../services/notifications'
import type {
  AppNotification,
  NotificationType,
} from '../../types/notifications'

const typeLabels: Record<NotificationType, string> = {
  boarding: 'Boarded the bus',
  exiting: 'Exited the bus',
  trip_started: 'Trip started',
  delay: 'Trip delayed',
  incident: 'Safety alert',
  trip_completed: 'Trip completed',
}

function typeIcon(type: NotificationType) {
  if (type === 'boarding') return LogIn
  if (type === 'exiting') return LogOut
  if (type === 'delay') return Clock3
  if (type === 'incident') return AlertTriangle
  if (type === 'trip_completed') return CheckCircle2
  return BusFront
}

function typeTone(type: NotificationType): 'teal' | 'amber' | 'red' | 'green' {
  if (type === 'incident') return 'red'
  if (type === 'delay') return 'amber'
  if (type === 'trip_completed') return 'green'
  return 'teal'
}

function formatTime(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

/** Guardian alert inbox with read state and honest simulated-delivery labelling. */
export default function ParentNotificationsPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<AppNotification[]>([])
  const [total, setTotal] = useState(0)
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [markingAll, setMarkingAll] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listNotifications({
        unread: unreadOnly ? true : undefined,
        limit: 100,
      })
      setItems(data.items)
      setTotal(data.total)
      setUnread(data.unread)
    } catch (caught) {
      setError(describeNotificationsError(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // Reload when the unread filter changes.
  }, [unreadOnly])

  const children = useMemo(() => {
    const seen = new Map<number, string>()
    items.forEach((item) => {
      seen.set(item.student.id, `${item.student.first_name} ${item.student.last_name}`)
    })
    return Array.from(seen.values())
  }, [items])

  const toggleRead = async (item: AppNotification) => {
    setBusyId(item.id)
    try {
      await setNotificationRead(item.id, item.read_at === null)
      await load()
    } catch (caught) {
      notify(describeNotificationsError(caught))
    } finally {
      setBusyId(null)
    }
  }

  const markAll = async () => {
    setMarkingAll(true)
    try {
      const result = await markAllNotificationsRead()
      notify(
        result.updated === 0
          ? 'Every alert was already read.'
          : `${result.updated} alert${result.updated === 1 ? '' : 's'} marked read.`,
        'success',
      )
      await load()
    } catch (caught) {
      notify(describeNotificationsError(caught))
    } finally {
      setMarkingAll(false)
    }
  }

  return (
    <>
      <PageHeader title="Alerts" subtitle="Journey updates for your children" />
      <DemoBanner context="Guardian alert inbox" />

      {error && (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-brand-red/10 px-4 py-3 text-xs font-medium text-brand-red"
        >
          {error}
        </p>
      )}

      <Card className="mb-4 p-5">
        <SectionHeading
          eyebrow="Inbox"
          title={unread > 0 ? `${unread} unread alert${unread === 1 ? '' : 's'}` : 'You are all caught up'}
          description={
            children.length > 0
              ? `Updates for ${children.join(', ')}.`
              : 'Boarding, trip and safety updates will appear here.'
          }
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setUnreadOnly((value) => !value)}
              >
                <Bell size={14} aria-hidden="true" />
                {unreadOnly ? 'Show all' : 'Unread only'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={markingAll || unread === 0}
                onClick={() => void markAll()}
              >
                {markingAll ? <Spinner /> : <MailOpen size={14} aria-hidden="true" />}
                Mark all read
              </Button>
            </div>
          }
        />
        <p className="mt-3 text-[11px] text-[var(--text-muted)]">
          Delivery is simulated in-app: no SMS, e-mail or push provider is connected
          in this prototype.
        </p>
      </Card>

      {loading ? (
        <Card className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
          <Spinner /> Loading alerts…
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Bell size={20} aria-hidden="true" />}
            title={unreadOnly ? 'No unread alerts' : 'No alerts yet'}
            description="When your child boards, exits, or a trip changes, the alert will appear here."
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const Icon = typeIcon(item.notification_type)
            return (
              <li key={item.id}>
                <Card
                  className={`p-4 ${item.read_at === null ? 'border-teal/40' : ''}`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        color: `var(--${typeTone(item.notification_type)})`,
                        backgroundColor: `var(--${typeTone(item.notification_type)}-wash)`,
                      }}
                    >
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill tone={typeTone(item.notification_type)}>
                          {typeLabels[item.notification_type]}
                        </StatusPill>
                        {item.read_at === null && (
                          <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--teal-ink)]">
                            New
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-[var(--text)]">
                        {item.message}
                      </p>
                      <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                        {item.student.first_name} {item.student.last_name} ·{' '}
                        {formatTime(item.created_at)}
                        {item.trip ? ` · ${item.trip.route_name}` : ''}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busyId === item.id}
                          onClick={() => void toggleRead(item)}
                        >
                          {item.read_at === null ? 'Mark read' : 'Mark unread'}
                        </Button>
                        <span className="text-[10px] uppercase tracking-wide text-[var(--text-subtle)]">
                          Delivery {item.delivery_status}
                        </span>
                      </div>
                    </div>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      {!loading && total > items.length && (
        <p className="mt-4 text-center text-xs text-[var(--text-muted)]">
          Showing the newest {items.length} of {total} alerts.
        </p>
      )}
    </>
  )
}
