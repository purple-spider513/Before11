import { useState, type FormEvent } from 'react'
import { OWNER_EMAIL } from '../config/supabase-config.ts'
import { signIn } from '../supabase/auth.ts'
import { configMissing } from '../supabase/client.ts'
import { TitleStrip } from './desktop/WindowControls.tsx'
import { Collapse } from './parts/Collapse.tsx'
import styles from './SignIn.module.css'

const UNREACHABLE = "Can't reach the sign-in server. Check the Wi-Fi and try again."

function message(error: unknown): string {
  const err = error as { code?: string; status?: number; name?: string }
  if (configMissing || navigator.onLine === false) return UNREACHABLE
  if (err.status === 429 || err.code === 'over_request_rate_limit') return 'Too many tries. Wait a minute and try again.'
  if (err.status === 0 || err.name === 'AuthRetryableFetchError') return UNREACHABLE
  return 'Wrong email or password.'
}

export function SignIn() {
  const [email, setEmail] = useState(OWNER_EMAIL)
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setProblem('')
    try {
      await signIn(email, password)
    } catch (error) {
      setProblem(message(error))
      setBusy(false)
    }
  }

  return (
    <main className={styles.page}>
      <TitleStrip />
      <form className={styles.form} onSubmit={onSubmit}>
        <h1 className={styles.name}>Before11</h1>
        <div className={styles.line} aria-hidden="true">
          11 PM
        </div>
        <input
          className="field"
          type="email"
          autoComplete="username"
          placeholder="Email"
          aria-label="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="field"
          type="password"
          autoComplete="current-password"
          placeholder="Password"
          aria-label="Password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <Collapse open={problem !== ''}>
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        </Collapse>
      </form>
    </main>
  )
}
