import { memo, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import paperCss from "../book/paper.css?inline"
import bookCss from "../book/book.css?inline"
import padCss from "../book/pad.css?inline"
import { layPaper, takeUpPen } from "../book/paper"
import { PLACES, placeOf, titleOf, turnedAt } from "../book/places"
import { profile } from "../content"
import { Inside, Pocket, SoFar } from "./Book"
import { AboutPage, CoffeeNotePage, CoffeePage, CoverPage, JobsPage, PhotoPage, PrintsPage, SidePage, Tucks } from "./Pages"
import { mountPad } from "../book/pad"

// The book on a phone: the same book, turned a quarter so it is bound across the middle of the screen. What is the
// left-hand page on the desk is the upper page here and the right-hand page is the lower one; a page is lifted by
// its foot and goes up and over the binding. The pages are the desk book's own, at its size (480 by 600), and the
// whole of it is scaled to the screen. A finger turns pages; the pen is out only while the book is shut.
//
// This is what is on the pages. book/pad.js lays them, and turns them.
const LEAVES = [
  { card: true, recto: <CoverPage hint="swipe up to open" />, verso: <><Tucks at={["left", "right"]} /><Inside /></> },
  { recto: <AboutPage />, verso: <JobsPage /> },
  { recto: <SidePage />, verso: <PhotoPage /> },
  { recto: <PrintsPage />, verso: <CoffeePage /> },
  // As on the desk: a blank opening after the last section, then the last page, then the back cover, which shuts.
  { recto: <CoffeeNotePage />, verso: null },
  { recto: null, verso: <SoFar /> },
  { card: true, recto: <Pocket />, verso: <div className="label paper"><p className="ef">the end, for now</p><p><button type="button" className="link" data-again="">open it again</button></p></div> },
]
// How many leaves are turned when each section lies open, its name, and the drawing its bookmark wears.
const MARKS = ["rings", "petals", "cells", "steps"].map((art, k) => ({ at: k + 1, label: PLACES[k + 1].name, art }))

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
    const el = book.current
    takeUpPen()
    api.current = mountPad(el, pad.current, {
      count: LEAVES.length, card: (i) => !!LEAVES[i].card,
      // The address names the opening the book starts at.
      start: turnedAt(path.current),
      onPlain: () => setPlain(true),
      onTurn: (turned) => {
        document.title = titleOf(turned, profile.name)
        const to = placeOf(turned).path
        // An address typed another way becomes the real one; it is not a step to go back to.
        if (to !== path.current) { const same = turnedAt(path.current) === turned; path.current = to; nav.current(to, { replace: same }) }
      },
    })
    if (import.meta.env.DEV) window.__pad = api.current
    // Safari can leave a bookmark's drawing unpainted when the drawing, or the sheet of glass over the book, arrives
    // after the page: the drawings are laid on again once each has come.
    let here = true
    const again = () => { if (here) el.querySelectorAll(".pad-mark .mark i").forEach((i) => { i.style.backgroundImage = "none"; void i.offsetWidth; i.style.backgroundImage = "" }) }
    const later = [setTimeout(again, 700), setTimeout(again, 2200)]
    Promise.all(MARKS.map((m) => { const d = new Image(); d.src = `/paper/bookmark-${m.art}.webp`; return d.decode().catch(() => {}) })).then(again)
    return () => { here = false; later.forEach(clearTimeout); api.current.destroy(); api.current = null }
  }, [])

  // The address changed some other way (back, forward, a slip inside the cover): open the book there.
  useEffect(() => {
    if (api.current && placeOf(api.current.turned()).path !== pathname) api.current.go(turnedAt(pathname))
  }, [pathname])

  return (
    <main className="pad" ref={pad}>
      <div className="pad-book shut" ref={book}>
        <Pages />
        <Marks />
      </div>
      {plain && <p className="pad-note">This browser cannot draw the turning sheet, so pages change without turning.</p>}
    </main>
  )
}
