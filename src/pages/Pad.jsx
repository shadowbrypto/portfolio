import { memo, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import paperCss from "../book/paper.css?inline"
import bookCss from "../book/book.css?inline"
import padCss from "../book/pad.css?inline"
import { layPaper, takeUpPen } from "../book/paper"
import { profile } from "../content"
import { Inside, Pocket, SoFar } from "./Book"
import { AboutPage, CoffeeNotePage, CoffeePage, CoverPage, JobsPage, PhotoPage, PrintsPage, SidePage } from "./Pages"
import { shoot } from "../book/shot"

// The book on a phone: the same book, turned a quarter so it is bound across the middle of the screen. What is the
// left-hand page on the desk is the upper page here and the right-hand page is the lower one; a page is lifted by
// its foot and goes up and over the binding. The pages are the desk book's own, at its size (480 by 600), and the
// whole of it is scaled to the screen. A finger turns pages; the pen is out only while the book is shut.
//
// The leaf in the air is one sheet drawn by the graphics chip (book/sheet.js) from a photograph of the page
// (book/shot.js), so nothing on the page moves or is drawn again while it turns:
// - the leaf follows the finger: drag it over and let go, and it falls the way it was going, at the speed it had;
// - a tap on a page turns it (the lower page for what comes next, the upper to go back), a finger held down keeps
//   the pages coming, faster as they go, and a stroke across turns one;
// - leaves are on their own: one can be taken while another is still coming down.
const LEAVES = [
  { card: true, recto: <CoverPage hint="swipe up to open" />, verso: <Inside /> },
  { recto: <AboutPage marks="foot" />, verso: <JobsPage /> },
  { recto: <SidePage />, verso: <PhotoPage /> },
  { recto: <PrintsPage />, verso: <CoffeePage /> },
  // As on the desk: a blank opening after the last section, then the last page, then the back cover, which shuts.
  { recto: <CoffeeNotePage />, verso: null },
  { recto: null, verso: <SoFar /> },
  { card: true, recto: <Pocket />, verso: <div className="label paper"><p className="ef">the end, for now</p><p><button type="button" className="link" data-again="">open it again</button></p></div> },
]
const LAST = LEAVES.length
// How many leaves are turned when each section lies open, and the address and name of each opening.
const MARKS = [{ at: 1, label: "About Me", art: "rings" }, { at: 2, label: "Work", art: "petals" }, { at: 3, label: "Photos", art: "cells" }, { at: 4, label: "Coffee", art: "steps" }]
const PATHS = ["/", "/about", "/work", "/photos", "/coffee", "/coffee", "/coffee", "/coffee"]
const NAMES = ["", "About Me", "Work", "Photos", "Coffee", "", "The last page", ""]

// The pages are rendered once; after that the book moves them itself and React leaves them alone.
const Pages = memo(function Pages() {
  // A card page keeps the desk cover's own wear: it is found by its place in a cover, so each has one round it.
  const face = (leaf, i, side) => {
    const el = <div key={side + i} {...{ [`data-${side}`]: i }} data-hand="" className={`face ${side} ${leaf.card ? "card" : "paper"}`}>{leaf[side]}</div>
    return leaf.card ? <div key={side + i} className={i ? "cover rear" : "cover"}>{el}</div> : el
  }
  return (
    <>
      {LEAVES.map((leaf, i) => face(leaf, i, "recto"))}
      {LEAVES.map((leaf, i) => face(leaf, i, "verso"))}
    </>
  )
})

const unit = (x) => Math.min(1, Math.max(0, x))
const mix = (a, b, t) => a + (b - a) * unit(t)
// A leaf let go: it leaves at the speed the finger had and settles onto the page.
// It comes down with speed left (LAND: half its mean speed), as a thing stopped by what it lands on; a page that
// slows to nothing above the paper looks held there.
const LAND = 0.5
const fall = (g, launch) => { const g2 = g * g, g3 = g2 * g; return (g3 - 2 * g2 + g) * launch + (3 * g2 - 2 * g3) + (g3 - g2) * LAND }
// A landed sheet goes out over the page it has become (HOLD ms, the first SURE of it whole, while the browser
// paints the page), so its last trace is not taken away in one frame.
const HOLD = 190, SURE = 50
const LIFT = 0.12, CURL = 0.26, LEAN = 0.07
const USED = "a, button, input, textarea, select, label, [data-still], .worldbox"

// The bookmarks: the desk book's own (book.css: .mark), one on the leaf each section opens at.
const Marks = memo(function Marks() {
  return (
    <nav className="pad-marks" aria-label="Sections">
      {MARKS.map((m, k) => (
        <div key={m.at} className="pad-mark" data-hand="" data-at={m.at} style={{ "--k": k }}>
          <button type="button" className="mark" data-art={m.art} aria-label={`Open at ${m.label}`}><span><i></i><b>{m.label}</b></span></button>
        </div>
      ))}
    </nav>
  )
})

export default function Pad() {
  const book = useRef(null), pad = useRef(null), api = useRef(null)
  const [plain, setPlain] = useState(false)
  const navigate = useNavigate(), { pathname } = useLocation()
  const path = useRef(pathname), nav = useRef(navigate)
  path.current = pathname; nav.current = navigate

  useLayoutEffect(() => layPaper(paperCss, bookCss, padCss), [])

  useEffect(() => {
    const el = book.current, host = pad.current
    document.documentElement.dataset.pad = "shut"
    takeUpPen()
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    let relaid = false
    let gl = null, at = 0, turns = [], raf = 0, last = 0, round = 0, waiting = 0, gone = false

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
      // Shut at either end it is one page tall and lies in the middle of the screen, with the desk round it: there
      // the pen and its slip are out. Open, the screen is the book and nothing else.
      const shut = top === -1 || bottom === LAST
      el.classList.toggle("shut", shut); el.classList.toggle("back", bottom === LAST)
      document.documentElement.dataset.pad = shut ? "shut" : "open"
      // A bookmark is part of its leaf: at the foot while the leaf is unturned, past the head once it is turned,
      // and on the sheet (not here) while the leaf is in the air.
      el.querySelectorAll(".pad-mark").forEach((m) => {
        const i = +m.dataset.at
        m.classList.toggle("away", inAir(i)); m.classList.toggle("turned", i < at); m.classList.toggle("open", i === bottom)
      })
    }
    // The pages a turn can bring up are kept drawn under the lower page, so landing only moves them.
    const near = () => {
      el.querySelectorAll("[data-recto]").forEach((f) => f.classList.toggle("near", Math.abs(+f.dataset.recto - at) <= 1))
      el.querySelectorAll("[data-verso]").forEach((f) => f.classList.toggle("near", [at - 2, at - 1, at].includes(+f.dataset.verso)))
    }
    const say = () => {
      el.querySelectorAll(".pad-mark").forEach((m) => { if (+m.dataset.at === at) m.firstChild.setAttribute("aria-current", "true"); else m.firstChild.removeAttribute("aria-current") })
      document.title = at === 0 || !NAMES[at] ? profile.name : `${NAMES[at]} · ${profile.name}`
      if (PATHS[at] !== path.current) { path.current = PATHS[at]; nav.current(PATHS[at]) }
      near()
    }

    // A photograph is kept until its page changes, and the sheets of the two leaves a finger can take next are
    // made ahead of time and wait, so taking a leaf costs nothing at the moment it is taken.
    const shots = new Map(), pool = new Map()
    const photo = (side, i) => {
      const key = side + i
      if (!shots.has(key)) { const taking = shoot(face(side, i), sharp(), el.querySelector(`.pad-mark[data-at="${i}"]`)); shots.set(key, taking); taking.catch(() => shots.delete(key)) }
      return shots.get(key)
    }
    const empty = () => { pool.forEach((sh) => sh.dispose()); pool.clear() }
    // Photographs are as sharp as the screen shows the page, no sharper.
    const sharp = () => Math.min(2, Math.max(1, Math.ceil((parseFloat(el.style.getPropertyValue("--s")) || 0.6) * devicePixelRatio * 4) / 4))
    const fail = () => {
      if (gone || !gl) return
      turns.forEach((T) => { T.dead = true; T.sheet?.dispose() }); turns = []
      empty(); gl.dispose(); gl = null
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
        await photo(side, i).catch(() => {})
      }
      // The leaf ahead and the leaf behind wait as sheets.
      const wanted = [at, at - 1].filter((i) => i >= 0 && i < LAST)
      pool.forEach((sh, i) => { if (!wanted.includes(i)) { sh.dispose(); pool.delete(i) } })
      for (const i of wanted) {
        if (pool.has(i) || live(i)) continue
        await idle()
        const pair = await Promise.all([photo("recto", i), photo("verso", i)]).catch(() => null)
        if (mine !== round || turns.length || gone || !gl || !pair) return
        const sh = gl.sheet(pair[0], pair[1], { card: !!LEAVES[i].card })
        sh.on = false
        pool.set(i, sh)
      }
      if (!relaid) { relaid = true; setTimeout(relay, 60) }
    }

    const kick = () => { if (!raf) raf = requestAnimationFrame(frame) }
    const begin = (i, forward) => {
      const T = { i, forward, e: forward ? 0 : 1, mode: "wait", sheet: null, shown: false, landed: 0, dead: false, hand: 0.5 + (Math.random() - 0.5) * 0.5, handTo: null, speed: 0 }
      turns.push(T)
      round++
      const take = (sh) => {
        T.sheet = sh
        sh.on = false; sh.forward = forward; sh.e = T.e; sh.hand = T.handTo ?? T.hand
        if (T.mode !== "drag" && T.start == null) T.start = performance.now() + (T.delay || 0)
        kick()
      }
      if (pool.has(i)) { const sh = pool.get(i); pool.delete(i); take(sh); return T }
      waiting++
      Promise.all([photo("recto", i), photo("verso", i)]).then(([front, back]) => {
        waiting--
        if (T.dead || !gl) return
        take(gl.sheet(front, back, { card: !!LEAVES[i].card }))
      }).catch(() => { waiting--; fail() })
      return T
    }
    // A leaf that was taken and never moved is put back as it was.
    const drop = (T) => {
      T.dead = true
      if (T.sheet) { if (T.shown || pool.has(T.i)) T.sheet.dispose(); else { T.sheet.on = false; pool.set(T.i, T.sheet) } }
      turns = turns.filter((x) => x !== T)
      kick()
    }
    // Send a leaf on its way by itself: to lie turned (1) or unturned (0).
    const send = (i, forward, delay, dur) => {
      const T = live(i) || begin(i, forward)
      Object.assign(T, { mode: "auto", from: T.e, to: forward ? 1 : 0, delay, launch: null })
      T.dur = dur * Math.max(0.3, Math.abs(T.to - T.from))
      T.start = T.sheet ? performance.now() + delay : null
      return T
    }

    // The more shade a page has at the binding while the leaf next to it pulls it up: a sheet of its own over each
    // page (pad.css: .pad-swell), so the page itself is never drawn again for it. Card is stiff and has none.
    const swell = ["up", "down"].map((side) => { const d = document.createElement("div"); d.className = `pad-swell ${side}`; d.inert = true; el.append(d); return d })
    let swelled = ["", ""]
    const tug = (pull) => {
      const on = pull > 0.002
      const now = [on && el.querySelector("[data-verso].lies.paper") ? pull.toFixed(2) : "", on && el.querySelector("[data-recto].lies.paper") ? pull.toFixed(2) : ""]
      now.forEach((v, k) => { if (v !== swelled[k]) swell[k].style.opacity = v })
      swelled = now
    }
    function frame(now) {
      raf = 0
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60
      last = now
      let changed = false
      for (const T of turns) {
        if (!T.sheet) continue
        if (T.landed) {
          if (now - T.landed > HOLD) { T.sheet.dispose(); T.dead = true } else T.sheet.fade = 1 - unit((now - T.landed - SURE) / (HOLD - SURE))
          continue
        }
        if (T.mode === "drag") {
          // Until the finger has moved it, a taken leaf is still the page lying there.
          if (!T.shown && Math.abs(T.target - T.base) < 0.003) continue
          // The leaf comes after the finger with a little weight, which is also what hides a finger's tremble.
          const d = (T.target - T.e) * (1 - Math.pow(0.01, dt / 0.42))
          T.e += d; T.speed += (d / dt - T.speed) * 0.5
          T.sheet.hand += (T.handTo - T.sheet.hand) * (1 - Math.pow(0.01, dt / 0.5))
          // Only lifted, the leaf comes up by its corner, which curls; carried further it straightens.
          if (T.lift && !LEAVES[T.i].card) T.sheet.twist = mix(CURL, LEAN, Math.abs(T.target - T.base - T.lift) / 0.25)
        } else if (T.start != null) {
          if (T.sheet.twist > LEAN) T.sheet.twist = Math.max(LEAN, T.sheet.twist - dt * 0.6)
          const g = unit((now - T.start) / T.dur)
          T.e = unit(T.from + (T.to - T.from) * fall(g, T.launch ?? 0))
          if (g >= 1) { T.e = T.to; T.landed = now; changed = true }
        } else continue
        T.sheet.e = T.e
        T.sheet.on = true
        // In the piles the leaves lie in order: on the lower pile the earlier leaf is on top, on the upper the later.
        T.sheet.z = 1 + (1 - T.e) * (LAST - T.i) * 0.7 + T.e * (T.i + 1) * 0.7
        if (!T.shown) { T.shown = true; changed = true }
      }
      turns = turns.filter((T) => !T.dead)
      if (!gl) return
      gl.draw()
      // The page under a leaf is changed in the same frame as the leaf is drawn, so there is never neither.
      if (changed) lay()
      // Leaves are bound together: one in the air pulls the two pages lying open up at the binding as it stands
      // up, most when it stands straight. They say so by their shade (pad.css: --tug).
      let pull = 0
      for (const T of turns) if (T.sheet && T.shown && !T.landed) pull = Math.max(pull, Math.sin(Math.PI * unit(T.e - (T.sheet.forward ? 1 : -1) * (LEAVES[T.i].card ? 0.03 : 0.27) * Math.sin(Math.PI * T.e))))
      tug(pull)
      const moving = turns.some((T) => T.sheet && (T.landed || T.mode !== "drag" || T.shown && Math.abs(T.target - T.e) > 0.0004))
      if (moving) kick(); else { last = 0; if (!turns.length && !waiting) warm() }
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

    // Safari measures an enlarged thing in its own enlarged pixels; other browsers measure it as it is seen.
    const probe = document.createElement("div")
    probe.style.cssText = "position: absolute; width: 10px; height: 10px; zoom: 2; visibility: hidden"
    el.append(probe)
    const own = probe.getBoundingClientRect().width < 15 * (el.getBoundingClientRect().width / el.offsetWidth)
    probe.remove()
    const fit = () => {
      const w = host.clientWidth, h = host.clientHeight, k = Math.min((w - 8) / 480, (h - 8) / 1300), pw = Math.max(480, Math.min(780, (w - 8) / k))
      el.style.setProperty("--s", k.toFixed(4)); el.style.setProperty("--pw", `${pw.toFixed(1)}px`)
      // What is written on a page is written as large as the page will hold: each page is tried from large to
      // small until everything on it is inside its edges, nothing is under the slips at its foot and the line
      // beside a heading is clear of the heading. So a page is full whatever the screen's shape.
      el.style.setProperty("--m", Math.max(0.8, Math.min(1.3, pw / 600)).toFixed(4))
      const words = (node) => { const r = document.createRange(); r.selectNodeContents(node); return r.getBoundingClientRect() }
      for (const page of el.querySelectorAll(".face.paper")) {
        if (!page.firstElementChild || page.querySelector(".prints")) continue
        for (let m = 1.5; m >= 0.8; m -= 0.05) {
          page.style.setProperty("--m", m.toFixed(2))
          const box = page.getBoundingClientRect(), right = box.right - box.width * 0.02, foot = box.bottom - box.height * 0.045
          let fits = true
          for (const part of page.querySelectorAll("*")) {
            if (part.closest(".full, .tape, svg, [hidden]")) continue
            const r = part.getBoundingClientRect(), f = own ? m : 1
            if (r.width && (r.right * f > right || r.bottom * f > foot)) { fits = false; break }
          }
          const slips = page.querySelector(".slips"), beside = page.querySelector(".note.one")
          if (fits && slips && slips.previousElementSibling.getBoundingClientRect().bottom > slips.getBoundingClientRect().top - box.height * 0.02 / (own ? m : 1)) fits = false
          if (fits && beside && words(beside).left < words(page.querySelector("h2")).right + box.width * 0.03) fits = false
          if (fits) break
        }
      }
      // Room for a bookmark past the head and past the foot.
      el.style.setProperty("--y", `${(Math.max(4, (h - 1300 * k) / 2) + 50 * k).toFixed(1)}px`)
      // The sheet of prints fills its page: the prints are as large as still leaves every row on it, clear of the
      // bookmark's fold.
      const sheet = el.querySelector(".prints"), page = sheet?.closest(".face")
      if (sheet) for (let z = 1.5; z >= 0.6; z -= 0.05) {
        el.style.setProperty("--tz", z.toFixed(2))
        if (sheet.getBoundingClientRect().height * (own ? parseFloat(el.style.getPropertyValue("--m")) : 1) <= page.getBoundingClientRect().height * 0.83) break
      }
    }
    fit()
    let sized = 0
    const ro = new ResizeObserver(() => { fit(); clearTimeout(sized); sized = setTimeout(() => { shots.clear(); empty(); if (!turns.length) warm() }, 300) })
    ro.observe(host)
    // The pages are measured again once the hand they are written in has arrived: it is wider than what stands in for it.
    document.fonts?.ready.then(() => { if (gone) return; fit(); shots.clear(); empty(); if (!turns.length) warm() })
    // The address names the opening the book starts at.
    at = Math.max(0, PATHS.indexOf(path.current))
    lay(); say(); warm()
    api.current = { go, at: () => at }
    // Safari can leave a bookmark's drawing unpainted when the drawing, or the sheet of glass over the book, arrives
    // after the page: the drawings are laid on again once each has come.
    function relay() { if (!gone) el.querySelectorAll(".pad-mark .mark i").forEach((i) => { i.style.backgroundImage = "none"; void i.offsetWidth; i.style.backgroundImage = "" }) }
    Promise.all(MARKS.map((m) => { const d = new Image(); d.src = `/paper/bookmark-${m.art}.webp`; return d.decode().catch(() => {}) })).then(relay)
    // The sheet (and three.js with it) is fetched apart from the page, so the book is there to read first.
    if (!still) import("../book/sheet").then((m) => { if (gone) return; gl = m.createSheets(el, host); warm(); setTimeout(relay, 400); setTimeout(relay, 2000) }).catch(() => { if (!gone) setPlain(true) })
    // A page that changed is photographed again, and so are they all when the book changes size.
    const changedPage = (e) => {
      const f = e.target.closest?.(".face")
      if (f) shots.delete(f.dataset.recto !== undefined ? "recto" + f.dataset.recto : "verso" + f.dataset.verso); else shots.clear()
      empty()
      if (!turns.length) warm()
    }
    el.addEventListener("pagechange", changedPage)

    // The hand. A leaf is taken the moment a finger lands on its page (the lower page: the leaf ahead; the upper:
    // the one behind) and goes with the finger from there. Lifted without moving, it turns by itself; held still,
    // the pages keep coming; a stroke across turns one.
    let press = null, swallow = 0, hold = null
    const stopHold = () => { if (hold) { clearTimeout(hold.timer); hold = null } }
    const again = () => {
      if (!hold) return
      // The leaf lifted under the finger is the first to go; go() takes it on from where it is.
      if (press?.T) press.T = null
      const next = at + (hold.forward ? 1 : -1)
      if (next < 0 || next > LAST) return stopHold()
      const time = mix(1150, 680, hold.count / 6)
      go(next, LEAVES[hold.forward ? at : at - 1].card ? 1450 : time)
      hold.fired = true
      hold.timer = setTimeout(again, time * mix(0.26, 0.15, hold.count / 6))
      hold.count++
    }
    const across = (e, box) => unit((e.clientX - box.left) / box.width)
    const take = (e, forward) => {
      const i = forward ? at : at - 1
      if (!gl || i < 0 || i >= LAST) return false
      const T = live(i) || begin(i, forward)
      // Under the finger the leaf lifts a tenth of the way at once: it shows that it turns, and which way.
      const lift = T.shown ? 0 : forward ? LIFT : -LIFT, x = across(e, el.getBoundingClientRect())
      // It comes up by the corner nearest the finger: the right-hand one unless the finger is well to the left.
      Object.assign(T, { mode: "drag", intent: forward, base: T.e, lift, target: unit(T.e + lift), y0: e.clientY, speed: 0, handTo: lift ? (x < 0.35 ? Math.min(x, 0.1) : Math.max(x, 0.9)) : x })
      if (T.sheet && !T.shown) T.sheet.hand = T.handTo
      press.T = T
      try { el.setPointerCapture(e.pointerId) } catch { /* the finger has already gone */ }
      kick()
      return true
    }
    // A touch turns the page only at the two bottom corners of the lower page: the right one for what comes next
    // (1), the left one to go back (-1). Anywhere else a touch is never taken for a turn (0); a stroke still is.
    // The shut book opens from anywhere on its cover.
    const corner = (e, page) => {
      const lower = page.dataset.recto !== undefined
      if (el.classList.contains("shut")) return lower ? 1 : -1
      const r = page.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
      return !lower || y < 0.7 ? 0 : x > 0.7 ? 1 : x < 0.3 ? -1 : 0
    }
    const down = (e) => {
      if (!e.isPrimary || e.button) return
      const page = e.target.closest(".face")
      const way = page && !e.target.closest(USED) ? corner(e, page) : 0, free = !!way, forward = page ? way ? way > 0 : page.dataset.recto !== undefined : true
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, T: null, drag: !e.target.closest(".worldbox, .pad-mark"), free, forward }
      stopHold()
      // Round the shut book is the desk, and a finger on the desk is the pen.
      if (!page && !e.target.closest(".pad-mark") && el.classList.contains("shut")) { press = null; return }
      if (!free) return
      hold = { forward: press.forward, count: 0, fired: false, timer: setTimeout(again, 260) }
      take(e, press.forward)
    }
    const move = (e) => {
      if (!press || e.pointerId !== press.id) return
      const dx = e.clientX - press.x, dy = e.clientY - press.y, box = el.getBoundingClientRect()
      if (Math.hypot(dx, dy) > 8) press.moved = true
      if (Math.hypot(dx, dy) > (hold?.fired ? 40 : 8)) stopHold()
      if (hold?.fired) return
      const T = press.T
      if (T) {
        const span = box.height * 0.5 * 1.15
        const far = -(e.clientY - T.y0) / span
        T.target = unit(T.base + T.lift + far)
        T.handTo = across(e, box)
        // Drawn the other way, the stroke means the other leaf: up takes the next by its foot, down brings the
        // last one back.
        const other = T.intent ? e.clientY - T.y0 > 22 : T.y0 - e.clientY > 22
        if (other && Math.abs(T.base - (T.intent ? 0 : 1)) < 0.001 && Math.abs(dy) > Math.abs(dx)) { drop(T); lay(); press.T = null; take(e, !T.intent) }
        kick()
        return
      }
      // On something that is used in place, the leaf is taken only once the finger is plainly drawing a stroke.
      if (!press.drag || !gl || Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(dx) * 1.1) return
      take(e, dy < 0)
    }
    const up = (e) => {
      if (!press || e.pointerId !== press.id) return
      const p = press, held = hold?.fired
      press = null
      if (held) swallow = e.timeStamp
      stopHold()
      const dx = e.clientX - p.x, dy = e.clientY - p.y, cancelled = e.type === "pointercancel"
      const wide = Math.abs(dx) >= 40 && Math.abs(dx) >= Math.abs(dy) * 1.3
      const T = p.T
      if (!T) {
        // A stroke across turns a page by itself: to the left for what comes next, to the right to go back. Where
        // no sheet can be drawn, a stroke up or down does the same.
        if (!p.drag || cancelled || held) return
        if (wide) { swallow = e.timeStamp; go(at + (dx < 0 ? 1 : -1)) }
        else if (!gl && Math.abs(dy) > 40) { swallow = e.timeStamp; go(at + (dy < 0 ? 1 : -1)) }
        return
      }
      if (!T.shown) {
        // It never moved. A finger that only touched the page turns it; one that drew across turns that way.
        drop(T)
        if (cancelled) return
        if (wide) { swallow = e.timeStamp; go(at + (dx < 0 ? 1 : -1)) }
        else if (p.free && Math.hypot(dx, dy) < 8) { swallow = e.timeStamp; go(at + (p.forward ? 1 : -1)) }
        // A flick quicker than the sheet could be shown still turns the page.
        else if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) { swallow = e.timeStamp; go(at + (dy < 0 ? 1 : -1)) }
        return
      }
      swallow = e.timeStamp
      const toward = T.intent ? 1 : -1
      const done = (T.intent ? 1 : -1) * (T.target - T.base - T.lift), tapped = !cancelled && p.free && !p.moved
      // Barely lifted and drawn across, it was a stroke across after all.
      const swept = !cancelled && wide && done < 0.1
      if (swept && (dx < 0) !== T.intent) setTimeout(() => go(at + (dx < 0 ? 1 : -1)), 0)
      const keep = tapped || !cancelled && (swept ? (dx < 0) === T.intent : done >= 0.1 || (T.speed * toward > 0.8 && done > 0.02))
      const to = keep === T.intent ? 1 : 0
      const far = Math.max(Math.abs(to - T.e), 0.001), dur = Math.max(0.3, 1.15 * Math.sqrt(far) * (0.95 + Math.random() * 0.13))
      Object.assign(T, { mode: "fall", from: T.e, to, start: performance.now(), delay: 0, dur: dur * 1000, launch: Math.max(0, Math.min(2, (T.speed * Math.sign(to - T.e) * dur) / far)) })
      const was = at
      at = to === 1 ? Math.max(at, T.i + 1) : Math.min(at, T.i)
      if (at !== was) say()
      kick()
    }
    const click = (e) => {
      if (e.timeStamp - swallow < 400) { e.preventDefault(); e.stopPropagation(); return }
      const mark = e.target.closest(".pad-mark")
      if (mark) return go(+mark.dataset.at)
      if (e.target.closest("[data-again]")) return go(1)
      const page = e.target.closest(".face")
      if (!page || e.target.closest(USED)) return
      const way = corner(e, page)
      if (way) go(at + way)
    }
    const key = (e) => {
      if (e.target.closest("input, textarea")) return
      if (["ArrowDown", "ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(at + 1) }
      if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); go(at - 1) }
    }
    const menu = (e) => { if (e.target.closest(".face") && !e.target.closest("a")) e.preventDefault() }
    // A stroke that starts on a link or a picture is a stroke, not the browser carrying the link away.
    const carry = (e) => e.preventDefault()
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up)
    el.addEventListener("click", click, true); el.addEventListener("contextmenu", menu); el.addEventListener("dragstart", carry); addEventListener("keydown", key)
    if (import.meta.env.DEV) window.__pad = { go, at: () => at, turns: () => turns.map((T) => ({ i: T.i, e: +T.e.toFixed(3), mode: T.mode, shown: T.shown, landed: T.landed })) }

    return () => {
      gone = true
      delete document.documentElement.dataset.pad
      cancelAnimationFrame(raf); stopHold(); ro.disconnect(); clearTimeout(sized); empty()
      el.removeEventListener("pagechange", changedPage)
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up)
      el.removeEventListener("click", click, true); el.removeEventListener("contextmenu", menu); el.removeEventListener("dragstart", carry); removeEventListener("keydown", key)
      gl?.dispose(); swell.forEach((d) => d.remove())
    }
  }, [])

  // The address changed some other way (back, forward, a slip inside the cover): open the book there.
  useEffect(() => {
    const t = PATHS.indexOf(pathname)
    if (t >= 0 && api.current && PATHS[api.current.at()] !== pathname) api.current.go(t)
  }, [pathname])

  return (
    <main className="pad" ref={pad}>
      <div className="pad-fit">
        <div className="pad-book shut" ref={book}>
          <Pages />
          <Marks />
        </div>
      </div>
      {plain && <p className="pad-note">This browser cannot draw the turning sheet, so pages change without turning.</p>}
    </main>
  )
}
