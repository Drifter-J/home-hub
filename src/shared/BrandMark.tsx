import { cn } from '@/lib/utils'

/**
 * The app's mark: Meldee's circle and Jaye's, overlapping in the colour for both.
 * Give it a `label` where it stands for the app's name. Without one it is decoration, such as beside the name in words.
 */
export function BrandMark({ label, className }: { label?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 92 60"
      className={cn('h-15 w-23 shrink-0', className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <circle cx="30" cy="30" r="30" className="fill-meldee" />
      <circle cx="62" cy="30" r="30" className="fill-jaye" />
      {/* Where the two circles cross: an arc of each, between the two points they share. */}
      <path d="M46 4.623A30 30 0 0 1 46 55.377A30 30 0 0 1 46 4.623Z" className="fill-both" />
    </svg>
  )
}
