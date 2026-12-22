import { memo, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useLocation, useNavigate, Link } from "react-router-dom"
import { ArrowLeft, ArrowRight, ArrowUpRight, Briefcase, Camera, Coffee, CoffeeBean, DownloadSimple, EnvelopeSimple, GithubLogo, Globe, InstagramLogo, LinkedinLogo, MapPin, XLogo } from "@phosphor-icons/react"
import paperCss from "../book/paper.css?inline"
import bookCss from "../book/book.css?inline"
import { layPaper, still, takeUpPen } from "../book/paper"
import { mountBook } from "../book/engine"
import { loops } from "../book/nib"
import { bagUrl, coffees, cvUrl, jobs, linkHref, orFull, smallBagUrl, photoUrl, photos, portraitUrl, profile, projects, shotUrl } from "../content"
import CoffeeMap, { CoffeeNote } from "./CoffeeMap"
import { PhotoPrint, PhotoSheet } from "./Photos"
import { Doodle } from "./Pages"

/*
  The site is a book lying on a desk. Each address is a spread: the cover, then one per bookmark.
  The markup below is the book's leaves, written once; engine.js turns them.
*/
const SPREADS = [
  { path: "/", name: "closed" },
  { path: "/about", name: "About Me", mark: "About Me" },
  { path: "/work", name: "Work", mark: "Work" },
  { path: "/photos", name: "Photos", mark: "Photos" },
  { path: "/coffee", name: "Coffee", mark: "Coffee" },
]
const AFTER = ["blank pages", "the last page", "closed"]
const spreadOf = (turned) => SPREADS[Math.min(turned, SPREADS.length - 1)]
const turnedOf = (pathname) => Math.max(0, SPREADS.findIndex((s) => s.path === pathname.replace(/(.)\/$/, "$1")))

// The sign each link is shown with, picked by a word in its label (Phosphor, fill).
const WAYS = [["mail", EnvelopeSimple], ["github", GithubLogo], ["linkedin", LinkedinLogo], ["instagram", InstagramLogo], ["twitter", XLogo], ["x.com", XLogo]]
// Each bookmark wears one of the four drawings my sister made.
const MARK_ART = { "About Me": "rings", Work: "petals", Photos: "cells", Coffee: "steps" }

// The book is dropped onto the desk once, when the visit begins. When the page was reloaded only because the
// content changed (see main.jsx), it is not dropped again: it lies open where it was.
let landed = sessionStorage.getItem("book-keep") === "1"
sessionStorage.removeItem("book-keep")

const today = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date())

function Mark({ at, spread }) {
  const side = <span><i></i><b>{spread.mark}</b></span>
  return (
    <button className="mark" style={{ "--at": `${at}px` }} data-name={spread.name} data-art={MARK_ART[spread.name]} aria-label={`Open at ${spread.name}`}>
      {side}{side}
    </button>
  )
}

// One place worked at, on the line of years down the left page.
function Job({ job }) {
  return (
    <li>
      <p className="years ef">{job.from} – {job.to}</p>
      <p className="role">{job.role}</p>
      <p className="at fact">
        {job.href ? <a className="link" href={job.href} target="_blank" rel="noopener noreferrer">{job.at}</a> : job.at}
        {job.where && <span className="ef"><MapPin weight="fill" size={14} aria-hidden="true" /><span className="ringed">{job.where}</span></span>}
      </p>
      <p className="what">{job.what}</p>
    </li>
  )
}

// One thing made on the side: its screenshot taped in like a print, the address on a kraft slip across the corner.
// With an address the whole clipping is the link. The link lies flat; the angle is on the paper inside it.
const LEANS = [-2.5, 2, 1.5, -2]
function Clip({ item, k }) {
  const site = item.site || item.href?.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")
  const inside = (
    <>
      <span className="lie" style={{ "--lean": `${LEANS[k % 4]}deg` }}>
        <span className="pcard">{item.shot ? <img src={shotUrl(item.shot)} alt="" draggable="false" /> : <i className="ef">screenshot</i>}</span>
        <span className={`tape ${k % 2 ? "tr" : "tl"}`}></span>
        {site && <span className="addr"><Globe weight="fill" size={13} aria-hidden="true" />{site}<ArrowUpRight weight="fill" size={11} aria-hidden="true" /></span>}
      </span>
      <span className="row"><b>{item.title}</b></span>
      <span className="sum">{item.summary}</span>
    </>
  )
  return item.href
    ? <a className="clip" href={item.href} {...(item.href.startsWith("/") ? {} : { target: "_blank", rel: "noopener noreferrer" })}>{inside}</a>
    : <div className="clip">{inside}</div>
}

// Rendered once and never again: the engine writes into these pages, and React must not write over it.

// Inside the front cover: a thing from each section, stuck in, with a slip that counts the rest.
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`
const uniq = (list) => [...new Set(list)]
// A few of the coffees, for the inside cover and the last page: seven picked afresh on every visit, those with a
// picture of the bag first, so the book never opens on quite the same stamps twice.
const best = (() => {
  const all = coffees.map((c) => [c, Math.random()]).sort((a, b) => !!b[0].photo - !!a[0].photo || a[1] - b[1])
  return all.slice(0, 7).map(([c]) => c)
})()

// One of those stamps: as on the Coffee page, the picture of the bag (or the name, on a wash of ink) over the town.
function FewStamp({ c, lean, drop, tint }) {
  return (
    <span className="stamp" style={{ "--lean": `${lean}deg`, "--drop": `${drop}px`, "--tint": tint }}>
      <span className="perf">
        <span className={c.photo ? "blank shot" : "blank"}>
          {c.photo ? <img src={smallBagUrl(c.photo)} onError={orFull(bagUrl(c.photo))} alt="" draggable="false" /> : <b>{c.name}</b>}
          <i><MapPin weight="regular" size={9} aria-hidden="true" />{c.place}</i>
        </span>
      </span>
    </span>
  )
}

function InsideSlip({ sign: Sign, to, children }) {
  return <Link className="inside-slip" to={to}><span className="lie"><Sign weight="fill" size={15} aria-hidden="true" />{children}</span></Link>
}
export function Inside() {
  const feature = photos.find((p) => p.featured) || photos[0]
  if (!feature) return null
  const k = Math.min(236 / feature.width, 180 / feature.height)
  return (
    <div className="inside">
      <div className="print" style={{ width: Math.round(feature.width * k) + 16, height: Math.round(feature.height * k) + 16 }}>
        <span className="lie">
          <span className="pcard"><img src={photoUrl(feature.src)} alt="" draggable="false" /></span>
          <span className="tape tl"></span><span className="tape tr"></span>
        </span>
        <InsideSlip sign={Camera} to="/photos">{plural(photos.length, "photograph")}, {plural(uniq(photos.map((p) => p.place.split(", ").pop())).length, "country", "countries")}</InsideSlip>
      </div>
      <div className="note">
        <span className="lie">
          <span className="torn">
            {jobs.slice(0, 4).map((j) => <span className="job" key={j.from + j.at}><i className="ef">{j.from} – {String(j.to).slice(2)}</i><b>{j.at}</b></span>)}
          </span>
          <span className="tape"></span>
        </span>
        <InsideSlip sign={Briefcase} to="/work">{plural(jobs.length, "place")} since {Math.min(...jobs.map((j) => j.from))}</InsideSlip>
      </div>
      {best.length > 0 && <div className="few">
        {best.map((c, i) => <FewStamp c={c} key={c.name + c.place} lean={[-5, 3.5, -2, 4.5, -3, 2.5, -4][i]} drop={[2, -4, 5, -1, 3, -3, 1][i]} tint={[2, 4, 1, 3, 0, 2, 4][i]} />)}
        <InsideSlip sign={CoffeeBean} to="/coffee">{plural(coffees.length, "coffee")}, {plural(uniq(coffees.map((c) => c.place)).length, "town")}</InsideSlip>
      </div>}
    </div>
  )
}

// The last page. In a detail's text, *stars* put the words that matter in black; a nib width between stars is written at that width.
const NIBS = { EF: "ef", F: "f", M: "m", B: "b" }
// Point at a nib size and that nib writes its loops after the sentence, as on the pen slip: the finer the nib, the
// tighter the hand. They stay until another size is tried. The row is shown at two thirds to sit in the line, so
// the nib is given half as wide again.
const TRY = { EF: [1.2, 16], F: [1.8, 13], M: [2.6, 11], B: [3.5, 8] }
function tryNib(e) {
  const el = e.currentTarget, cv = el.closest("li").querySelector("canvas.try"), [width, turns] = TRY[el.dataset.nib]
  if (cv.dataset.nib === el.dataset.nib && e.type !== "click") return
  cv.dataset.nib = el.dataset.nib
  const ink = getComputedStyle(el).getPropertyValue("--blue").trim() || "#27459b", from = performance.now()
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches
  const step = (now) => { const part = still ? 1 : Math.min(1, (now - from) / 700); loops(cv, width * 1.5, ink, part, false, turns); if (part < 1 && cv.dataset.nib === el.dataset.nib) requestAnimationFrame(step) }
  requestAnimationFrame(step)
}
const inked = (text) => String(text).split("*").map((part, i) => (i % 2 ? (NIBS[part] ? <span className={`fact nibw ${NIBS[part]}`} key={i} tabIndex={0} data-still="" data-nib={part} onPointerEnter={tryNib} onFocus={tryNib} onClick={tryNib}>{part}</span> : <span className="fact" key={i}>{part}</span>) : part))
// The bookmarks entry shows the four drawings at their real size. One pressed is laid out large under the row;
// pressed again, or another chosen, it goes back. The page changes its own DOM and tells the book.
const ARTS = ["rings", "petals", "cells", "steps"]
function pickArt(e) {
  const box = e.currentTarget.closest(".marks4"), was = box.dataset.open, art = e.currentTarget.dataset.art
  if (was === art) delete box.dataset.open
  else { box.dataset.open = art; box.querySelector(".full").src = `/paper/bookmark-${art}.webp` }
  box.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.art === box.dataset.open)))
  setTimeout(() => box.dispatchEvent(new CustomEvent("pagechange", { bubbles: true })), 420)
}
const extra = (title) => (/bookmark/i.test(title) ? (
  <span className="marks4">
    {ARTS.map((a) => <button key={a} type="button" data-art={a} aria-pressed="false" aria-label={`Look at the ${a} drawing`} onClick={pickArt}><img src={`/paper/bookmark-${a}.webp`} alt="" draggable="false" /></button>)}
    <img className="full" alt="" draggable="false" />
  </span>
) : /coffee/i.test(title) ? (
  // A few of the real stamps: the best-liked coffees, as they are on the Coffee page.
  <span className="stamps4">
    {best.slice(0, 6).map((c, i) => <FewStamp c={c} key={c.name + c.place} lean={[-4, 3, -2, 4, -3, 2][i]} drop={[1, -2, 2, -1, 2, 0][i]} tint={[2, 4, 1, 3, 0, 2][i]} />)}
  </span>
) : null)
// Entries that share a group are kept in one box, drawn round them in ink.
const grouped = (list) => list.reduce((out, d) => { const last = out[out.length - 1]; if (last && last[0].group === d.group && d.group) last.push(d); else out.push([d]); return out }, [])
const hexed = (text) => inked(text).flatMap((part, i) => typeof part !== "string" ? [part] : part.split(/(#[0-9a-f]{6})/i).map((t, j) => (j % 2 ? <span className="hex" key={`${i}-${j}`} style={{ color: t }}><i />{t}</span> : t)))

// The last page: what went into the book, for whoever read this far.
export function SoFar() {
  return (
    <>
      <h2 className="sofar-head">Well, if you’ve come this far</h2>
      <div className="sofar">
        {grouped(profile.details || []).map((g, n) => (
          <ul className="boxed" key={n}>
            {g.map((d) => <li key={d.title}><b>{d.title}</b>{hexed(d.text)}{/\*(EF|F|M|B)\*/.test(d.text) && <canvas className="try" aria-hidden="true" />}{extra(d.title)}</li>)}
          </ul>
        ))}
      </div>
    </>
  )
}

// The pocket inside the back cover: a small kraft pocket glued to the card, with the CV in it as a small card of
// which only the top edge shows. The whole pocket is the link; the card inside it is what moves. Without a CV there
// is no pocket.
// Under a finger nothing rests on the pocket, so the first touch draws the card up and the second keeps the copy;
// a touch anywhere else lets it back down. The class is put on the element itself: React never draws a leaf twice.
function drawCard(e) {
  const el = e.currentTarget
  if (el.classList.contains("up") || !window.matchMedia("(hover: none)").matches) return
  e.preventDefault()
  const tell = () => setTimeout(() => el.dispatchEvent(new CustomEvent("pagechange", { bubbles: true })), 560)
  el.classList.add("up")
  tell()
  const away = (ev) => {
    if (el.contains(ev.target)) return
    document.removeEventListener("pointerdown", away, true)
    el.classList.remove("up")
    tell()
  }
  document.addEventListener("pointerdown", away, true)
}

export function Pocket() {
  if (!profile.cv) return null
  return (
    <a className="pocket" onClick={drawCard} href={cvUrl(profile.cv)} download={`${profile.name.trim().replace(/\s+/g, "-")}-CV.pdf`} aria-label="Curriculum vitae: keep a copy (PDF)">
      <span className="cv"><b>CV</b><span><DownloadSimple weight="fill" size={13} aria-hidden="true" />keep a copy</span></span>
      <i aria-hidden="true" />
    </a>
  )
}

const Leaves = memo(function Leaves() {
  return (
    <>
      <section className="leaf cover">
        <div className="face recto card">
          {/* The cover is plain black card: nothing is stuck to it. The page still has its heading, for a reader that is read to. */}
          <h1 className="unseen">{profile.name}</h1>
          <p className="open-hint ef">open it</p>
        </div>
        <div className="face verso card"><Inside /></div>
      </section>

      <section className="leaf">
        <Mark at={284} spread={SPREADS[1]} />
        <div className="face recto paper">
          <p className="date ef">{profile.city}, {today}</p>
          {/* The portrait taped in beside the greeting; where else to find me, a torn slip each, along the foot. */}
          <div className="me">
            <span className="portrait">
              <span className="cut">{profile.photo ? <img src={portraitUrl(profile.photo)} alt={profile.name} draggable="false" /> : <i className="ef">your photo</i>}</span>
              {profile.caption && <span className="cap ef">{profile.caption}</span>}
            </span>
            <div>
              <h2>Hello,<br />I’m {profile.short}.</h2>
            </div>
          </div>
          <p className="gap">{profile.headline} This is the book I keep both in.</p>
          <p className="gap">The slips at the top mark the places. Or just turn the page.</p>
          {profile.links.length > 0 && (
            <p className="slips">
              {profile.links.map((link, k) => {
                const Sign = WAYS.find(([word]) => link.label.toLowerCase().includes(word))?.[1] || ArrowUpRight
                const slip = <span className="lie" style={{ "--lean": `${[-4, 2.5, -1.5, 3.5][k % 4]}deg`, "--drop": `${[0, 8, -3, 6][k % 4]}px` }}><Sign weight="fill" size={19} aria-hidden="true" />{link.label}</span>
                // A slip with no address yet is a placeholder, not a link.
                const href = linkHref(link)
                return href
                  ? <a key={link.label} href={href} target="_blank" rel="noopener noreferrer">{slip}</a>
                  : <span key={link.label}>{slip}</span>
              })}
            </p>
          )}
          <p className="foot ef">1</p>
        </div>
        <div className="face verso paper">
          <h2>{Doodle.work}Work</h2>
          <ol className="line">{jobs.slice(0, 4).map((job) => <Job key={job.from + job.at} job={job} />)}</ol>
          <p className="foot ef">2</p>
        </div>
      </section>

      <section className="leaf">
        <Mark at={196} spread={SPREADS[2]} />
        <div className="face recto paper">
          <h3 className="onside">On the side</h3>
          <div className="clips">{projects.slice(0, 4).map((item, k) => <Clip key={item.title} item={item} k={k} />)}</div>
          <p className="foot ef">3</p>
        </div>
        <div className="face verso paper">
          <h2>{Doodle.photos}Photos</h2>
          <PhotoPrint />
          <p className="foot ef">4</p>
        </div>
      </section>

      <section className="leaf">
        <Mark at={108} spread={SPREADS[3]} />
        <div className="face recto paper">
          <PhotoSheet />
          <p className="foot ef">5</p>
        </div>
        <div className="face verso paper">
          <h2>{Doodle.coffee}Coffee</h2>
          <p className="ef note one">I collect coffee beans like stamps, wherever I go.</p>
          <CoffeeMap />
          <p className="foot ef">6</p>
        </div>
      </section>

      <section className="leaf">
        <Mark at={20} spread={SPREADS[4]} />
        <div className="face recto paper">
          <CoffeeNote />
          <div className="writeback">
            <p>Want to work on something together? <span className="offer"><Coffee weight="fill" size={20} aria-hidden="true" />The first coffee is on me.</span></p>
            <p className="links">
              <span><MapPin weight="fill" size={19} aria-hidden="true" /><span className="ringed">{profile.city}</span></span>
            </p>
          </div>
          <p className="foot ef">7</p>
        </div>
        <div className="face verso paper"><p className="foot ef">8</p></div>
      </section>

      <section className="leaf">
        <div className="face recto paper"><p className="foot ef">9</p></div>
        <div className="face verso paper">
          {/* The last page: what went into the book, for whoever read this far. */}
          <SoFar />
          <p className="foot ef">10</p>
        </div>
      </section>

      <section className="leaf cover rear">
        <div className="face recto card"><Pocket /></div>
        <div className="face verso card">
          <div className="label paper"><p className="ef">the end, for now</p><p><button className="link" id="again">open it again</button></p></div>
        </div>
      </section>
    </>
  )
})

export default function Book() {
  const bookRef = useRef(null)
  const engine = useRef(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // The engine is made once; it reaches the router through these, which always hold the latest.
  const path = useRef(pathname)
  path.current = pathname
  const go = useRef(navigate)
  go.current = navigate
  const [turned, setTurned] = useState(() => turnedOf(pathname))
  const [count, setCount] = useState(7)
  const [drop, setDrop] = useState(() => !still && !landed)
  // It always falls closed, and lies closed once it has landed.
  const falling = useRef(drop)

  useLayoutEffect(() => layPaper(paperCss, bookCss), [])

  useEffect(() => {
    takeUpPen()
    const made = mountBook(bookRef.current, {
      start: falling.current ? 0 : turnedOf(path.current),
      onTurn(now) {
        setTurned(now)
        const to = spreadOf(now).path
        if (!falling.current && to !== path.current) go.current(to)
      },
    })
    engine.current = made
    setCount(made.count)
    if (import.meta.env.DEV) window.__book = made
    return () => {
      made.destroy()
      engine.current = null
    }
  }, [])

  // The address changed some other way (back, forward, a link): open the book there.
  useEffect(() => {
    const made = engine.current
    if (made && !falling.current && spreadOf(made.turned()).path !== pathname) made.open(turnedOf(pathname))
  }, [pathname])

  useEffect(() => {
    const name = spreadOf(turned).name
    document.title = turned === 0 || turned >= SPREADS.length ? profile.name : `${name} · ${profile.name}`
  }, [turned])

  const where = turned < SPREADS.length ? SPREADS[turned].name : AFTER[Math.min(turned - SPREADS.length, AFTER.length - 1)]
  return (
    <>
      <main className="desk">
        <div className="fit">
          {drop && <div className="landing" style={{ left: 240, width: 480 }}></div>}
          <div
            className={drop ? "book drop" : "book"}
            id="book"
            data-hand=""
            ref={bookRef}
            onAnimationEnd={(e) => {
              if (e.animationName !== "drop") return
              landed = true
              falling.current = false
              setDrop(false)
              // It lands closed and stays closed, whatever address it was asked for: opening it is the visitor's to do.
              if (path.current !== "/") go.current("/", { replace: true })
            }}
          >
            <div className="cast left" id="castl"></div>
            <div className="cast right" id="castr"></div>
            <div className="side left" id="left"></div>
            <div className="side right" id="right"></div>
            <div className="fall left"></div>
            <div className="fall right"></div>
            <Leaves />
          </div>
        </div>
      </main>
      <nav className="turn ef" aria-label="Pages">
        <button className="arrow" data-desk="" data-hand="" aria-label="Turn back" disabled={turned === 0} onPointerDown={() => engine.current?.keep(-1)} onClick={() => engine.current?.step(-1)}><ArrowLeft weight="fill" size={20} aria-hidden="true" /></button>
        <span className="where" data-desk="">{where}</span>
        <button className="arrow" data-desk="" data-hand="" aria-label="Turn the page" disabled={turned === count} onPointerDown={() => engine.current?.keep(1)} onClick={() => engine.current?.step(1)}><ArrowRight weight="fill" size={20} aria-hidden="true" /></button>
      </nav>
    </>
  )
}
