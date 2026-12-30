import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
/* Ours: the app's own cn, which knows the text sizes in index.css. */
import { cn } from "@/lib/utils"

function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-all outline-none group-has-[:focus-visible]/field-label:border-transparent group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ink focus-visible:ring-3 focus-visible:ring-ink/50 aria-invalid:border-ink aria-invalid:ring-3 aria-invalid:ring-ink/20 data-[size=default]:h-7.5 data-[size=default]:w-12.5 data-[size=default]:p-0.5 data-[size=sm]:h-[14px] data-[size=sm]:w-[24px] dark:aria-invalid:border-ink/50 dark:aria-invalid:ring-ink/40 data-checked:bg-ink data-unchecked:bg-edge-strong dark:data-unchecked:bg-edge-strong/80 data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      {/* Ours: the default size is the 50 × 30 switch of design/refresh.html, with an off-white thumb while off. */}
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-full bg-ink data-checked:bg-page ring-0 transition-transform group-data-[size=default]/switch:size-6 group-data-[size=sm]/switch:size-3 group-data-[size=default]/switch:data-checked:translate-x-5 group-data-[size=sm]/switch:data-checked:translate-x-[calc(100%-2px)] dark:data-checked:bg-page group-data-[size=default]/switch:data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-unchecked:translate-x-0 dark:data-unchecked:bg-ink"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
