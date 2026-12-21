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
  // On a phone the open book fills the screen: there is no desk to write on until it is shut again.
  if (document.documentElement.dataset.pad === "open") return true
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
// The loops everyone makes to try a pen, drawn up to "part" of their length. turns: how many half-loops in the row.
export function loops(cv, width, colour, part = 1, dab = false, turns = 12) {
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
    const x = dab ? 8 + (w - 16) * (0.5 + 0.5 * Math.sin(t * Math.PI * 9) * (0.75 + 0.25 * Math.sin(t * 40))) : 8 + t * (w - 34) + 9 * (1 - Math.cos(t * Math.PI * turns)) * 0.9
    const y = dab ? 5 + t * (h - 10) : h / 2 + 9 * Math.sin(t * Math.PI * turns)
    i ? c.lineTo(x, y) : c.moveTo(x, y)
  }
  c.stroke()
}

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
  // On a phone the desk is clean at every visit: nothing is brought back and nothing is kept.
  const phone = "pad" in document.documentElement.dataset
  let marks = []
  if (!phone) try { marks = JSON.parse(localStorage.getItem(PAGE) || "[]").map((m) => ({ ...m, start: -1e6, end: -1e6 })) } catch {}
  // The last 300 marks are kept; if that is more than the browser will hold, the oldest go first.
  const keep = () => {
    if (phone) return
    for (let n = 300; n >= 1; n = Math.floor(n / 2)) {
      try { localStorage.setItem(PAGE, JSON.stringify(marks.slice(-n).map(({ c, w, points, h, h0, pools }) => ({ c, w, points, h, h0, pools: pools?.map(({ i, h }) => ({ i, h: Math.round(h) })) })))); return } catch {}
    }
  }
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

  // ---- Ink in paper ----
  // A resting nib is a source of ink and the paper drinks it by capillary action. What is taken from the physics:
  // the front goes as the square root of time (Lucas-Washburn: quick at first, then slower and slower); it does
  // not advance evenly but is pinned here and there and then breaks through (each direction has its own stalls);
  // it runs further along the fibres than across them; thin fingers feather out along single fibres, fork and
  // stall; a speck or two comes up a little way off; and as it dries the wet, darker middle shrinks while pigment
  // is carried to the edge and leaves a slightly darker rim. Everything is worked out from where the nib was put
  // down and for how long, so the same blot is drawn again on the next visit and nothing more needs keeping.
  const SOAK = 14000, FLOOD = 30000, CREEP = 2600, TAU = Math.PI * 2
  const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x) }
  const lattice = (ix, iy) => { let h = (Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
  // The way the fibres lie changes slowly across the desk, so blots near one another lean the same way.
  function grainAt(x, y) {
    const gx = x / 230, gy = y / 230, ix = Math.floor(gx), iy = Math.floor(gy), sx = smooth(gx - ix), sy = smooth(gy - iy)
    const top = lattice(ix, iy) + (lattice(ix + 1, iy) - lattice(ix, iy)) * sx, low = lattice(ix, iy + 1) + (lattice(ix + 1, iy + 1) - lattice(ix, iy + 1)) * sx
    return -0.2 + (top + (low - top) * sy - 0.5) * 2.4
  }
  // The paper's tooth: fibres a few pixels long lying along the grain. The edge of a blot takes its raggedness from
  // the paper it has reached, not from the blot, so it changes as the front moves over it.
  function tooth(x, y, grain) {
    const c = Math.cos(grain), s = Math.sin(grain), u = (x * c + y * s), v = (-x * s + y * c)
    const cell = (a, b) => { const ia = Math.floor(a), ib = Math.floor(b), sa = smooth(a - ia), sb = smooth(b - ib); const t = lattice(ia, ib) + (lattice(ia + 1, ib) - lattice(ia, ib)) * sa, l = lattice(ia, ib + 1) + (lattice(ia + 1, ib + 1) - lattice(ia, ib + 1)) * sa; return t + (l - t) * sb }
    return (cell(u / 4.6, v / 1.7) - 0.5) * 1.3 + (cell(u / 11 + 40, v / 5 + 40) - 0.5) * 1.5
  }
  const wash = (least, t) => least + 1.25 * Math.sqrt(Math.max(0, t) / 1000)
  // Held on, the ink never stops: besides soaking it goes on creeping outwards, faster and faster, and after
  // half a minute it has taken the whole desk.
  function flood(held) {
    const on = held / FLOOD
    const far = 2400 + Math.max(0, Math.hypot(innerWidth, innerHeight) * 1.4 - 2400) * smooth((on - 0.8) / 0.2)
    return far * (Math.exp(6 * on) - 1) / (Math.exp(6) - 1)
  }
  function fibres(pt) {
    let seed = (Math.imul(Math.round(pt[0] * 10), 73856093) ^ Math.imul(Math.round(pt[1] * 10), 19349663)) >>> 0
    const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    const grain = grainAt(pt[0], pt[1]) + (rnd() - 0.5) * 0.5
    // What sort of blot this bit of paper makes: now and then nearly round, now and then one long runner,
    // sometimes whiskery, mostly something in between.
    const roll = rnd()
    const kind = roll < 0.13 ? "round" : roll < 0.29 ? "runner" : roll < 0.5 ? "hairy" : "plain"
    const round = kind === "round"
    const along = (bias, spread) => rnd() < bias ? grain + (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * spread : rnd() * TAU
    const oval = round ? rnd() * 0.07 : 0.06 + rnd() * rnd() * 0.6
    // The front, direction by direction: how easily this way lets ink through, and when it sticks and gives.
    const nr = round ? 13 + Math.floor(rnd() * 8) : 6 + Math.floor(rnd() * 13)
    const rough = round ? 0.04 + rnd() * 0.07 : 0.12 + rnd() * 0.34
    const rays = Array.from({ length: nr }, (_, i) => ({
      th: (i + 0.5 + (rnd() - 0.5) * 0.7) / nr * TAU, perm: 1 + (rnd() * 2 - 1) * rough,
      p0: 170 + rnd() * 520, q: 1.3 + rnd() * 0.6, off: rnd(), stall: Array.from({ length: 16 }, () => 0.25 + rnd() * 0.55) }))
    // Places where the pinned front gives way and a tongue of ink comes through; they go on coming for as long as
    // the nib is held, which is what makes a long soak its own shape and not the first blot enlarged.
    const lobes = []
    for (let i = 0, n = 3 + Math.floor(rnd() * 4); i < n; i++) lobes.push({ th: along(0.6, 0.9), from: 250 + rnd() * rnd() * 7000, reach: (round ? 0.25 : 1) * (0.2 + rnd() * 0.7), wide: 0.1 + rnd() * 0.22, pace: 900 + rnd() * 3000 })
    for (let i = 0; i < 28; i++) lobes.push({ th: rnd() * TAU, from: 1500 + rnd() * 27000, reach: 0.16 + rnd() * rnd() * 0.9, wide: 0.13 + rnd() * 0.22, pace: 1200 + rnd() * 4500 })
    const slow = [1, 2, 3, 4, 5, 6].map((k) => ({ k, a: (0.3 + rnd() * 0.5) / Math.sqrt(k) * 0.55, ph: rnd() * TAU, turn: (rnd() - 0.5) * 0.00014 }))
    const rag = [9, 13, 17, 23, 31].map((k) => ({ k, a: 0.008 + rnd() * 0.02, ph: rnd() * TAU, turn: (rnd() - 0.5) * 0.0003 }))
    // Feathering: a finger follows a fibre, wandering but drawn back to the grain, and may fork.
    const path = (th, n, wander, pull) => { const heads = []; let h = th; for (let i = 0; i < n; i++) { h += (rnd() - 0.5) * wander; let d = (h - grain) % Math.PI; if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI; h -= d * pull; heads.push(h) } return heads }
    const finger = (o, depth) => {
      const n = o.n, heads = path(o.th, n, o.wander ?? 0.6, o.pull ?? 0.12), k = 2 + Math.floor(rnd() * 3)
      const kids = []
      if (depth < 2) for (let i = 0, c = o.forks ?? (rnd() < o.fork ? 1 + (rnd() < 0.35 ? 1 : 0) : 0); i < c; i++) {
        const at = Math.max(1, Math.floor(n * (0.2 + rnd() * 0.6)))
        kids.push({ at, ...finger({ th: heads[at] + (rnd() < 0.5 ? -1 : 1) * (0.4 + rnd() * 0.7), n: 4 + Math.floor(rnd() * 12), fork: 0.3, part: 0.22 + rnd() * 0.45, wr: 0.75, pace: o.pace * (0.4 + rnd() * 0.5), from: o.from + o.pace * (at / n) ** 2 }, depth + 1) })
      }
      return { ...o, heads, kids, k, amp: 0.85 / (TAU * k) }
    }
    const fingers = []
    const fork = 0.15 + rnd() * 0.55
    for (let i = 0, n = round ? Math.floor(rnd() * 4) : kind === "hairy" ? 18 + Math.floor(rnd() * 16) : 8 + Math.floor(rnd() * 12); i < n; i++) {
      const reach = rnd()
      fingers.push(finger({ th: along(0.7, 0.8), from: 200 + 27000 * Math.pow(rnd(), 2.3), a: 1 + 4 * reach * reach, b: 0.25 + rnd() * 0.8, wr: 0.22 + rnd() * 0.3, pace: (500 + rnd() * 2400) * (0.7 + reach), n: 8 + Math.floor(rnd() * 26), fork }, 0))
    }
    if (kind === "runner") fingers.push(finger({ th: grain + (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.3, from: 250 + rnd() * 900, a: 6 + rnd() * 9, b: 1 + rnd(), wr: 0.5 + rnd() * 0.3, pace: 2600 + rnd() * 2600, n: 40, wander: 0.45, pull: 0.2, forks: 2 + Math.floor(rnd() * 3) }, 0))
    // The edge is not clean: short whiskers stand all round it and ride out with the front.
    const hairs = Array.from({ length: round ? 8 + Math.floor(rnd() * 10) : 18 + Math.floor(rnd() * (kind === "hairy" ? 44 : 24)) }, () => {
      const th = rnd() * TAU
      let d = (th - grain) % Math.PI; if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI
      return { th, head: th - d * (0.3 + rnd() * 0.6), bend: (rnd() - 0.5) * 0.9, a: (round ? 0.5 : 1) * (0.5 + rnd() * rnd() * 2.6), wd: 0.7 + rnd() * 0.5, from: 120 + rnd() * rnd() * 6000 }
    })
    // Now and then ink travels under the surface and comes up as a speck a little way off.
    const specks = Array.from({ length: Math.floor(rnd() * rnd() * 5.5) }, () => ({ th: along(0.6, 0.7), from: 350 + rnd() * 9000, d: 1.25 + rnd() * 0.9, r: 0.28 + rnd() * 0.36, turn: rnd() * TAU, j: Array.from({ length: 6 }, () => 0.6 + rnd() * 0.7) }))
    const rim = [2, 3, 5].map((k) => ({ k, ph: rnd() * TAU }))
    // Some paper is thirstier than other paper.
    return { thirst: 0.78 + rnd() * 0.5, grain, oval, rays, lobes, slow, rag, fingers, hairs, specks, rim, lean: rnd() * TAU }
  }
  // Stick and slip: the time a stretch of the front has really had. It stalls, then gives and catches up, and each
  // stall is longer than the last.
  function stuck(r, t) {
    let a = -r.off * r.p0, P = r.p0, k = 0
    while (a + P <= t && k < 15) { a += P; P *= r.q; k++ }
    const p = Math.min(1, (t - a) / P), s = r.stall[k]
    return Math.max(0, a + P * (p < s ? 0.1 * p / s : 0.1 + 0.9 * (1 - Math.pow(1 - (p - s) / (1 - s), 2.4))))
  }
  const turned = (d) => { d = Math.abs(d) % TAU; return d > Math.PI ? TAU - d : d }
  function closed(path, pts) {
    const n = pts.length
    for (let i = 0; i <= n; i++) {
      const a = pts[i % n], b = pts[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
      if (i === 0) path.moveTo(mx, my); else path.quadraticCurveTo(a[0], a[1], mx, my)
    }
    path.closePath()
  }
  // A finger is a sliver: as wide as `wide` at its root, drawn out to nothing at its tip.
  function sliver(path, pts, wide) {
    const n = pts.length
    if (n < 2) return
    const back = []
    for (let i = 0; i < n - 1; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i + 1]
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1
      const hw = (0.11 + (wide / 2 - 0.11) * Math.pow(1 - i / (n - 1), 0.8)), nx = -dy / l * hw, ny = dx / l * hw
      if (i === 0) path.moveTo(pts[i][0] + nx, pts[i][1] + ny); else path.lineTo(pts[i][0] + nx, pts[i][1] + ny)
      back.push([pts[i][0] - nx, pts[i][1] - ny])
    }
    path.lineTo(pts[n - 1][0], pts[n - 1][1])
    for (let i = back.length - 1; i >= 0; i--) path.lineTo(back[i][0], back[i][1])
    path.closePath()
  }
  // The blot as it stands after `held` ms under the nib, `grow` of the way through the creep that follows the lift,
  // with the wet middle `core` of its full size. Measured from where the nib stands.
  function geometry(f, pt, w, least, held, grow, core) {
    if (held >= FLOOD) return { flood: true }
    const Tc = held + grow * Math.min(2500, held * 0.6), T = Math.min(SOAK, Tc)
    const Fl = flood(held), ramp = Math.min(1, Tc / 500), lay = 1 - Math.exp(-Tc / 1200), uneven = Math.min(1, held / 5000)
    const rays = f.rays, nr = rays.length
    const vals = rays.map((r) => (1 + (r.perm - 1) * (0.3 + 0.7 * ramp)) * wash(least, T + (stuck(r, T) - T) * ramp))
    const lobes = f.lobes.filter((l) => Tc > l.from).map((l) => ({ th: l.th, w2: l.wide * l.wide, up: l.reach * (1 - Math.exp(-(Tc - l.from) / l.pace)) }))
    const rad = (th) => {
      let i = nr - 1
      for (let k = 0; k < nr; k++) if (rays[k].th > th) { i = k - 1; break }
      if (i < 0) i = nr - 1
      const a = rays[i], j = (i + 1) % nr
      let span = rays[j].th - a.th; if (span <= 0) span += TAU
      let d = th - a.th; if (d < 0) d += TAU
      const base = vals[i] + (vals[j] - vals[i]) * smooth(d / span)
      let bump = 0, rag = 0
      for (const l of lobes) { const d = turned(th - l.th); bump += l.up * Math.exp(-(d * d) / l.w2) }
      if (uneven > 0) { for (const s of f.slow) rag += s.a * Math.cos(s.k * th + s.ph + s.turn * held); for (const g of f.rag) rag += g.a * Math.cos(g.k * th + g.ph + g.turn * held) }
      return w * f.thirst * base * (1 + f.oval * lay * Math.cos(2 * (th - f.grain))) * (1 + bump) + Fl * Math.max(0.3, 1 + uneven * rag + bump)
    }
    const drift = w * 0.5 * (1 - Math.exp(-T / 3000)), cx = Math.cos(f.lean) * drift, cy = Math.sin(f.lean) * drift
    const n = Math.round(Math.max(120, Math.min(640, rad(0) * 5.5))), rs = [], pts = [], inner = []
    let mean = 0
    for (let i = 0; i < n; i++) {
      const th = (i / n) * TAU, smoothR = rad(th % TAU)
      const r = smoothR + Math.min(1.5 + smoothR * 0.012, smoothR * 0.16) * tooth(pt[0] + cx + Math.cos(th) * smoothR, pt[1] + cy + Math.sin(th) * smoothR, f.grain) * smooth(Tc / 800)
      rs.push(r); mean += r / n
      pts.push([cx + Math.cos(th) * r, cy + Math.sin(th) * r])
      // The rim pigment is left in: nowhere the same width.
      let v = 0
      for (const m of f.rim) v += Math.sin(m.k * th + m.ph)
      const rim = Math.min(0.7 + 0.45 * w, 0.22 * r) * (0.3 + 0.7 * smooth(0.5 + v / 3.4))
      inner.push([cx + Math.cos(th) * (r - rim), cy + Math.sin(th) * (r - rim)])
    }
    const g = { body: new Path2D(), ring: new Path2D(), fine: new Path2D(), reach: 0 }
    closed(g.body, pts)
    closed(g.ring, pts); closed(g.ring, inner)
    if (core > 0 && core * mean > 0.45) {
      g.core = new Path2D(); g.heart = new Path2D()
      closed(g.core, rs.map((r, i) => { const th = (i / n) * TAU, q = core * (0.75 * r + 0.25 * mean); return [cx + Math.cos(th) * q, cy + Math.sin(th) * q] }))
      closed(g.heart, rs.map((r, i) => { const th = (i / n) * TAU, q = core * 0.6 * (0.6 * r + 0.4 * mean); return [cx + Math.cos(th) * q, cy + Math.sin(th) * q] }))
    }
    const grow1 = (fg, x, y, len, wide) => {
      if (Tc <= fg.from) return
      const g0 = Math.sqrt(Math.min(1, (Tc - fg.from) / fg.pace)), done = (g0 + fg.amp * Math.sin(TAU * fg.k * g0)) * fg.n
      const seg = len / fg.n, line = [[x, y]]
      for (let i = 0; i < fg.n && i < done; i++) {
        const part = Math.min(1, done - i)
        x += Math.cos(fg.heads[i]) * seg * part; y += Math.sin(fg.heads[i]) * seg * part
        line.push([x, y])
      }
      sliver(g.fine, line, wide)
      for (const kid of fg.kids) if (line.length - 1 > kid.at) grow1(kid, line[kid.at][0], line[kid.at][1], len * kid.part, Math.max(0.5, wide * kid.wr * (1 - kid.at / fg.n * 0.5)))
    }
    for (const fg of f.fingers) {
      if (Tc <= fg.from) continue
      const at = w * wash(least, Math.min(SOAK, fg.from)) + flood(Math.min(held, fg.from))
      grow1(fg, cx + Math.cos(fg.th) * at * 0.5, cy + Math.sin(fg.th) * at * 0.5, w * fg.a + at * fg.b, Math.max(0.9, Math.min(w * fg.wr, at * 0.5)))
    }
    for (const h of f.hairs) {
      if (Tc <= h.from) continue
      const r = rad(h.th) * 0.86, len = (w + r * 0.05) * h.a * Math.min(1, (Tc - h.from) / 600) * Math.min(1, r / w) * smooth(Tc / 1100)
      const x = cx + Math.cos(h.th) * r, y = cy + Math.sin(h.th) * r
      const mx = x + Math.cos(h.head) * len * 0.5, my = y + Math.sin(h.head) * len * 0.5
      sliver(g.fine, [[x, y], [mx, my], [mx + Math.cos(h.head + h.bend) * len * 0.5, my + Math.sin(h.head + h.bend) * len * 0.5]], Math.max(h.wd, Math.min(1.8, len * 0.4)))
    }
    for (const s of f.specks) {
      if (Tc <= s.from) continue
      const d = (w * wash(least, Math.min(SOAK, s.from)) + flood(Math.min(held, s.from))) * s.d, r = s.r * Math.sqrt(w) * smooth((Tc - s.from) / 450)
      const x = cx + Math.cos(s.th) * d, y = cy + Math.sin(s.th) * d
      closed(g.fine, s.j.map((j, i) => { const th = s.turn + (i / 6) * TAU; return [x + Math.cos(th) * r * j, y + Math.sin(th) * r * j * 0.8] }))
    }
    return g
  }
  // Where a blot is in its life, `age` ms after the nib left it: how far the after-creep has got, how wet the
  // fringe and the middle still are, how far the rim has come up.
  function phase(held, age) {
    const dryFor = Math.min(4600, 1300 + 950 * Math.sqrt(held / 1000))
    if (still || age >= Math.max(dryFor, CREEP)) return { grow: 1, wet: 0, core: 0, deep: 0, dry: 1, settled: true }
    const a = Math.max(0, age), d = a / dryFor
    return { grow: 1 - Math.pow(1 - Math.min(1, a / CREEP), 3), wet: 1 - smooth(d / 0.55), core: 0.8 * (1 - smooth(d)), deep: 1 - smooth((d - 0.7) / 0.3), dry: smooth((d - 0.15) / 0.85), settled: false }
  }
  const mix = (a, b, k) => `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)},${Math.round(a[2] + (b[2] - a[2]) * k)})`
  // `keep` is whatever remembers this blot: the mark for its first point, a pool for a later rest. A blot that has
  // settled keeps its outline, so it is worked out once.
  function blot(c, keep, pt, w, x, y, held, age, least, ink) {
    const f = keep.f ||= fibres(pt)
    const ph = phase(held, age)
    let g
    if (ph.settled) {
      if (!keep.g || keep.gh !== held || keep.gw !== w) { keep.g = geometry(f, pt, w, least, held, 1, 0); keep.gh = held; keep.gw = w }
      g = keep.g
    } else g = geometry(f, pt, w, least, held, ph.grow, ph.core)
    if (g.flood) { c.fillStyle = mix(ink.line, ink.pool, ph.wet); c.fillRect(0, 0, innerWidth, innerHeight); return !ph.settled }
    // Wet ink is the darker ink. The fringe dries first, the middle last and from the outside in; the rim comes
    // up as it dries and stays.
    const fringe = mix(ink.line, ink.pool, 0.55 * ph.wet)
    c.translate(x, y)
    c.fillStyle = fringe; c.fill(g.body)
    if (ph.dry > 0.02) { c.fillStyle = mix(ink.line, ink.pool, 0.55 * ph.wet + (1 - 0.55 * ph.wet) * 0.85 * ph.dry); c.fill(g.ring, "evenodd") }
    c.fillStyle = fringe; c.fill(g.fine)
    if (g.core) {
      c.fillStyle = mix(ink.line, ink.pool, 0.55 * ph.wet + (0.8 - 0.55 * ph.wet) * ph.deep); c.fill(g.core)
      c.fillStyle = mix(ink.line, ink.pool, 0.55 * ph.wet + (1 - 0.55 * ph.wet) * ph.deep); c.fill(g.heart)
    }
    c.translate(-x, -y)
    return !ph.settled
  }
  const firstRest = (m, now) => {
    const held = Math.max(0, m.h0 ?? m.h ?? (m.end ?? now) - m.start)
    return [held, m.end == null && m.points.length === 1 ? 0 : now - (m.start + held)]
  }
  const poolAge = (pool, now) => pool.fed == null ? 1e9 : now - pool.fed
  const isWet = (m, now) => {
    if (m.end == null) return true
    if (still) return false
    if (now - m.end < WET) return true
    if (!phase(...firstRest(m, now)).settled) return true
    for (const pool of m.pools || []) if (!phase(pool.h, poolAge(pool, now)).settled) return true
    return false
  }
  // One mark: its blots, then its line over them. Returns whether any of it is still wet.
  function drawMark(c, m, now, ox, oy, ink) {
    const open = m.end == null, p = m.points
    const damp = still ? 0 : open ? 1 : 1 - smooth((now - m.end) / WET)
    let wet = open || damp > 0
    // Where the nib rests, ink runs into the paper. The blot made before the pen moved off stays under the line
    // that leaves it, and so does every blot let down where the pen stopped along the line.
    const [held, age] = firstRest(m, now)
    if (blot(c, m, p[0], m.w, p[0][0] + ox, p[0][1] + oy, held, age, 0.6, ink)) wet = true
    for (const pool of m.pools || []) if (p[pool.i] && blot(c, pool, p[pool.i], m.w, p[pool.i][0] + ox, p[pool.i][1] + oy, pool.h, poolAge(pool, now), 0.5, ink)) wet = true
    // Ink is laid solid, so a line crossing a line or a blot is the same ink, not a darker patch; the whole layer
    // is then let through a little, to keep the desk's grain.
    c.fillStyle = c.strokeStyle = mix(ink.line, ink.pool, damp)
    c.lineCap = c.lineJoin = "round"
    for (let j = 1; j < p.length; j++) {
      const a = p[j - 1], b = p[j], n = p[j + 1]
      const from = j === 1 ? a : [(p[j - 2][0] + a[0]) / 2, (p[j - 2][1] + a[1]) / 2]
      const to = n ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : b
      c.lineWidth = m.w * (j === 1 ? a[2] : (a[2] + b[2]) / 2)
      c.beginPath(); c.moveTo(from[0] + ox, from[1] + oy)
      if (j === 1) c.lineTo(to[0] + ox, to[1] + oy); else c.quadraticCurveTo(a[0] + ox, a[1] + oy, to[0] + ox, to[1] + oy)
      c.stroke()
    }
    if (p.length > 2 && !open) { const e = p[p.length - 1]; c.beginPath(); c.arc(e[0] + ox, e[1] + oy, m.w * 0.56, 0, TAU); c.fill() }
    return wet
  }
  const rgb = (name, or) => { const s = css(name).replace("#", ""), n = parseInt(s.length === 3 ? s.replace(/./g, "$&$&") : s, 16); return s.length >= 3 && n === n ? [n >> 16 & 255, n >> 8 & 255, n & 255] : or }
  // Ink that has dried does not change, so it is kept as a picture (`dry`) and only what is still wet is drawn
  // afresh each frame. Marks dry in the order they were made, so what lies over what stays the same.
  const dry = document.createElement("canvas"), dctx = dry.getContext("2d")
  let dried = 0, dryKey = "", shown = "", inkAt = 0
  function drawInk(now) {
    const done = paint(now)
    inkAt = now
    return done
  }
  function paint(now) {
    const ox = innerWidth / 2 - scrollX, oy = -scrollY
    const inks = { blue: { line: rgb("--blue", [39, 69, 155]), pool: rgb("--blue-pool", [58, 56, 126]) }, black: { line: rgb("--black", [34, 34, 34]), pool: rgb("--black-pool", [20, 20, 20]) } }
    const key = [ox, oy, inkCanvas.width, inkCanvas.height, inks.blue.line, inks.blue.pool, inks.black.line, inks.black.pool].join()
    if (key !== dryKey || dried > marks.length) {
      dryKey = key; dried = 0
      dry.width = inkCanvas.width; dry.height = inkCanvas.height
      dctx.setTransform(inkCanvas.width / Math.max(1, innerWidth), 0, 0, inkCanvas.height / Math.max(1, innerHeight), 0, 0)
    }
    // Wherever the pen stops along the line and is held again, it lets down another blot.
    const m = writing, p = m?.points
    if (m && p.length > 1 && now - m.last > 140) {
      const e = p[p.length - 1]
      let pool = m.pools?.[m.pools.length - 1]
      if (!pool || Math.hypot(p[pool.i][0] - e[0], p[pool.i][1] - e[1]) > 4) (m.pools ||= []).push(pool = { i: p.length - 1, h: 0 })
      pool.h += Math.min(50, now - inkAt)
      pool.fed = now
    }
    while (dried < marks.length && !isWet(marks[dried], now)) drawMark(dctx, marks[dried++], now, ox, oy, inks[marks[dried - 1].c === "black" ? "black" : "blue"])
    const stamp = `${key}|${dried}|${marks.length}`
    if (dried === marks.length && stamp === shown) return false
    shown = stamp
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dry, 0, 0); ctx.restore()
    let wet = false
    for (let i = dried; i < marks.length; i++) if (drawMark(ctx, marks[i], now, ox, oy, inks[marks[i].c === "black" ? "black" : "blue"])) wet = true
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
    // A finger that reaches the book lifts the pen: a touch keeps its first target, so ask what is under it now.
    if (writing && e.pointerType === "touch" && document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-hand]")) up()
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
    /* On a phone the open book is the whole screen: the note, the slip and the ink on the desk go, and come back
       when the book is shut. */
    .pentest, .deskhint { transition: opacity 260ms, visibility 260ms, rotate 300ms var(--settle), translate 300ms var(--settle); }
    .nib-ink { transition: opacity 260ms; }
    html[data-pad="open"] .pentest, html[data-pad="open"] .deskhint { opacity: 0; visibility: hidden; pointer-events: none; }
    html[data-pad="open"] .nib-ink { opacity: 0; }
    /* On a phone the ink lies on the desk, under the book: nothing is ever written on the book. */
    html[data-pad] .nib-ink { z-index: 0; }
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
