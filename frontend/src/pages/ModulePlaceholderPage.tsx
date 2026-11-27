import { Link } from 'react-router-dom'
import { Construction } from 'lucide-react'
import { Badge, buttonClasses, Card, EmptyState, PageHeader, Spinner } from '../components/ui'
import { useMeta } from '../hooks/useMeta'

interface ModulePlaceholderPageProps {
  moduleKey: string
  title: string
  homeTo: string
}

export default function ModulePlaceholderPage({
  moduleKey,
  title,
  homeTo,
}: ModulePlaceholderPageProps) {
  const meta = useMeta()
  const module = meta.kind === 'success' ? meta.data.modules.find((item) => item.key === moduleKey) : undefined

  return (
    <>
      <PageHeader
        title={title}
        subtitle="Module shell prepared for the implementation roadmap"
        actions={module ? <Badge tone={module.status === 'available' ? 'green' : 'amber'}>
          {module.status === 'available' ? 'AVAILABLE' : `PHASE ${module.phase}`}
        </Badge> : undefined}
      />

      <Card>
        {meta.kind === 'loading' ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
            <Spinner /> Checking module availability…
          </div>
        ) : meta.kind === 'error' ? (
          <EmptyState
            icon={<Construction size={20} aria-hidden="true" />}
            title="Could not contact backend"
            description={meta.message}
          >
            <button type="button" onClick={() => void meta.reload()} className={buttonClasses('secondary', 'sm')}>
              Try again
            </button>
          </EmptyState>
        ) : (
          <EmptyState
            icon={<Construction size={20} aria-hidden="true" />}
            title="This module is not implemented yet"
            description={
              module
                ? `The backend reports "${module.name}" as ${module.status}, scheduled for Phase ${module.phase}. Navigation and layout are ready; functionality is built in that phase.`
                : 'The backend has no availability record for this module.'
            }
          >
            <Link to={homeTo} className={buttonClasses('primary', 'sm')}>
              Back to home
            </Link>
          </EmptyState>
        )}
      </Card>
    </>
  )
}
