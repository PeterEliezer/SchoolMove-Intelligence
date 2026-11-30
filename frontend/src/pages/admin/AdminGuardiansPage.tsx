import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { Pencil, Trash2, UserRound } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Spinner,
  useToast,
} from '../../components/ui'
import {
  createGuardian,
  deleteGuardian,
  describePeopleError,
  listGuardians,
  updateGuardian,
} from '../../services/people'
import type { Guardian, GuardianInput } from '../../types/people'

const emptyForm: GuardianInput = { name: '', phone: '', email: '' }

/** Administrator CRUD screen for guardians and their linked students. */
export default function AdminGuardiansPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<Guardian[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState({ q: '' })
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<GuardianInput>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listGuardians({ q: filters.q || undefined, limit: 100 })
      setItems(data.items)
      setTotal(data.total)
    } catch (caught) {
      setError(describePeopleError(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [filters])

  const openForm = (guardian?: Guardian) => {
    setEditingId(guardian?.id ?? null)
    setForm(
      guardian
        ? { name: guardian.name, phone: guardian.phone, email: guardian.email ?? '' }
        : emptyForm,
    )
    setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload: GuardianInput = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email?.trim() || null,
      }
      if (editingId !== null) {
        await updateGuardian(editingId, payload)
        notify('Guardian updated.', 'success')
      } else {
        await createGuardian(payload)
        notify('Guardian registered.', 'success')
      }
      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm)
      await load()
    } catch (caught) {
      notify(describePeopleError(caught))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (guardian: Guardian) => {
    if (deleteId !== guardian.id) {
      setDeleteId(guardian.id)
      return
    }
    try {
      await deleteGuardian(guardian.id)
      notify('Guardian deleted.', 'success')
      setDeleteId(null)
      await load()
    } catch (caught) {
      notify(describePeopleError(caught))
      setDeleteId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Guardians"
        subtitle="Parents and guardians linked to students"
        actions={<Button type="button" onClick={() => openForm()}>+ Register guardian</Button>}
      />

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">
            {editingId === null ? 'Register guardian' : 'Edit guardian'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field
              label="Full name"
              id="guardian_name"
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <Field
              label="Phone"
              id="guardian_phone"
              required
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
            />
            <Field
              label="Email"
              id="guardian_email"
              type="email"
              value={form.email ?? ''}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                {editingId === null ? 'Save guardian' : 'Save changes'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowForm(false)
                  setEditingId(null)
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="overflow-hidden">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setFilters({ q: query.trim() })
          }}
          className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4"
          aria-label="Guardian filters"
        >
          <Field
            label="Search guardians"
            id="guardian_search"
            placeholder="Name or phone"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-48"
          />
          <Button type="submit" variant="secondary">Apply filters</Button>
          <p className="ml-auto text-xs text-slate-500">{total} guardian{total === 1 ? '' : 's'}</p>
        </form>

        {error && (
          <p role="alert" className="px-5 py-3 text-xs font-medium text-brand-red">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading guardians…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<UserRound size={20} aria-hidden="true" />}
            title="No guardians found"
            description="Register a guardian or change the filters above. Link them to students from the Students screen."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Name</th>
                  <th className="px-5 py-3 font-semibold">Phone</th>
                  <th className="px-5 py-3 font-semibold">Email</th>
                  <th className="px-5 py-3 font-semibold">Students</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((guardian) => (
                  <Fragment key={guardian.id}>
                    <tr>
                      <td className="px-5 py-3 font-medium">{guardian.name}</td>
                      <td className="px-5 py-3 text-slate-600">{guardian.phone}</td>
                      <td className="px-5 py-3 text-slate-600">{guardian.email ?? '—'}</td>
                      <td className="px-5 py-3">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setExpandedId((current) => current === guardian.id ? null : guardian.id)
                          }
                        >
                          {expandedId === guardian.id ? 'Hide' : `${guardian.students.length} linked`}
                        </Button>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button type="button" size="sm" variant="ghost" onClick={() => openForm(guardian)}>
                            <Pencil size={14} aria-hidden="true" /> Edit
                          </Button>
                          {deleteId === guardian.id ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                onClick={() => void handleDelete(guardian)}
                              >
                                Confirm delete
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => setDeleteId(null)}
                              >
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleDelete(guardian)}
                            >
                              <Trash2 size={14} aria-hidden="true" /> Delete
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expandedId === guardian.id && (
                      <tr className="bg-slate-50">
                        <td colSpan={5} className="px-5 py-4">
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Linked students
                          </p>
                          {guardian.students.length === 0 ? (
                            <p className="mt-2 text-xs text-slate-500">
                              No students linked yet — use the Students screen to add a link.
                            </p>
                          ) : (
                            <ul className="mt-2 flex flex-wrap gap-2">
                              {guardian.students.map((student) => (
                                <li
                                  key={student.id}
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                                >
                                  <span className="font-mono text-slate-500">{student.student_code}</span>{' '}
                                  {student.first_name} {student.last_name}
                                  <Badge tone={student.status === 'active' ? 'green' : 'amber'}>
                                    {student.status}
                                  </Badge>
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
