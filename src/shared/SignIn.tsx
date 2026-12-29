import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { claimRole, signIn, signOut, useAuth, useEmail, type Role } from '@/shared/data/store'
import { ownerName } from '@/shared/people'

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

/** Says, once, which person or the wall this account is. Only the role the household allowed it is offered. */
function ConfirmRole({ role, as }: { role: Role; as: 'phone' | 'wall' }) {
  const email = useEmail()
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const isWall = role === 'wall'

  const claim = () => {
    setBusy(true)
    claimRole(role)
      .catch(() => 'Something went wrong. Try again.')
      .then((message) => {
        setProblem(message)
        setBusy(false)
      })
  }

  return (
    <Page title={as === 'wall' ? 'Wall screen' : 'Who are you?'}>
      <p className="text-muted-foreground">
        Signed in as <b className="text-foreground">{email ?? 'this account'}</b>.
      </p>
      <p>
        {isWall
          ? 'This account is set up to be the wall. It will only be able to look, and can never see Money.'
          : `This account is set up to be ${ownerName[role]}.`}{' '}
        It can’t be changed in the app.
      </p>
      <Button size="touch" className="h-14 text-lg" disabled={busy} onClick={claim}>
        {isWall ? 'Set up the wall' : `Yes, I’m ${ownerName[role]}`}
      </Button>
      <p className="min-h-6 text-sm" role="alert">
        {problem}
      </p>
      <Button variant="outline" size="touch" disabled={busy} onClick={() => void signOut()}>
        Not you? Sign out
      </Button>
    </Page>
  )
}

/** Signed in with an account that can't be used here: not allowed a role yet, or meant for the other screen. */
function WrongAccount({ title, message }: { title: string; message: string }) {
  const email = useEmail()
  return (
    <Page title={title}>
      <p className="text-muted-foreground">
        Signed in as <b className="text-foreground">{email ?? 'this account'}</b>.
      </p>
      <p>{message}</p>
      <Button variant="outline" size="touch" onClick={() => void signOut()}>
        Sign out
      </Button>
    </Page>
  )
}

/**
 * Shows sign-in and first-time setup when they are needed, and `children` once the account is ready.
 * In the offline-only version it shows `children` straight away.
 */
export function SignedIn({ as, children }: { as: 'phone' | 'wall'; children: ReactNode }) {
  const auth = useAuth()
  if (auth.status === 'local' || auth.status === 'ready') return children
  if (auth.status === 'loading') return null
  if (auth.status === 'signedOut') return <SignInForm />
  const { allowed } = auth
  if (!allowed)
    return (
      <WrongAccount
        title="Not set up yet"
        message="This account hasn’t been given a role yet. Whoever looks after the home hub needs to allow it one first."
      />
    )
  if (as === 'wall' && allowed !== 'wall')
    return (
      <WrongAccount
        title="Wall screen"
        message={`This is ${ownerName[allowed]}’s account. Sign in with the account made for the wall.`}
      />
    )
  if (as === 'phone' && allowed === 'wall')
    return (
      <WrongAccount
        title="This is the wall’s account"
        message="It can only be used on the wall screen. Sign in with your own account to use the app."
      />
    )
  return <ConfirmRole role={allowed} as={as} />
}
