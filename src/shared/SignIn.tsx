import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { claimRole, signIn, signOut, useEmail, type AuthState, type Role } from '@/shared/data/store'
import { ownerName } from '@/shared/people'
import { APP_NAME, FrontPage } from './FrontPage'

/* A field drawn on the page itself, so it takes the card's colour to stand out from it. */
const field = 'h-11 w-full rounded-lg border border-edge bg-card px-4 text-base font-normal text-ink focus-ring'
const labelClass = 'grid gap-2 text-label font-semibold text-ink-quiet'
/* Takes no room until there is something to say. */
const problemClass = 'text-summary text-ink empty:hidden'

function SignedInAs() {
  const email = useEmail()
  return (
    <p>
      Signed in as <b className="font-semibold text-ink">{email ?? 'this account'}</b>.
    </p>
  )
}

const CUT_OFF = 'Couldn’t sign in. Check the connection and try again.'

function SignInForm({ cutOff = false, deleted = false }: { cutOff?: boolean; deleted?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <FrontPage
      wordmark
      title={APP_NAME}
      intro={<p>{deleted ? 'Your account has been deleted.' : 'Plans, to-dos and money for the two of you.'}</p>}
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          setBusy(true)
          setProblem(null)
          signIn(email, password)
            .catch(() => CUT_OFF)
            .then((message) => {
              setProblem(message)
              setBusy(false)
            })
        }}
      >
        <label className={labelClass}>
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
        <label className={labelClass}>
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
        <p className={problemClass} role="alert">
          {problem ?? (cutOff && !busy ? CUT_OFF : null)}
        </p>
        <Button type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </FrontPage>
  )
}

/** Says, once, which person or the wall this account is. Only the role the household allowed it is offered. */
function ConfirmRole({ role, as }: { role: Role; as: 'phone' | 'wall' }) {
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
    <FrontPage
      title={as === 'wall' ? 'Wall screen' : 'Who are you?'}
      intro={
        <>
          <SignedInAs />
          <p>
            {isWall
              ? 'This account is set up to be the wall. It will only be able to look, and can never see Money.'
              : `This account is set up to be ${ownerName[role]}.`}{' '}
            It can’t be changed in the app.
          </p>
        </>
      }
    >
      <Button disabled={busy} onClick={claim}>
        {isWall ? 'Set up the wall' : `Yes, I’m ${ownerName[role]}`}
      </Button>
      <p className={problemClass} role="alert">
        {problem}
      </p>
      <Button variant="secondary" disabled={busy} onClick={() => void signOut()}>
        Not you? Sign out
      </Button>
    </FrontPage>
  )
}

/** Signed in with an account that can't be used here: not allowed a role yet, or meant for the other screen. */
function WrongAccount({ title, message }: { title: string; message: string }) {
  return (
    <FrontPage
      title={title}
      intro={
        <>
          <SignedInAs />
          <p>{message}</p>
        </>
      }
    >
      <Button onClick={() => void signOut()}>Sign out</Button>
    </FrontPage>
  )
}

/** The page for an account that isn't ready: sign-in, or first-time setup. */
export default function SignIn({
  auth,
  as,
}: {
  auth: Extract<AuthState, { status: 'signedOut' | 'needsRole' }>
  as: 'phone' | 'wall'
}) {
  if (auth.status === 'signedOut') return <SignInForm cutOff={auth.cutOff} deleted={auth.deleted} />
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
