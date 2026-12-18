import { memo, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { ArrowLeft, ArrowRight, ArrowUpRight, Coffee, EnvelopeSimple, GithubLogo, Globe, InstagramLogo, LinkedinLogo, MapPin, XLogo } from "@phosphor-icons/react"
import paperCss from "../book/paper.css?inline"
import bookCss from "../book/book.css?inline"
import { layPaper, still, takeUpPen } from "../book/paper"
import { mountBook } from "../book/engine"
import { jobs, portraitUrl, profile, projects, shotUrl } from "../content"
import CoffeeMap, { CoffeeNote } from "./CoffeeMap"
import { PhotoPrint, PhotoSheet } from "./Photos"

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
// At the foot of the Coffee page only links that lead somewhere are shown.
const links = profile.links.filter((link) => link.href)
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
        {job.where && <span className="ef"><MapPin weight="fill" size={14} aria-hidden="true" />{job.where}</span>}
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
      <span className="row"><b>{item.title}</b><span className="ef">{item.year}</span></span>
      <span className="sum">{item.summary}</span>
    </>
  )
  return item.href
    ? <a className="clip" href={item.href} {...(item.href.startsWith("/") ? {} : { target: "_blank", rel: "noopener noreferrer" })}>{inside}</a>
    : <div className="clip">{inside}</div>
}

// Rendered once and never again: the engine writes into these pages, and React must not write over it.

const Leaves = memo(function Leaves() {
  return (
    <>
      <section className="leaf cover">
        <div className="face recto card">
          {/* The label of a school exercise book: its words printed, the rest filled in by hand. */}
          <div className="nameplate">
            <div className="school paper">
              <div className="row"><span>Name</span><h1>{profile.name}</h1></div>
              <div className="row small"><span>Subject</span><b>software and photographs</b></div>
              <div className="row"><span>Year</span><b>{new Date().getFullYear()}</b><span className="second">Place</span><b>{profile.city}</b></div>
            </div>
          </div>
          <p className="open-hint ef">open it</p>
        </div>
        <div className="face verso card"></div>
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
                return link.href
                  ? <a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer">{slip}</a>
                  : <span key={link.label}>{slip}</span>
              })}
            </p>
          )}
          <p className="foot ef">1</p>
        </div>
        <div className="face verso paper">
          <h2>Work</h2>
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
          <h2>Photos</h2>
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
          <h2>Coffee</h2>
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
              {links.map((link) => {
                const Sign = WAYS.find(([word]) => link.label.toLowerCase().includes(word))?.[1] || ArrowUpRight
                return <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer"><Sign weight="fill" size={19} aria-hidden="true" />{link.label}</a>
              })}
              <span><MapPin weight="fill" size={19} aria-hidden="true" />{profile.city}</span>
            </p>
          </div>
          <p className="foot ef">7</p>
        </div>
        <div className="face verso paper"><p className="foot ef">8</p></div>
      </section>

      <section className="leaf">
        <div className="face recto paper"><p className="foot ef">9</p></div>
        <div className="face verso paper"><p className="foot ef">10</p></div>
      </section>

      <section className="leaf cover rear">
        <div className="face recto card"></div>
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
        <button className="arrow" data-desk="" aria-label="Turn back" disabled={turned === 0} onClick={() => engine.current?.prev()}><ArrowLeft weight="fill" size={20} aria-hidden="true" /></button>
        <span className="where" data-desk="">{where}</span>
        <button className="arrow" data-desk="" aria-label="Turn the page" disabled={turned === count} onClick={() => engine.current?.next()}><ArrowRight weight="fill" size={20} aria-hidden="true" /></button>
      </nav>
    </>
  )
}
