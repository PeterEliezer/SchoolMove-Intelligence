/**
 * Brand mark: a continuous route drawn as an "S" with a start node, a stop
 * node and an amber destination marker. It reads as movement and oversight
 * without repeating the bus illustration used elsewhere in the product.
 */
function LogoMark() {
  return (
    <svg
      viewBox="0 0 40 40"
      className="h-10 w-10 shrink-0"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="40" height="40" rx="12" fill="#101e35" />
      <rect
        x="0.75"
        y="0.75"
        width="38.5"
        height="38.5"
        rx="11.25"
        fill="none"
        stroke="#18b6a4"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <path
        d="M29 10.5H19.5a4.5 4.5 0 0 0 0 9h6a4.5 4.5 0 0 1 0 9H13"
        fill="none"
        stroke="#18b6a4"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="29" cy="10.5" r="2.1" fill="#ffffff" />
      <circle cx="20.5" cy="19.5" r="1.45" fill="#ffffff" fillOpacity="0.9" />
      <circle cx="13" cy="28.5" r="2.6" fill="#f4b942" />
      <circle cx="13" cy="28.5" r="1" fill="#101e35" />
    </svg>
  )
}

export function AppLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <LogoMark />
      <div>
        <p className="text-sm font-bold tracking-tight sm:text-base">SchoolMove Intelligence</p>
        {!compact && (
          <p className="text-xs text-slate-500">Every journey. Every student. Accounted for.</p>
        )}
      </div>
    </div>
  )
}
