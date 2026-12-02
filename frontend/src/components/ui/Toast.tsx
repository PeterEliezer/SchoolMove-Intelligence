import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { CheckCircle2, Info, X } from 'lucide-react'

type Tone = 'info' | 'success'

interface ToastMessage {
  id: number
  message: string
  tone: Tone
}

interface ToastValue {
  notify: (message: string, tone?: Tone) => void
}

const ToastContext = createContext<ToastValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null)

  const notify = useCallback((message: string, tone: Tone = 'info') => {
    setToast({ id: Date.now(), message, tone })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-in fixed bottom-20 right-4 z-50 flex max-w-sm items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg sm:bottom-6 sm:right-6"
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-brand-green" aria-hidden="true" />
          ) : (
            <Info size={18} className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
          )}
          <p className="text-sm text-navy">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-auto text-slate-400 hover:text-navy"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useToast(): ToastValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}
