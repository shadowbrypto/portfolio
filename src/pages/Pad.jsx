import { memo, useEffect, useLayoutEffect, useRef } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import paperCss from "../book/paper.css?inline"
import bookCss from "../book/book.css?inline"
import padCss from "../book/pad.css?inline"
import { layPaper } from "../book/paper"
import { profile } from "../content"
import { Inside, SoFar } from "./Book"
import { AboutPage, CoffeeNotePage, CoffeePage, CoverPage, JobsPage, PhotoPage, PrintsPage, SidePage } from "./Pages"

// The book on a phone: the same book, turned a quarter so it is bound across the middle of the screen. What is the
// left-hand page on the desk is the upper page here and the right-hand page is the lower one; a page is lifted by
// its foot and goes up and over the binding. The pages are the desk book's own, at its size (480 by 600), and the
// whole of it is scaled to the screen. No pen and no desk: a finger turns pages.
const LEAVES = [
  { card: true, recto: <CoverPage hint="swipe up to open" />, verso: <Inside /> },
  { recto: <AboutPage marks="foot" />, verso: <JobsPage /> },
  { recto: <SidePage />, verso: <PhotoPage /> },
  { recto: <PrintsPage />, verso: <CoffeePage /> },
  { recto: <CoffeeNotePage />, verso: <SoFar /> },
]
const LAST = LEAVES.length
// How many leaves are turned when each section lies open, and the address and name of each opening.
const MARKS = [{ at: 1, label: "About Me", art: "rings" }, { at: 2, label: "Work", art: "petals" }, { at: 3, label: "Photos", art: "cells" }, { at: 4, label: "Coffee", art: "steps" }]
const PATHS = ["/", "/about", "/work", "/photos", "/coffee", "/coffee"]
const NAMES = ["", "About Me", "Work", "Photos", "Coffee", "The last page"]
const STRIPS = 14, PAGE = 600

// The pages are rendered once; after that the book moves them itself and React leaves them alone.
const Pages = memo(function Pages() {
  // A card page keeps the desk cover's own wear: it is found by its place in a cover, so each has one round it.
  const face = (leaf, i, side) => {
    const el = <div key={side + i} {...{ [`data-${side}`]: i }} className={`face ${side} ${leaf.card ? "card" : "paper"}`}>{leaf[side]}</div>
    return leaf.card ? <div key={side + i} className="cover">{el}</div> : el
  }
  return (
    <>
      {LEAVES.map((leaf, i) => face(leaf, i, "recto"))}
      {LEAVES.map((leaf, i) => face(leaf, i, "verso"))}
      <div className="cover rear"><div data-recto={LAST} className="face verso card back"></div></div>
    </>
  )
})

// The bookmarks on a phone are plain tabs under the book: a strip of each drawing with the section's name pasted on
// it, the same paper, hairline and label as on the desk, without the fold.
const Marks = memo(function Marks() {
  return (
    <nav className="pad-tabs" aria-label="Sections">
      {MARKS.map((m) => (
        <button key={m.at} type="button" className="tab" data-art={m.art} data-at={m.at} aria-label={`Open at ${m.label}`}><b>{m.label}</b></button>
      ))}
    </nav>
  )
})

// The turn is the desk book's own, the other way up (engine.js): the hand takes the far edge and carries it over,
// the paper at the binding is held and follows late, and between the two the sheet takes the curve of a strip held
// at one end. The same curve, the same lamp, the same times; card is stiff and slower.
const smooth = (x) => x * x * x * (x * (x * 6 - 15) + 10)
const unit = (x) => Math.min(1, Math.max(0, x))
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
function angle(u, p, lag, over) {
  const edge = 180 * smooth(unit(p * (1 + lag))), spine = 180 * smooth(unit(p * (1 + lag) - lag))
  const a = spine + (edge - spine) * (1 - (1 - u) * (1 - u))
  return over ? a : 180 - a
}
const dark = (a, back) => {
  const lit = (0.4 * Math.sin((a * Math.PI) / 180) + 0.86 * Math.cos((a * Math.PI) / 180)) * (back ? -1 : 1)
  return (unit((0.86 - lit) / 0.86) * 0.46).toFixed(3)
}

export default function Pad() {
  const book = useRef(null), at = useRef(0), busy = useRef(false), want = useRef(null), ready = useRef(new Map()), idle = useRef(0)
  const navigate = useNavigate(), { pathname } = useLocation()
  const path = useRef(pathname)
  path.current = pathname

  useLayoutEffect(() => layPaper(paperCss, bookCss, padCss), [])

  // Which two pages lie open: the back of leaf `top` above the binding, the front of leaf `bottom` below it.
  const lay = (top, bottom) => {
    const el = book.current
    el.querySelectorAll("[data-recto]").forEach((f) => f.classList.toggle("lies", +f.dataset.recto === bottom))
    el.querySelectorAll("[data-verso]").forEach((f) => f.classList.toggle("lies", +f.dataset.verso === top))
  }
  const settle = (t) => {
    const el = book.current
    at.current = t
    lay(t - 1, t)
    el.classList.toggle("shut", t === 0)
    el.querySelectorAll(".pad-tabs .tab").forEach((m) => { if (+m.dataset.at === t) m.setAttribute("aria-current", "true"); else m.removeAttribute("aria-current") })
    document.title = t === 0 || !NAMES[t] ? profile.name : `${NAMES[t]} · ${profile.name}`
    if (PATHS[t] !== path.current) { path.current = PATHS[t]; navigate(PATHS[t]) }
  }

  // One leaf goes over. It is cut across into strips, each hinged on the one before, so the page bends as paper
  // does: lifted by its far edge, which leads, while the part by the binding follows. Each strip holds a copy of
  // the page's front and, behind it, of its back, and is no larger than itself (a strip-wide box that hides the
  // rest of the copy), so a phone holds twelve slivers and not twenty-four pages.
  // The strips of one leaf, made ahead of the turn: copying a page fourteen times over is the slow part on a phone,
  // so the leaves that can be turned next (the one ahead and the one behind) are cut while the book lies still, and
  // a turn starts at once. They wait out of sight, and are cut again when a page changes what it shows.
  const cut = (i) => {
    const el = book.current, front = el.querySelector(`[data-recto="${i}"]`), back = el.querySelector(`[data-verso="${i}"]`)
    const sh = PAGE / STRIPS, flip = document.createElement("div"), strips = []
    flip.className = "flip waits"
    let parent = flip
    for (let k = 0; k < STRIPS; k++) {
      const st = document.createElement("div"), shades = []
      st.className = "strip"
      st.style.top = `${k ? sh : 0}px`
      for (const [side, src, y] of [["front", front, -k * sh], ["back", back, -(PAGE - (k + 1) * sh)]]) {
        const w = document.createElement("div"), copy = src.cloneNode(true), shade = document.createElement("div")
        w.className = `w ${side}${src.parentElement.classList.contains("cover") ? " cover" : ""}`
        copy.classList.remove("lies"); copy.classList.add("copy"); copy.style.top = `${y}px`
        copy.removeAttribute("data-recto"); copy.removeAttribute("data-verso")
        shade.className = "shade"
        w.append(copy, shade); st.append(w); shades.push(shade)
      }
      parent.append(st); parent = st; strips.push({ st, shades })
    }
    el.append(flip)
    return { flip, strips, card: front.classList.contains("card") }
  }
  const drop = () => { clearTimeout(idle.current); ready.current.forEach((c) => c.flip.remove()); ready.current.clear() }
  const prepare = () => {
    clearTimeout(idle.current)
    idle.current = setTimeout(() => {
      if (busy.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return
      const t = at.current, wanted = [t, t - 1].filter((i) => i >= 0 && i < LAST)
      ready.current.forEach((c, i) => { if (!wanted.includes(i)) { c.flip.remove(); ready.current.delete(i) } })
      // One at a time, so cutting never holds a finger up.
      const next = wanted.find((i) => !ready.current.has(i))
      if (next === undefined) return
      ready.current.set(next, cut(next))
      prepare()
    }, 260)
  }

  const turnLeaf = (i, forward, dur, quick, delay, cast) => new Promise((done) => {
    const el = book.current
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return done(null)
    const made = ready.current.get(i) || cut(i)
    ready.current.delete(i)
    const { flip, strips } = made, lag = made.card ? 0.05 : quick ? 0.26 : 0.3
    flip.classList.remove("waits")
    // The clock starts once the strips have been drawn the first time, so a slow first frame is not a jump.
    let from = 0, drawn = 0
    const frame = (now) => {
      if (drawn < 2) { drawn++; from = now + delay }
      const p = unit((now - from) / dur)
      let before = 0
      strips.forEach(({ st, shades }, k) => {
        const a0 = angle(k / STRIPS, p, lag, forward), a1 = angle((k + 1) / STRIPS, p, lag, forward), a = (a0 + a1) / 2
        st.style.transform = `rotateX(${(a - before).toFixed(3)}deg)`
        before = a
        // In a riffle the leaves lie in their piles: on the lower pile the earlier leaf is on top, on the upper the later.
        if (k === STRIPS - 1) flip.style.zIndex = a > 90 ? 40 + i : 40 - i
        shades[0].style.setProperty("--a0", dark(a0, false)); shades[0].style.setProperty("--a1", dark(a1, false))
        shades[1].style.setProperty("--a0", dark(a1, true)); shades[1].style.setProperty("--a1", dark(a0, true))
      })
      // The shadow it throws: first on the page it leaves, then on the one it comes down on.
      const lean = forward ? p : 1 - p
      cast[i] = [Math.sin(Math.PI * unit(lean * 1.7)) * 0.7, Math.sin(Math.PI * unit((lean - 0.42) * 1.7)) * 0.7]
      const all = Object.values(cast)
      el.style.setProperty("--below", Math.max(...all.map((c) => c[0])).toFixed(3))
      el.style.setProperty("--above", Math.max(...all.map((c) => c[1])).toFixed(3))
      if (p < 1) requestAnimationFrame(frame)
      else done(flip)
    }
    requestAnimationFrame(frame)
  })

  // Open the book with `to` leaves turned. Several leaves riffle as on the desk: each sets off a moment after the
  // one before and they are in the air together, not one waiting for the other.
  const go = async (to) => {
    to = clamp(to, 0, LAST)
    if (busy.current) { want.current = to; return }
    busy.current = true
    while (to !== at.current) {
      const t = at.current, forward = to > t, el = book.current
      const leaves = forward ? Array.from({ length: to - t }, (_, k) => t + k) : Array.from({ length: t - to }, (_, k) => t - 1 - k)
      const quick = leaves.length > 1, cast = {}
      if (forward && t === 0) el.classList.remove("shut")
      // Under the leaves in the air: the page they leave behind and the page they are going to cover.
      lay(Math.min(t, to) - 1, Math.max(t, to))
      el.classList.add("turning")
      const flips = await Promise.all(leaves.map((i, k) => turnLeaf(i, forward, LEAVES[i].card ? 1450 : quick ? 820 : 1150, quick, k * 150, cast)))
      settle(to)
      // The page that now lies there is already drawn under the leaf: the leaf is taken away a frame later, so there
      // is never a moment with neither.
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
      flips.forEach((f) => f && f.remove())
      el.classList.remove("turning")
      if (want.current !== null) { to = want.current; want.current = null }
    }
    busy.current = false
    prepare()
  }
  const goRef = useRef(go)
  goRef.current = go

  // The size: everything is drawn at the desk book's size and scaled to fit the screen, bookmarks included.
  useLayoutEffect(() => {
    const el = book.current, box = el.parentElement
    // The whole open book is always on the screen, so its height sets the scale; the pages are then made as wide as
    // the screen (never narrower than the desk book's), so the screen is the book and not the desk.
    const pad = el.closest(".pad")
    const fit = () => {
      const w = pad.clientWidth, h = pad.clientHeight, k = Math.min((w - 8) / 480, (h - 8) / 1250), pw = Math.max(480, Math.min(780, (w - 8) / k))
      el.style.setProperty("--s", k.toFixed(4)); el.style.setProperty("--pw", `${pw.toFixed(1)}px`)
      el.style.setProperty("--y", `${Math.max(4, (h - 1250 * k) / 2).toFixed(1)}px`)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(pad)
    const start = PATHS.indexOf(path.current)
    settle(start > 0 ? start : 0)
    prepare()
    const changed = () => { if (!busy.current) { drop(); prepare() } }
    el.addEventListener("pagechange", changed)
    if (import.meta.env.DEV) window.__pad = { go: (n) => goRef.current(n), at: () => at.current }
    return () => { ro.disconnect(); el.removeEventListener("pagechange", changed); drop() }
  }, [])

  // The address changed some other way (back, forward, a slip inside the cover): open the book there.
  useEffect(() => {
    const t = PATHS.indexOf(pathname)
    if (t >= 0 && PATHS[at.current] !== pathname) goRef.current(t)
  }, [pathname])

  // A finger: up for what comes next, down to go back. Not on the map, which is moved about with a finger itself.
  useEffect(() => {
    const el = book.current
    let stroke = null, swiped = 0
    const down = (e) => { stroke = e.isPrimary && !e.target.closest(".worldbox") ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp } : null }
    const up = (e) => {
      const s = stroke
      stroke = null
      if (!s || e.pointerId !== s.id || e.type === "pointercancel") return
      const dx = e.clientX - s.x, dy = e.clientY - s.y
      if (Math.abs(dy) < 40 || Math.abs(dy) < Math.abs(dx) * 1.3 || e.timeStamp - s.t > 900) return
      swiped = e.timeStamp
      goRef.current(at.current + (dy < 0 ? 1 : -1))
    }
    const click = (e) => {
      if (e.timeStamp - swiped < 400) { e.preventDefault(); e.stopPropagation(); return }
      const mark = e.target.closest(".pad-tabs .tab")
      if (mark) return goRef.current(+mark.dataset.at)
      if (at.current === 0 && e.target.closest(".face")) goRef.current(1)
    }
    const key = (e) => {
      if (e.target.closest("input, textarea")) return
      if (["ArrowDown", "ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); goRef.current(at.current + 1) }
      if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); goRef.current(at.current - 1) }
    }
    el.addEventListener("pointerdown", down); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up)
    el.addEventListener("click", click, true); addEventListener("keydown", key)
    return () => { el.removeEventListener("pointerdown", down); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("click", click, true); removeEventListener("keydown", key) }
  }, [])

  return (
    <main className="pad">
      <div className="pad-fit">
        <div className="pad-book shut" ref={book}>
          <Pages />
          <div className="cast above"></div>
          <div className="cast below"></div>
          <Marks />
        </div>
      </div>
    </main>
  )
}
