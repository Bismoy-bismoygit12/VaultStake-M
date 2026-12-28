import { useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useLogin, useMe } from '../api'
import { Logo } from '../components/Logo'
import { ThemeSwitch } from '../components/ThemeSwitch'

export function AdminLoginPage() {
  const nav = useNavigate()
  const me = useMe()
  const login = useLogin()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => { if (me.data) nav({ to: '/admin/pages' }) }, [me.data, nav])

  return (
    <div className="admin-login">
      <div className="login-top"><Logo /><ThemeSwitch /></div>
      <form
        className="login-card"
        onSubmit={e => {
          e.preventDefault()
          login.mutate({ email, password }, { onSuccess: () => nav({ to: '/admin/pages' }), onError: () => setPassword('') })
        }}
      >
        <h1>Admin sign in</h1>
        <p className="muted">For the VaultStake team. Edit the site’s pages and the coins and tokens it lists.</p>
        <label className="field"><span>Email</span>
          <input type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
        </label>
        <label className="field"><span>Password</span>
          <input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        {login.error && <p className="form-error" role="alert">{login.error.message}</p>}
        <button className="btn btn-primary btn-block" disabled={login.isPending}>{login.isPending ? 'Signing in…' : 'Sign in'}</button>
        <p className="fine">Five failed attempts lock the account for 15 minutes.</p>
      </form>
    </div>
  )
}
