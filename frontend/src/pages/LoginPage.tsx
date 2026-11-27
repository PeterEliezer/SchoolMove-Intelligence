import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, BusFront, LayoutDashboard, ShieldCheck, Users } from 'lucide-react'
import { AppLogo } from '../components/AppLogo'
import { DemoBanner } from '../components/DemoBanner'
import { Badge, Button, Card, Field, Spinner, useToast } from '../components/ui'
import { useAuthPreview, type PreviewRole } from '../features/auth/AuthPreviewContext'
import { useMeta } from '../hooks/useMeta'

const roles: { key: PreviewRole; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'admin', label: 'Administrator', icon: LayoutDashboard },
  { key: 'driver', label: 'Driver', icon: BusFront },
  { key: 'parent', label: 'Parent', icon: Users },
]

export default function LoginPage() {
  const [selectedRole, setSelectedRole] = useState<PreviewRole | null>(null)
  const [error, setError] = useState('')
  const { signInPreview } = useAuthPreview()
  const { notify } = useToast()
  const navigate = useNavigate()
  const meta = useMeta()

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedRole) {
      setError('Choose a role to preview.')
      return
    }
    setError('')
    signInPreview(selectedRole)
    notify('Preview mode started — no credentials were checked.', 'success')
    navigate(`/${selectedRole}`)
  }

  return (
    <div className="min-h-screen bg-canvas text-navy lg:grid lg:grid-cols-[1.1fr_1fr]">
      <section className="hidden flex-col justify-between bg-navy px-12 py-12 text-white lg:flex">
        <AppLogo />
        <div className="max-w-lg">
          <Badge tone="teal">TRANSPORT COMMAND CENTER</Badge>
          <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight">
            Every journey.
            <br />
            Every student.
            <br />
            Accounted for.
          </h1>
          <p className="mt-5 text-sm leading-relaxed text-slate-300">
            One shared platform for school administrators, bus drivers and parents — built around
            a single transport event system.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-4 border-t border-white/10 pt-6 text-xs text-slate-300">
            <div><p className="text-lg font-bold text-white">Admin</p>Fleet command</div>
            <div><p className="text-lg font-bold text-white">Driver</p>Safe trip control</div>
            <div><p className="text-lg font-bold text-white">Parent</p>Live child status</div>
          </div>
        </div>
        <p className="text-xs text-slate-400">Musanze District, Rwanda · Prototype build</p>
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md space-y-5">
          <div className="lg:hidden">
            <AppLogo />
          </div>
          <DemoBanner context="Login screen" />

          <Card className="p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Sign in</h2>
                <p className="mt-1 text-xs text-slate-500">Select a workspace to explore</p>
              </div>
              <ShieldCheck size={22} className="text-teal" aria-hidden="true" />
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Workspace
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Preview role">
                  {roles.map((role) => (
                    <button
                      key={role.key}
                      type="button"
                      role="radio"
                      aria-checked={selectedRole === role.key}
                      onClick={() => {
                        setSelectedRole(role.key)
                        setError('')
                      }}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-semibold transition ${
                        selectedRole === role.key
                          ? 'border-teal bg-teal/10 text-teal'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <role.icon size={18} aria-hidden="true" />
                      {role.label}
                    </button>
                  ))}
                </div>
              </div>

              <Field
                id="username"
                label="Username"
                autoComplete="off"
                placeholder="Not required in preview"
              />
              <Field
                id="password"
                label="Password"
                type="password"
                autoComplete="off"
                placeholder="Not required in preview"
                hint="Fields are inactive in this preview. Nothing is sent or stored."
              />

              {error && <p className="text-xs font-medium text-brand-red">{error}</p>}

              <Button type="submit" className="w-full">
                Continue in preview <ArrowRight size={16} aria-hidden="true" />
              </Button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-500">
              Real JWT login and role enforcement are implemented in Phase 3.
            </p>
          </Card>

          <div className="flex items-center justify-between text-xs text-slate-500">
            {meta.kind === 'loading' && (
              <span className="inline-flex items-center gap-2">
                <Spinner /> Contacting backend…
              </span>
            )}
            {meta.kind === 'success' && (
              <span>
                Backend phase {meta.data.phase} · {meta.data.phase_name}
              </span>
            )}
            {meta.kind === 'error' && <span className="text-brand-red">{meta.message}</span>}
            <Link to="/" className="font-semibold text-teal hover:underline">
              Foundation check
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
