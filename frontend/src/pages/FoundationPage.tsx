import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  ExternalLink,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react'
import { buttonClasses } from '../components/ui'
import { ThemeToggle } from '../features/theme/ThemeContext'
import { API_BASE_URL, describeApiError, getHealth } from '../services/api'
import type { HealthResponse } from '../types/health'

type LoadState =
  | { kind: 'loading' }
  | { kind: 'success'; data: HealthResponse }
  | { kind: 'error'; message: string }

const upcomingPhases = [
  'Role-based login for administrator, driver and parent',
  'Students, guardians, fleet, drivers, routes and stops',
  'Trip scheduling, passenger verification and GPS tracking',
  'Parent and driver mobile interfaces, safety center and reports',
]

export default function FoundationPage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' })

  const loadHealth = useCallback(async () => {
    setState({ kind: 'loading' })
    try {
      const data = await getHealth()
      setState({ kind: 'success', data })
    } catch (error) {
      setState({ kind: 'error', message: describeApiError(error) })
    }
  }, [])

  useEffect(() => {
    void loadHealth()
  }, [loadHealth])

  const isOnline = state.kind === 'success' && state.data.status === 'ok'

  return (
    <div className="min-h-screen bg-canvas text-navy">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-white">
              <ShieldCheck size={22} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold tracking-tight sm:text-base">
                SchoolMove Intelligence
              </p>
              <p className="text-xs text-slate-500">Every journey. Every student. Accounted for.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link to="/login" className={buttonClasses('secondary', 'sm')}>
              <span className="hidden sm:inline">Sign in to workspace</span>
              <span className="sm:hidden">Sign in</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="animate-page-in mx-auto max-w-5xl space-y-6 px-5 py-8 sm:px-8 sm:py-10">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                System foundation is ready
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                This screen verifies the React frontend, FastAPI backend and SQLite database are
                connected through the shared API. Role-based interfaces are built in later phases.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadHealth()}
              disabled={state.kind === 'loading'}
              className={buttonClasses('primary', 'md')}
            >
              <RefreshCw size={16} className={state.kind === 'loading' ? 'animate-spin' : ''} />
              {state.kind === 'loading' ? 'Checking…' : 'Check again'}
            </button>
          </div>

          <div
            className={`mt-6 flex items-start gap-3 rounded-xl border p-4 ${
              state.kind === 'loading'
                ? 'border-slate-200 bg-slate-50'
                : isOnline
                  ? 'border-brand-green/30 bg-brand-green/5'
                  : 'border-brand-red/30 bg-brand-red/5'
            }`}
            role="status"
            aria-live="polite"
          >
            {state.kind === 'loading' ? (
              <Activity size={20} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
            ) : isOnline ? (
              <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-brand-green" aria-hidden="true" />
            ) : (
              <AlertTriangle size={20} className="mt-0.5 shrink-0 text-brand-red" aria-hidden="true" />
            )}
            <div>
              <p className="text-sm font-semibold">
                {state.kind === 'loading'
                  ? 'Checking backend connection…'
                  : isOnline
                    ? 'Backend connected'
                    : 'Backend unavailable'}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {state.kind === 'loading'
                  ? `Contacting ${API_BASE_URL}`
                  : state.kind === 'error'
                    ? state.message
                    : `GET ${API_BASE_URL}/api/health responded successfully.`}
              </p>
            </div>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <InfoCard
            icon={<Server size={18} aria-hidden="true" />}
            label="Backend"
            value={state.kind === 'success' ? `v${state.data.version}` : 'Not reported'}
            detail="FastAPI + REST/JSON"
          />
          <InfoCard
            icon={<Database size={18} aria-hidden="true" />}
            label="Database"
            value={state.kind === 'success' ? state.data.database.backend.toUpperCase() : 'Not reported'}
            detail={state.kind === 'success' ? state.data.database.detail : 'SQLite3 via SQLAlchemy'}
          />
          <InfoCard
            icon={<ShieldCheck size={18} aria-hidden="true" />}
            label="Hardware"
            value="Not connected"
            detail="ESP32 integration comes in a later phase"
          />
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold">Built in the next phases</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {upcomingPhases.map((phase) => (
              <li key={phase} className="flex items-start gap-2 text-sm text-slate-600">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal" />
                {phase}
              </li>
            ))}
          </ul>
          <a
            href={`${API_BASE_URL}/docs`}
            target="_blank"
            rel="noreferrer"
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-teal hover:underline"
          >
            Open API documentation (Swagger)
            <ExternalLink size={15} aria-hidden="true" />
          </a>
        </section>
      </main>

      <footer className="mx-auto max-w-5xl px-5 pb-10 text-xs text-slate-500 sm:px-8">
        Prototype build · No real student data or biometric information is used in this phase.
      </footer>
    </div>
  )
}

interface InfoCardProps {
  icon: React.ReactNode
  label: string
  value: string
  detail: string
}

function InfoCard({ icon, label, value, detail }: InfoCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2 text-slate-500">
        {icon}
        <p className="text-xs font-semibold uppercase tracking-wide">{label}</p>
      </div>
      <p className="mt-3 text-lg font-bold">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  )
}
