import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { AppLogo } from '../components/AppLogo'
import { Badge, buttonClasses } from '../components/ui'
import { useToast } from '../components/ui'
import { useAuthPreview } from '../features/auth/AuthPreviewContext'
import type { MobileTab } from '../config/navigation'

interface MobileLayoutProps {
  role: 'driver' | 'parent'
  tabs: MobileTab[]
}

export function MobileLayout({ role, tabs }: MobileLayoutProps) {
  const { signOutPreview } = useAuthPreview()
  const { notify } = useToast()
  const navigate = useNavigate()

  const handleSignOut = () => {
    signOutPreview()
    notify('Preview session ended.', 'success')
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-canvas text-navy">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2">
          <AppLogo compact />
          <div className="flex items-center gap-2">
            <Badge tone="amber">{role === 'driver' ? 'DRIVER' : 'PARENT'}</Badge>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="End preview"
              className={`${buttonClasses('ghost', 'sm')} px-2`}
            >
              <LogOut size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-4 px-4 pb-28 pt-5">
        <Outlet />
      </main>

      <nav
        aria-label={role === 'driver' ? 'Driver navigation' : 'Parent navigation'}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid max-w-md" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold transition ${
                  isActive ? 'text-teal' : 'text-slate-500 hover:text-navy'
                }`
              }
            >
              <tab.icon size={19} aria-hidden="true" />
              {tab.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
