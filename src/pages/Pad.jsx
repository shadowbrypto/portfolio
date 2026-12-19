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
export const LEAVES = [
  { card: true, recto: <CoverPage hint="swipe up to open" />, verso: <Inside /> },
  { recto: <AboutPage marks="foot" />, verso: <JobsPage /> },
  { recto: <SidePage />, verso: <PhotoPage /> },
  { recto: <PrintsPage />, verso: <CoffeePage /> },
  { recto: <CoffeeNotePage />, verso: <SoFar /> },
]
export const LAST = LEAVES.length
// How many leaves are turned when each section lies open, and the address and name of each opening.
export const MARKS = [{ at: 1, label: "About Me", art: "rings" }, { at: 2, label: "Work", art: "petals" }, { at: 3, label: "Photos", art: "cells" }, { at: 4, label: "Coffee", art: "steps" }]
const PATHS = ["/", "/about", "/work", "/photos", "/coffee", "/coffee"]
export const NAMES = ["", "About Me", "Work", "Photos", "Coffee", "The last page"]
const STRIPS = 14, PAGE = 600

// The pages are rendered once; after that the book moves them itself and React leaves them alone.
export const Pages = memo(function Pages() {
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
export const Marks = memo(function Marks() {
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
  // the page's front and, behind it, of its back, and is no larger than itself.
  //
  // A phone is slow at three things, and a turn does none of them while it runs:
  // - copying pages: the leaf ahead and the leaf behind are cut while the book lies still, and lie ready, already
  //   drawn, under the open pages;
  // - drawing: nothing is painted during a turn. Strips only turn and their shades only fade, which the browser
  //   does with the pictures it already has;
  // - script: the whole turn is worked out beforehand and handed to the browser as animations, so it runs at the
  //   screen's own rate whatever the page's script is doing.
  const cut = (i, forward) => {
    const el = book.current, front = el.querySelector(`[data-recto="${i}"]`), back = el.querySelector(`[data-verso="${i}"]`)
    const sh = PAGE / STRIPS, flip = document.createElement("div"), fold = document.createElement("div"), strips = []
    flip.className = "flip"
    fold.className = "fold"
    flip.append(fold)
    let parent = flip
    for (let k = 0; k < STRIPS; k++) {
      const st = document.createElement("div"), shades = [], sides = []
      st.className = "strip"
      st.style.top = `${k ? sh : 0}px`
      // Where it waits: lying on the page it will leave.
      if (!k && !forward) st.style.transform = "rotateX(180deg)"
      for (const [side, src, y] of [["front", front, -k * sh], ["back", back, -(PAGE - (k + 1) * sh)]]) {
        const w = document.createElement("div"), copy = src.cloneNode(true), shade = document.createElement("div")
        w.className = `w ${side}${src.parentElement.classList.contains("cover") ? " cover" : ""}`
        copy.classList.remove("lies", "near"); copy.classList.add("copy"); copy.style.top = `${y}px`
        copy.removeAttribute("data-recto"); copy.removeAttribute("data-verso")
        shade.className = "shade"
        // Which side of a strip faces the eye is said outright (Safari does not reliably hide the back of a sheet).
        if ((side === "back") === forward) w.style.opacity = 0
        w.append(copy, shade); st.append(w); shades.push(shade); sides.push(w)
      }
      parent.append(st); parent = st; strips.push({ st, shades, sides })
    }
    el.append(flip)
    return { flip, fold, strips, forward, card: front.classList.contains("card") }
  }
  const drop = () => { clearTimeout(idle.current); ready.current.forEach((c) => c.flip.remove()); ready.current.clear() }
  // The pages a single turn can bring up are kept drawn, small, under the lower page; the rest are not drawn at all.
  const near = (t) => {
    const el = book.current
    el.querySelectorAll("[data-recto]").forEach((f) => f.classList.toggle("near", [t - 1, t, t + 1].includes(+f.dataset.recto)))
    el.querySelectorAll("[data-verso]").forEach((f) => f.classList.toggle("near", [t - 2, t - 1, t].includes(+f.dataset.verso)))
  }
  const prepare = () => {
    clearTimeout(idle.current)
    idle.current = setTimeout(() => {
      if (busy.current) return
      const t = at.current
      near(t)
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
      const wanted = [t, t - 1].filter((i) => i >= 0 && i < LAST)
      ready.current.forEach((c, i) => { if (!wanted.includes(i)) { c.flip.remove(); ready.current.delete(i) } })
      // One at a time, so cutting never holds a finger up.
      const next = wanted.find((i) => !ready.current.has(i))
      if (next === undefined) return
      ready.current.set(next, cut(next, next === t))
      prepare()
    }, 220)
  }

  const SAMPLES = 36
  const turnLeaf = (i, forward, dur, quick, delay) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return null
    let made = ready.current.get(i)
    ready.current.delete(i)
    if (made && made.forward !== forward) { made.flip.remove(); made = null }
    made ||= cut(i, forward)
    const { flip, fold, strips } = made, lag = made.card ? 0.05 : quick ? 0.26 : 0.3
    const timing = { duration: dur, delay, fill: "both", easing: "linear" }
    const turns = strips.map(() => []), fronts = strips.map(() => []), backs = strips.map(() => []), faces = strips.map(() => []), folds = []
    let over = 0.5
    for (let j = 0; j <= SAMPLES; j++) {
      const p = j / SAMPLES
      let before = 0
      for (let k = 0; k < STRIPS; k++) {
        const a = (angle(k / STRIPS, p, lag, forward) + angle((k + 1) / STRIPS, p, lag, forward)) / 2
        turns[k].push({ transform: `rotateX(${(a - before).toFixed(3)}deg)` })
        fronts[k].push({ opacity: dark(a, false) }); backs[k].push({ opacity: dark(a, true) }); faces[k].push(a < 90)
        before = a
      }
      if (j && (before > 90) !== (forward ? false : true) && over === 0.5) over = p
      folds.push({ opacity: (Math.sin(Math.PI * p) * 0.8).toFixed(3) })
    }
    const anims = []
    strips.forEach(({ st, shades, sides }, k) => {
      anims.push(st.animate(turns[k], timing), shades[0].animate(fronts[k], timing), shades[1].animate(backs[k], timing))
      // The side that faces the eye changes at once as the strip passes upright, where it is seen edge on.
      anims.push(sides[0].animate(faces[k].map((f) => ({ opacity: f ? 1 : 0, easing: "steps(1, jump-end)" })), timing), sides[1].animate(faces[k].map((f) => ({ opacity: f ? 0 : 1, easing: "steps(1, jump-end)" })), timing))
    })
    anims.push(fold.animate(folds, timing))
    // In a riffle the leaves lie in their piles: on the lower pile the earlier leaf is on top, on the upper the later.
    flip.style.zIndex = forward ? 40 - i : 40 + i
    const swap = setTimeout(() => { flip.style.zIndex = forward ? 40 + i : 40 - i }, delay + dur * over)
    return { flip, dur, delay, done: anims[0].finished.catch(() => {}).then(() => clearTimeout(swap)) }
  }

  // Open the book with `to` leaves turned. Several leaves riffle as on the desk: each sets off a moment after the
  // one before and they are in the air together, not one waiting for the other.
  const go = async (to) => {
    to = clamp(to, 0, LAST)
    if (busy.current) { want.current = to; return }
    busy.current = true
    clearTimeout(idle.current)
    while (to !== at.current) {
      const t = at.current, forward = to > t, el = book.current
      const leaves = forward ? Array.from({ length: to - t }, (_, k) => t + k) : Array.from({ length: t - to }, (_, k) => t - 1 - k)
      const quick = leaves.length > 1
      if (forward && t === 0) el.classList.remove("shut")
      // Under the leaves in the air: the page they leave behind and the page they are going to cover.
      lay(Math.min(t, to) - 1, Math.max(t, to))
      const flips = leaves.map((i, k) => turnLeaf(i, forward, LEAVES[i].card ? 1450 : quick ? 820 : 1150, quick, k * 150)).filter(Boolean)
      // The shadow the leaves throw: first on the page they leave, then on the one they come down on.
      const total = Math.max(0, ...flips.map((f) => f.dur + f.delay)), below = [], above = []
      for (let j = 0; flips.length && j <= 48; j++) {
        const leans = flips.map((f) => { const p = unit(((j / 48) * total - f.delay) / f.dur); return forward ? p : 1 - p })
        below.push({ opacity: Math.max(...leans.map((l) => Math.sin(Math.PI * unit(l * 1.7)) * 0.7)).toFixed(3) })
        above.push({ opacity: Math.max(...leans.map((l) => Math.sin(Math.PI * unit((l - 0.42) * 1.7)) * 0.7)).toFixed(3) })
      }
      const casts = flips.length ? [el.querySelector(".cast.below").animate(below, { duration: total, fill: "both" }), el.querySelector(".cast.above").animate(above, { duration: total, fill: "both" })] : []
      await Promise.all(flips.map((f) => f.done))
      settle(to)
      // The page that now lies there is already drawn under the leaf: the leaf is taken away a frame later, so there
      // is never a moment with neither.
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
      flips.forEach((f) => f.flip.remove())
      casts.forEach((c) => c.cancel())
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
    near(at.current)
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
    let stroke = null, swiped = 0, hold = null
    const USED = "a, button, input, textarea, select, label, [data-still], .worldbox"
    // A finger held down on a page keeps the pages coming, a little faster as they go, until it lifts or moves off.
    const letGo = (e) => { if (hold) { if (hold.fired && e) swiped = e.timeStamp; clearTimeout(hold.timer); hold = null } }
    const keepOn = () => {
      if (!hold) return
      hold.fired = true
      hold.to = clamp(hold.to + (hold.back ? -1 : 1), 0, LAST)
      goRef.current(hold.to)
      hold.timer = setTimeout(keepOn, Math.max(170, 330 - hold.n++ * 28))
    }
    const drift = (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > (hold.fired ? 40 : 8)) letGo(e) }
    const down = (e) => {
      stroke = e.isPrimary && !e.target.closest(".worldbox") ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp } : null
      letGo()
      const page = e.isPrimary && !e.button && e.target.closest(".face")
      if (page && !e.target.closest(USED)) hold = { back: page.dataset.verso !== undefined && !page.classList.contains("back"), n: 0, to: at.current, x: e.clientX, y: e.clientY, fired: false, timer: setTimeout(keepOn, 260) }
    }
    const up = (e) => {
      const s = stroke
      stroke = null
      const kept = hold?.fired
      letGo(e)
      if (kept) return
      if (!s || e.pointerId !== s.id || e.type === "pointercancel") return
      const dx = e.clientX - s.x, dy = e.clientY - s.y
      // Up or to the left for what comes next, down or to the right to go back.
      const tall = Math.abs(dy) >= 40 && Math.abs(dy) >= Math.abs(dx) * 1.3, wide = Math.abs(dx) >= 40 && Math.abs(dx) >= Math.abs(dy) * 1.3
      if ((!tall && !wide) || e.timeStamp - s.t > 900) return
      swiped = e.timeStamp
      goRef.current(at.current + ((tall ? dy : dx) < 0 ? 1 : -1))
    }
    const click = (e) => {
      if (e.timeStamp - swiped < 400) { e.preventDefault(); e.stopPropagation(); return }
      const mark = e.target.closest(".pad-tabs .tab")
      if (mark) return goRef.current(+mark.dataset.at)
      // A tap on a page turns it: the lower page for what comes next, the upper to go back. Not on anything that
      // is used in place (a link, a button, the map).
      const page = e.target.closest(".face")
      if (!page || e.target.closest(USED)) return
      goRef.current(at.current + (page.dataset.verso !== undefined && !page.classList.contains("back") ? -1 : 1))
    }
    // A stroke that starts on a link or a picture is a stroke, not the browser carrying the link away.
    const carry = (e) => e.preventDefault()
    // A finger held on a page is turning pages, not asking for the browser's menu.
    const menu = (e) => { if (e.target.closest(".face") && !e.target.closest("a")) e.preventDefault() }
    const key = (e) => {
      if (e.target.closest("input, textarea")) return
      if (["ArrowDown", "ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); goRef.current(at.current + 1) }
      if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); goRef.current(at.current - 1) }
    }
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", drift); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up)
    el.addEventListener("click", click, true); el.addEventListener("contextmenu", menu); el.addEventListener("dragstart", carry); addEventListener("keydown", key)
    return () => { letGo(); el.removeEventListener("contextmenu", menu); el.removeEventListener("dragstart", carry); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", drift); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("click", click, true); removeEventListener("keydown", key) }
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
