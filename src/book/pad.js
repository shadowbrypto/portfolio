// The book on a phone as an object: the desk's book turned a quarter, bound across the middle of the screen. Which pages
// lie open, what lies there while it is still, and the finger that takes a page. How a page moves through the air is
// worked out in flight.js, as on the desk, and drawn by sheet.js.
// The first pile is the lower one: a page is lifted by its foot, goes up over the binding and lies on the upper.
import { height } from "./leaf"
import { createFlight } from "./flight"
import { createFit } from "./padfit"

const PH = 600, THIN = 1.2                       // a page's height, and how thick the pages are that a leaf stands for
const CURL = 2.7, CARDLIFT = 0.2, CORNER = 0.8   // how far a thumb rolls a corner up, or lifts a cover; how much of the page that is
const USED = "a, button, input, textarea, select, label, [data-still], .worldbox"
const clamp = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t) }

// el: the book, with every page in it ([data-recto], [data-verso]) and its bookmarks. host: the glass it lies under.
// card(i): whether a leaf is a cover. onTurn(turned): another opening is open. onPlain(): no page can be drawn turning.
export function mountPad(el, host, { count: N, card, start = 0, onTurn = () => {}, onPlain = () => {} }) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches
  const face = (side, i) => el.querySelector(`[data-${side}="${i}"]`)
  const rectos = [...el.querySelectorAll("[data-recto]")], versos = [...el.querySelectorAll("[data-verso]")]
  const marks = [...el.querySelectorAll(".pad-mark")], mark = (i) => marks.find((m) => +m.dataset.at === i)
  const fit = createFit(el, host)
  let alive = true, shift = 0, wish = null

  // ---- The leaves in the air ----
  // Fetched apart from the page, so the book is there to read first. Where no sheet can be drawn, or motion is to be
  // reduced, pages change without turning. A page asked for while the sheets are still on their way waits for them.
  let GL = null, waiting = !still
  if (!still) import("./sheet").then((m) => {
    if (!alive) return
    GL = m.createSheets(host, { face: (side, i) => { const f = face(side, i); fit.page(f); return f }, mark, size: () => fit.m.toFixed(4), prints: () => fit.tz.toFixed(2) }, where, { onLost: () => alive && plainly() })
    if (waiting) arrived(); else ready(0)
  }).catch((err) => { console.warn("The book turns its pages the plain way:", err); if (alive) plainly() })
  const late = setTimeout(() => arrived(), 3000)
  function arrived() {
    if (!waiting) return
    waiting = false; clearTimeout(late); ready(0)
    if (wish != null) { const to = wish; wish = null; go(to) }
  }
  function plainly() {
    const gone = GL
    GL = null
    flight.settle(); arrived()
    try { gone?.dispose() } catch { /* it is already gone */ }
    onPlain()
  }
  const flight = createFlight(N, {
    card, start,
    sheet: (i) => GL.sheet(i),
    away(T) { if (T.put) return false; return T.put = true },
    lay(T) { T.put = false },
    follow, draw, tidy, tell, fail: () => alive && plainly(),
    rest: () => ready(),
  })
  const { turns, find, up, over, part } = flight

  function go(to) {
    if (waiting && !GL) { wish = Math.max(0, Math.min(N, to)); return }
    flight.go(to, !GL)
    if (!GL) { slide(); tidy() }
  }

  // ---- How the book lies ----
  // Shut, at either end, it is one page tall and lies in the middle of the screen; as a cover opens it moves over to make
  // room, exactly as far as the cover has gone.
  function slide() {
    shift = -300 * (1 - ease(part(0))) + 300 * ease(part(N - 1))
    el.style.transform = `scale(${fit.s.toFixed(4)}) translateY(${shift.toFixed(2)}px)`
  }
  function where() {
    return { W: fit.W, H: fit.H, s: fit.s, pw: fit.pw, left: (fit.W - fit.pw * fit.s) / 2, width: fit.pw * fit.s, bind: fit.y + (PH + shift) * fit.s }
  }

  // What lies there: the uppermost page of each pile, whatever has a sheet of its own put aside.
  const lying = { upper: -1, lower: N }
  function tidy() {
    lying.upper = -1; lying.lower = N
    for (let i = 0; i < N; i++) { const T = find(i); if (T?.put) continue; if (T ? T.left : i < flight.turned) lying.upper = i; else lying.lower = Math.min(lying.lower, i) }
    for (const f of rectos) { const on = +f.dataset.recto === lying.lower; if (on) fit.page(f); f.classList.toggle("lies", on); f.inert = !on }
    for (const f of versos) { const on = +f.dataset.verso === lying.upper; if (on) fit.page(f); f.classList.toggle("lies", on); f.inert = !on }
    // The pages a turn can bring up are kept drawn under the lower page, so that landing only moves them.
    for (const f of rectos) f.classList.toggle("near", Math.abs(+f.dataset.recto - flight.turned) <= 1)
    for (const f of versos) f.classList.toggle("near", Math.abs(+f.dataset.verso - flight.turned + 1) <= 1)
    // Shut, the pen and its things are out on the desk round the book; the moment a cover lifts they go.
    const shut = (flight.turned === 0 || flight.turned === N) && !up(find(0)) && !up(find(N - 1))
    el.classList.toggle("shut", shut); el.classList.toggle("back", lying.lower === N)
    document.documentElement.dataset.pad = shut ? "shut" : "open"
    // A bookmark is part of its leaf: at the foot while the leaf is unturned, past the head once it is turned, and on the
    // sheet, not here, while the leaf is in the air.
    for (const m of marks) {
      const i = +m.dataset.at, T = find(i)
      m.classList.toggle("away", !!T?.put); m.classList.toggle("turned", T ? T.left : i < flight.turned); m.classList.toggle("open", i === lying.lower)
    }
    draw()
  }
  function tell(turned) {
    for (const m of marks) { if (+m.dataset.at === turned) m.firstChild.setAttribute("aria-current", "true"); else m.firstChild.removeAttribute("aria-current") }
    onTurn(turned)
  }

  // Leaves are bound together: one in the air pulls the pages lying open up at the binding as it stands up, most when it
  // stands straight. They say so by more shade there: a sheet of its own over each page (pad.css: .pad-swell), so the
  // page itself is never drawn again for it. Card is stiff and is not pulled.
  const swell = Object.fromEntries(["upper", "lower"].map((name) => { const d = document.createElement("div"); d.className = `pad-swell ${name}`; d.inert = true; el.append(d); return [name, d] }))
  const said = {}
  const zLower = (i) => (N - i) * THIN, zUpper = (i) => (i + 1) * THIN
  function draw() {
    let pull = 0
    for (const T of turns) {
      if (!T.shown || !T.sheet) continue
      const spine = T.body.at(0)
      if (up(T)) pull = Math.max(pull, Math.sin(clamp(spine / Math.PI) * Math.PI))
      Object.assign(T.sheet, { fan: T.fan, z: zLower(T.i) + (zUpper(T.i) - zLower(T.i)) * ease(spine / Math.PI), air: T.mode === "lain" ? 0 : Math.min(1, T.body.top * 1.25), over: over(T) })
    }
    for (const [name, i] of Object.entries(lying)) {
      const now = pull > 0.002 && i >= 0 && i < N && !(card(i) && (name === "upper" ? i === 0 : i === N - 1)) ? pull.toFixed(2) : ""
      if (said[name] !== now) swell[name].style.opacity = said[name] = now
    }
    slide()
    GL?.draw({ upper: lying.upper >= 0 ? zUpper(lying.upper) : null, lower: lying.lower < N ? zLower(lying.lower) : null })
  }

  // Every leaf is photographed while the book lies still, nearest first, so the next turn starts at once.
  let warming = 0
  function ready(ms = 250) {
    clearTimeout(warming)
    warming = setTimeout(() => {
      const near = [...Array(N).keys()].sort((a, b) => Math.abs(a - flight.turned + 0.4) - Math.abs(b - flight.turned + 0.4))
      GL?.warm(near, () => turns.length > 0)
    }, ms)
  }
  // A page that changed (a photograph laid down, a coffee picked) is photographed again.
  const changed = (e) => {
    const f = e.target.closest?.(".face")
    if (!f) return
    GL?.changed(+(f.dataset.recto ?? f.dataset.verso))
    if (!turns.length) ready()
  }

  // ---- The finger ----
  // A touch turns the page only at the two bottom corners of the lower page: the right one for what comes next (1), the
  // left one to go back (-1). Anywhere else it is never taken for a turn (0); a stroke still is. The shut book opens from
  // anywhere on its cover.
  const corner = (e, page) => {
    const lower = page.dataset.recto !== undefined
    if (el.classList.contains("shut")) return lower ? 1 : -1
    const r = page.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
    return !lower || y < 0.7 ? 0 : x > 0.7 ? 1 : x < 0.3 ? -1 : 0
  }
  // Where the finger is, in pages: down from where the binding of the open book is, and across from its left side.
  const spot = (e) => { const r = host.getBoundingClientRect(), a = where(); return { x: (e.clientX - r.left - a.left) / (PH * fit.s), y: (e.clientY - r.top - fit.y) / (PH * fit.s) - 1 } }

  let hand = null, swallow = 0
  // Take the leaf the finger means: the one ahead (1) or the one behind (-1).
  function grab(e, way) {
    const i = way > 0 ? flight.turned : flight.turned - 1
    if (!GL || i < 0 || i >= N) return false
    const T = flight.take(i), at = spot(e), tip = T.body.tx + shift / PH, from = way > 0 ? 1 : -1, wide = fit.pw / PH
    // At the foot of the page the paper is where the finger is. Taken further in, it goes faster than the finger, so that
    // a stroke from anywhere can carry it all the way.
    const reach = (at.y - shift / PH) * from
    // It is drawn over by the side the finger is on: the more the further out that is.
    const right = at.x >= wide / 2, lean = (right ? 1 : -1) * (0.05 + 0.3 * Math.abs(at.x / wide - 0.5) * 2)
    if (!T.shown) T.fan = lean
    Object.assign(T, { mode: "held", drive: null, moving: true, fanTo: lean })
    Object.assign(hand, { T, way, tip, right, wide, x0: at.x, y0: at.y, k: reach > 0.02 ? Math.min(2, Math.max(1, (T.body.tx * from + 1) / (2 * reach))) : 1.6, x: at.x, y: at.y, v: 0, miss: 0 })
    try { el.setPointerCapture(e.pointerId) } catch { /* the finger has already gone */ }
    flight.wake()
    return true
  }
  // A held leaf goes where the finger goes: its edge is kept under it. How high the hand is cannot be told from above, so
  // it is where a hand would be: low at either side, high over the binding.
  function follow(T, dt) {
    const L = T.body, c = L.card, h = hand
    if (!h || h.T !== T) return
    if (Math.abs(h.y - h.y0) < 0.012 && T.curlTo) return
    const want = Math.max(-1, Math.min(1, h.tip + (h.y - h.y0) * h.k - shift / PH))
    const flat = Math.max(-0.985, Math.min(0.985, want + h.miss)), z = height(flat, c)
    const was = L.hand || { x: L.tx, z: L.tz }
    // It comes after the finger with a very little weight, which is also what hides a finger's tremble.
    const soft = 1 - Math.exp(-dt / 0.028), x = was.x + (flat - was.x) * soft, y = was.z + (z - was.z) * soft
    L.hand = { x, z: y, vx: (x - was.x) / dt, vz: (y - was.z) / dt, grip: c ? 2200 : 1300 }
    T.moving = Math.abs(flat - x) > 0.0006 || Math.abs(z - y) > 0.0006
    // The thumb lets the corner unroll as the page comes up.
    T.curlTo = 0
    if (!T.sheet) return
    // The strip's edge and the sheet's corner are not quite the same place: what is left over is made up slowly. Drawn
    // inwards by the finger, the corner goes on ahead of the rest of the page.
    const s = T.sheet.corner, inward = h.right ? h.x0 - h.x : h.x - h.x0
    h.miss = Math.max(-0.14, Math.min(0.14, h.miss + (want - s.x) * Math.min(1, dt * 7)))
    if (!c) T.fanTo = (h.right ? 1 : -1) * Math.max(0.03, Math.min(0.9, Math.abs(T.fanTo) + (s.y - (h.wide - Math.max(0, inward))) * Math.min(1, dt * 5)))
    if (Math.abs(T.fanTo - T.fan) > 0.01) T.moving = true
  }

  const down = (e) => {
    if (!e.isPrimary || e.button) return
    const page = e.target.closest(".face")
    // Round the shut book is the desk, and a finger on the desk is the pen.
    if (!page || e.target.closest(".worldbox, .pad-mark")) return
    hand = { id: e.pointerId, cx: e.clientX, cy: e.clientY, t: e.timeStamp, T: null }
    // At a corner the page is in the hand at once, and its corner rolls up under the thumb; elsewhere it is taken when the
    // finger plainly draws a stroke.
    const way = e.target.closest(USED) ? 0 : corner(e, page)
    hand.free = way
    if (!way || !grab(e, way)) return
    const T = hand.T
    if (T.body.top > 0.05) return
    T.curlTo = T.body.card ? CARDLIFT : CURL; T.fanTo = Math.sign(T.fanTo) * (T.body.card ? 0.3 : CORNER)
    if (!T.shown) T.fan = T.fanTo
    if (T.body.card) T.body.hand = { x: (T.left ? -1 : 1) * 0.975, z: CARDLIFT, vx: 0, vz: 0, grip: 180 }
  }
  const move = (e) => {
    const h = hand
    if (!h || e.pointerId !== h.id) return
    if (e.pointerType === "mouse" && !e.buttons) return let_(e)
    const dx = e.clientX - h.cx, dy = e.clientY - h.cy
    if (Math.hypot(dx, dy) > 8) h.moved = true
    // Drawn the other way from a corner, the stroke means the other leaf: up takes the next by its foot, down brings the
    // last one back.
    if (h.T && !h.turnedOver && h.T.body.top < 0.2 && Math.abs(dy) > 22 && Math.abs(dy) > Math.abs(dx) && (dy < 0 ? 1 : -1) !== h.way) {
      h.turnedOver = true
      const old = h.T
      if (grab(e, dy < 0 ? 1 : -1)) release(old, h.free)
      return
    }
    if (!h.T) {
      if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(dx) * 1.1) return
      if (!grab(e, dy < 0 ? 1 : -1) && GL) hand = null
      return
    }
    const at = spot(e), dt = Math.max(0.004, (e.timeStamp - (h.seen || e.timeStamp - 16)) / 1000)
    h.v += ((at.y - h.y) * h.k / dt - h.v) * Math.min(1, dt / 0.04); h.seen = e.timeStamp
    h.x = at.x; h.y = at.y; h.T.moving = true
    flight.wake()
  }
  // Back where it came from: a leaf hardly lifted just lies down, one that is up is carried back.
  function release(T, way) {
    T.moving = false; T.body.hand = null
    if (!T.shown) flight.drop(T); else if (T.body.top < 0.2) flight.fall(T, -way); else flight.send(T, -way)
    tidy()
  }
  // Let go, a page goes the way it was going; let go slowly, to the side it is on.
  const let_ = (e) => {
    const h = hand
    if (!h || e.pointerId !== h.id) return
    hand = null
    const dx = e.clientX - h.cx, dy = e.clientY - h.cy, off = e.type === "pointercancel"
    // A stroke across turns a page by itself: to the left for what comes next, to the right to go back. Where no sheet
    // can be drawn, a stroke up or down does the same.
    const wide = !off && Math.abs(dx) >= 40 && Math.abs(dx) >= Math.abs(dy) * 1.3
    const T = h.T
    if (!T) {
      if (wide) { swallow = e.timeStamp; go(flight.turned + (dx < 0 ? 1 : -1)) }
      else if (!GL && !off && Math.abs(dy) > 40) { swallow = e.timeStamp; go(flight.turned + (dy < 0 ? 1 : -1)) }
      return
    }
    swallow = e.timeStamp
    if (T.mode !== "held") return
    const y = h.tip + (h.y - h.y0) * h.k - shift / PH, v = e.timeStamp - (h.seen || 0) > 90 ? 0 : h.v
    const tapped = h.free && !h.moved && e.timeStamp - h.t < 600
    if (wide && T.body.top < 0.45) {
      if ((dx < 0 ? 1 : -1) === h.way) { T.body.hand = null; return go(h.way > 0 ? T.i + 1 : T.i) }
      release(T, h.way)
      return go(flight.turned + (dx < 0 ? 1 : -1))
    }
    // Pages a second, back towards where it came from: a flick decides by itself, however short it was.
    const back = h.way * v
    const goes = !off && (tapped || back < -1.2 || (h.moved && back < 1.2 && h.way * (y + v * 0.18) < 0.25))
    T.moving = false
    if (!goes) return release(T, h.way)
    T.body.hand = null
    go(h.way > 0 ? T.i + 1 : T.i)
  }

  const click = (e) => {
    // The end of a stroke is not also a click on what lay under it.
    if (e.timeStamp - swallow < 400) { e.preventDefault(); e.stopPropagation(); return }
    const m = e.target.closest(".pad-mark")
    if (m) return go(+m.dataset.at)
    if (e.target.closest("[data-again]")) return go(1)
    const page = e.target.closest(".face")
    if (!page || e.target.closest(USED)) return
    const way = corner(e, page)
    if (way) go(flight.turned + way)
  }
  let keyed = 0
  const key = (e) => {
    if (e.target.closest?.("input, textarea, select")) return
    const way = ["ArrowDown", "ArrowRight", "PageDown"].includes(e.key) ? 1 : ["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key) ? -1 : e.key === " " && !e.target.closest?.(USED) ? 1 : 0
    if (!way) return
    e.preventDefault()
    // Held down, the pages keep coming, but not as fast as a keyboard can say so.
    if (e.repeat && e.timeStamp - keyed < 170) return
    keyed = e.timeStamp
    go(flight.turned + way)
  }
  const menu = (e) => { if (e.target.closest(".face") && !e.target.closest("a")) e.preventDefault() }
  // A stroke that starts on a link or a picture is a stroke, not the browser carrying the link away.
  const stay = (e) => e.preventDefault()

  // ---- The size of it ----
  let sized = 0
  function measure(again) {
    if (!fit.size(again)) return
    slide(); tidy()
    clearTimeout(sized)
    sized = setTimeout(() => { GL?.changed(); if (!turns.length) ready(0) }, again ? 0 : 300)
  }
  const ro = new ResizeObserver(() => measure())
  const heard = [
    [el, "pointerdown", down], [el, "pointermove", move], [el, "pointerup", let_], [el, "pointercancel", let_], [el, "click", click, true],
    [el, "contextmenu", menu], [el, "dragstart", stay], [el, "pagechange", changed], [window, "keydown", key],
  ]
  for (const [on, what, fn, how] of heard) on.addEventListener(what, fn, how)
  measure(true); tell(start)
  ro.observe(host)
  // The pages are measured again once the hand they are written in has arrived: it is wider than what stands in for it.
  if (document.fonts && document.fonts.status !== "loaded") document.fonts.ready.then(() => { if (alive) measure(true) })

  return {
    go, turned: () => flight.turned,
    // For tests: the leaves in the air, and what draws them.
    turns, get gl() { return GL },
    destroy() {
      alive = false
      for (const [on, what, fn, how] of heard) on.removeEventListener(what, fn, how)
      ro.disconnect()
      for (const t of [sized, late, warming]) clearTimeout(t)
      flight.stop()
      const gone = GL
      GL = null; gone?.dispose()
      Object.values(swell).forEach((d) => d.remove())
      delete document.documentElement.dataset.pad
    },
  }
}
