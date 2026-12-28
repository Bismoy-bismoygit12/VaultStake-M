import { Link } from '@tanstack/react-router'
export function NotFound() {
  return (
    <section className="page wrap empty-state">
      <h1>Page not found</h1>
      <p className="muted">That address doesn’t exist on VaultStake. Head back to the home page.</p>
      <Link to="/" className="cta-grad">Go to the home page</Link>
    </section>
  )
}
