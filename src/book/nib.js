// The pointer: a nib that writes on the desk. The nib is a ready-made drawing; the ink, the blots where it rests
// and the "customize your pen" slip are made here.

const rad = Math.PI / 180

const LINE = { EF: 1.2, F: 1.8, M: 2.6, B: 3.5 }

// ---- The cursor ----

const KEY = "nib-cursor"
// The nib alone, cut from a 1926 engraving of a Wahl pen (Wikimedia Commons, public domain) and turned so its
// point is at the top left. side is its size on screen, tip is where the point is.
const ART = {
  "wahl-nib": { src: "/paper/cursors/wahl-nib.png?v=4", side: 54, tip: [0.333, 0.018] },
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
  // A resting nib is a source of ink and the paper drinks it by capillary action. Nothing of the blot is drawn:
  // the ink is let through a sheet of paper, half a pixel at a time, and the blot is wherever it has got to.
  // The sheet is the desk itself, worked out from the place: denser and looser patches a few millimetres across,
  // fibres lying mostly along the grain with others across them, and here and there a single fibre that carries
  // ink ahead of the rest. Ink reaches each bit of paper by the quickest way through what lies between (the
  // shortest path, found outwards from the nib), so the front is held where the paper is dense, goes round and
  // closes behind, runs out along fibres and feathers, and its edge is the paper's and stays as fine however
  // large the blot. How far it has got goes as the square root of the time (Lucas-Washburn: quick at first, then
  // ever slower), since the ink has further to be drawn; it never speeds up. As it dries, the edge dries first
  // and the middle last, and pigment carried outwards leaves a darker rim, widest where the front was held.
  // Everything follows from where the nib was put down and for how long, so the same blot comes back next visit.
  const CREEP = 2600, TAU = Math.PI * 2
  const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x) }
  const lattice = (ix, iy) => { let h = (Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
  const cloud = (a, b) => { const ia = Math.floor(a), ib = Math.floor(b), fa = a - ia, fb = b - ib, sa = fa * fa * (3 - 2 * fa), sb = fb * fb * (3 - 2 * fb); const t = lattice(ia, ib), l = lattice(ia, ib + 1); const top = t + (lattice(ia + 1, ib) - t) * sa; return top + (l + (lattice(ia + 1, ib + 1) - l) * sa - top) * sb }
  // The way the fibres lie changes slowly across the desk, so blots near one another lean the same way.
  function grainAt(x, y) { return -0.2 + (cloud(x / 230, y / 230) - 0.5) * 2.4 }
  // A cell of paper is half a pixel. A step to each of sixteen neighbours, so the front is round and not eight-sided.
  const CELL = 0.5, DENSE = 4.5, EDGE = DENSE * CELL
  const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]]
  function soak(pt, w, least) {
    let seed = (Math.imul(Math.round(pt[0] * 10), 73856093) ^ Math.imul(Math.round(pt[1] * 10), 19349663)) >>> 0
    const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    const X = Math.round(pt[0] * 2) / 2, Y = Math.round(pt[1] * 2) / 2
    const grain = grainAt(X, Y) + (rnd() - 0.5) * 0.5, cg = Math.cos(grain), sg = Math.sin(grain)
    const cross = grain + 0.9 + rnd() * 0.5, cc = Math.cos(cross), sc = Math.sin(cross)
    // Some paper is thirstier than other paper, some lets ink run along the grain more, some is hairier.
    const thirst = 0.8 + rnd() * 0.45, oval = 0.015 + rnd() * rnd() * 0.07, hairy = 0.35 + rnd() * 0.65
    // How hard this bit of paper is to get through: 1 is ordinary, less is open, more is dense.
    const dense = (x, y) => {
      const u = x * cg + y * sg, v = y * cg - x * sg, u2 = x * cc + y * sc, v2 = y * cc - x * sc
      let e = (cloud(x / 2.6 + 11, y / 2.6 + 5) - 0.5) * 0.5 + (cloud(x / 17 + 3, y / 17 + 71) - 0.5) * 0.12 + (cloud(x / 46 + 37, y / 46 + 19) - 0.5) * 0.1
      e += (cloud(u / 3.4 + 7, v / 1.15 + 3) - 0.5) * 0.8 + (cloud(u2 / 3.2 + 90, v2 / 1.1 + 60) - 0.5) * 0.62
      // Close to the nib the ink stands on the paper and floods every pore alike; the sheet tells further out.
      const out = 0.25 + 0.75 * smooth(Math.hypot(x - X, y - Y) / (16 + 3 * w))
      let k = Math.exp(e * out)
      // Single fibres that carry ink ahead of the front: thin, a few millimetres long, mostly along the grain.
      const a = 1 - Math.abs(2 * cloud(u / 13 + 200, v / 2.2 + 200) - 1), b = 1 - Math.abs(2 * cloud(u2 / 10 + 300, v2 / 2.1 + 300) - 1)
      const run = Math.max(smooth((a - 0.82) / 0.1) * smooth((cloud(u / 5 + 410, v / 5 + 410) - 0.55) / 0.14), 0.85 * smooth((b - 0.84) / 0.1) * smooth((cloud(u2 / 4.5 + 520, v2 / 5 + 520) - 0.6) / 0.14))
      if (run > 0) k /= 1 + 3 * hairy * run * out
      return k < 0.16 ? 0.16 : k > DENSE ? DENSE : k
    }
    const step = STEPS.map(([i, j]) => { const th = Math.atan2(j, i); return Math.hypot(i, j) * CELL * 0.5 / (1 + oval * Math.cos(2 * (th - grain))) })
    let n = 40, o = n >> 1
    let dist = new Float32Array(n * n).fill(Infinity), hard = new Float32Array(n * n), done = new Uint8Array(n * n)
    let order = new Int32Array(1024), count = 0, solid = 0, lit = 0
    // What is waiting to be reached, nearest first.
    let hk = new Float32Array(1024), hi = new Int32Array(1024), hn = 0
    const push = (k, i) => {
      if (hn === hk.length) { const a = new Float32Array(hn * 2), b = new Int32Array(hn * 2); a.set(hk); b.set(hi); hk = a; hi = b }
      let c = hn++
      while (c > 0) { const up = (c - 1) >> 1; if (hk[up] <= k) break; hk[c] = hk[up]; hi[c] = hi[up]; c = up }
      hk[c] = k; hi[c] = i
    }
    const pop = () => {
      const top = hi[0], k = hk[--hn], i = hi[hn]
      let c = 0
      for (;;) { let d = c * 2 + 1; if (d >= hn) break; if (d + 1 < hn && hk[d + 1] < hk[d]) d++; if (hk[d] >= k) break; hk[c] = hk[d]; hi[c] = hi[d]; c = d }
      hk[c] = k; hi[c] = i
      return top
    }
    const at = (idx) => hard[idx] || (hard[idx] = dense(X + ((idx % n) - o) * CELL, Y + (((idx / n) | 0) - o) * CELL))
    let pic = document.createElement("canvas"), pc = pic.getContext("2d"), img = null
    pic.width = pic.height = n
    // The sheet looked at is made larger when the ink nears its edge.
    const widen = () => {
      const m = n * 2, shift = (m - n) >> 1, to = (idx) => ((((idx / n) | 0) + shift) * m + (idx % n) + shift)
      const d2 = new Float32Array(m * m).fill(Infinity), h2 = new Float32Array(m * m), f2 = new Uint8Array(m * m)
      for (let j = 0; j < n; j++) { const from = j * n, onto = (j + shift) * m + shift; d2.set(dist.subarray(from, from + n), onto); h2.set(hard.subarray(from, from + n), onto); f2.set(done.subarray(from, from + n), onto) }
      for (let i = 0; i < count; i++) order[i] = to(order[i])
      for (let i = 0; i < hn; i++) hi[i] = to(hi[i])
      dist = d2; hard = h2; done = f2; n = m; o += shift
      pic.width = pic.height = n; img = null; solid = 0; lit = -1
    }
    // The nib's own dot is there at once; ink sets out from its edge.
    const r0 = w * least
    for (let j = -Math.ceil(r0 / CELL) - 2; j <= Math.ceil(r0 / CELL) + 2; j++) for (let i = -Math.ceil(r0 / CELL) - 2; i <= Math.ceil(r0 / CELL) + 2; i++) {
      const d = Math.hypot(i, j) * CELL - r0
      if (d <= CELL) { const idx = (j + o) * n + i + o; dist[idx] = d; push(d, idx) }
    }
    let far = -1, top = n, low = 0, left = n, right = 0
    const sim = {
      // Let the ink go on until it has come `reach` from the nib's dot, by the paper's reckoning.
      spread(reach) {
        if (reach < far) return false
        far = reach
        while (hn && hk[0] <= reach + EDGE) {
          const idx = pop()
          if (done[idx]) continue
          let i = idx % n, j = (idx / n) | 0
          if (i < 4 || j < 4 || i >= n - 4 || j >= n - 4) { if (n >= 4096) continue; push(dist[idx], idx); widen(); continue }
          done[idx] = 1
          if (count === order.length) { const a = new Int32Array(count * 2); a.set(order); order = a }
          order[count++] = idx
          if (i < left) left = i; if (i > right) right = i; if (j < top) top = j; if (j > low) low = j
          const d = dist[idx], h = at(idx)
          for (let k = 0; k < 16; k++) {
            const to = idx + STEPS[k][1] * n + STEPS[k][0]
            if (done[to]) continue
            const nd = d + step[k] * (h + at(to))
            if (nd < dist[to]) { dist[to] = nd; push(nd, to) }
          }
        }
        return true
      },
      // Colour what the ink has reached. `ph` is where the blot is in its life.
      shade(ph, ink) {
        if (!img) { img = pc.createImageData(n, n); left = top = 0; right = low = n - 1; if (lit < 0) { left = n; top = n; right = 0; low = 0; for (let i = 0; i < count; i++) { const idx = order[i], x = idx % n, y = (idx / n) | 0; if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > low) low = y } } lit = 0 }
        const px = img.data, L = ink.line, P = ink.pool, span = Math.max(1, far + r0)
        // While the nib rests only the edge changes from frame to frame; the rest is gone over again as the
        // blot grows by a little, and all of it while it dries.
        const all = ph.age > 0 || lit === 0 || far > lit * 1.012
        if (all) lit = far || 1e-6
        const d = ph.d
        let from = 0
        if (!all) { while (solid < count && dist[order[solid]] < far - EDGE - 3.2) solid++; from = solid }
        for (let c = from; c < count; c++) {
          const idx = order[c], back = far - dist[idx], h = hard[idx]
          const a = back / (h * CELL) + 0.5
          // How wet: the middle holds the most ink and keeps it longest.
          const deep = smooth((back + r0) / span * 1.25)
          const wet = d <= 0 ? 1 : 1 - smooth((d - 0.72 * deep) / 0.28)
          // The rim the drying leaves, a little wider where the paper held the front.
          const rim = ph.dry > 0 ? ph.dry * 0.85 * (1 - smooth(back / (0.9 + 0.55 * h + 0.25 * w))) : 0
          const k = Math.max((0.5 + 0.5 * deep) * wet, rim)
          const q = idx * 4
          px[q] = L[0] + (P[0] - L[0]) * k; px[q + 1] = L[1] + (P[1] - L[1]) * k; px[q + 2] = L[2] + (P[2] - L[2]) * k
          px[q + 3] = a >= 1 ? 255 : a <= 0 ? 0 : a * 255
        }
        if (right >= left) pc.putImageData(img, 0, 0, left, top, right - left + 1, low - top + 1)
      },
      lay(c, x, y) { c.drawImage(pic, x + X - pt[0] - o * CELL, y + Y - pt[1] - o * CELL, n * CELL, n * CELL) },
      // How far ink gets in `t` ms: fed by the nib, drawn on by the paper, held back by the way it has come.
      reach: (t) => 4.6 * thirst * Math.sqrt(w / 1.8) * Math.sqrt(Math.max(0, t) / 1000),
      // Dried, only the picture is wanted.
      rest() { dist = hard = done = order = hk = hi = img = null },
    }
    return sim
  }
  // Where a blot is in its life, `age` ms after the nib left it: how far the after-creep has got, how far the
  // drying has gone (`d`), how far the rim has come up.
  function phase(held, age) {
    const dryFor = Math.min(7000, 1300 + 950 * Math.sqrt(held / 1000))
    if (still || age >= Math.max(dryFor, CREEP)) return { grow: 1, d: 1, dry: 1, age: 1, settled: true }
    const a = Math.max(0, age), d = a / dryFor
    return { grow: 1 - Math.pow(1 - Math.min(1, a / CREEP), 3), d, dry: smooth((d - 0.15) / 0.85), age: a, settled: false }
  }
  const mix = (a, b, k) => `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)},${Math.round(a[2] + (b[2] - a[2]) * k)})`
  // `keep` is whatever remembers this blot: the mark for its first point, a pool for a later rest. While it is wet
  // the ink is still on its way through the paper (`keep.sim`); once it has dried only its picture is kept.
  function blot(c, keep, pt, w, x, y, held, age, least, ink) {
    const ph = phase(held, age), tint = ink.line.join()
    if (ph.settled && keep.dry && keep.gh === held && keep.gw === w && keep.gc === tint) { keep.dry.lay(c, x, y); return false }
    // After the nib lifts, the ink still standing in the paper goes on a little way and stops.
    const t = held + ph.grow * Math.min(2500, held * 0.6)
    let sim = keep.sim
    if (!sim || keep.sw !== w || !sim.spread(sim.reach(t))) { sim = keep.sim = soak(pt, w, least); keep.sw = w; sim.spread(sim.reach(t)) }
    sim.shade(ph, ink)
    sim.lay(c, x, y)
    if (ph.settled) { sim.rest(); keep.dry = sim; keep.sim = null; keep.gh = held; keep.gw = w; keep.gc = tint }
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
    .pentest .wipe button:hover, .pentest .wipe button:focus-visible { color: var(--black); text-decoration: underline; text-underline-offset: 4px; }
    .pentest .wipe button:focus-visible { outline-offset: -1px; text-decoration: none; }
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
