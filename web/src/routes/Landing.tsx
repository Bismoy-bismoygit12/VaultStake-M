import { AssetStrip } from '../components/AssetStrip'
import { useState } from 'react'
import { ArrowButton } from '../components/ArrowButton'
import { ConvertArt, HeroArt, MetalCoin, ProductIcon, SpinningCoin } from '../components/Art'
import { MatrixRain } from '../components/MatrixRain'
import { CountUp, Reveal, ScrollWords } from '../motion'
import { CmsLink, fill, formatValue, toNumber, useProtocol, useSection, type Protocol } from '../cms/content'

type StatDef = { label: string; value: string | number; format?: string; suffix?: string; prefix?: string }
type CardDef = { icon: string; name: string; title: string; text: string; ctaLabel: string; ctaHref: string; stats?: StatDef[] }

function Stat({ s, p }: { s: StatDef; p: Protocol }) {
  const label = fill(s.label, p)
  return (
    <div className="stat">
      <span className="stat-label">{label} <i className="info" title={label}>i</i></span>
      <span className="stat-value">
        {s.prefix && <small className="pre">{fill(s.prefix, p)} </small>}
        {s.format === 'plain' ? fill(s.value, p) : <CountUp value={toNumber(s.value, p)} format={n => formatValue(n, s.format)} />}{s.suffix && <small> {fill(s.suffix, p)}</small>}
      </span>
    </div>
  )
}

const ICONS = ['dollar', 'stack', 'vault', 'bolt', 'sprout', 'moss', 'swap'] as const
type Icon = (typeof ICONS)[number]
const icon = (k: string): Icon => (ICONS as readonly string[]).includes(k) ? k as Icon : 'dollar'

function ProductCard({ c, p, wide, delay = 0 }: { c: CardDef; p: Protocol; wide?: boolean; delay?: number }) {
  return (
    <Reveal className={`p-card glass ${wide ? 'p-wide' : ''}`} delay={delay}>
      <div className="p-body">
        <h3 className="p-name"><ProductIcon kind={icon(c.icon)} /> {fill(c.name, p)}</h3>
        <p className="p-title">{fill(c.title, p)}</p>
        <p className="p-text">{fill(c.text, p)}</p>
        <div className="p-stats">{(c.stats ?? []).map((s, i) => <Stat key={i} s={s} p={p} />)}</div>
        <ArrowButton to={c.ctaHref} variant={wide ? 'solid' : 'glass'}>{fill(c.ctaLabel, p)}</ArrowButton>
      </div>
      {wide && (
        <div className="p-visual" aria-hidden="true">
          <MatrixRain className="p-rain" />
          <div className="big-coin-wrap"><MetalCoin><ProductIcon kind={icon(c.icon)} /></MetalCoin></div>
        </div>
      )}
    </Reveal>
  )
}

export function LandingPage() {
  const p = useProtocol()
  const hero = useSection('home', 'hero')
  const strip = useSection('home', 'assets')
  const products = useSection('home', 'products')
  const conv = useSection('home', 'convert')
  const moss = useSection('home', 'moss')
  const hl = useSection('home', 'highlights')
  const news = useSection('home', 'newsletter')
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const cards: CardDef[] = products.cards ?? []
  const [first, ...rest] = cards
  return (
    <>
      {hero.visible && (
        <section className="hero">
          <div className="hex-field" aria-hidden="true" />
          <MatrixRain className="hero-rain" />
          <div className="hero-glow" aria-hidden="true" />
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <h1 className="enter e1">{fill(hero.title, p)}</h1>
              <p className="hero-sub enter e2">{fill(hero.subPrefix, p)} <span className="accent-text">{fill(hero.subHighlight, p)}</span></p>
              <p className="hero-text enter e3">{fill(hero.text, p)}</p>
              {hero.ctaLabel && <div className="enter e4"><CmsLink href={hero.ctaHref} className="cta-grad">{fill(hero.ctaLabel, p)}</CmsLink></div>}
              <div className="hero-stats enter e5">
                {(hero.stats ?? []).map((s: StatDef, i: number) => <Stat key={i} s={s} p={p} />)}
              </div>
            </div>
            <HeroArt />
          </div>
        </section>
      )}

      {strip.visible && <AssetStrip />}

      {products.visible && (
        <section className="products">
          <div className="wrap">
            <ScrollWords key={products.title} text={fill(products.title, p)} className="section-title" />
            {first && <ProductCard wide c={first} p={p} />}
            {rest.length > 0 && (
              <div className="p-grid">
                {rest.map((c, i) => <ProductCard key={i} c={c} p={p} delay={i % 2 ? 80 : 0} />)}
              </div>
            )}
          </div>
        </section>
      )}

      {conv.visible && (
        <section className="convert-band">
          <div className="wrap convert-grid">
            <Reveal><ConvertArt /></Reveal>
            <Reveal className="convert-copy" delay={100}>
              <h2>{fill(conv.title, p)}</h2>
              <p>{fill(conv.text, p)}</p>
              <div className="p-stats">{(conv.stats ?? []).map((s: StatDef, i: number) => <Stat key={i} s={s} p={p} />)}</div>
              {conv.ctaLabel && <ArrowButton to={conv.ctaHref}>{fill(conv.ctaLabel, p)}</ArrowButton>}
              {conv.linkLabel && <CmsLink href={conv.linkHref} className="u-link">{fill(conv.linkLabel, p)}</CmsLink>}
            </Reveal>
          </div>
          <div className="slant" aria-hidden="true" />
        </section>
      )}

      {(moss.visible || hl.visible || news.visible) && (
        <section className="light-band">
          <div className="wrap">
            {moss.visible && (
              <Reveal className="moss-card">
                <div className="moss-copy">
                  <h2>{fill(moss.title, p)}</h2>
                  {moss.text1 && <p>{fill(moss.text1, p)}</p>}
                  {moss.text2 && <p>{fill(moss.text2, p)}</p>}
                  {moss.ctaLabel && <ArrowButton to={moss.ctaHref}>{fill(moss.ctaLabel, p)}</ArrowButton>}
                </div>
                <div className="moss-visual">
                  <SpinningCoin />
                  <div className="p-stats moss-stats">{(moss.stats ?? []).map((s: StatDef, i: number) => <Stat key={i} s={s} p={p} />)}</div>
                </div>
              </Reveal>
            )}

            {hl.visible && (
              <>
                <h2 className="center-title" id="highlights">{fill(hl.title, p)}</h2>
                <div className="art-grid">
                  {(hl.articles ?? []).map((a: { title: string; text: string; href: string; tag: string; date: string }, i: number) => (
                    <Reveal as="article" key={i} className="art-card" delay={(i % 3) * 90}>
                      <div className={`art-thumb t${i % 3}`} aria-hidden="true"><ProductIcon kind={(['stack', 'vault', 'dollar'] as const)[i % 3]} /></div>
                      <div className="art-body">
                        <h3><CmsLink href={a.href}>{fill(a.title, p)}</CmsLink></h3>
                        <p>{fill(a.text, p)}</p>
                        <span className="art-meta">{[a.tag, a.date].filter(Boolean).join(' • ')}</span>
                      </div>
                    </Reveal>
                  ))}
                </div>
              </>
            )}

            {news.visible && (
              <Reveal className="news glass-dark">
                <div>
                  <h2>{fill(news.title, p)}</h2>
                  <p>{fill(news.text, p)}</p>
                </div>
                {sent ? (
                  <p className="news-done" role="status">{fill(news.done, p)}</p>
                ) : (
                  <form className="news-form" onSubmit={e => { e.preventDefault(); setSent(true) }}>
                    <label className="sr" htmlFor="nl">Email address</label>
                    <input id="nl" type="email" required placeholder={news.placeholder} value={email} onChange={e => setEmail(e.target.value)} />
                    <button className="cta-grad">{fill(news.button, p)}</button>
                  </form>
                )}
              </Reveal>
            )}
          </div>
        </section>
      )}
    </>
  )
}
