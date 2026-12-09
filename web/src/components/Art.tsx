import { useCallback, useId, useState, type ReactNode } from 'react'
import { Coin3D } from './Coin3D'

// Original illustrations for Mosswire, drawn in SVG and coloured from theme variables.

type Glyph = 'dollar' | 'moss' | 'leaf' | 'stack' | 'vault' | 'bolt' | 'sprout' | 'swap'

function GlyphPath({ g }: { g: Glyph }) {
  switch (g) {
    case 'dollar':
      return <path d="M60 30v60M72 42c-4-5-9-6-13-6-7 0-12 4-12 10 0 13 26 7 26 21 0 6-6 10-13 10-6 0-11-2-14-7" />
    case 'moss':
      return <path d="M38 80V42l22 20 22-20v38" />
    case 'leaf':
      return <path d="M40 82c0-26 14-42 42-44-2 28-18 42-42 44zM40 82l26-26" />
    default:
      return null
  }
}

export function Coin({ glyph, tone = 'a', className = '' }: { glyph: Glyph; tone?: 'a' | 'b' | 'c'; className?: string }) {
  const id = `c-${glyph}-${tone}`
  return (
    <svg className={`coin coin-${tone} ${className}`} viewBox="0 0 130 120" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-f`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: `var(--coin-${tone}1)` }} />
          <stop offset="1" style={{ stopColor: `var(--coin-${tone}2)` }} />
        </linearGradient>
      </defs>
      <ellipse cx="70" cy="60" rx="50" ry="54" style={{ fill: `var(--coin-${tone}e)` }} />
      <ellipse cx="60" cy="60" rx="50" ry="54" fill={`url(#${id}-f)`} />
      <ellipse cx="60" cy="60" rx="38" ry="42" className="coin-ring" />
      <g className="coin-glyph"><GlyphPath g={glyph} /></g>
    </svg>
  )
}

export function HeroArt() {
  // 3D orbit of coins; the flat illustration is the fallback while it loads or if WebGL is missing.
  const [mode, setMode] = useState<'loading' | 'gl' | 'css'>('loading')
  const ready = useCallback(() => setMode('gl'), [])
  const fail = useCallback(() => setMode('css'), [])
  return (
    <div className={`hero-art is-${mode}`} aria-hidden="true">
      <div className="hero-hex" />
      {mode !== 'css' && <Coin3D variant="orbit" onReady={ready} onFail={fail} />}
      <div className="hero-flat">
      <div className="slab slab-1" />
      <div className="slab slab-2"><div className="slab-grid" /></div>
      <Coin glyph="moss" tone="a" className="float f1 hc-1" />
      <Coin glyph="dollar" tone="b" className="float f2 hc-2" />
      <Coin glyph="leaf" tone="c" className="float f3 hc-3" />
      <span className="spark s1" /><span className="spark s2" /><span className="spark s3" />
      </div>
    </div>
  )
}

export function ConvertArt() {
  return (
    <div className="convert-art" aria-hidden="true">
      <div className="slab slab-c1" />
      <div className="slab slab-c2"><div className="slab-grid" /></div>
      <Coin glyph="dollar" tone="b" className="float f1 cc-1" />
      <Coin glyph="moss" tone="a" className="float f2 cc-2" />
      <svg className="swap-arc" viewBox="0 0 200 120"><path d="M20 90 C 60 10, 140 10, 180 70" /><path d="M170 52l12 20-22 4" /></svg>
    </div>
  )
}

export function ProductIcon({ kind }: { kind: Glyph }) {
  return (
    <span className={`p-icon p-${kind}`} aria-hidden="true">
      <svg viewBox="0 0 32 32">
        {kind === 'dollar' && <path d="M16 7v18M20 11c-1-1.5-2.5-2-4-2-2 0-3.5 1.2-3.5 3 0 4 8 2 8 6.5 0 1.8-1.8 3-4 3-1.8 0-3.3-.7-4.2-2" />}
        {kind === 'stack' && <path d="M7 11l9-4 9 4-9 4zM7 16l9 4 9-4M7 21l9 4 9-4" />}
        {kind === 'vault' && <><circle cx="16" cy="16" r="9" /><circle cx="16" cy="16" r="3" /><path d="M16 7v3M16 22v3M7 16h3M22 16h3" /></>}
        {kind === 'bolt' && <path d="M18 5l-9 13h7l-2 9 9-13h-7z" />}
        {kind === 'sprout' && <path d="M16 26V15M16 15c0-5-3-8-9-8 0 5 3 8 9 8zM16 18c0-4 3-7 9-7 0 4-3 7-9 7z" />}
        {kind === 'swap' && <path d="M8 12h15l-4-4M24 20H9l4 4" />}
        {kind === 'moss' && <path d="M8 24V9l8 8 8-8v15" />}
        {kind === 'leaf' && <path d="M9 24c0-9 5-14 15-15-1 10-6 15-15 15zM9 24l9-9" />}
      </svg>
    </span>
  )
}

// Circuit traces for the coin face: fixed (not random) so the design is identical on every render.
const TRACES = Array.from({ length: 28 }, (_, i) => {
  const a = (i / 28) * Math.PI * 2 + (i % 2 ? 0.05 : -0.05)
  const r0 = 42 + (i % 3) * 2, r1 = 51 + (i % 4) * 2, r2 = 63 - (i % 3) * 2
  const bend = (i % 2 ? 1 : -1) * 0.07
  const p = (r: number, t: number) => `${(100 + Math.cos(t) * r).toFixed(1)} ${(100 + Math.sin(t) * r).toFixed(1)}`
  return { d: `M${p(r0, a)} L${p(r1, a)} L${p(r2, a + bend)}`, end: p(r2, a + bend).split(' ').map(Number) }
})
const M_SHAPE = 'M70 132V70h17l13 20 13-20h17v62h-15V96l-15 22-15-22v36z'

/** Gold MOSS coin face: reeded rim, engraved legend, segmented ring, concentric engraving, circuit traces, embossed M. */
export function MossCoinFace({ legend = 'MOSSWIRE · STAKE · GOVERN · EARN · ' }: { legend?: string }) {
  const id = 'mf' + useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg className="moss-face" viewBox="0 0 200 200">
      <defs>
        <radialGradient id={`${id}g`} cx="35%" cy="28%" r="80%">
          <stop offset="0" stopColor="#fff6b8" /><stop offset="0.3" stopColor="#ffdf3d" /><stop offset="0.7" stopColor="#d9b000" /><stop offset="1" stopColor="#8f7000" />
        </radialGradient>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffbe0" /><stop offset="0.35" stopColor="#ffe14a" /><stop offset="0.7" stopColor="#e0b800" /><stop offset="1" stopColor="#a68200" />
        </linearGradient>
        <path id={`${id}t`} d="M100,100 m-80,0 a80,80 0 1,1 160,0 a80,80 0 1,1 -160,0" />
      </defs>
      <circle cx="100" cy="100" r="100" fill={`url(#${id}g)`} />
      <circle cx="100" cy="100" r="96.5" className="mf-reed" />
      <circle cx="100" cy="100" r="91" className="mf-groove" />
      <circle cx="100" cy="100" r="91.6" className="mf-hilite" />
      <text className="mf-legend"><textPath href={`#${id}t`} textLength="500">{legend.repeat(2)}</textPath></text>
      <circle cx="100" cy="100" r="70" className="mf-segments" />
      <circle cx="100" cy="100" r="64" className="mf-groove" />
      {[44, 47, 50, 53, 56, 59].map((r, i) => (
        <circle key={r} cx="100" cy="100" r={r} className="mf-engrave" strokeDasharray={`${18 + i * 7} ${3 + (i % 3) * 2}`} transform={`rotate(${i * 37} 100 100)`} />
      ))}
      <g className="mf-traces">
        {TRACES.map((t, i) => <g key={i}><path d={t.d} /><circle cx={t.end[0]} cy={t.end[1]} r="1.8" /></g>)}
      </g>
      <circle cx="100" cy="100" r="40" fill={`url(#${id}g)`} className="mf-plate" />
      <path d={M_SHAPE} transform="translate(100 100) scale(0.92) translate(-100 -101)" className="mf-m-shadow" />
      <path d={M_SHAPE} transform="translate(100 100) scale(0.92) translate(-101.5 -102.5)" className="mf-m-light" />
      <path d={M_SHAPE} transform="translate(100 100) scale(0.92) translate(-100 -101)" fill={`url(#${id}m)`} className="mf-m" />
    </svg>
  )
}

/** A 3D MOSS coin that turns on its axis and floats, built from CSS layers (faces + stacked edge). */
export function SpinningCoin() {
  const layers = 14
  // Real 3D (WebGL) when the device can do it; the CSS coin shows while it loads and if it can't.
  const [mode, setMode] = useState<'loading' | 'gl' | 'css'>('loading')
  const ready = useCallback(() => setMode('gl'), [])
  const fail = useCallback(() => setMode('css'), [])
  return (
    <div className={`spin-coin is-${mode}`} aria-hidden="true">
      <div className="spin-coin-glow" />
      {mode !== 'css' && <Coin3D onReady={ready} onFail={fail} />}
      <div className="spin-coin-bob">
        <div className="spin-coin-body">
          {Array.from({ length: layers }).map((_, i) => (
            <span key={i} className="spin-coin-edge" style={{ ['--z' as string]: `${(i - (layers - 1) / 2) * 1.5}px` }} />
          ))}
          {(['front', 'back'] as const).map(side => (
            <div key={side} className={`spin-coin-face ${side}`}>
              <MossCoinFace />
            </div>
          ))}
        </div>
      </div>
      <div className="spin-coin-shadow" />
      <span className="spin-coin-spark k1" /><span className="spin-coin-spark k2" /><span className="spin-coin-spark k3" /><span className="spin-coin-spark k4" />
    </div>
  )
}

/** Bimetallic silver coin with a gold centre: reeded rim, bevelled field, engraved legend, embossed emblem. Rocks in 3D. */
export function MetalCoin({ children, legend = 'MOSSWIRE · SAVINGS · DOLLAR · ' }: { children: ReactNode; legend?: string }) {
  const id = 'mc' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const layers = 14
  return (
    <div className="mcoin" aria-hidden="true">
      <div className="mcoin-halo" />
      <div className="mcoin-bob">
        <div className="mcoin-body">
          {Array.from({ length: layers }).map((_, i) => (
            <span key={i} className="mcoin-edge" style={{ ['--z' as string]: `${-i * 1.6}px` }} />
          ))}
          <div className="mcoin-face">
            <div className="mcoin-reed" />
            <div className="mcoin-field">
              <svg className="mcoin-legend" viewBox="0 0 200 200">
                <defs><path id={id} d="M100,100 m-76,0 a76,76 0 1,1 152,0 a76,76 0 1,1 -152,0" /></defs>
                <text><textPath href={`#${id}`} textLength="474">{legend.repeat(2)}</textPath></text>
              </svg>
              <div className="mcoin-ring" />
              <div className="mcoin-core">{children}</div>
            </div>
            <span className="mcoin-shine" />
          </div>
        </div>
      </div>
      <div className="mcoin-shadow" />
    </div>
  )
}
