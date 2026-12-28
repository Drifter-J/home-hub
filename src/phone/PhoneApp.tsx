import { buttonVariants } from '@/components/ui/button'

/** Placeholder until step 2 of the plan. */
export default function PhoneApp() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6">
      <h1 className="text-3xl font-bold tracking-tight">Home hub</h1>
      <p className="text-muted-foreground">The phone app comes next. The wall test page is ready.</p>
      <a href="/wall" className={buttonVariants({ size: 'lg' })}>
        Open the wall test
      </a>
    </main>
  )
}
