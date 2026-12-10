import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, X } from 'lucide-react'
import { AppLogo } from '../components/AppLogo'
import { SimulationBanner } from '../components/SimulationBanner'
import { Badge, buttonClasses } from '../components/ui'
import { useToast } from '../components/ui'
import { adminNavGroups, adminNavItems } from '../config/navigation'
import { useAuth } from '../features/auth/AuthContext'
import { ThemeToggle } from '../features/theme/ThemeContext'

export function AdminLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { user, signOut } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const currentTitle =
    adminNavItems.find((item) => item.to === location.pathname)?.label ?? 'Overview'

  const handleSignOut = () => {
    signOut()
    notify('Signed out.', 'success')
    navigate('/login')
  }

  const navList = (
    <nav aria-label="Administrator navigation" className="space-y-6">
      {adminNavGroups.map((group) => (
        <div key={group.label}>
          <p className="px-3 text-[10px] font-bold tracking-widest text-slate-400">{group.label}</p>
          <ul className="mt-2 space-y-1">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-[background-color,color,transform] duration-200 ease-out active:scale-[0.98] ${
                      isActive
                        ? 'bg-teal/10 text-teal'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-navy'
                    }`
                  }
                >
                  <item.icon size={17} aria-hidden="true" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )

  return (
    <div className="min-h-screen bg-canvas text-navy lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-5 lg:flex">
        <div className="px-2">
          <AppLogo />
        </div>
        <div className="mt-6">
          <Badge tone="teal">ADMIN WORKSPACE</Badge>
        </div>
        <div className="mt-6 flex-1 overflow-y-auto">{navList}</div>
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-canvas px-3 py-2">
          <span className="text-xs font-semibold text-slate-500">Appearance</span>
          <ThemeToggle />
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className={`${buttonClasses('ghost', 'sm')} mt-2 w-full justify-start`}
        >
          <LogOut size={15} aria-hidden="true" /> Sign out
        </button>
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="animate-fade-in absolute inset-0 bg-navy/40"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="animate-drawer-in relative flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-slate-200 bg-white px-4 py-5">
            <div className="flex items-start justify-between gap-2">
              <AppLogo compact />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close navigation"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="mt-6 flex-1">{navList}</div>
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-canvas px-3 py-2">
              <span className="text-xs font-semibold text-slate-500">Appearance</span>
              <ThemeToggle />
            </div>
            <button type="button" onClick={handleSignOut} className={buttonClasses('secondary', 'sm')}>
              <LogOut size={15} aria-hidden="true" /> Sign out
            </button>
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open navigation"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
              Administrator
            </p>
            <h1 className="truncate text-base font-bold">{currentTitle}</h1>
          </div>
          <span className="hidden max-w-32 truncate text-xs text-slate-500 sm:inline">
            {user?.username}
          </span>
          <span className="hidden sm:inline-flex">
            <Badge tone="teal">SIGNED IN</Badge>
          </span>
          <ThemeToggle />
        </header>

        <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
          <SimulationBanner context="Administrator workspace shell" />
          <div key={location.pathname} className="animate-page-in space-y-5">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
