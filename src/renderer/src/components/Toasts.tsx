import { X } from 'lucide-react'
import { Branch } from '@radix-ui/react-dismissable-layer'
import { useUi } from '@renderer/store/ui'
import { cn } from '@renderer/lib/utils'

export function Toasts(): React.JSX.Element {
  const toasts = useUi((s) => s.toasts)
  const dismiss = useUi((s) => s.dismissToast)
  const hold = useUi((s) => s.holdToast)
  return (
    // a Branch: clicks on a toast (its X) do not count as clicks outside an open dialog
    <Branch
      className="pointer-events-none fixed bottom-4 right-4 z-[200] flex w-96 flex-col gap-2"
      role="status"
      data-toasts
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          onMouseEnter={() => hold(t.id, true)}
          onMouseLeave={() => hold(t.id, false)}
          className={cn(
            'pointer-events-auto flex items-start gap-2 rounded-lg border px-3 py-2 text-sm shadow-xl',
            t.level === 'success' && 'border-emerald-700 bg-emerald-950 text-emerald-100',
            t.level === 'info' && 'border-sky-700 bg-sky-950 text-sky-100',
            t.level === 'warning' && 'border-amber-700 bg-amber-950 text-amber-100',
            t.level === 'error' && 'border-rose-700 bg-rose-950 text-rose-100'
          )}
        >
          <span className="flex-1">{t.message}</span>
          {t.level === 'error' && (
            <button
              type="button"
              onClick={() => {
                dismiss(t.id)
                useUi.getState().set({ reportOpen: true, reportPrefill: t.message })
              }}
              className="shrink-0 rounded border border-rose-600 px-1.5 text-xs hover:bg-rose-900"
              data-testid="toast-report"
            >
              Report
            </button>
          )}
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Dismiss"
            className="opacity-70 hover:opacity-100"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
    </Branch>
  )
}
