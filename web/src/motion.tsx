import { useEffect, useRef, useState, type ElementType, type ReactNode, type CSSProperties } from 'react'
import { prefersReducedMotion } from './theme'

/** Adds `is-in` once the element scrolls into view; CSS does the rest. */
export function Reveal({ as: Tag = 'div', className = '', delay = 0, children, style }: {
  as?: ElementType; className?: string; delay?: number; children: ReactNode; style?: CSSProperties
}) {
  const ref = useRef<HTMLElement>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (prefersReducedMotion()) { setInView(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect() } }, { threshold: 0.15 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <Tag ref={ref} className={`reveal ${inView ? 'is-in' : ''} ${className}`} style={{ ...style, transitionDelay: `${delay}ms` }}>
      {children}
    </Tag>
  )
}

/** Counts up to `value` the first time it is seen. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [n, setN] = useState(prefersReducedMotion() ? value : 0)
  useEffect(() => {
    const el = ref.current
    if (!el || prefersReducedMotion()) { setN(value); return }
    let raf = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const start = performance.now()
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / 1200)
        setN(value * (1 - Math.pow(1 - p, 3)))
        if (p < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }, { threshold: 0.4 })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [value])
  return <span ref={ref}>{format(n)}</span>
}

/** Heading whose words light up one by one as it scrolls through the viewport. */
export function ScrollWords({ text, className = '' }: { text: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const words = text.split(' ')
  const [lit, setLit] = useState(prefersReducedMotion() ? words.length : 0)
  useEffect(() => {
    if (prefersReducedMotion()) return
    const onScroll = () => {
      const r = ref.current!.getBoundingClientRect()
      const vh = window.innerHeight
      const p = Math.min(1, Math.max(0, (vh * 0.9 - r.top) / (vh * 0.5)))
      setLit(Math.round(p * words.length))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [words.length])
  return (
    <h2 ref={ref} className={`scroll-words ${className}`} aria-label={text}>
      {words.map((w, i) => <span key={i} aria-hidden="true" className={i < lit ? 'lit' : ''}>{w} </span>)}
    </h2>
  )
}

// Pointer spotlight: cards and honeycomb fields light up under the cursor. One listener for the page;
// it writes the pointer position (relative to the element) into --mx / --my.
const SPOT = '.p-card, .art-card, .moss-card, .news, .stake-side, .widget, .t-wrap, .hex-field'
export function useSpotlight() {
  useEffect(() => {
    if (!matchMedia('(pointer: fine)').matches) return
    let last: HTMLElement[] = []
    const onMove = (e: PointerEvent) => {
      const hits = document.elementsFromPoint(e.clientX, e.clientY)
      const els = [...new Set(hits.map(h => (h as HTMLElement).closest?.(SPOT) as HTMLElement | null).filter(Boolean) as HTMLElement[])]
      for (const el of els) {
        const r = el.getBoundingClientRect()
        el.style.setProperty('--mx', `${e.clientX - r.left}px`)
        el.style.setProperty('--my', `${e.clientY - r.top}px`)
        el.classList.add('is-lit')
      }
      for (const el of last) if (!els.includes(el)) el.classList.remove('is-lit')
      last = els
    }
    addEventListener('pointermove', onMove, { passive: true })
    return () => { removeEventListener('pointermove', onMove); last.forEach(el => el.classList.remove('is-lit')) }
  }, [])
}
