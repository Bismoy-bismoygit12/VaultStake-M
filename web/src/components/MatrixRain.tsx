import { useEffect, useRef } from 'react'
import { prefersReducedMotion, useTheme } from '../theme'

/** Soft drifting particles, tinted by the theme (--particle, else --accent). */
export function MatrixRain({ className = '' }: { className?: string }) {
  const { theme } = useTheme()
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const reduce = prefersReducedMotion()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w = 0, h = 0, raf = 0, visible = true

    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight
      canvas.width = w * dpr; canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize); ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    io.observe(canvas)

    let frame: () => void
    {
      const cs = getComputedStyle(document.documentElement)
      const col = cs.getPropertyValue('--particle').trim() || cs.getPropertyValue('--accent').trim() || '#ffe500'
      const pts = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, v: 0.0004 + Math.random() * 0.0012 }))
      frame = () => {
        ctx.clearRect(0, 0, w, h)
        for (const p of pts) {
          p.y -= p.v; if (p.y < -0.02) { p.y = 1.02; p.x = Math.random() }
          ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2)
          ctx.globalAlpha = 0.25 + p.r * 0.15; ctx.fillStyle = col; ctx.fill(); ctx.globalAlpha = 1
        }
      }
    }
    if (reduce) { for (let k = 0; k < 120; k++) frame() }
    else {
      let tick = 0
      const loop = () => { if (visible && tick++ % 2 === 0) frame(); raf = requestAnimationFrame(loop) }
      raf = requestAnimationFrame(loop)
    }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect() }
  }, [theme])

  return <canvas ref={ref} className={`rain ${className}`} aria-hidden="true" />
}
