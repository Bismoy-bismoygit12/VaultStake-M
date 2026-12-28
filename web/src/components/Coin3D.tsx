import { useEffect, useRef } from 'react'

// A real-time 3D MOSS coin (three.js, physically based metal). The coin face is drawn once as a
// height map (raised = light), and that map drives the bumps, the darker crevices and the shininess,
// so the M, the circuit traces and the lettering catch light like a struck coin.

const M_SHAPE = 'M70 132V70h17l13 20 13-20h17v62h-15V96l-15 22-15-22v36z'
const LEGEND = 'VAULTSTAKE · STAKE · GOVERN · EARN · '

function tracePaths() {
  return Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2 + (i % 2 ? 0.05 : -0.05)
    const r0 = 42 + (i % 3) * 2, r1 = 51 + (i % 4) * 2, r2 = 63 - (i % 3) * 2
    const bend = (i % 2 ? 1 : -1) * 0.07
    const p = (r: number, t: number) => [100 + Math.cos(t) * r, 100 + Math.sin(t) * r].map(n => n.toFixed(1))
    const e = p(r2, a + bend)
    return `<path d="M${p(r0, a).join(' ')} L${p(r1, a).join(' ')} L${e.join(' ')}"/><circle cx="${e[0]}" cy="${e[1]}" r="2.1" stroke="none" fill="rgb(160,160,160)"/>`
  }).join('')
}

function heightSvg(size: number) {
  const g = (v: number) => `rgb(${v},${v},${v})`
  const rings = [44, 47, 50, 53, 56, 59].map((r, i) =>
    `<circle cx="100" cy="100" r="${r}" stroke-dasharray="${18 + i * 7} ${3 + (i % 3) * 2}" transform="rotate(${i * 37} 100 100)"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 200 200" width="${size}" height="${size}">
  <defs><path id="t" d="M100,100 m-80,0 a80,80 0 1,1 160,0 a80,80 0 1,1 -160,0"/></defs>
  <rect width="200" height="200" fill="${g(150)}"/>
  <circle cx="100" cy="100" r="100" fill="${g(205)}"/>
  <circle cx="100" cy="100" r="98.6" fill="none" stroke="${g(160)}" stroke-width="2.6" stroke-dasharray="1.3 1.3"/>
  <circle cx="100" cy="100" r="92.5" fill="${g(70)}"/>
  <circle cx="100" cy="100" r="92.5" fill="none" stroke="${g(120)}" stroke-width="1.4"/>
  <text font-family="Arial Black, Arial, Helvetica, sans-serif" font-weight="900" font-size="11" letter-spacing="2.2" fill="${g(185)}"><textPath href="#t" xlink:href="#t" textLength="500">${LEGEND.repeat(2)}</textPath></text>
  <circle cx="100" cy="100" r="70" fill="none" stroke="${g(165)}" stroke-width="6.5" stroke-dasharray="5 2.4"/>
  <circle cx="100" cy="100" r="64.5" fill="none" stroke="${g(140)}" stroke-width="1.4"/>
  <g fill="none" stroke="${g(25)}" stroke-width="0.9">${rings}</g>
  <g fill="none" stroke="${g(160)}" stroke-width="1.7" stroke-linejoin="round">${tracePaths()}</g>
  <circle cx="100" cy="100" r="41" fill="${g(150)}"/>
  <circle cx="100" cy="100" r="38.5" fill="${g(110)}"/>
  <path d="${M_SHAPE}" transform="translate(100 100) scale(0.92) translate(-100 -101)" fill="${g(255)}"/>
</svg>`
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })
}

/** Height, colour and roughness canvases for the coin face. */
type Tint = [number, number, number]
const GOLD: Tint = [255, 196, 72], SILVER: Tint = [232, 234, 240]

async function faceMaps(size: number, tints: Tint[]) {
  const img = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(heightSvg(size)))
  const height = document.createElement('canvas')
  height.width = height.height = size
  const hc = height.getContext('2d')!
  hc.filter = `blur(${size / 600}px)` // soft bevels on every raised edge
  hc.drawImage(img, 0, 0)

  const src = hc.getImageData(0, 0, size, size)
  const rough = document.createElement('canvas')
  rough.width = rough.height = size
  const rd = rough.getContext('2d')!.createImageData(size, size)
  const colors = tints.map(() => { const cv = document.createElement('canvas'); cv.width = cv.height = size; return cv })
  const cds = colors.map(cv => cv.getContext('2d')!.createImageData(size, size))
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < src.data.length; i += 4) {
    const h = src.data[i] / 255
    const ao = 0.55 + 0.45 * Math.min(1, h * 1.25) // crevices darker, like grime in a real coin
    tints.forEach(([r, g, b], k) => { const d = cds[k].data; d[i] = r * ao; d[i + 1] = g * ao; d[i + 2] = b * ao; d[i + 3] = 255 })
    const r = Math.max(0.08, Math.min(0.75, 0.5 - 0.36 * h + (rnd() - 0.5) * 0.12)) // raised parts polished, field satin
    rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = r * 255; rd.data[i + 3] = 255
  }
  colors.forEach((cv, k) => cv.getContext('2d')!.putImageData(cds[k], 0, 0))
  rough.getContext('2d')!.putImageData(rd, 0, 0)
  return { height, colors, rough }
}

function reedingCanvas() {
  const c = document.createElement('canvas')
  c.width = 2048; c.height = 32
  const x = c.getContext('2d')!
  for (let i = 0; i < 2048; i++) { const v = 128 + 110 * Math.sin((i / 2048) * Math.PI * 2 * 220); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, 0, 1, 32) }
  return c
}

/**
 * single: one MOSS coin turning (Stake page, MOSS card).
 * orbit: the hero, a big MOSS coin with gold and silver coins circling it; leans toward the pointer
 * and the ring turns further as the page scrolls.
 */
export function Coin3D({ onReady, onFail, variant = 'single' }: { onReady: () => void; onFail: () => void; variant?: 'single' | 'orbit' }) {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let disposed = false
    let cleanup = () => {}
    ;(async () => {
      try {
        const THREE = await import('three')
        const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js')
        if (disposed || !host.current) return
        const el = host.current
        const orbit = variant === 'orbit'
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.05
        el.appendChild(renderer.domElement)

        const scene = new THREE.Scene()
        const pmrem = new THREE.PMREMGenerator(renderer)
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.03).texture
        scene.environment = envTex
        const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50)
        camera.position.set(0, 0, orbit ? 9.8 : 5.2)

        const key = new THREE.DirectionalLight(0xfff1d0, 2.4); key.position.set(-3, 4, 5); scene.add(key)
        const rim = new THREE.DirectionalLight(0xffffff, 1.2); rim.position.set(4, -2, -3); scene.add(rim)

        const maps = await faceMaps(orbit ? 1024 : 1024, orbit ? [GOLD, SILVER] : [GOLD])
        if (disposed) { renderer.dispose(); return }
        const textures: InstanceType<typeof THREE.Texture>[] = []
        const tex = (c: HTMLCanvasElement, srgb = false) => {
          const t = new THREE.CanvasTexture(c)
          if (srgb) t.colorSpace = THREE.SRGBColorSpace
          t.anisotropy = renderer.capabilities.getMaxAnisotropy()
          textures.push(t)
          return t
        }
        const roughTex = tex(maps.rough), bumpTex = tex(maps.height)
        const reed = tex(reedingCanvas()); reed.wrapS = THREE.RepeatWrapping
        const faceMat = (k: number) => new THREE.MeshPhysicalMaterial({
          map: tex(maps.colors[k], true), roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 6,
          metalness: 1, roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 1.25,
        })
        const sideMat = (color: number) => new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: 0.32, bumpMap: reed, bumpScale: 4, envMapIntensity: 1.2 })
        const mats = { gold: [faceMat(0), sideMat(0xd9a63a)], silver: orbit ? [faceMat(1), sideMat(0xc4c6cc)] : null }

        // Open tube for the reeded edge, plus two flat discs for the faces (the back one turned round,
        // so both sides read correctly).
        const T = 0.13
        const geo = new THREE.CylinderGeometry(1, 1, T, 180, 1, true)
        const disc = new THREE.CircleGeometry(1, 180)
        const makeCoin = ([face, side]: InstanceType<typeof THREE.Material>[]) => {
          const edge = new THREE.Mesh(geo, side); edge.rotation.x = Math.PI / 2
          const front = new THREE.Mesh(disc, face); front.position.z = T / 2
          const back = new THREE.Mesh(disc, face); back.position.z = -T / 2; back.rotation.y = Math.PI
          const g = new THREE.Group(); g.add(edge, front, back)
          return g
        }

        const spin = makeCoin(mats.gold)
        const float = new THREE.Group(); float.add(spin); scene.add(float)
        const ring = new THREE.Group()
        const small: { g: InstanceType<typeof THREE.Group>; speed: number }[] = []
        if (orbit) {
          const N = 7
          for (let i = 0; i < N; i++) {
            const g = makeCoin(i % 2 ? mats.silver! : mats.gold)
            const a = (i / N) * Math.PI * 2
            const s = 0.3 + (i % 3) * 0.05
            g.scale.setScalar(s)
            g.position.set(Math.cos(a) * 1.85, Math.sin(a * 2) * 0.12, Math.sin(a) * 1.85)
            ring.add(g)
            small.push({ g, speed: 0.6 + (i % 4) * 0.25 })
          }
          ring.rotation.set(0.38, 0, -0.22)
          float.add(ring)
        }

        const resize = () => {
          const w = el.clientWidth, h = el.clientHeight
          if (!w || !h) return
          renderer.setSize(w, h, false)
          camera.aspect = w / h
          camera.updateProjectionMatrix()
        }
        const ro = new ResizeObserver(resize); ro.observe(el); resize()

        // Pointer lean + scroll turn (hero only)
        const aim = { x: 0, y: 0 }, lean = { x: 0, y: 0 }
        const onMove = (e: PointerEvent) => { aim.x = (e.clientX / innerWidth) * 2 - 1; aim.y = (e.clientY / innerHeight) * 2 - 1 }
        if (orbit) addEventListener('pointermove', onMove, { passive: true })

        const still = matchMedia('(prefers-reduced-motion: reduce)').matches
        let visible = true, raf = 0
        const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) loop() })
        io.observe(el)
        const t0 = performance.now()
        const draw = (t: number) => {
          if (still) t = 0.6
          spin.rotation.y = still ? -0.45 : t * (orbit ? 0.5 : 0.85)
          float.position.y = still ? 0 : 0.06 * Math.sin(t * 1.7)
          if (orbit) {
            lean.x += (aim.x - lean.x) * 0.05; lean.y += (aim.y - lean.y) * 0.05
            float.rotation.y = lean.x * 0.35
            float.rotation.x = 0.1 + lean.y * 0.18
            ring.rotation.y = t * 0.22 + scrollY * 0.004
            small.forEach(({ g, speed }) => { g.rotation.y = t * speed * 1.6 - ring.rotation.y })
          } else {
            float.rotation.x = still ? 0.12 : 0.14 * Math.sin(t * 0.6)
          }
          renderer.render(scene, camera)
        }
        function loop() {
          raf = 0
          if (disposed || !visible || document.hidden) return
          draw((performance.now() - t0) / 1000)
          if (!still) raf = requestAnimationFrame(loop)
        }
        const onVis = () => { if (!document.hidden && !raf) loop() }
        document.addEventListener('visibilitychange', onVis)
        draw(0); loop()
        onReady()

        cleanup = () => {
          cancelAnimationFrame(raf)
          io.disconnect(); ro.disconnect()
          removeEventListener('pointermove', onMove)
          document.removeEventListener('visibilitychange', onVis)
          geo.dispose(); disc.dispose()
          ;[...mats.gold, ...(mats.silver ?? [])].forEach(m => m.dispose())
          textures.forEach(t => t.dispose())
          envTex.dispose(); pmrem.dispose(); renderer.dispose()
          renderer.domElement.remove()
        }
        if (disposed) cleanup()
      } catch (e) {
        console.warn('3D coin unavailable, using the flat version', e)
        if (!disposed) onFail()
      }
    })()
    return () => { disposed = true; cleanup() }
  }, [onReady, onFail, variant])

  return <div ref={host} className={variant === 'orbit' ? 'coin3d coin3d-orbit' : 'coin3d'} />
}
