import { Link } from '@tanstack/react-router'
import { useSection } from '../cms/content'

const paras = (s: unknown) => String(s ?? '').split(/\n{2,}/).filter(Boolean)

export function AboutPage() {
  const a = useSection('about', 'about')
  return (
    <section className="page wrap prose-page">
      <h1>{String(a.title)}</h1>
      {paras(a.intro).map((p, i) => <p key={i}>{p}</p>)}
      <h2>A testnet demo</h2>
      {paras(a.testnet).map((p, i) => <p key={i}>{p}</p>)}
      <h2>Who runs it</h2>
      <p>{a.owner ? String(a.owner) : 'Run by the site’s owner. They can add their name here from Admin → Pages → About and terms.'}</p>
      {!!a.contact && <p>Contact: {/^https?:\/\//.test(String(a.contact)) ? <a href={String(a.contact)} rel="noreferrer">{String(a.contact)}</a> : /@/.test(String(a.contact)) ? <a href={`mailto:${String(a.contact)}`}>{String(a.contact)}</a> : String(a.contact)}</p>}
      <h2>Independent project</h2>
      {paras(a.independent).map((p, i) => <p key={i}>{p}</p>)}
      <p><Link to="/terms">Terms of use</Link></p>
    </section>
  )
}

export function TermsPage() {
  const t = useSection('about', 'terms')
  return (
    <section className="page wrap prose-page">
      <h1>{String(t.title)}</h1>
      {paras(t.body).map((p, i) => <p key={i}>{p}</p>)}
      <p><Link to="/about">About VaultStake</Link></p>
    </section>
  )
}
