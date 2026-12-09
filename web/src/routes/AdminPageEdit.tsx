import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ApiError, useResetSection, useSaveSection } from '../api'
import { useContent } from '../cms/content'
import { pageById, PAGES, type Field, type Section } from '../cms/schema'

type Obj = Record<string, unknown>
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
// Key-order-independent compare: Postgres jsonb reorders object keys, so plain JSON.stringify would see false differences
const stable = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x))
const same = (a: unknown, b: unknown) => stable(a) === stable(b)
const PLACEHOLDERS = Object.keys(PAGES.find(p => p.id === 'settings')!.sections.find(s => s.id === 'protocol')!.defaults)

export function AdminPageEditPage() {
  const { pageId } = useParams({ from: '/admin-area/admin/pages/$pageId' })
  const page = pageById(pageId)
  const nav = useNavigate()
  const content = useContent()
  const [active, setActive] = useState(page?.sections[0]?.id ?? '')
  const [drafts, setDrafts] = useState<Record<string, Obj>>({})
  const [flash, setFlash] = useState('')

  // What is live now for each section: saved data over defaults
  const live = useMemo(() => {
    const out: Record<string, Obj> = {}
    for (const s of page?.sections ?? []) {
      const saved = content.data?.[pageId]?.[s.id]?.data ?? {}
      out[s.id] = { ...clone(s.defaults), visible: true, ...clone(saved) }
    }
    return out
  }, [content.data, page, pageId])

  // Start each draft from the live version, and refresh untouched ones when the live data changes
  const prevLive = useRef<Record<string, Obj>>({})
  useEffect(() => {
    const prev = prevLive.current // read now: the updater below runs later
    setDrafts(d => {
      const next = { ...d }
      for (const id of Object.keys(live)) if (!d[id] || same(d[id], prev[id])) next[id] = clone(live[id])
      return next
    })
    prevLive.current = live
  }, [live])

  if (!page) {
    return (
      <div className="empty-state">
        <h1>Page not found</h1>
        <p className="muted">There is no page called “{pageId}”.</p>
        <Link to="/admin/pages" className="btn btn-primary">Back to CMS</Link>
      </div>
    )
  }

  const dirty = (id: string) => !!drafts[id] && !same(drafts[id], live[id])
  const isEdited = (id: string) => !!content.data?.[pageId]?.[id]
  const say = (m: string) => { setFlash(m); setTimeout(() => setFlash(''), 2600) }
  const section = page.sections.find(s => s.id === active) ?? page.sections[0]

  return (
    <>
      <header className="admin-head">
        <div>
          <p className="crumbs"><Link to="/admin/pages">CMS</Link> <span aria-hidden="true">/</span> {page.label}</p>
          <h1>{page.label}</h1>
          <p className="muted">{page.help}</p>
        </div>
        <a className="btn btn-ghost" href={page.path} target="_blank" rel="noreferrer">View page</a>
      </header>
      {flash && <div className="toast" role="status">{flash}</div>}

      <div className="cms">
        <nav className="cms-nav" aria-label="Sections">
          {page.sections.map(s => {
            const hidden = (drafts[s.id] ?? live[s.id])?.visible === false
            return (
              <button key={s.id} className={`cms-nav-item ${s.id === section.id ? 'on' : ''}`} onClick={() => setActive(s.id)} aria-current={s.id === section.id}>
                <span>{s.label}</span>
                <span className="cms-flags">
                  {dirty(s.id) && <i className="flag-unsaved" title="Unsaved changes">Unsaved</i>}
                  {!dirty(s.id) && hidden && <i className="flag-hidden">Hidden</i>}
                  {!dirty(s.id) && !hidden && isEdited(s.id) && <i className="flag-edited">Edited</i>}
                </span>
              </button>
            )
          })}
        </nav>

        {drafts[section.id] && (
          <SectionEditor
            key={section.id}
            pageId={pageId}
            section={section}
            draft={drafts[section.id]}
            isDirty={!!dirty(section.id)}
            isEdited={isEdited(section.id)}
            onChange={d => setDrafts(x => ({ ...x, [section.id]: d }))}
            onDiscard={() => setDrafts(x => ({ ...x, [section.id]: clone(live[section.id]) }))}
            onSaved={m => say(m)}
            onAuthLost={() => nav({ to: '/admin' })}
          />
        )}
      </div>
    </>
  )
}

function SectionEditor({ pageId, section, draft, isDirty, isEdited, onChange, onDiscard, onSaved, onAuthLost }: {
  pageId: string; section: Section; draft: Obj; isDirty: boolean; isEdited: boolean
  onChange: (d: Obj) => void; onDiscard: () => void; onSaved: (m: string) => void; onAuthLost: () => void
}) {
  const save = useSaveSection()
  const reset = useResetSection()
  const [confirmReset, setConfirmReset] = useState(false)
  const err = save.error ?? reset.error
  useEffect(() => { if (err instanceof ApiError && err.status === 401) onAuthLost() }, [err, onAuthLost])

  return (
    <form
      className="cms-form glass"
      onSubmit={e => {
        e.preventDefault()
        save.mutate({ page: pageId, section: section.id, data: draft }, { onSuccess: () => onSaved(`${section.label} saved. It shows on the site within 15 seconds.`) })
      }}
    >
      <header className="cms-form-head">
        <div>
          <h2>{section.label}</h2>
          {section.help && <p className="muted">{section.help}</p>}
        </div>
        <label className="vis-toggle">
          <button
            type="button" className={`toggle ${draft.visible !== false ? 'on' : ''}`} role="switch" aria-checked={draft.visible !== false}
            onClick={() => onChange({ ...draft, visible: draft.visible === false })}
          ><span /></button>
          {draft.visible !== false ? 'Shown on the site' : 'Hidden from the site'}
        </label>
      </header>

      {section.fields.length === 0
        ? <p className="muted">This section has no text to edit. You can show or hide it.</p>
        : <div className="cms-fields">{section.fields.map(f => <FieldInput key={f.key} field={f} value={draft[f.key]} onChange={v => onChange({ ...draft, [f.key]: v })} />)}</div>}

      <details className="ph-help">
        <summary>Placeholders you can use in text</summary>
        <p className="muted">Write these in any text to show a figure from Site settings → Protocol figures. Add a format after a colon, like <code>{'{musdSupply:usd-compact}'}</code>. Formats: percent, compact, usd-compact, usd-price.</p>
        <p className="ph-list">{PLACEHOLDERS.map(p => <code key={p}>{`{${p}}`}</code>)}</p>
      </details>

      {err && !(err instanceof ApiError && err.status === 401) && <p className="form-error" role="alert">{err.message}</p>}

      <footer className="cms-foot">
        {isEdited && (confirmReset ? (
          <button type="button" className="btn btn-danger" disabled={reset.isPending}
            onClick={() => reset.mutate({ page: pageId, section: section.id }, { onSuccess: () => { setConfirmReset(false); onSaved(`${section.label} is back to the original text`) } })}>
            {reset.isPending ? 'Resetting…' : 'Yes, reset to original'}
          </button>
        ) : (
          <button type="button" className="btn btn-ghost danger-text" onClick={() => setConfirmReset(true)}>Reset to original</button>
        ))}
        <span className="grow" />
        {isDirty && <button type="button" className="btn btn-ghost" onClick={onDiscard}>Discard changes</button>}
        <button className="btn btn-primary" disabled={!isDirty || save.isPending}>{save.isPending ? 'Saving…' : 'Save section'}</button>
      </footer>
    </form>
  )
}

function emptyItem(fields: Field[]): Obj {
  const o: Obj = {}
  for (const f of fields) o[f.key] = f.type === 'list' ? [] : f.type === 'number' ? null : f.type === 'select' ? f.options[0] : ''
  return o
}

function FieldInput({ field, value, onChange }: { field: Field; value: unknown; onChange: (v: unknown) => void }) {
  const id = useId()
  if (field.type === 'list') return <ListInput field={field} value={Array.isArray(value) ? value as Obj[] : []} onChange={onChange} />
  return (
    <div className={`field ${field.type === 'textarea' ? 'span-2' : ''}`}>
      <label htmlFor={id}>{field.label}</label>
      {field.type === 'textarea' ? (
        <textarea id={id} rows={3} value={String(value ?? '')} onChange={e => onChange(e.target.value)} />
      ) : field.type === 'select' ? (
        <select id={id} value={String(value ?? '')} onChange={e => onChange(e.target.value)}>
          {field.options.map(o => <option key={o}>{o}</option>)}
        </select>
      ) : field.type === 'number' ? (
        <input id={id} type="number" step={field.step ?? 'any'} value={value == null ? '' : String(value)} onChange={e => onChange(e.target.value === '' ? null : +e.target.value)} />
      ) : (
        <input id={id} type="text" value={String(value ?? '')} onChange={e => onChange(e.target.value)} className={field.type === 'url' ? 'mono' : ''}
          placeholder={field.type === 'url' ? '/app/earn or https://…' : undefined} />
      )}
      {field.help && <small className="muted">{field.help}</small>}
    </div>
  )
}

function ListInput({ field, value, onChange }: { field: Extract<Field, { type: 'list' }>; value: Obj[]; onChange: (v: Obj[]) => void }) {
  const [open, setOpen] = useState<number | null>(null)
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= value.length) return
    const next = [...value];[next[i], next[j]] = [next[j], next[i]]
    onChange(next); setOpen(j)
  }
  const title = (it: Obj, i: number) => String(it.label || it.name || it.title || it.text || `${field.itemLabel} ${i + 1}`)
  const full = field.max != null && value.length >= field.max
  return (
    <fieldset className="list-field span-2">
      <legend>{field.label} <small className="muted">({value.length})</small></legend>
      {value.map((it, i) => (
        <div key={i} className={`list-item ${open === i ? 'open' : ''}`}>
          <div className="list-item-head">
            <button type="button" className="list-item-title" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
              <span className="chev-r" aria-hidden="true">›</span> {title(it, i)}
            </button>
            <span className="list-item-tools">
              <button type="button" className="icon-btn sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
              <button type="button" className="icon-btn sm" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="Move down">↓</button>
              <button type="button" className="icon-btn sm danger-text" onClick={() => { onChange(value.filter((_, k) => k !== i)); setOpen(null) }} aria-label={`Remove ${title(it, i)}`}>×</button>
            </span>
          </div>
          {open === i && (
            <div className="list-item-body">
              {field.fields.map(f => <FieldInput key={f.key} field={f} value={it[f.key]} onChange={v => onChange(value.map((x, k) => (k === i ? { ...x, [f.key]: v } : x)))} />)}
            </div>
          )}
        </div>
      ))}
      <button type="button" className="btn btn-ghost btn-sm" disabled={full} onClick={() => { onChange([...value, emptyItem(field.fields)]); setOpen(value.length) }}>
        + Add {field.itemLabel.toLowerCase()}
      </button>
      {full && <small className="muted"> Up to {field.max}.</small>}
    </fieldset>
  )
}
