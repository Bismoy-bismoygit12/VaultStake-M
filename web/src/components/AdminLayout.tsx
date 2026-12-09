import { Link, Outlet, useNavigate } from '@tanstack/react-router'
import { useLogout, useMe } from '../api'
import { Logo } from './Logo'
import { ThemeSwitch } from './ThemeSwitch'

export function AdminLayout() {
  const nav = useNavigate()
  const me = useMe()
  const logout = useLogout()
  return (
    <div className="admin">
      <aside className="admin-side">
        <Link to="/" className="brand"><Logo /></Link>
        <nav aria-label="Admin">
          <Link to="/admin/pages" activeProps={{ className: 'active' }}>CMS</Link>
          <Link to="/admin/assets" activeProps={{ className: 'active' }}>Coins and tokens</Link>
          <Link to="/admin/networks" activeProps={{ className: 'active' }}>Networks</Link>
          <Link to="/admin/vaults" activeProps={{ className: 'active' }}>Vaults</Link>
          <a aria-disabled="true" className="soon">Admins</a>
        </nav>
        <div className="admin-side-foot">
          {me.data && <small className="muted admin-email" title={me.data.email}>{me.data.email}</small>}
          <ThemeSwitch />
          <button
            className="btn btn-ghost btn-sm"
            disabled={logout.isPending}
            onClick={() => logout.mutate(undefined, { onSettled: () => nav({ to: '/admin' }) })}
          >Sign out</button>
        </div>
      </aside>
      <main className="admin-main"><Outlet /></main>
    </div>
  )
}
