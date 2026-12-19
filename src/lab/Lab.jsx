import { useEffect, useLayoutEffect, useRef, useState } from "react"
import paperCss from "../book/paper.css?inline"
import bookCss from "../book/book.css?inline"
import padCss from "../book/pad.css?inline"
import labCss from "./lab.css?inline"
import { layPaper } from "../book/paper"
import { profile } from "../content"
import { LEAVES, LAST, NAMES, Pages, Marks } from "../pages/Pad"
import { shoot } from "./shot"
import { createSheets } from "./sheet"

// A trial of the phone book's turn, at its own address so it can be held against the book as published. The book,
// its pages and its tabs are the phone book's own (Pad.jsx). What differs is the leaf in the air and the hand:
// - the leaf is one sheet drawn by the graphics chip (sheet.js) from a photograph of the page (shot.js), so
//   nothing on the page moves or is drawn again while it turns;
// - the leaf follows the finger: drag it over and let go, and it falls the way it was going, at the speed it had;
// - a tap on a page turns it (the lower page for what comes next, the upper to go back), and a finger held down
//   keeps the pages coming, faster as they go;
// - leaves are on their own: one can be taken while another is still coming down.
const smooth = (x) => x * x * x * (x * (x * 6 - 15) + 10)
const unit = (x) => Math.min(1, Math.max(0, x))
const mix = (a, b, t) => a + (b - a) * unit(t)
// A leaf let go: it leaves at the speed the finger had and comes down still moving, as paper does.
const fall = (g, launch) => { const g2 = g * g, g3 = g2 * g; return (g3 - 2 * g2 + g) * launch + (3 * g2 - 2 * g3) + (g3 - g2) * 0.5 }
const USED = "a, button, input, textarea, select, label, [data-still], .worldbox"

export default function Lab() {
  const book = useRef(null), pad = useRef(null)
  const [plain, setPlain] = useState(false)

  useLayoutEffect(() => layPaper(paperCss, bookCss, padCss, labCss), [])

  useEffect(() => {
    const el = book.current, host = pad.current
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    let gl = null, at = 0, turns = [], raf = 0, last = 0, round = 0, waiting = 0, gone = false
    if (!still) { try { gl = createSheets(el, host) } catch { setPlain(true) } }

    const face = (side, i) => el.querySelector(`[data-${side}="${i}"]`)
    const inAir = (i) => turns.some((T) => T.i === i && T.shown && !T.landed)
    const live = (i) => turns.find((T) => T.i === i && !T.landed && !T.dead)

    // Which two pages lie open under whatever is in the air: the nearest leaf on each side that is lying down.
    const lay = () => {
      let top = -1, bottom = LAST
      for (let i = at - 1; i >= 0; i--) if (!inAir(i)) { top = i; break }
      for (let i = at; i < LAST; i++) if (!inAir(i)) { bottom = i; break }
      el.querySelectorAll("[data-recto]").forEach((f) => f.classList.toggle("lies", +f.dataset.recto === bottom))
      el.querySelectorAll("[data-verso]").forEach((f) => f.classList.toggle("lies", +f.dataset.verso === top))
      el.classList.toggle("shut", top === -1 && bottom === 0)
    }
    // The pages a turn can bring up are kept drawn under the lower page, so landing only moves them.
    const near = () => {
      el.querySelectorAll("[data-recto]").forEach((f) => f.classList.toggle("near", Math.abs(+f.dataset.recto - at) <= 1))
      el.querySelectorAll("[data-verso]").forEach((f) => f.classList.toggle("near", [at - 2, at - 1, at].includes(+f.dataset.verso)))
    }
    const say = () => {
      el.querySelectorAll(".pad-tabs .tab").forEach((m) => { if (+m.dataset.at === at) m.setAttribute("aria-current", "true"); else m.removeAttribute("aria-current") })
      document.title = at === 0 || !NAMES[at] ? `Turn trial · ${profile.name}` : `${NAMES[at]} · Turn trial · ${profile.name}`
      near()
    }

    // Photographs are as sharp as the screen shows the page, no sharper.
    const sharp = () => Math.min(2, Math.max(1, Math.ceil((parseFloat(el.style.getPropertyValue("--s")) || 0.6) * devicePixelRatio * 4) / 4))
    const fail = () => {
      if (gone || !gl) return
      turns.forEach((T) => { T.dead = true; T.sheet?.dispose() }); turns = []
      gl.dispose(); gl = null
      lay(); setPlain(true)
    }

    // Every leaf is photographed while the book lies still, nearest first, one at a time, giving way to a turn.
    const idle = () => new Promise((done) => "requestIdleCallback" in window ? requestIdleCallback(done, { timeout: 500 }) : setTimeout(done, 80))
    const warm = async () => {
      const mine = ++round
      if (!gl) return
      const order = LEAVES.map((_, i) => i).sort((a, b) => Math.abs(a + 0.5 - at) - Math.abs(b + 0.5 - at))
      for (const i of order) for (const side of ["recto", "verso"]) {
        await idle()
        if (mine !== round || turns.length || gone) return
        await shoot(face(side, i), sharp()).catch(() => {})
      }
    }

    const kick = () => { if (!raf) raf = requestAnimationFrame(frame) }
    const begin = (i, forward) => {
      const T = { i, forward, e: forward ? 0 : 1, mode: "wait", sheet: null, shown: false, landed: 0, dead: false, hand: 0.5 + (Math.random() - 0.5) * 0.6, handTo: null, speed: 0 }
      turns.push(T)
      round++
      waiting++
      Promise.all([shoot(face("recto", i), sharp()), shoot(face("verso", i), sharp())]).then(([front, back]) => {
        waiting--
        if (T.dead || !gl) return
        T.sheet = gl.sheet(front, back, { card: !!LEAVES[i].card })
        T.sheet.forward = forward; T.sheet.hand = T.handTo ?? T.hand
        if (T.mode !== "drag") T.start = performance.now() + (T.delay || 0)
        kick()
      }).catch(() => { waiting--; fail() })
      return T
    }
    // Send a leaf on its way by itself: to lie turned (1) or unturned (0).
    const send = (i, forward, delay, dur) => {
      const T = live(i) || begin(i, forward)
      Object.assign(T, { mode: "auto", from: T.e, to: forward ? 1 : 0, delay, launch: null })
      T.dur = dur * Math.max(0.3, Math.abs(T.to - T.from))
      T.start = T.sheet ? performance.now() + delay : null
      return T
    }

    function frame(now) {
      raf = 0
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60
      last = now
      let changed = false
      for (const T of turns) {
        if (!T.sheet) continue
        if (T.landed) { if (++T.landed > 3) { T.sheet.dispose(); T.dead = true } continue }
        if (T.mode === "drag") {
          const d = (T.target - T.e) * (1 - Math.pow(0.01, dt / 0.22))
          T.e += d; T.speed = d / dt
          T.sheet.hand += (T.handTo - T.sheet.hand) * (1 - Math.pow(0.01, dt / 0.3))
        } else if (T.start != null) {
          const g = unit((now - T.start) / T.dur)
          T.e = unit(T.from + (T.to - T.from) * (T.launch == null ? smooth(g) : fall(g, T.launch)))
          if (g >= 1) { T.e = T.to; T.landed = 1; changed = true }
        }
        T.sheet.e = T.e
        // In the piles the leaves lie in order: on the lower pile the earlier leaf is on top, on the upper the later.
        T.sheet.z = 1 + (1 - T.e) * (LAST - T.i) * 0.7 + T.e * (T.i + 1) * 0.7
        if (!T.shown) { T.shown = true; changed = true }
      }
      turns = turns.filter((T) => !T.dead)
      if (!gl) return
      gl.draw()
      // The page under a leaf is changed in the same frame as the leaf is drawn, so there is never neither.
      if (changed) lay()
      if (turns.length) kick(); else { last = 0; if (!waiting) warm() }
    }

    // Open the book with `to` leaves turned. Several riffle: each sets off a moment after the one before.
    const go = (to, time) => {
      to = Math.max(0, Math.min(LAST, to))
      if (to === at) return
      if (!gl) { at = to; lay(); say(); return }
      const many = Math.abs(to - at) > 1
      const dur = (i) => time || (LEAVES[i].card ? 1450 : many ? 820 : 1150)
      if (to > at) for (let i = at, k = 0; i < to; i++, k++) send(i, true, k * 150, dur(i))
      else for (let i = at - 1, k = 0; i >= to; i--, k++) send(i, false, k * 150, dur(i))
      at = to
      say(); kick()
    }

    const fit = () => {
      const w = host.clientWidth, h = host.clientHeight, k = Math.min((w - 8) / 480, (h - 8) / 1250), pw = Math.max(480, Math.min(780, (w - 8) / k))
      el.style.setProperty("--s", k.toFixed(4)); el.style.setProperty("--pw", `${pw.toFixed(1)}px`)
      el.style.setProperty("--y", `${Math.max(4, (h - 1250 * k) / 2).toFixed(1)}px`)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(host)
    lay(); say(); warm()
    const changedPage = () => { if (!turns.length) warm() }
    el.addEventListener("pagechange", changedPage)

    // The hand. A drag takes the leaf; a tap turns one; a finger held down keeps them coming.
    let press = null, swallow = 0, hold = null
    const stopHold = () => { if (hold) { clearTimeout(hold.timer); hold = null } }
    const again = () => {
      if (!hold) return
      const next = at + (hold.forward ? 1 : -1)
      if (next < 0 || next > LAST) return stopHold()
      const time = mix(1150, 680, hold.count / 6)
      go(next, LEAVES[hold.forward ? at : at - 1].card ? 1450 : time)
      hold.fired = true
      hold.timer = setTimeout(again, time * mix(0.26, 0.15, hold.count / 6))
      hold.count++
    }
    const down = (e) => {
      if (!e.isPrimary || e.button) return
      const page = e.target.closest(".face")
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, T: null, drag: !e.target.closest(".worldbox, .pad-tabs"), moved: false }
      stopHold()
      if (page && !e.target.closest(USED)) hold = { forward: page.dataset.recto !== undefined, count: 0, fired: false, timer: setTimeout(again, 260) }
    }
    const move = (e) => {
      if (!press || e.pointerId !== press.id) return
      const dx = e.clientX - press.x, dy = e.clientY - press.y, box = el.getBoundingClientRect()
      if (press.T) {
        const T = press.T
        T.target = unit(T.base - (e.clientY - T.y0) / (box.height * 0.55))
        T.handTo = unit((e.clientX - box.left) / box.width)
        kick()
        return
      }
      if (Math.hypot(dx, dy) > (hold?.fired ? 40 : 8)) { stopHold(); press.moved = true }
      if (hold?.fired || !press.drag || !gl || Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(dx) * 1.1) return
      // The leaf this stroke means: up takes the next leaf by its foot, down brings the last one back.
      const forward = dy < 0, i = forward ? at : at - 1
      if (i < 0 || i >= LAST) { press.drag = false; return }
      const T = live(i) || begin(i, forward)
      Object.assign(T, { mode: "drag", intent: forward, base: T.e, target: T.e, y0: e.clientY, handTo: unit((e.clientX - box.left) / box.width) })
      press.T = T
      try { el.setPointerCapture(e.pointerId) } catch { /* the finger has already gone */ }
      kick()
    }
    const up = (e) => {
      if (!press || e.pointerId !== press.id) return
      const p = press
      press = null
      if (hold?.fired) swallow = e.timeStamp
      stopHold()
      if (!p.T) {
        // A stroke across turns a page by itself: to the left for what comes next, to the right to go back. Where
        // no sheet can be drawn, a stroke up or down does the same.
        const dx = e.clientX - p.x, dy = e.clientY - p.y
        if (!p.drag || e.type === "pointercancel") return
        if (Math.abs(dx) >= 40 && Math.abs(dx) >= Math.abs(dy) * 1.3) { swallow = e.timeStamp; go(at + (dx < 0 ? 1 : -1)) }
        else if (!gl && Math.abs(dy) > 40) { swallow = e.timeStamp; go(at + (dy < 0 ? 1 : -1)) }
        return
      }
      swallow = e.timeStamp
      const T = p.T, toward = T.intent ? 1 : -1
      const done = T.intent ? Math.max(T.e, T.target) : 1 - Math.min(T.e, T.target)
      const keep = e.type !== "pointercancel" && (done >= 0.14 || (T.speed * toward > 0.9 && done > 0.03))
      const to = keep === T.intent ? 1 : 0
      const far = Math.max(Math.abs(to - T.e), 0.001), dur = Math.max(0.24, 0.95 * Math.sqrt(far))
      Object.assign(T, { mode: "fall", from: T.e, to, start: T.sheet ? performance.now() : null, delay: 0, dur: dur * 1000, launch: Math.max(0, Math.min(2.2, (T.speed * Math.sign(to - T.e) * dur) / far)) })
      if (keep) { at = T.intent ? T.i + 1 : T.i; say() }
      kick()
    }
    const click = (e) => {
      if (e.timeStamp - swallow < 400) { e.preventDefault(); e.stopPropagation(); return }
      const mark = e.target.closest(".pad-tabs .tab")
      if (mark) return go(+mark.dataset.at)
      const page = e.target.closest(".face")
      if (!page || e.target.closest(USED)) return
      go(at + (page.dataset.recto !== undefined ? 1 : -1))
    }
    const key = (e) => {
      if (e.target.closest("input, textarea")) return
      if (["ArrowDown", "ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(at + 1) }
      if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); go(at - 1) }
    }
    const menu = (e) => { if (e.target.closest(".face") && !e.target.closest("a")) e.preventDefault() }
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up)
    el.addEventListener("click", click, true); el.addEventListener("contextmenu", menu); addEventListener("keydown", key)
    if (import.meta.env.DEV) window.__lab = { go, at: () => at, turns: () => turns.map((T) => ({ i: T.i, e: +T.e.toFixed(3), mode: T.mode, shown: T.shown, landed: T.landed })) }

    return () => {
      gone = true
      cancelAnimationFrame(raf); stopHold(); ro.disconnect()
      el.removeEventListener("pagechange", changedPage)
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up)
      el.removeEventListener("click", click, true); el.removeEventListener("contextmenu", menu); removeEventListener("keydown", key)
      gl?.dispose()
    }
  }, [])

  return (
    <main className="pad" ref={pad}>
      <div className="pad-fit">
        <div className="pad-book shut" ref={book}>
          <Pages />
          <Marks />
        </div>
      </div>
      {plain && <p className="lab-note">This browser cannot draw the turning sheet, so pages change without turning.</p>}
    </main>
  )
}
