import { Trash2, X } from 'lucide-react'
import { cva, type VariantProps } from 'class-variance-authority'
import { useEffect, useId, type ComponentProps, type ReactNode, type RefObject } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetBody, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { ownerName, type Owner, type Person } from '@/shared/people'
import { aboveKeyboard } from './aboveKeyboard'
import { keepPageStill } from './stillPage'
import { cardClass, ownerBadge, ownerSelected, selectedClass } from './styles'

/**
 * A sheet that slides up over the screen. Its cross, a swipe down and a tap on the dimmed screen behind it all close
 * it the same way, and nothing in it is saved. A swipe over something that scrolls scrolls that first. Mark a part
 * that takes its own swipes `data-base-ui-swipe-ignore`, as the time wheels are.
 */
export function BottomSheet({
  open,
  onClose,
  busy = false,
  title,
  note,
  initialFocus,
  children,
}: {
  open: boolean
  onClose: () => void
  /** Keeps it open whatever is tapped or swiped, while something that can't be stopped is under way. */
  busy?: boolean
  title: string
  note?: string
  /** What has the focus once the sheet is open. Without it, a tap leaves every field alone and no keyboard comes up. */
  initialFocus?: RefObject<HTMLElement | null> | undefined
  children: ReactNode
}) {
  useEffect(() => (open ? keepPageStill() : undefined), [open])
  return (
    /* Screens open their sheets themselves, so the only change asked for here is to close. */
    <Sheet open={open} onOpenChange={(_, asked) => (busy ? asked.cancel() : onClose())}>
      <SheetContent
        ref={aboveKeyboard}
        side="bottom"
        showCloseButton={false}
        initialFocus={initialFocus}
        /* Never taller than the screen less 88px at the top: the toast sits there while a sheet is open, and that
           is room for two lines of it. While the phone's keyboard is up, the sheet sits on it and the screen is what
           is left above it. */
        className="mx-auto max-h-[calc(var(--keyboard-room,100dvh)-5.5rem-env(safe-area-inset-top))] max-w-md gap-4 overflow-y-auto overscroll-contain rounded-t-3xl border-edge bg-card px-4 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] text-base shadow-sheet duration-300 ease-settle data-[side=bottom]:bottom-[var(--keyboard-rise,0px)] data-[side=bottom]:data-ending-style:translate-y-full data-[side=bottom]:data-starting-style:translate-y-full motion-reduce:transition-none"
      >
        <span aria-hidden="true" className="h-1 w-9 shrink-0 self-center rounded-full bg-edge-strong" />
        <div className="flex items-start justify-between gap-3">
          <div className="grid min-h-11 content-center gap-1">
            <SheetTitle className="text-sheet font-bold">{title}</SheetTitle>
            {note && <SheetDescription className="text-summary">{note}</SheetDescription>}
          </div>
          <SheetClose disabled={busy} render={<Button variant="tertiary" size="icon" aria-label="Close" />}>
            <X aria-hidden="true" />
          </SheetClose>
        </div>
        <SheetBody>{children}</SheetBody>
      </SheetContent>
    </Sheet>
  )
}

interface Choice<T extends string> {
  value: T
  label: string
  /** Takes this person's colour when chosen. Leave it out for a choice that isn't a person. */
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
      <legend className="mb-2 text-label font-semibold text-ink-quiet">{label}</legend>
      <div className="grid h-11 auto-cols-fr grid-flow-col gap-1 rounded-lg border border-edge bg-page p-0.75">
        {choices.map((choice) => {
          const chosen = choice.value === value
          return (
            <button
              key={choice.value}
              type="button"
              aria-pressed={chosen}
              onClick={() => onChange(choice.value)}
              className={cn(
                /* Drawn 36px high to sit inside the frame, but the frame's whole 44px can be tapped. */
                'relative min-w-0 rounded-md border border-transparent px-1 text-summary font-semibold whitespace-nowrap text-ink-quiet focus-ring after:absolute after:inset-x-0 after:-inset-y-1 active:opacity-80',
                chosen && (choice.owner ? ownerSelected[choice.owner] : selectedClass),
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

/**
 * Buttons side by side, each the same width whatever its words, so no screen decides how wide one is.
 * `chips` puts them closer together, for a row of small choices. A button on its own needs no row: it fills its card.
 */
export const ButtonRow = ({ chips = false, className, ...props }: ComponentProps<'div'> & { chips?: boolean }) => (
  <div
    className={cn('grid auto-cols-fr grid-flow-col *:min-w-0 *:px-1', chips ? 'gap-2' : 'gap-3', className)}
    {...props}
  />
)

/** A row of a well that is on or off: its words, and a switch at the end. */
export function SwitchRow({
  label,
  checked,
  onChange,
  className,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  className?: string
}) {
  const id = useId()
  return (
    <div className={cn('flex h-11 items-center justify-between', className)}>
      <span id={id}>{label}</span>
      <Switch aria-labelledby={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

/** A field that opens a list to pick one thing from. For two to four short choices, use `Segmented`: nothing is hidden. */
export function Dropdown<T extends string>({
  label,
  choices,
  value,
  onChange,
  disabled = false,
}: {
  label: string
  choices: { value: T; label: string; disabled?: boolean }[]
  /** Null until something is picked. */
  value: T | null
  onChange: (value: T) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="grid gap-2">
      <span id={id} className="text-label font-semibold text-ink-quiet">
        {label}
      </span>
      <Select
        items={choices}
        value={value}
        onValueChange={(picked) => picked !== null && onChange(picked)}
        disabled={disabled}
      >
        <SelectTrigger aria-labelledby={id}>
          <SelectValue data-slot="select-value" placeholder="Choose one" />
        </SelectTrigger>
        <SelectContent>
          {choices.map((choice) => (
            <SelectItem key={choice.value} value={choice.value} disabled={choice.disabled}>
              {choice.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function ScreenTitle({
  children,
  summary,
  action,
}: {
  children: ReactNode
  /** One line under the title that says what the screen holds today. */
  summary: ReactNode
  action?: ReactNode
}) {
  return (
    <header className="flex min-h-11 items-center justify-between gap-3 px-1 pb-6">
      <div className="grid min-w-0 gap-1">
        <h1 className="text-title font-bold">{children}</h1>
        <p className="text-summary text-ink-quiet">{summary}</p>
      </div>
      {action}
    </header>
  )
}

/** The round button in a screen's header: whose phone this is, and the way to Settings. */
export const AvatarLink = ({ me }: { me: Person }) => (
  <a
    href="#/more"
    aria-label={`Signed in as ${ownerName[me]}, open Settings`}
    className={cn(buttonVariants({ size: 'icon' }))}
  >
    {ownerName[me].charAt(0)}
  </a>
)

/** A level-1 surface: one step lighter than the page, with 24px corners, 16px padding and 12px between what it holds. */
export function Card({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn(cardClass, 'grid gap-3', className)} {...props} />
}

/** A screen's cards, one under another. */
export const CardStack = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-4">{children}</div>
)

/** The small grey name at the top of a card. */
export const CardTitle = ({ children }: { children: ReactNode }) => (
  <h2 className="text-label font-semibold text-ink-quiet">{children}</h2>
)

/** The name of a card of settings, in primary text. Its explanation goes under it at 13px. */
const CardHeading = ({ children }: { children: ReactNode }) => <h2 className="text-base font-semibold">{children}</h2>

/** The top of a card of settings: its name, a line that explains it close under, and a badge or button at the end. */
export const CardHeader = ({
  title,
  detail,
  live,
  children,
}: {
  title: string
  detail: ReactNode
  /** Read the detail out when it changes. */
  live?: boolean
  children?: ReactNode
}) => (
  <div className="grid gap-1">
    <div className="flex items-center justify-between gap-3">
      <CardHeading>{title}</CardHeading>
      {children}
    </div>
    <p className="text-label text-ink-quiet" aria-live={live ? 'polite' : undefined}>
      {detail}
    </p>
  </div>
)

/**
 * What a row of a card's list holds. Swiped left, it uncovers a button that deletes the row. The finger moves it by
 * scrolling, so no state follows it, and the keyboard and a screen reader reach the button without swiping.
 * It runs to the card's edges, over its padding, so the row slides under the edge.
 */
export const SwipeRow = ({
  name,
  onDelete,
  children,
}: {
  /** What would be deleted, for a screen reader: "Delete Groceries". */
  name: string
  onDelete: () => void
  children: ReactNode
}) => (
  <div className="-mx-4 flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overflow-y-hidden overscroll-x-contain">
    <div className="w-full shrink-0 snap-start px-4">{children}</div>
    <div className="flex shrink-0 snap-end items-center pr-4">
      <Button variant="tertiary" size="icon" aria-label={`Delete ${name}`} onClick={onDelete}>
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  </div>
)

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className={cn(cardClass, 'text-summary text-ink-quiet')}>{children}</p>
)

const badgeVariants = cva('inline-block shrink-0 rounded-md border-[1.5px] px-2 text-badge font-bold', {
  variants: {
    tone: {
      plain: 'border-edge-strong',
      quiet: 'border-edge-strong text-ink-quiet',
      /* A plain fact about a row, such as the day a to-do is due. */
      grey: 'border-edge bg-fill text-ink-quiet',
      /* One that should stand out without a colour of its own, such as Google Calendar needing a look. */
      solid: 'border-ink bg-ink text-page',
      /* One that should stand out and belongs to someone, such as a to-do that is late. */
      ...ownerBadge,
      /* Happening now, in the signed-in person's colour. */
      accent: 'border-accent bg-accent text-page',
      /* Orange and red are for trains and nothing else. */
      delay: 'border-delay bg-delay text-page',
      stop: 'border-stop bg-stop text-page',
    },
  },
})

/** A level-3 label for a state, such as "Now" or "Minor delays". Not tappable. An owner as its `tone` is their colour. */
export function Badge({
  tone,
  children,
}: {
  tone: NonNullable<VariantProps<typeof badgeVariants>['tone']>
  children: ReactNode
}) {
  return <span className={badgeVariants({ tone })}>{children}</span>
}

/** A grey shape that stands where something is still loading. Give it a size. */
export const Skeleton = ({ className }: { className: string }) => (
  <span aria-hidden="true" className={cn('block rounded-md bg-fill motion-safe:animate-pulse', className)} />
)
