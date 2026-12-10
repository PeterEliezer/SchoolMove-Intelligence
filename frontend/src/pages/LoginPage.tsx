import { useState, type FormEvent } from 'react'
import { AxiosError } from 'axios'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { AppLogo } from '../components/AppLogo'
import { Badge, Button, Card, Field, Spinner, useToast } from '../components/ui'
import { useAuth } from '../features/auth/AuthContext'
import { ThemeToggle } from '../features/theme/ThemeContext'
import { useMeta } from '../hooks/useMeta'
import { describeApiError } from '../services/api'
import { appRoleFor } from '../types/auth'

export default function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const { signIn } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const meta = useMeta()

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const user = await signIn(username.trim(), password)
      notify(`Signed in as ${user.username}.`, 'success')
      navigate(`/${appRoleFor(user.role)}`)
    } catch (caught) {
      const message =
        caught instanceof AxiosError && caught.response?.status === 401
          ? 'Incorrect username or password.'
          : describeApiError(caught)
      setError(message)
    } finally {
      setSubmitting(false)
    }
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
            <div><p className="text-lg font-bold text-white">Parent</p>Journey updates</div>
          </div>
        </div>
        <p className="text-xs text-slate-400">Musanze District, Rwanda</p>
      </section>

      <section className="relative flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="absolute right-4 top-4 sm:right-8 sm:top-6">
          <ThemeToggle />
        </div>
        <div className="animate-page-in w-full max-w-md space-y-5">
          <div className="lg:hidden">
            <AppLogo />
          </div>

          <Card className="p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Sign in</h2>
                <p className="mt-1 text-xs text-slate-500">Use your SchoolMove account</p>
              </div>
              <ShieldCheck size={22} className="text-teal" aria-hidden="true" />
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <Field
                id="username"
                name="username"
                label="Username"
                autoComplete="username"
                placeholder="Your username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
              />
              <Field
                id="password"
                name="password"
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />

              {error && (
                <p role="alert" className="text-xs font-medium text-brand-red">
                  {error}
                </p>
              )}

              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? (
                  <>
                    <Spinner /> Signing in…
                  </>
                ) : (
                  <>
                    Sign in <ArrowRight size={16} aria-hidden="true" />
                  </>
                )}
              </Button>
            </form>
          </Card>

          <div className="flex items-center justify-between text-xs text-slate-500">
            {meta.kind === 'loading' && (
              <span className="inline-flex items-center gap-2">
                <Spinner /> Contacting service…
              </span>
            )}
            {meta.kind === 'success' && (
              <span>
                Service online · v{meta.data.version}
              </span>
            )}
            {meta.kind === 'error' && <span className="text-brand-red">{meta.message}</span>}
            <Link to="/" className="font-semibold text-teal hover:underline">
              System status
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
