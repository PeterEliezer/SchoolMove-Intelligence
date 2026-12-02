import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { Badge, Card, EmptyState, PageHeader, Spinner } from '../../components/ui'
import { listTransportAssignments } from '../../services/assignments'
import { listEnrollments } from '../../services/fingerprints'
import { describePeopleError, listStudents } from '../../services/people'
import type { Assignment } from '../../types/assignments'
import type { FingerprintEnrollment } from '../../types/fingerprints'
import type { Student } from '../../types/people'

/** Guardian-facing child list. The API only returns children linked to this account. */
export default function ParentChildrenPage() {
  const [children, setChildren] = useState<Student[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [enrollments, setEnrollments] = useState<FingerprintEnrollment[]>([])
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
    // The API scopes assignments to this guardian's children, exactly like the student list.
    void listTransportAssignments({ limit: 100 })
      .then((data) => {
        if (active) setAssignments(data.items.filter((item) => item.status === 'active'))
      })
      .catch(() => {
        // Assignment details are supplementary: never hide the children list because of them.
        if (active) setAssignments([])
      })
    void listEnrollments({ limit: 100 })
      .then((data) => {
        if (active) setEnrollments(data.items)
      })
      .catch(() => {
        // Enrolment metadata is supplementary: never hide the children list because of it.
        if (active) setEnrollments([])
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <PageHeader
        title="My children"
        subtitle="Only children linked to your guardian account are shown"
      />

      {error && (
        <Card className="p-4">
          <p role="alert" className="text-xs font-medium text-brand-red">{error}</p>
        </Card>
      )}

      {loading ? (
        <Card>
          <EmptyState icon={<Spinner />} title="Loading children" description="Contacting the API…" />
        </Card>
      ) : children.length === 0 && !error ? (
        <Card>
          <EmptyState
            icon={<Users size={20} aria-hidden="true" />}
            title="No linked children yet"
            description="An administrator must register your child and link your guardian profile. Ask the school office to check the guardian link on the student record."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {children.map((child) => {
            const assignment = assignments.find(
              (item) => item.student_id === child.id && item.status === 'active',
            )
            return (
              <Card key={child.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold">
                      {child.first_name} {child.last_name}
                    </h2>
                    <p className="mt-1 font-mono text-xs text-slate-500">{child.student_code}</p>
                  </div>
                  <Badge tone={child.status === 'active' ? 'green' : 'amber'}>{child.status}</Badge>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-slate-500">Class</dt>
                    <dd className="font-medium">{child.class_name ?? 'Not assigned'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Date of birth</dt>
                    <dd className="font-medium">{child.date_of_birth ?? 'Not recorded'}</dd>
                  </div>
                </dl>
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Guardians on record
                  </p>
                  {child.guardians.length === 0 ? (
                    <p className="mt-1 text-xs text-slate-500">No guardian links recorded.</p>
                  ) : (
                    <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                      {child.guardians.map((guardian) => (
                        <li key={guardian.id}>
                          {guardian.name}
                          {guardian.is_primary ? ' · primary' : ''}
                          {guardian.relationship_label ? ` · ${guardian.relationship_label}` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Transport assignment
                  </p>
                  {assignment ? (
                    <dl className="mt-1 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <dt className="text-slate-500">Route</dt>
                        <dd className="font-medium">{assignment.route.name}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Bus</dt>
                        <dd className="font-medium">
                          {assignment.bus ? assignment.bus.registration_number : 'Not assigned'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Pickup stop</dt>
                        <dd className="font-medium">
                          {assignment.pickup_stop ? assignment.pickup_stop.name : 'Not assigned'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Dropoff stop</dt>
                        <dd className="font-medium">
                          {assignment.dropoff_stop ? assignment.dropoff_stop.name : 'Not assigned'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Effective date</dt>
                        <dd className="font-medium">{assignment.effective_date}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Status</dt>
                        <dd>
                          <Badge tone={assignment.status === 'active' ? 'green' : 'amber'}>
                            {assignment.status}
                          </Badge>
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">No active transport assignment.</p>
                  )}
                </div>
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Fingerprint enrolment
                  </p>
                  {(() => {
                    const enrollment = enrollments.find((item) => item.student_id === child.id)
                    if (!enrollment) {
                      return (
                        <p className="mt-1 text-xs text-slate-500">
                          No fingerprint template enrolled for this child.
                        </p>
                      )
                    }
                    return (
                      <dl className="mt-1 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <dt className="text-slate-500">Status</dt>
                          <dd>
                            <Badge
                              tone={
                                enrollment.status === 'enrolled'
                                  ? 'green'
                                  : enrollment.status === 'pending'
                                    ? 'amber'
                                    : 'red'
                              }
                            >
                              {enrollment.status}
                            </Badge>
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Device</dt>
                          <dd className="font-medium">{enrollment.sensor_device_id ?? '—'}</dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-slate-500">Template ID</dt>
                          <dd className="font-mono">{enrollment.sensor_template_id}</dd>
                        </div>
                      </dl>
                    )
                  })()}
                  <p className="mt-2 text-[11px] text-slate-400">
                    Only sensor template metadata is shown — no fingerprint images are stored.
                  </p>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <p className="text-xs text-slate-500">
        Live transport status, bus location and trip alerts arrive with event processing and GPS in
        later phases.
      </p>
    </>
  )
}
