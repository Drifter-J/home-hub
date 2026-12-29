import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { claimRole, signIn, signOut, useAuth, useEmail, type Role } from '@/shared/data/store'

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
          signIn(email, password)
            .catch(() => 'Couldn’t sign in. Check the connection and try again.')
            .then((message) => {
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

interface RoleChoice {
  role: Role
  label: string
  /** Asked before going ahead, because the choice can only be changed in the Supabase dashboard. */
  confirm: string
}

function ChooseRole({ choices, title, note }: { choices: RoleChoice[]; title: string; note: string }) {
  const email = useEmail()
  const [chosen, setChosen] = useState<RoleChoice | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const claim = (role: Role) => {
    setBusy(true)
    claimRole(role)
      .catch(() => 'Something went wrong. Try again.')
      .then((message) => {
        setProblem(message)
        setBusy(false)
        if (message) setChosen(null)
      })
  }

  return (
    <Page title={title}>
      <p className="text-muted-foreground">
        Signed in as <b className="text-foreground">{email ?? 'this account'}</b>. {note}
      </p>
      {chosen ? (
        <>
          <p>{chosen.confirm}</p>
          <Button size="touch" className="h-14 text-lg" disabled={busy} onClick={() => claim(chosen.role)}>
            Yes, that’s right
          </Button>
          <Button variant="outline" size="touch" disabled={busy} onClick={() => setChosen(null)}>
            Go back
          </Button>
        </>
      ) : (
        choices.map((choice) => (
          <Button key={choice.role} size="touch" className="h-14 text-lg" onClick={() => setChosen(choice)}>
            {choice.label}
          </Button>
        ))
      )}
      <p className="min-h-6 text-sm" role="alert">
        {problem}
      </p>
      {!chosen && (
        <Button variant="outline" size="touch" onClick={() => void signOut()}>
          Not you? Sign out
        </Button>
      )}
    </Page>
  )
}

const PHONE_CHOICES: RoleChoice[] = [
  {
    role: 'meldee',
    label: 'Meldee',
    confirm: 'This account will be Meldee from now on. It can’t be changed in the app.',
  },
  { role: 'jaye', label: 'Jaye', confirm: 'This account will be Jaye from now on. It can’t be changed in the app.' },
]
const WALL_CHOICES: RoleChoice[] = [
  {
    role: 'wall',
    label: 'Set this account up as the wall',
    confirm:
      'This account will only ever show the wall. It won’t be able to use the app as a person. Only do this with the account made for the wall, not your own.',
  },
]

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
      note="Use the account made for the wall. It will only be able to look, and can never see Money."
    />
  ) : (
    <ChooseRole choices={PHONE_CHOICES} title="Who are you?" note="Choose who you are. You only do this once." />
  )
}
