import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { claimRole, signIn, signOut, useAuth, type Role } from '@/shared/data/store'

const field =
  'min-h-11 w-full rounded-xl border border-input bg-card px-3 text-base text-foreground outline-none focus-visible:border-ring'

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {children}
    </main>
  )
}

function SignInForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <Page title="Sign in">
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          setBusy(true)
          setProblem(null)
          void signIn(email, password).then((message) => {
            setProblem(message)
            setBusy(false)
          })
        }}
      >
        <label className="grid gap-1.5 text-sm text-muted-foreground">
          Email
          <input
            className={field}
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-sm text-muted-foreground">
          Password
          <input
            className={field}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <p className="min-h-6 text-sm" role="alert">
          {problem}
        </p>
        <Button type="submit" size="touch" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </Page>
  )
}

function ChooseRole({
  choices,
  title,
  note,
}: {
  choices: { role: Role; label: string }[]
  title: string
  note: string
}) {
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <Page title={title}>
      <p className="text-muted-foreground">{note}</p>
      {choices.map(({ role, label }) => (
        <Button
          key={role}
          size="touch"
          className="h-14 text-lg"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void claimRole(role).then((message) => {
              setProblem(message)
              setBusy(false)
            })
          }}
        >
          {label}
        </Button>
      ))}
      <p className="min-h-6 text-sm" role="alert">
        {problem}
      </p>
      <Button variant="outline" size="touch" onClick={() => void signOut()}>
        Sign out
      </Button>
    </Page>
  )
}

const PHONE_CHOICES: { role: Role; label: string }[] = [
  { role: 'meldee', label: 'Meldee' },
  { role: 'jaye', label: 'Jaye' },
]
const WALL_CHOICES: { role: Role; label: string }[] = [{ role: 'wall', label: 'Set this screen up as the wall' }]

/**
 * Shows sign-in and first-time setup when they are needed, and `children` once the account is ready.
 * In the offline-only version it shows `children` straight away.
 */
export function SignedIn({ as, children }: { as: 'phone' | 'wall'; children: ReactNode }) {
  const auth = useAuth()
  if (auth.status === 'local' || auth.status === 'ready') return children
  if (auth.status === 'loading') return null
  if (auth.status === 'signedOut') return <SignInForm />
  return as === 'wall' ? (
    <ChooseRole
      choices={WALL_CHOICES}
      title="Wall screen"
      note="This account will only be able to look. It can never see Money."
    />
  ) : (
    <ChooseRole
      choices={PHONE_CHOICES}
      title="Who are you?"
      note="You only choose once. It decides whose to-dos and money are yours."
    />
  )
}
