import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Bell, MailCheck, Send, Users } from 'lucide-react'
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  Spinner,
  useToast,
} from '../../components/ui'
import { MetricCard } from '../../components/design/MetricCard'
import { SectionHeading } from '../../components/design/SectionHeading'
import { StatusPill } from '../../components/design/StatusPill'
import {
  createNotification,
  describeNotificationsError,
  listNotifications,
} from '../../services/notifications'
import { listStudents } from '../../services/people'
import { listTrips } from '../../services/trips'
import type {
  AppNotification,
  NotificationType,
} from '../../types/notifications'
import type { Student } from '../../types/people'
import type { Trip } from '../../types/trips'

const notificationTypes: NotificationType[] = [
  'incident',
  'delay',
  'trip_started',
  'trip_completed',
  'boarding',
  'exiting',
]

const notificationLabels: Record<NotificationType, string> = {
  boarding: 'Boarding',
  exiting: 'Exiting',
  trip_started: 'Trip started',
  delay: 'Delay',
  incident: 'Safety alert',
  trip_completed: 'Trip completed',
}

function formatTime(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

interface SelectFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}

function SelectField({ id, label, value, onChange, children }: SelectFieldProps) {
  return (
    <label className="block" htmlFor={id}>
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
        {label}
      </span>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
      >
        {children}
      </select>
    </label>
  )
}

/** Administrator notification centre: compose guardian alerts and audit delivery. */
export default function AdminNotificationsPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<AppNotification[]>([])
  const [total, setTotal] = useState(0)
  const [unread, setUnread] = useState(0)
  const [students, setStudents] = useState<Student[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [studentId, setStudentId] = useState('')
  const [notificationType, setNotificationType] = useState<NotificationType>('incident')
  const [message, setMessage] = useState('')
  const [tripId, setTripId] = useState('')
  const [sending, setSending] = useState(false)
  const [formKey, setFormKey] = useState(0)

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

  useEffect(() => {
    let active = true
    Promise.all([listStudents({ limit: 100 }), listTrips({ limit: 100 })])
      .then(([studentData, tripData]) => {
        if (!active) return
        setStudents(studentData.items)
        setTrips(tripData.items)
      })
      .catch(() => {
        if (active) notify('Could not load students and trips for composing alerts.')
      })
    return () => {
      active = false
    }
  }, [notify])

  const simulatedCount = useMemo(
    () => items.filter((item) => item.delivery_status === 'simulated').length,
    [items],
  )

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSending(true)
    try {
      const result = await createNotification({
        student_id: Number(studentId),
        notification_type: notificationType,
        message: message.trim(),
        trip_id: tripId ? Number(tripId) : null,
      })
      notify(
        `Alert queued for ${result.total} guardian${result.total === 1 ? '' : 's'}.`,
        'success',
      )
      setMessage('')
      setStudentId('')
      setTripId('')
      setFormKey((value) => value + 1)
      await load()
    } catch (caught) {
      notify(describeNotificationsError(caught))
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Compose guardian alerts and audit the in-app delivery log"
      />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          label="Visible alerts"
          value={total}
          caption="Matching the current filter"
          icon={Bell}
          tone="teal"
          loading={loading}
        />
        <MetricCard
          label="Unread"
          value={unread}
          caption="Not yet opened by guardians"
          icon={MailCheck}
          tone={unread > 0 ? 'amber' : 'green'}
          loading={loading}
        />
        <MetricCard
          label="Students reachable"
          value={students.length}
          caption="Linked to at least one guardian"
          icon={Users}
          tone="navy"
          loading={loading}
        />
        <MetricCard
          label="Simulated delivery"
          value={simulatedCount}
          caption="No SMS/e-mail provider is connected"
          icon={Send}
          tone="navy"
          loading={loading}
        />
      </div>

      {error && (
        <p
          role="alert"
          className="mb-3 rounded-xl bg-brand-red/10 px-4 py-3 text-xs font-medium text-brand-red"
        >
          {error}
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card className="p-5">
          <SectionHeading
            eyebrow="Compose"
            title="Send a guardian alert"
            description="A notification is stored for every guardian linked to the student. Delivery is simulated in-app only."
          />
          <form key={formKey} className="mt-4 space-y-4" onSubmit={submit}>
            <SelectField
              id="notification-student"
              label="Student"
              value={studentId}
              onChange={setStudentId}
            >
              <option value="">Choose a student</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.first_name} {student.last_name} · {student.student_code}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="notification-type"
              label="Alert type"
              value={notificationType}
              onChange={(value) => setNotificationType(value as NotificationType)}
            >
              {notificationTypes.map((type) => (
                <option key={type} value={type}>
                  {notificationLabels[type]}
                </option>
              ))}
            </SelectField>
            <SelectField id="notification-trip" label="Related trip (optional)" value={tripId} onChange={setTripId}>
              <option value="">No related trip</option>
              {trips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  Trip #{trip.id} · {trip.route.name} · {trip.bus.registration_number}
                </option>
              ))}
            </SelectField>
            <label className="block" htmlFor="notification-message">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Message
              </span>
              <textarea
                id="notification-message"
                required
                minLength={3}
                maxLength={1000}
                rows={4}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Explain the change clearly and calmly."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy placeholder:text-slate-400 focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
              />
            </label>
            <Button type="submit" disabled={sending || !studentId}>
              {sending ? <Spinner /> : <Send size={15} aria-hidden="true" />}
              Send alert
            </Button>
          </form>
        </Card>

        <Card className="p-5">
          <SectionHeading
            eyebrow="Delivery log"
            title="Notification history"
            description={`${total} record${total === 1 ? '' : 's'} · newest first`}
            actions={
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setUnreadOnly((value) => !value)}
              >
                {unreadOnly ? 'Show all' : 'Show unread only'}
              </Button>
            }
          />

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Spinner /> Loading notifications…
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Bell size={20} aria-hidden="true" />}
              title={unreadOnly ? 'No unread alerts' : 'No notifications yet'}
              description="Boarding, trip delays, incidents and manual messages appear here."
            />
          ) : (
            <ul className="mt-4 divide-y divide-[var(--border)]">
              {items.map((item) => (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text)]">
                        {notificationLabels[item.notification_type]} · {item.student.first_name}{' '}
                        {item.student.last_name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        To {item.guardian.name} · {formatTime(item.created_at)}
                      </p>
                    </div>
                    <StatusPill
                      tone={item.read_at ? 'neutral' : 'teal'}
                      dot
                    >
                      {item.read_at ? 'read' : 'unread'}
                    </StatusPill>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text)]">
                    {item.message}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span className="pill pill-neutral">{item.delivery_status}</span>
                    {item.trip && (
                      <span>
                        {item.trip.route_name} · {item.trip.bus_registration_number}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
