import type { ReactNode } from 'react'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import type { Owner } from '@/shared/people'
import { ownerBg } from './styles'

export function BottomSheet({
  open,
  onClose,
  title,
  note,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  note?: string
  children: ReactNode
}) {
  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto max-h-[92dvh] max-w-md gap-4 overflow-y-auto rounded-t-3xl border-border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-base"
      >
        <div>
          <SheetTitle className="text-xl font-bold tracking-tight">{title}</SheetTitle>
          {note && <SheetDescription className="text-sm">{note}</SheetDescription>}
        </div>
        {children}
      </SheetContent>
    </Sheet>
  )
}

interface Choice<T extends string> {
  value: T
  label: string
  /** Fills with this person's colour when chosen. */
  owner?: Owner
}

export function Segmented<T extends string>({
  label,
  choices,
  value,
  onChange,
}: {
  label: string
  choices: Choice<T>[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-sm text-muted-foreground">{label}</legend>
      <div className="flex gap-1.5">
        {choices.map((choice) => {
          const chosen = choice.value === value
          return (
            <button
              key={choice.value}
              type="button"
              aria-pressed={chosen}
              onClick={() => onChange(choice.value)}
              className={cn(
                'min-h-11 flex-1 rounded-xl border border-input px-1 text-sm font-medium text-muted-foreground active:opacity-70',
                chosen && 'border-transparent font-semibold text-primary-foreground',
                chosen && (choice.owner ? ownerBg[choice.owner] : 'bg-primary'),
              )}
            >
              {choice.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm text-muted-foreground">
      {label}
      {children}
    </label>
  )
}

export function ScreenTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex min-h-11 items-center justify-between gap-3 pb-3">
      <h1 className="text-3xl font-bold tracking-tight">{children}</h1>
      {action}
    </header>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="py-6 text-muted-foreground">{children}</p>
