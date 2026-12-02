import type { ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white shadow-sm transition-[background-color,border-color,box-shadow] duration-300 ${className}`}
    >
      {children}
    </div>
  )
}
