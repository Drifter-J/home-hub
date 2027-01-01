import { Select as SelectPrimitive } from "@base-ui/react/select"
import { CheckIcon, ChevronDownIcon } from "lucide-react"
/* Ours: the app's own cn, which knows the text sizes in index.css. */
import { cn } from "@/lib/utils"

/* Ours: shadcn's groups, separators, labels and scroll buttons are left out until something needs them. */
const Select = SelectPrimitive.Root
const SelectValue = SelectPrimitive.Value

/* Ours: drawn as a level-2 field, 44px high. While its list is open it has an accent edge and its arrow turns. See .claude/rules/tailwind.md. */
function SelectTrigger({
  className,
  children,
  ...props
}: SelectPrimitive.Trigger.Props) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={cn(
        "flex h-11 w-full items-center gap-3 rounded-lg border border-edge bg-page px-4 text-left text-base font-medium text-ink focus-ring select-none active:opacity-80 data-popup-open:border-accent disabled:pointer-events-none disabled:opacity-50 data-placeholder:font-normal data-placeholder:text-ink-quiet *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:flex-1 *:data-[slot=select-value]:truncate",
        className
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon className="shrink-0 text-ink-quiet transition-transform duration-150 data-popup-open:rotate-180 data-popup-open:text-accent motion-reduce:transition-none">
        <ChevronDownIcon className="size-5" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

/* Ours: opens under its field, or above when there is no room, as wide as it is, and scrolls when the list is long.
   Solid, with an edge and no shadow: only the tab bar, toast and sheets cast one. */
function SelectContent({
  className,
  children,
  ...props
}: SelectPrimitive.Popup.Props) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        sideOffset={6}
        alignItemWithTrigger={false}
        /* Ours: above the toast (z-60), so a row of the list is never under it. */
        className="isolate z-[70]"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            "max-h-(--available-height) w-(--anchor-width) overflow-y-auto overscroll-contain rounded-xl border border-edge-strong bg-card p-1 text-ink transition-opacity duration-150 outline-none data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
            className
          )}
          {...props}
        >
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

/* Ours: 44px high, so it can be tapped. */
function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-lg px-3 text-base font-medium outline-none select-none data-disabled:text-ink-off data-highlighted:bg-fill",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="min-w-0 flex-1">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="shrink-0">
        <CheckIcon className="size-5" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

export { Select, SelectContent, SelectItem, SelectTrigger, SelectValue }
