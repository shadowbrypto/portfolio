// The pointer: a nib that writes on the desk. The nib is a ready-made drawing; the ink, the blots where it rests
// and the "customize your pen" slip are made here.

const rad = Math.PI / 180

const LINE = { EF: 1.2, F: 1.8, M: 2.6, B: 3.5 }

// ---- The cursor ----

const KEY = "nib-cursor"
// The nib alone, cut from a 1926 engraving of a Wahl pen (Wikimedia Commons, public domain) and turned so its
// point is at the top left. side is its size on screen, tip is where the point is.
const ART = {
  "wahl-nib": { src: "/paper/cursors/wahl-nib.png?v=3", side: 54, tip: [0.333, 0.018] },
}
const CHOSEN = 2
const defaults = { on: true, look: "wahl-nib", size: "F", ink: "blue" }
function options() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) || "{}")
    // A look kept from before the nib was chosen (18 Dec 2026) is let go, so the chosen nib shows.
    if (kept.chosen !== CHOSEN) delete kept.look
    const o = { ...defaults, ...kept, chosen: CHOSEN }
    if (!["blue", "black", "none"].includes(o.ink)) o.ink = "blue"
    return o
  } catch { return { ...defaults } }
}
function save(next) {
  const o = { ...options(), ...next }
  try { localStorage.setItem(KEY, JSON.stringify(o)) } catch {}
  dispatchEvent(new CustomEvent("nibchange", { detail: o }))
  return o
}

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
const PAGE = "nib-ink:site"

// Where a press means something else: a control, a page that turns, or words someone may want to select.
function busy(target, x, y) {
  if (!target.closest) return true
  if (target.closest("[data-ink]")) return false
  if (target.closest("[data-hand], a, button, input, select, textarea, summary, label, [role=button], nav, .face, .card, .pentest, img")) return true
  for (const node of target.childNodes) {
    if (node.nodeType !== 3 || !node.textContent.trim()) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    for (const r of range.getClientRects()) if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top && y <= r.bottom) return true
  }
  return false
}

let nibArt = null
export function startCursor() {
  // It starts on phones too: there is no pointer to dress, but a finger writes and the slip is there.
  if (window.__nib) return
  window.__nib = true
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches
  let o = options()
  let canvas

  const style = document.createElement("style")
  style.textContent = `
    html.nib, html.nib *:not([data-hand], [data-hand] *) { cursor: none !important; }
    html.nib-writing, html.nib-writing * { user-select: none !important; -webkit-user-select: none !important; }
    .nib-cursor { position: fixed; left: 0; top: 0; z-index: 3000; pointer-events: none; opacity: 0; transition: opacity 160ms; will-change: transform; }
    .nib-cursor.in { opacity: 1; }
    .nib-cursor.art { filter: drop-shadow(2px 4px 3px rgba(60, 45, 15, 0.35)); user-select: none; }
    .nib-cursor.art i { position: absolute; inset: 0; -webkit-mask: center / contain no-repeat; mask: center / contain no-repeat; }
    .nib-ink { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 2900; pointer-events: none; opacity: 0.93; }`
  document.head.append(style)

  const inkCanvas = document.createElement("canvas")
  inkCanvas.className = "nib-ink"
  document.body.append(inkCanvas)
  const ctx = inkCanvas.getContext("2d")
  const fit = () => { const d = Math.min(devicePixelRatio || 1, 2); inkCanvas.width = innerWidth * d; inkCanvas.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); wake() }
  addEventListener("resize", fit)

  const HOT = 34
  let hot = [HOT, HOT], art = null
  function build() {
    canvas?.remove()
    canvas = art = null
    hot = [HOT, HOT]
    document.documentElement.classList.remove("nib")
    if (!o.on) return
    if (ART[o.look]) {
      // The drawing of the nib, in full black, its lines made heavier so they hold at pointer size, whatever ink is chosen: the ink shows in the line it writes.
      art = ART[o.look]
      canvas = document.createElement("div")
      canvas.className = "nib-cursor art"
      canvas.style.width = canvas.style.height = `${art.side}px`
      hot = [art.tip[0] * art.side, art.tip[1] * art.side]
      canvas.style.transformOrigin = `${hot[0]}px ${hot[1]}px`
      const drawn = document.createElement("i")
      drawn.style.backgroundColor = "#000"
      drawn.style.transition = "background-color 160ms"
      nibArt = drawn
      drawn.style.maskImage = drawn.style.webkitMaskImage = `url("${art.src}")`
      canvas.append(drawn)
      const held = canvas, probe = new Image()
      probe.onerror = () => { if (canvas === held) { document.documentElement.classList.remove("nib"); canvas.remove(); canvas = art = null } }
      probe.src = art.src
      document.body.append(canvas)
      document.documentElement.classList.add("nib")
      return
    }
  }

  // How the nib is held: which way it leans, how far it is lifted off the paper, how far the tines are spread.
  const pose = { az: -45, lift: 0.7, spread: 0 }
  const want = { ...pose }
  const at = { x: -999, y: -999, vx: 0, vy: 0, t: 0, down: false, over: false, seen: false }
  // Ink on the page. Points are [x from the middle of the window, y down the page, width].
  // It stays where it was written and is kept for the next visit.
  let marks = []
  try { marks = JSON.parse(localStorage.getItem(PAGE) || "[]").map((m) => ({ ...m, start: -1e6, end: -1e6 })) } catch {}
  const keep = () => { try { localStorage.setItem(PAGE, JSON.stringify(marks.slice(-300).map(({ c, w, points, h, h0, pools }) => ({ c, w, points, h, h0, pools: pools?.map(({ i, h }) => ({ i, h: Math.round(h) })) })))) } catch {} }
  let frame = 0, last = 0, writing = null

  const WET = 1500
  function tick(now) {
    frame = 0
    const dt = Math.min(50, now - last || 16); last = now
    at.vx *= Math.exp(-dt / 90); at.vy *= Math.exp(-dt / 90)
    const raw = Math.hypot(at.vx, at.vy), speed = Math.min(2.5, raw)
    const k = raw ? speed / raw : 0
    // The body trails the point: it leans away from where the hand is going.
    const bx = Math.cos(-45 * rad) - at.vx * k * 0.2, by = Math.sin(-45 * rad) + at.vy * k * 0.2
    want.az = still ? -45 : Math.atan2(by, bx) / rad
    want.lift = at.down ? 0 : at.over ? 2.2 : 0.7
    want.spread = at.down ? 1 : 0
    let moving = speed > 0.01
    for (const key in want) {
      const tau = key === "spread" || key === "lift" ? 60 : 110
      const d = want[key] - pose[key]
      pose[key] += still ? d : d * (1 - Math.exp(-dt / tau))
      if (Math.abs(d) > 0.01) moving = true
    }
    if (art) place()
    if (drawInk(now) || moving) wake()
  }
  const wake = () => { frame ||= requestAnimationFrame(tick) }

  const tipWidth = () => LINE[o.size] || LINE.F
  // A resting nib lets ink down, and paper does not drink evenly: the blot swells into a lumpy shape,
  // then runs out along a few fibres, each starting at its own moment. The shape comes from where
  // the nib was put down, so the same blot is drawn again on the next visit.
  const SOAK = 14000, FLOOD = 30000
  function fibres(pt) {
    let seed = (Math.imul(Math.round(pt[0] * 10), 73856093) ^ Math.imul(Math.round(pt[1] * 10), 19349663)) >>> 0
    const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    const waves = [1, 2, 3, 4, 5, 7].map((k) => ({ k, a: (0.5 + rnd()) / (k + 1), ph: rnd() * Math.PI * 2 }))
    const grain = rnd() * Math.PI   // the way the fibres of this bit of paper mostly lie
    const runs = Array.from({ length: 5 + Math.floor(rnd() * 5) }, () => ({
      th: rnd() < 0.6 ? grain + (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.9 : rnd() * Math.PI * 2,
      from: 250 + rnd() * rnd() * 7000, reach: 0.35 + rnd() * 1.1, wide: 0.1 + rnd() * 0.22, pace: 1400 + rnd() * 3800 }))
    // What makes a long soak its own shape and not the first blot enlarged: the front moves at a different speed in
    // every direction and those speeds wander; new tongues of ink break out here and there for as long as it is held;
    // and the edge is ragged, as ink in paper is.
    const slow = [1, 2, 3, 4, 5, 6].map((k) => ({ k, a: (0.3 + rnd() * 0.5) / Math.sqrt(k) * 0.55, ph: rnd() * Math.PI * 2, turn: (rnd() - 0.5) * 0.00014 }))
    const late = Array.from({ length: 30 }, () => ({ th: rnd() * Math.PI * 2, from: 1500 + rnd() * 27000, reach: 0.16 + rnd() * rnd() * 0.9, wide: 0.05 + rnd() * 0.22, pace: 1200 + rnd() * 4500 }))
    const rag = [9, 13, 17, 23, 31].map((k) => ({ k, a: 0.008 + rnd() * 0.02, ph: rnd() * Math.PI * 2, turn: (rnd() - 0.5) * 0.0003 }))
    return { waves, runs, slow, late, rag, lean: rnd() * Math.PI * 2 }
  }
  // `keep` is whatever remembers this blot's shape: the mark for its first point, a pool for a later rest.
  function blot(keep, pt, w, x, y, held, least = 0.6) {
    const f = keep.f ||= fibres(pt)
    const t = Math.min(SOAK, held)
    // Held on, the ink never stops: it goes on creeping outwards, faster and faster, and after
    // half a minute it has taken the whole desk.
    if (held >= FLOOD) { ctx.fillRect(0, 0, innerWidth, innerHeight); return }
    // The spread is exponential: every few seconds it is going twice as fast as before.
    const on = held / FLOOD
    const R = w * (least + 1.25 * Math.sqrt(t / 1000)) + Math.hypot(innerWidth, innerHeight) * 1.4 * (Math.exp(6 * on) - 1) / (Math.exp(6) - 1)
    const m = { w }
    const lumpy = 0.34 * (1 - Math.exp(-t / 900))
    const drift = m.w * 0.5 * (1 - Math.exp(-t / 3000))
    const cx = x + Math.cos(f.lean) * drift, cy = y + Math.sin(f.lean) * drift
    const n = 180, pts = []
    const uneven = Math.min(1, held / 5000)
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2
      let r = 1
      for (const w of f.waves) r += lumpy * w.a * Math.cos(w.k * th + w.ph)
      for (const run of f.runs) {
        if (t <= run.from) continue
        let d = Math.abs(th - run.th) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d
        r += run.reach * (1 - Math.exp(-(t - run.from) / run.pace)) * Math.exp(-(d * d) / (run.wide * run.wide))
      }
      for (const s of f.slow || []) r += uneven * s.a * Math.cos(s.k * th + s.ph + s.turn * held)
      for (const run of f.late || []) {
        if (held <= run.from) continue
        let d = Math.abs(th - run.th) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d
        r += run.reach * (1 - Math.exp(-(held - run.from) / run.pace)) * Math.exp(-(d * d) / (run.wide * run.wide))
      }
      for (const g of f.rag || []) r += uneven * g.a * Math.cos(g.k * th + g.ph + g.turn * held)
      r = Math.max(0.3, r)
      pts.push([cx + Math.cos(th) * R * r, cy + Math.sin(th) * R * r])
    }
    ctx.beginPath()
    for (let i = 0; i <= n; i++) {
      const a = pts[i % n], b = pts[(i + 1) % n], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      if (i === 0) ctx.moveTo(mid[0], mid[1]); else ctx.quadraticCurveTo(a[0], a[1], mid[0], mid[1])
    }
    ctx.fill()
  }
  let inkAt = 0
  function drawInk(now) {
    const done = paint(now)
    inkAt = now
    return done
  }
  function paint(now) {
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    const ox = innerWidth / 2 - scrollX, oy = -scrollY
    let wet = false
    ctx.lineCap = ctx.lineJoin = "round"
    for (const m of marks) {
      const open = m.end == null
      const age = open ? 0 : now - m.end
      const fresh = open || age < WET
      if (fresh) wet = true
      const line = css(m.c === "black" ? "--black" : "--blue"), pool = css(m.c === "black" ? "--black-pool" : "--blue-pool")
      ctx.fillStyle = ctx.strokeStyle = fresh ? pool : line
      // Ink is laid solid, so a line crossing a line or a blot is the same ink, not a darker patch; the whole layer
      // is then let through a little, to keep the desk's grain.
      ctx.globalAlpha = 1
      const p = m.points
      // Where the nib rests, ink runs into the paper: a dot that grows while it is held.
      // The blot made before the pen moved off stays under the line that leaves it.
      const held = Math.max(0, m.h0 ?? m.h ?? (m.end ?? now) - m.start)
      blot(m, p[0], m.w, p[0][0] + ox, p[0][1] + oy, held)
      // Wherever the pen stops along the line and is held again, it lets down another blot.
      if (open && p.length > 1 && now - m.last > 140) {
        const e = p[p.length - 1]
        let pool = m.pools?.[m.pools.length - 1]
        if (!pool || Math.hypot(p[pool.i][0] - e[0], p[pool.i][1] - e[1]) > 4) (m.pools ||= []).push(pool = { i: p.length - 1, h: 0 })
        pool.h += Math.min(50, now - inkAt)
      }
      for (const pool of m.pools || []) if (p[pool.i]) blot(pool, p[pool.i], m.w, p[pool.i][0] + ox, p[pool.i][1] + oy, pool.h, 0.5)
      if (open && p.length === 1) wet = true
      for (let j = 1; j < p.length; j++) {
        const a = p[j - 1], b = p[j], c = p[j + 1]
        const from = j === 1 ? a : [(p[j - 2][0] + a[0]) / 2, (p[j - 2][1] + a[1]) / 2]
        const to = c ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : b
        ctx.lineWidth = m.w * (j === 1 ? a[2] : (a[2] + b[2]) / 2)
        ctx.beginPath(); ctx.moveTo(from[0] + ox, from[1] + oy)
        if (j === 1) ctx.lineTo(to[0] + ox, to[1] + oy); else ctx.quadraticCurveTo(a[0] + ox, a[1] + oy, to[0] + ox, to[1] + oy)
        ctx.stroke()
      }
      if (p.length > 2 && !open) { const e = p[p.length - 1]; ctx.beginPath(); ctx.arc(e[0] + ox, e[1] + oy, m.w * 0.56, 0, Math.PI * 2); ctx.fill() }
    }
    ctx.globalAlpha = 1
    return wet
  }

  // Words that lie on the desk (marked data-desk) are told when ink has run under them, so they can turn pale and
  // stay readable. Each is asked about on its own, so a half-inked desk is handled word by word.
  function tell() {
    const k = inkCanvas.width / Math.max(1, innerWidth)
    // The nib too: black on the desk, the paper's white where its body lies over ink. Its point is left out,
    // since the point is always on the line it is writing.
    if (nibArt && at.seen) {
      let over = 0
      for (const [dx, dy] of [[9, 22], [15, 36], [20, 49]]) {
        const x = Math.round((at.x + dx) * k), y = Math.round((at.y + dy) * k)
        if (x >= 0 && y >= 0 && x < inkCanvas.width && y < inkCanvas.height && ctx.getImageData(x, y, 1, 1).data[3] > 128) over++
      }
      nibArt.style.backgroundColor = over >= 2 ? "#f4f1ea" : "#000"
    }
    for (const el of document.querySelectorAll("[data-desk]")) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      let inked = 0, all = 0
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
        const x = Math.round((r.left + r.width * (i + 0.5) / 5) * k), y = Math.round((r.top + r.height * (j + 0.5) / 3) * k)
        if (x < 0 || y < 0 || x >= inkCanvas.width || y >= inkCanvas.height) continue
        all++
        if (ctx.getImageData(x, y, 1, 1).data[3] > 128) inked++
      }
      el.toggleAttribute("data-inked", all > 0 && inked / all > 0.45)
    }
  }
  setInterval(tell, 120)

  // A picture cannot bend, so it leans: back from the way the hand is going, and down onto the paper when pressed.
  const place = () => { if (canvas) canvas.style.transform = `translate(${at.x - hot[0]}px, ${at.y - hot[1]}px)` + (art ? ` rotate(${((pose.az + 45) * 0.55 - pose.spread * 5).toFixed(2)}deg) scale(${(1 + pose.lift * 0.035).toFixed(3)})` : "") }
  const point = (e, w) => [Math.round((e.pageX - innerWidth / 2) * 10) / 10, Math.round(e.pageY * 10) / 10, w]

  addEventListener("pointermove", (e) => {
    // A finger only matters while it is writing; a tap or a page turn is not the pen.
    if (e.pointerType === "touch" && !writing) return
    const now = performance.now(), dt = Math.max(1, now - at.t)
    if (at.seen) { at.vx += ((e.clientX - at.x) / dt - at.vx) * 0.35; at.vy += ((e.clientY - at.y) / dt - at.vy) * 0.35 }
    at.x = e.clientX; at.y = e.clientY; at.t = now; at.seen = true
    at.over = !!e.target.closest?.("a, button, [role=button], summary, label, input, select, textarea")
    // Over the book the pointer is a hand that turns pages; the nib waits outside.
    canvas?.classList.toggle("in", !e.target.closest?.("[data-hand]"))
    place()
    // The pen lifts where the page controls are, so their words stay readable.
    if (writing && e.target.closest?.("nav")) up()
    if (writing) {
      const p = writing.points[writing.points.length - 1], q = point(e, 1), d = Math.hypot(q[0] - p[0], q[1] - p[1])
      if (d > 1.2) {
        // A quick line is a thin line; a slow one lets more ink down.
        const w = Math.max(0.5, Math.min(1.3, 1.34 - (d / dt) * 0.42))
        q[2] = Math.round((p[2] + (w - p[2]) * 0.4) * 100) / 100
        if (writing.points.length === 1) writing.h0 = Math.round(now - writing.start)
        writing.points.push(q)
        // A hand that is holding still still trembles: that is not moving on.
        const pool = writing.pools?.[writing.pools.length - 1]
        if (!pool || now - writing.last < 140 || Math.hypot(writing.points[pool.i][0] - q[0], writing.points[pool.i][1] - q[1]) > 4) writing.last = now
      }
    }
    wake()
  }, { passive: true })
  addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch" && e.button !== 0) return
    at.down = true
    if (o.on && o.ink !== "none" && !busy(e.target, e.clientX, e.clientY)) {
      writing = { c: o.ink, w: tipWidth(), start: performance.now(), last: performance.now(), end: null, points: [point(e, 1)] }
      marks.push(writing)
      document.documentElement.classList.add("nib-writing")
      e.preventDefault()
    }
    wake()
  })
  const up = () => {
    at.down = false
    if (writing) { writing.end = performance.now(); writing.h = Math.round(writing.end - writing.start); writing = null; keep(); document.documentElement.classList.remove("nib-writing") }
    wake()
  }
  addEventListener("pointerup", up, { passive: true })
  addEventListener("pointercancel", up, { passive: true })
  // A finger takes the nib away with it.
  addEventListener("pointerup", (e) => { if (e.pointerType === "touch") canvas?.classList.remove("in") }, { passive: true })
  addEventListener("pointercancel", up, { passive: true })
  addEventListener("scroll", wake, { passive: true })
  addEventListener("paperchange", wake)
  document.documentElement.addEventListener("pointerleave", () => canvas?.classList.remove("in"))
  addEventListener("nibchange", (e) => { o = e.detail; build(); place(); if (at.seen) canvas?.classList.add("in"); wake() })
  addEventListener("storage", (e) => { if (e.key === KEY) { o = options(); build() } })
  addEventListener("nibwipe", () => { marks = []; writing = null; keep(); wake() })

  // "Customize your pen": a slip like the one beside the pens in a shop. Each nib has left its loops on it,
  // at the width it really writes; two dabs of ink beside them. Folded, it shows only the nib in hand.
  style.textContent += `
    .pentest { position: fixed; right: 14px; top: 10px; scale: 0.8; transform-origin: 100% 0; z-index: 900; width: 262px; padding: 6px 14px 10px; rotate: 1.2deg; color: var(--black-light); font-size: 20px; line-height: 26px;
      box-shadow: 0 0 0 1px var(--paper-edge), 0 6px 12px -6px rgba(70, 58, 34, 0.45); transition: rotate 300ms var(--settle), translate 300ms var(--settle); }
    .pentest:hover, .pentest:focus-within { rotate: 0deg; translate: 0 3px; }
    .pentest p { margin: 0 0 2px; color: var(--blue); font-weight: var(--nib-b); text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 4px; }
    .pentest button { display: grid; grid-template-columns: 78px 1fr; align-items: center; width: 100%; font: inherit; color: inherit; background: none; border: 0; padding: 0; text-align: left; }
    .pentest canvas { display: block; width: 156px; height: 30px; }
    .pentest .nibs button { max-height: 0; opacity: 0; overflow: hidden; transition: max-height 320ms var(--settle), opacity 220ms; }
    .pentest .nibs button[aria-pressed="true"], .pentest:hover .nibs button, .pentest:focus-within .nibs button, .pentest.open .nibs button { max-height: 32px; opacity: 1; }
    .pentest button[aria-pressed="true"] { color: var(--black); font-weight: var(--nib-b); }
    .pentest .inks { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; max-height: 0; opacity: 0; overflow: hidden; transition: max-height 320ms var(--settle), opacity 220ms; }
    .pentest:hover .inks, .pentest:focus-within .inks, .pentest.open .inks { max-height: 60px; opacity: 1; margin-top: 4px; }
    .pentest .inks button { grid-template-columns: 1fr; justify-items: center; }
    .pentest .inks canvas { width: 78px; height: 26px; }
    .pentest .inks button[aria-pressed="true"] span { text-decoration: underline; text-underline-offset: 4px; }
    .pentest .wipe { max-height: 0; opacity: 0; overflow: hidden; transition: max-height 320ms var(--settle), opacity 220ms; }
    .pentest:hover .wipe, .pentest:focus-within .wipe, .pentest.open .wipe { max-height: 40px; opacity: 1; margin-top: 6px; }
    .pentest .wipe button { display: block; width: auto; margin: 0 auto; padding: 2px 10px; text-align: center; color: var(--black-light); transition: color 160ms; }
    .pentest .wipe button:hover, .pentest .wipe button:focus-visible { color: var(--black); text-decoration: underline; text-underline-offset: 4px; outline: none; }
    /* On a phone the slip lies at the top of the desk, smaller, and opens when it is tapped. */
    @media (max-width: 899px) { .pentest { right: 8px; top: 8px; scale: 0.7; } .pentest:hover, .pentest:focus-within { translate: none; } }
    /* A torn note at the top left of the desk says the desk can be written on. It is only a note: the pen writes
       straight over it. On a phone it is smaller and narrower, to lie beside the pen slip. */
    .deskhint { position: fixed; left: 14px; top: 10px; z-index: 900; padding: 6px 16px 9px 13px; rotate: -1.6deg; scale: 0.8; transform-origin: 0 0; pointer-events: none; font-size: 20px; line-height: 26px; color: var(--black-light);
      clip-path: polygon(0 5%, 3% 0, 30% 3%, 62% 0, 97% 2%, 100% 34%, 98% 66%, 100% 97%, 71% 100%, 38% 96%, 4% 100%, 0 70%, 2% 38%); }
    .deskhint b { display: block; color: var(--blue); font-weight: var(--nib-b); text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 4px; }
    @media (max-width: 899px) { .deskhint { left: 8px; top: 8px; scale: 0.7; width: 236px; padding-right: 10px; } }
    html, body { touch-action: pinch-zoom; }`
  const hint = document.createElement("aside")
  hint.className = "deskhint paper"
  hint.innerHTML = "<b>Go on, scribble on my desk.</b>Press and draw anywhere on the kraft."
  document.body.append(hint)
  const slip = document.createElement("aside")
  slip.className = "pentest paper"
  slip.setAttribute("aria-label", "Choose a nib and an ink")
  const NAMES = { EF: "Extra fine", F: "Fine", M: "Medium", B: "Broad" }
  slip.innerHTML = `<p>Customize your pen</p><div class="nibs">${Object.keys(LINE).map((n) => `<button data-size="${n}"><span>${NAMES[n]}</span><canvas></canvas></button>`).join("")}</div>
    <div class="inks">${["blue", "black"].map((c) => `<button data-ink-pick="${c}"><canvas></canvas><span>${c[0].toUpperCase() + c.slice(1)}</span></button>`).join("")}</div>
    <div class="wipe"><button data-wipe>Clear the desk</button></div>`
  document.body.append(slip)

  // The loops everyone makes to try a pen, drawn up to "part" of their length.
  function loops(cv, width, colour, part = 1, dab = false) {
    const d = Math.min(devicePixelRatio || 1, 2), w = dab ? 78 : 156, h = dab ? 26 : 30
    if (cv.width !== w * d) { cv.width = w * d; cv.height = h * d }
    const c = cv.getContext("2d")
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h)
    c.strokeStyle = colour; c.lineWidth = width; c.lineCap = c.lineJoin = "round"; c.globalAlpha = 0.93
    c.beginPath()
    const n = 220
    for (let i = 0; i <= n * part; i++) {
      const t = i / n
      // A dab is the nib rubbed to and fro; a test is a row of loops.
      const x = dab ? 8 + (w - 16) * (0.5 + 0.5 * Math.sin(t * Math.PI * 9) * (0.75 + 0.25 * Math.sin(t * 40))) : 8 + t * (w - 34) + 9 * (1 - Math.cos(t * Math.PI * 12)) * 0.9
      const y = dab ? 5 + t * (h - 10) : h / 2 + 9 * Math.sin(t * Math.PI * 12)
      i ? c.lineTo(x, y) : c.moveTo(x, y)
    }
    c.stroke()
  }
  function test(fresh) {
    const line = css(o.ink === "black" ? "--black" : "--blue")
    for (const b of slip.querySelectorAll("[data-size]")) {
      const on = b.dataset.size === o.size
      b.setAttribute("aria-pressed", on)
      const cv = b.querySelector("canvas")
      if (on && fresh && !still) {
        // The nib just picked writes its loops again.
        const from = performance.now()
        const step = (now) => { const p = Math.min(1, (now - from) / 700); loops(cv, LINE[b.dataset.size], line, p); if (p < 1 && b.dataset.size === o.size) requestAnimationFrame(step) }
        requestAnimationFrame(step)
      } else loops(cv, LINE[b.dataset.size], line)
    }
    for (const b of slip.querySelectorAll("[data-ink-pick]")) {
      b.setAttribute("aria-pressed", b.dataset.inkPick === o.ink)
      loops(b.querySelector("canvas"), 3.4, css(b.dataset.inkPick === "black" ? "--black" : "--blue"), 1, true)
    }
  }
  // The slip opens under the pointer or the keyboard, and shuts again when the pointer leaves or presses elsewhere.
  const shut = () => { slip.classList.remove("open"); if (slip.contains(document.activeElement)) document.activeElement.blur() }
  // Under a finger there is no hovering: a tap on the slip opens it.
  slip.addEventListener("pointerup", (e) => { if (e.pointerType === "touch") slip.classList.add("open") })
  slip.addEventListener("pointerleave", shut)
  addEventListener("pointerdown", (e) => { if (!slip.contains(e.target)) shut() }, true)
  slip.addEventListener("click", (e) => {
    const size = e.target.closest("[data-size]"), ink = e.target.closest("[data-ink-pick]")
    if (size) save({ size: size.dataset.size, on: true })
    if (ink) save({ ink: ink.dataset.inkPick, on: true })
    // Everything written on the desk is wiped away, for a fresh start.
    if (e.target.closest("[data-wipe]")) wipe()
  })
  addEventListener("nibchange", () => test(true))
  addEventListener("paperchange", () => test(false))

  build()
  fit()
  test(false)
}
const wipe = () => dispatchEvent(new CustomEvent("nibwipe"))
