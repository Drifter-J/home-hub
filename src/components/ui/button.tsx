import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
/* Ours: the app's own cn, which knows the text sizes in index.css. */
import { cn } from "@/lib/utils"

/* Ours: shadcn's variants and sizes are replaced by the component tiers in
   .claude/rules/tailwind.md and design/refresh.html. A button is always one of these. */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 border border-transparent whitespace-nowrap transition-[scale,opacity] duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-80 disabled:pointer-events-none disabled:opacity-50 motion-safe:active:scale-97 motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        /* The one main action of a screen or sheet, in the signed-in person's colour. */
        primary:
          "h-13 rounded-xl bg-me px-5 text-base font-bold text-primary-foreground",
        /* The alternative beside a primary: Settle up, Delete, Reset. */
        secondary:
          "h-13 rounded-xl border-input px-5 text-base font-bold text-foreground",
        /* Small choices: segment options, time chips, "Add a time". */
        tertiary:
          "h-11 rounded-lg bg-border px-4 text-summary font-semibold text-foreground",
        /* A text-only action inside a card or toast. */
        quiet: "h-11 rounded-lg px-3 text-summary font-semibold text-me",
      },
      size: {
        /* The height and corners its tier gives it. */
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
