import { useEffect, useState, type FormEvent } from 'react'
import { Pencil, Trash2, Users } from 'lucide-react'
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
  createStudent,
  deleteStudent,
  describePeopleError,
  linkGuardian,
  listGuardians,
  listStudentGuardians,
  listStudents,
  unlinkGuardian,
  updateStudent,
} from '../../services/people'
import type {
  Guardian,
  GuardianLink,
  PersonStatus,
  Student,
  StudentInput,
} from '../../types/people'

const statuses: PersonStatus[] = ['active', 'inactive', 'suspended', 'archived']
const emptyForm: StudentInput = {
  student_code: '',
  first_name: '',
  last_name: '',
  class_name: '',
  date_of_birth: '',
  status: 'active',
}

/** Administrator CRUD screen for students, including guardian links. */
export default function AdminStudentsPage() {
  const { notify } = useToast()
  const [items, setItems] = useState<Student[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<PersonStatus | ''>('')
  const [filters, setFilters] = useState<{ q: string; status: PersonStatus | '' }>({
    q: '',
    status: '',
  })
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<StudentInput>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [links, setLinks] = useState<GuardianLink[]>([])
  const [allGuardians, setAllGuardians] = useState<Guardian[]>([])
  const [linkId, setLinkId] = useState('')
  const [relationship, setRelationship] = useState('')
  const [isPrimary, setIsPrimary] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listStudents({
        q: filters.q || undefined,
        status: filters.status || undefined,
        limit: 100,
      })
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
    // Filter state changes through the `filters` object set by the search form.
  }, [filters])

  const toggleLinks = async (studentId: number) => {
    if (expandedId === studentId) {
      setExpandedId(null)
      setLinks([])
      return
    }
    setExpandedId(studentId)
    setLinkId('')
    setRelationship('')
    setIsPrimary(false)
    try {
      const [studentLinks, guardianList] = await Promise.all([
        listStudentGuardians(studentId),
        listGuardians({ limit: 100 }),
      ])
      setLinks(studentLinks)
      setAllGuardians(guardianList.items)
    } catch (caught) {
      notify(describePeopleError(caught))
    }
  }

  const openForm = (student?: Student) => {
    setEditingId(student?.id ?? null)
    setForm(
      student
        ? {
            student_code: student.student_code,
            first_name: student.first_name,
            last_name: student.last_name,
            class_name: student.class_name ?? '',
            date_of_birth: student.date_of_birth ?? '',
            status: student.status,
          }
        : emptyForm,
    )
    setShowForm(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload: StudentInput = {
        student_code: form.student_code.trim(),
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        class_name: form.class_name?.trim() || null,
        date_of_birth: form.date_of_birth || null,
        status: form.status ?? 'active',
      }
      if (editingId !== null) {
        await updateStudent(editingId, payload)
        notify('Student updated.', 'success')
      } else {
        await createStudent(payload)
        notify('Student registered.', 'success')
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

  const handleDelete = async (student: Student) => {
    if (deleteId !== student.id) {
      setDeleteId(student.id)
      return
    }
    try {
      await deleteStudent(student.id)
      notify('Student deleted.', 'success')
      setDeleteId(null)
      if (expandedId === student.id) setExpandedId(null)
      await load()
    } catch (caught) {
      notify(describePeopleError(caught))
      setDeleteId(null)
    }
  }

  const handleLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (expandedId === null || !linkId) return
    try {
      await linkGuardian(expandedId, {
        guardian_id: Number(linkId),
        relationship_label: relationship.trim() || null,
        is_primary: isPrimary,
      })
      notify('Guardian linked.', 'success')
      setLinks(await listStudentGuardians(expandedId))
      setLinkId('')
      setRelationship('')
      setIsPrimary(false)
      await load()
    } catch (caught) {
      notify(describePeopleError(caught))
    }
  }

  const handleUnlink = async (guardianId: number) => {
    if (expandedId === null) return
    try {
      await unlinkGuardian(expandedId, guardianId)
      notify('Guardian unlinked.', 'success')
      setLinks(await listStudentGuardians(expandedId))
      await load()
    } catch (caught) {
      notify(describePeopleError(caught))
    }
  }

  return (
    <>
      <PageHeader
        title="Students"
        subtitle="Registered pupils and their transport guardian links"
        actions={
          <Button type="button" onClick={() => openForm()}>+ Register student</Button>
        }
      />

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-bold">
            {editingId === null ? 'Register student' : 'Edit student'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field
              label="Student code"
              id="student_code"
              required
              value={form.student_code}
              onChange={(event) => setForm({ ...form, student_code: event.target.value })}
            />
            <Field
              label="First name"
              id="first_name"
              required
              value={form.first_name}
              onChange={(event) => setForm({ ...form, first_name: event.target.value })}
            />
            <Field
              label="Last name"
              id="last_name"
              required
              value={form.last_name}
              onChange={(event) => setForm({ ...form, last_name: event.target.value })}
            />
            <Field
              label="Class"
              id="class_name"
              value={form.class_name ?? ''}
              onChange={(event) => setForm({ ...form, class_name: event.target.value })}
            />
            <Field
              label="Date of birth"
              id="date_of_birth"
              type="date"
              value={form.date_of_birth ?? ''}
              onChange={(event) => setForm({ ...form, date_of_birth: event.target.value })}
            />
            <label className="block" htmlFor="student_status">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Status</span>
              <select
                id="student_status"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
                value={form.status ?? 'active'}
                onChange={(event) =>
                  setForm({ ...form, status: event.target.value as PersonStatus })
                }
              >
                {statuses.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : null}
                {editingId === null ? 'Save student' : 'Save changes'}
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
            setFilters({ q: query.trim(), status })
          }}
          className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4"
          aria-label="Student filters"
        >
          <Field
            label="Search students"
            id="student_search"
            placeholder="Code or name"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-48"
          />
          <label className="block" htmlFor="student_filter_status">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Status</span>
            <select
              id="student_filter_status"
              className="mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/20"
              value={status}
              onChange={(event) => setStatus(event.target.value as PersonStatus | '')}
            >
              <option value="">All</option>
              {statuses.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="secondary">Apply filters</Button>
          <p className="ml-auto text-xs text-slate-500">{total} student{total === 1 ? '' : 's'}</p>
        </form>

        {error && (
          <p role="alert" className="px-5 py-3 text-xs font-medium text-brand-red">{error}</p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Spinner /> Loading students…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Users size={20} aria-hidden="true" />}
            title="No students found"
            description="Register a student or change the filters above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Code</th>
                  <th className="px-5 py-3 font-semibold">Name</th>
                  <th className="px-5 py-3 font-semibold">Class</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Guardians</th>
                  <th className="px-5 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((student) => (
                  <FragmentRow
                    key={student.id}
                    student={student}
                    expanded={expandedId === student.id}
                    links={links}
                    guardians={allGuardians}
                    linkId={linkId}
                    relationship={relationship}
                    isPrimary={isPrimary}
                    deletePending={deleteId === student.id}
                    onToggleLinks={() => void toggleLinks(student.id)}
                    onEdit={() => openForm(student)}
                    onDelete={() => void handleDelete(student)}
                    onCancelDelete={() => setDeleteId(null)}
                    onLinkIdChange={setLinkId}
                    onRelationshipChange={setRelationship}
                    onPrimaryChange={setIsPrimary}
                    onLink={(event) => void handleLink(event)}
                    onUnlink={(guardianId) => void handleUnlink(guardianId)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}

interface RowProps {
  student: Student
  expanded: boolean
  links: GuardianLink[]
  guardians: Guardian[]
  linkId: string
  relationship: string
  isPrimary: boolean
  deletePending: boolean
  onToggleLinks: () => void
  onEdit: () => void
  onDelete: () => void
  onCancelDelete: () => void
  onLinkIdChange: (value: string) => void
  onRelationshipChange: (value: string) => void
  onPrimaryChange: (value: boolean) => void
  onLink: (event: FormEvent<HTMLFormElement>) => void
  onUnlink: (guardianId: number) => void
}

function FragmentRow(props: RowProps) {
  const {
    student, expanded, links, guardians, linkId, relationship, isPrimary, deletePending,
    onToggleLinks, onEdit, onDelete, onCancelDelete, onLinkIdChange,
    onRelationshipChange, onPrimaryChange, onLink, onUnlink,
  } = props

  return (
    <>
      <tr>
        <td className="px-5 py-3 font-mono text-xs text-slate-500">{student.student_code}</td>
        <td className="px-5 py-3 font-medium">
          {student.first_name} {student.last_name}
        </td>
        <td className="px-5 py-3 text-slate-600">{student.class_name ?? '—'}</td>
        <td className="px-5 py-3">
          <Badge tone={student.status === 'active' ? 'green' : 'amber'}>{student.status}</Badge>
        </td>
        <td className="px-5 py-3">
          <Button type="button" size="sm" variant="secondary" onClick={onToggleLinks}>
            {expanded ? 'Hide' : `${student.guardians.length} guardian${student.guardians.length === 1 ? '' : 's'}`}
          </Button>
        </td>
        <td className="px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={onEdit}>
              <Pencil size={14} aria-hidden="true" /> Edit
            </Button>
            {deletePending ? (
              <>
                <Button type="button" size="sm" variant="danger" onClick={onDelete}>
                  Confirm delete
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={onCancelDelete}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button type="button" size="sm" variant="ghost" onClick={onDelete}>
                <Trash2 size={14} aria-hidden="true" /> Delete
              </Button>
            )}
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-slate-50">
          <td colSpan={6} className="px-5 py-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Guardian links</p>
            {links.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No guardians linked to this student.</p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-2">
                {links.map((link) => (
                  <li
                    key={link.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  >
                    <span className="font-semibold">{link.name}</span>
                    {link.is_primary && <Badge tone="teal">PRIMARY</Badge>}
                    {link.relationship_label && (
                      <span className="text-slate-500">{link.relationship_label}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => onUnlink(link.id)}
                      className="text-brand-red hover:underline"
                      aria-label={`Unlink ${link.name}`}
                    >
                      Unlink
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={onLink} className="mt-3 flex flex-wrap items-end gap-2">
              <label className="block" htmlFor={`guardian-select-${student.id}`}>
                <span className="text-xs font-semibold text-slate-600">Guardian</span>
                <select
                  id={`guardian-select-${student.id}`}
                  value={linkId}
                  onChange={(event) => onLinkIdChange(event.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-navy"
                  required
                >
                  <option value="">Select guardian</option>
                  {guardians.map((guardian) => (
                    <option key={guardian.id} value={guardian.id}>{guardian.name}</option>
                  ))}
                </select>
              </label>
              <Field
                label="Relationship"
                id={`relationship-${student.id}`}
                placeholder="e.g. mother"
                value={relationship}
                onChange={(event) => onRelationshipChange(event.target.value)}
                className="w-40"
              />
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={isPrimary}
                  onChange={(event) => onPrimaryChange(event.target.checked)}
                />
                Primary
              </label>
              <Button type="submit" size="sm" variant="secondary">Link guardian</Button>
            </form>
          </td>
        </tr>
      )}
    </>
  )
}
