import { Link } from '@tanstack/react-router'
import { useContent } from '../cms/content'
import { PAGES } from '../cms/schema'

const ago = (iso?: string) => {
  if (!iso) return null
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export function AdminPagesPage() {
  const { data, isPending, error } = useContent()
  return (
    <>
      <header className="admin-head">
        <div>
          <h1>CMS</h1>
          <p className="muted">Pick a page to edit its sections. Changes go live on the site within 15 seconds.</p>
        </div>
      </header>
      {error && <p className="form-error" role="alert">{error.message}</p>}
      <div className="page-list">
        {PAGES.map(p => {
          const saved = data?.[p.id] ?? {}
          const edited = Object.keys(saved).length
          const hidden = Object.values(saved).filter(s => s.data.visible === false).length
          const last = Object.values(saved).map(s => s.updatedAt).sort().at(-1)
          return (
            <Link key={p.id} to="/admin/pages/$pageId" params={{ pageId: p.id }} className="page-row">
              <span className="page-row-main">
                <strong>{p.label}</strong>
                <small className="muted">{p.help}</small>
              </span>
              <span className="page-row-meta">
                <span>{p.sections.length} section{p.sections.length === 1 ? '' : 's'}</span>
                {!isPending && (edited
                  ? <span className="tag tag-token">{edited} edited{hidden ? `, ${hidden} hidden` : ''}</span>
                  : <span className="tag">Default</span>)}
                {last && <small className="muted">Updated {ago(last)}</small>}
              </span>
              <span className="page-row-go" aria-hidden="true">›</span>
            </Link>
          )
        })}
      </div>
    </>
  )
}
