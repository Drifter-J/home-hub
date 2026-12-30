import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
/* Ours: the app's own cn, which knows the text sizes in index.css. */
import { cn } from "@/lib/utils"

/* Ours: shadcn's variants and sizes are replaced by the component tiers in
   .claude/rules/tailwind.md and design/refresh.html. A button is always one of these, and every one is 44px high
   with 12px corners. How wide it is comes from where it sits: see ButtonRow in src/phone/parts.tsx. */
const buttonVariants = cva(
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent whitespace-nowrap transition-[scale,opacity] duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-ink/50 active:opacity-80 disabled:pointer-events-none disabled:opacity-50 motion-safe:active:scale-97 motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        /* The one main action of a screen or sheet, in the signed-in person's colour. */
        primary:
          "bg-accent px-5 text-base font-bold text-page",
        /* The alternative beside a primary: Settle up, Delete, Reset. */
        secondary:
          "border-edge-strong px-5 text-base font-bold text-ink",
        /* Small choices: segment options, time chips, "Add a time". */
        tertiary:
          "bg-fill px-4 text-summary font-semibold text-ink",
        /* A text-only action inside a card or toast. */
        quiet: "px-3 text-summary font-semibold text-accent",
      },
      size: {
        /* As wide as its words, or as the place it sits in. */
        tier: "",
        /* A 44px circle: `primary` when it is the screen's main action, otherwise `tertiary`. */
        icon: "size-11 rounded-full p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "tier",
    },
  }
)

function Button({
  className,
  variant = "primary",
  size = "tier",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
