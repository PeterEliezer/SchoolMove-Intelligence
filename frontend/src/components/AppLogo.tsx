import { BusFront } from 'lucide-react'

export function AppLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy text-white">
        <BusFront size={22} aria-hidden="true" />
      </span>
      <div>
        <p className="text-sm font-bold tracking-tight sm:text-base">SchoolMove Intelligence</p>
        {!compact && (
          <p className="text-xs text-slate-500">Every journey. Every student. Accounted for.</p>
        )}
      </div>
    </div>
  )
}
