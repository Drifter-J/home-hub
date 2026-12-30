import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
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
        className="mx-auto max-h-[92dvh] max-w-md gap-4 overflow-y-auto rounded-t-3xl border-border-strong bg-card px-4 pt-2.5 pb-[max(1.75rem,env(safe-area-inset-bottom))] text-base shadow-sheet duration-300 ease-settle data-[side=bottom]:data-ending-style:translate-y-full data-[side=bottom]:data-starting-style:translate-y-full motion-reduce:transition-none"
      >
        <span aria-hidden="true" className="h-1 w-9 shrink-0 self-center rounded-full bg-input" />
        <div className="flex items-start justify-between gap-3">
          <div className="grid min-h-11 content-center gap-1">
            <SheetTitle className="text-sheet font-bold">{title}</SheetTitle>
            {note && <SheetDescription className="text-summary">{note}</SheetDescription>}
          </div>
          <SheetClose render={<Button variant="tertiary" size="icon" aria-label="Close" />}>
            <X aria-hidden="true" />
          </SheetClose>
        </div>
        {children}
      </SheetContent>
    </Sheet>
  )
}

interface Choice<T extends string> {
  value: T
  label: string
  /** Fills with this person's colour when chosen. Leave it out for a choice that isn't a person. */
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
    <fieldset className="grid min-w-0">
      <legend className="mb-1.5 text-label font-semibold text-muted-foreground">{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-border-strong bg-background p-1">
        {choices.map((choice) => {
          const chosen = choice.value === value
          return (
            <button
              key={choice.value}
              type="button"
              aria-pressed={chosen}
              onClick={() => onChange(choice.value)}
              className={cn(
                buttonVariants({ variant: 'tertiary' }),
                'min-w-0 bg-transparent px-1 text-muted-foreground',
                chosen && 'font-bold text-primary-foreground',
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
    <label className="grid gap-1.5 text-label font-semibold text-muted-foreground">
      {label}
      {children}
    </label>
  )
}

export function ScreenTitle({
  children,
  summary,
  action,
}: {
  children: ReactNode
  /** One line under the title that says what the screen holds today. */
  summary?: ReactNode
  action?: ReactNode
}) {
  return (
    <header className="flex min-h-11 items-center justify-between gap-3 px-1 pb-5">
      <div className="grid min-w-0 gap-1">
        <h1 className="text-title font-bold">{children}</h1>
        {summary ? <p className="text-summary text-muted-foreground">{summary}</p> : null}
      </div>
      {action}
    </header>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-3xl border border-border bg-card p-4 text-summary text-muted-foreground">{children}</p>
)
