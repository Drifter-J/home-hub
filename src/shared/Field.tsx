import { X } from 'lucide-react'
import { useId, useRef, type ComponentProps, type ReactNode, type RefObject } from 'react'
import { cn } from '@/lib/utils'

/**
 * A field with its name above it. The name is beside the field in the page and not round it, or the cross in the
 * field would be read out as part of its name. Give the field the same `id`.
 */
export const Field = ({ label, id, children }: { label: string; id: string; children: ReactNode }) => (
  <div className="grid gap-2">
    <label htmlFor={id} className="text-label font-semibold text-ink-quiet">
      {label}
    </label>
    {children}
  </div>
)

/**
 * The cross at the right of a field that empties it. `field` is the field's name. Draw it only while the field holds
 * something, after the field and inside the same `relative` box, and leave it room with `pr-11`. It goes once it is
 * pressed, so `onClear` also puts the focus back on the field.
 */
export const ClearButton = ({ field, onClear }: { field: string; onClear: () => void }) => (
  <button
    type="button"
    aria-label={`Clear ${field}`}
    onClick={onClear}
    className="absolute inset-y-0 right-0 grid size-11 place-content-center rounded-lg text-ink-quiet focus-ring-inside active:opacity-60"
  >
    <X aria-hidden="true" className="size-5" />
  </button>
)

/** A field to type words or an amount in, with its name above it and a cross that empties it. */
export function TextField({
  label,
  value,
  onChange,
  className,
  ref,
  ...props
}: Omit<ComponentProps<'input'>, 'id' | 'ref' | 'value' | 'onChange'> & {
  label: string
  value: string
  onChange: (value: string) => void
  /** For a screen that puts the focus on the field itself. */
  ref?: RefObject<HTMLInputElement | null> | undefined
}) {
  const id = useId()
  const ownRef = useRef<HTMLInputElement>(null)
  const input = ref ?? ownRef
  return (
    <Field label={label} id={id}>
      <div className="relative">
        <input
          {...props}
          id={id}
          ref={input}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn('font-semibold', className, 'pr-11')}
        />
        {value !== '' && (
          <ClearButton
            field={label}
            onClear={() => {
              onChange('')
              /* Straight away, so the phone's keyboard stays open for typing again. */
              input.current?.focus()
            }}
          />
        )}
      </div>
    </Field>
  )
}
