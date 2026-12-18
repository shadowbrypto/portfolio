import { useLayoutEffect } from "react"
import { Briefcase, Camera, CoffeeBean, MapPin } from "@phosphor-icons/react"
import paperCss from "../book/paper.css?inline"
import bookCss from "../book/book.css?inline"
import ideasCss from "./inside-ideas.css?inline"
import { layPaper } from "../book/paper"
import { coffees, jobs, orFull, photoUrl, photos, profile, projects, smallPhotoUrl } from "../content"
import { AboutPage } from "./Pages"

/*
  Ideas for the inside of the front cover, side by side, to choose from. Dev server only (/inside-ideas).
  Each is shown as the open book: the idea on the black card at the left, About Me as it is at the right.
  Everything said on the card is counted from src/content; nothing is typed in here.
*/
const uniq = (list) => [...new Set(list)]
const most = (list) => uniq(list).map((v) => [v, list.filter((x) => x === v).length]).sort((a, b) => b[1] - a[1])[0][0]
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`

const workFrom = Math.min(...jobs.map((j) => j.from)), workTo = Math.max(...jobs.map((j) => j.to))
const now = [...jobs].sort((a, b) => b.to - a.to || b.from - a.from)[0]
const lands = photos.map((p) => p.place.split(", ").pop())
const countries = uniq(lands)
const photoFrom = Math.min(...photos.map((p) => p.year))
const feature = photos.find((p) => p.featured) || photos[0]
const towns = uniq(coffees.map((c) => c.place))
const coffeeFrom = Math.min(...coffees.map((c) => Number(c.when.match(/\d{4}/)?.[0])).filter(Boolean))
// The favourite: the highest review; among equals, the first in the list.
const best = [...coffees].sort((a, b) => b.rating - a.rating)
const favourite = best[0]
const roasts = ["light", "medium", "dark"].map((r) => [r, coffees.filter((c) => c.roast === r).length]).filter(([, n]) => n)

// Where each section opens, and the page it starts on (as numbered in Book.jsx).
const WORK = { to: "/work", name: "Work", page: 2 }, PHOTOS = { to: "/photos", name: "Photos", page: 4 }, COFFEE = { to: "/coffee", name: "Coffee", page: 6 }

// A. A contents card, printed and filled in like the cover's label.
function Contents() {
  const rows = [
    [WORK, `${plural(jobs.length, "place")} since ${workFrom}. Now ${now.role}`, `at ${now.at}. ${plural(projects.length, "thing")} on the side.`],
    [PHOTOS, `${plural(photos.length, "photograph")} from ${plural(countries.length, "country", "countries")},`, `${most(lands)} most of all.`],
    [COFFEE, `${plural(coffees.length, "coffee")} bought in ${plural(towns.length, "town")}.`, `The best so far: ${favourite.name}.`],
  ]
  return (
    <div className="ii-contents">
      <div className="sheet paper">
        <p className="printed">Contents</p>
        <ol>
          {rows.map(([s, one, two]) => (
            <li key={s.name}>
              <p className="row"><a href={s.to}>{s.name}</a><span className="dots" aria-hidden="true">{". ".repeat(40)}</span><span className="pg">{s.page}</span></p>
              <p className="what ef">{one} {two}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

// B. Three things stuck in, one from each section, each with a kraft slip that says how many there are.
function Slip({ sign: Sign, to, children, className = "" }) {
  return <a className={`ii-slip ${className}`} href={to}><span className="lie"><Sign weight="fill" size={15} aria-hidden="true" />{children}</span></a>
}
function Stuck() {
  // The print keeps the photograph's own shape, inside 236 by 180.
  const k = Math.min(236 / feature.width, 180 / feature.height)
  return (
    <div className="ii-stuck">
      <div className="print" style={{ width: Math.round(feature.width * k) + 16, height: Math.round(feature.height * k) + 16 }}>
        <span className="lie">
          <span className="pcard"><img src={photoUrl(feature.src)} alt="" draggable="false" /></span>
          <span className="tape tl"></span><span className="tape tr"></span>
        </span>
        <Slip sign={Camera} to={PHOTOS.to}>{plural(photos.length, "photograph")}, {plural(countries.length, "country", "countries")}</Slip>
      </div>

      <div className="note">
        <span className="lie">
          <span className="torn">
            {jobs.slice(0, 4).map((j) => (
              <span className="job" key={j.from + j.at}><i className="ef">{j.from} – {String(j.to).slice(2)}</i><b>{j.at}</b></span>
            ))}
          </span>
          <span className="tape"></span>
        </span>
        <Slip sign={Briefcase} to={WORK.to}>{plural(jobs.length, "place")} since {workFrom}</Slip>
      </div>

      <div className="few">
        {best.slice(0, 5).map((c, i) => (
          <span className="stamp" key={c.name + c.place} style={{ "--lean": `${[-5, 3.5, -2, 4.5, -3][i]}deg`, "--drop": `${[2, -4, 5, -1, 3][i]}px`, "--tint": [2, 4, 1, 3, 0][i] }}>
            <span className="perf"><span className="blank"><b>{c.name}</b><i><MapPin weight="regular" size={9} aria-hidden="true" />{c.place}</i></span></span>
          </span>
        ))}
        <Slip sign={CoffeeBean} to={COFFEE.to}>{plural(coffees.length, "coffee")}, {plural(towns.length, "town")}</Slip>
      </div>
    </div>
  )
}

// C. Written straight onto the card in white pencil: a tally of the book so far. (A third ink: a new rule.)
function Pencil() {
  const lines = [
    [jobs.length, jobs.length === 1 ? "place worked," : "places worked,", `${workFrom} to ${workTo}`, WORK],
    [photos.length, "photographs", `in ${plural(countries.length, "country", "countries")}`, PHOTOS],
    [coffees.length, "coffees", `from ${plural(towns.length, "town")}`, COFFEE],
  ]
  return (
    <div className="ii-pencil">
      <p className="head">So far,</p>
      {lines.map(([n, one, two, s]) => (
        <p className="tally" key={s.name}>
          <b>{n}</b>
          <span>{one}<br />{two}<a className="ef" href={s.to}>{s.name}, p. {s.page}</a></span>
        </p>
      ))}
      <p className="last ef">{roasts.map(([r, n]) => `${n} ${r}`).join(", ")}.<br />The best of them: {favourite.name}.</p>
    </div>
  )
}

// D. A library pocket pasted low on the card, with the book's own card standing in it.
function Pocket() {
  const rows = [
    [workFrom, WORK, plural(jobs.length, "place")],
    [photoFrom, PHOTOS, plural(photos.length, "print")],
    [coffeeFrom, COFFEE, plural(coffees.length, "bag")],
  ]
  return (
    <div className="ii-pocket">
      <div className="slipcard">
        <div className="sheet">
          <p className="printed">Kept in this book</p>
          <p className="cols printed"><span>Since</span><span>What</span><span>So far</span></p>
          {rows.map(([since, s, sofar]) => (
            <p className="cols" key={s.name}><span><i>{since}</i></span><span><a href={s.to}>{s.name}</a></span><span><i>{sofar}</i></span></p>
          ))}
          {[0, 1, 2, 3].map((k) => <p className="cols" key={k}><span></span><span></span><span></span></p>)}
        </div>
      </div>
      <div className="pouch">
        <div className="front">
          <p className="say">The short version.</p>
          <p className="ef">The long one starts on the right.</p>
        </div>
      </div>
    </div>
  )
}

// E. B's idea with things of its own: not taped prints, stamps and kraft slips again (the pages are full of those),
// but three bits of printed paper tucked inside the cover, each a different stock, each written on in the hand.
function Tucked() {
  const frames = photos.slice(0, 12), pick = Math.max(0, frames.indexOf(feature))
  return (
    <div className="ii-e">
      <a className="sheet" href="/photos">
        <span className="proof">
          {frames.map((p, i) => (
            <span className={i === pick ? "fr picked" : "fr"} key={p.src}>
              <img src={smallPhotoUrl(p.src)} onError={orFull(photoUrl(p.src))} alt="" draggable="false" />
              <i>{String(i + 1).padStart(2, "0")}</i>
            </span>
          ))}
        </span>
        <span className="hand">{photos.length} so far, {plural(countries.length, "country", "countries")}</span>
      </a>
      <a className="chit" href="/coffee">
        <span className="shop">Coffee</span>
        <span className="rule" />
        {best.slice(0, 5).map((c) => <span className="row" key={c.name}><b>{c.name}</b><i>{c.rating}/5</i></span>)}
        <span className="rule" />
        <span className="row sum"><b>{plural(coffees.length, "bag")}</b><i>{plural(towns.length, "town")}</i></span>
        <span className="hand">the best five</span>
      </a>
      <a className="vcard" href="/work">
        <span className="who">{profile.name}</span>
        <span className="role">{now.role}</span>
        <span className="firm">{now.company || now.at}</span>
        <span className="hand">{plural(jobs.length, "place")} since {workFrom}</span>
      </a>
    </div>
  )
}

const IDEAS = [
  ["E", "Tucked inside the cover", "B again, with things of its own: a contact sheet, a visiting card and a till slip, each on its own paper, written on in the hand.", Tucked],
  ["A", "A contents card", "Printed and filled in like the label on the cover: each section, its page, and two lines on what is in it.", Contents],
  ["B", "Three things stuck in", "A print, a torn note and a few stamps, one from each section, each with a kraft slip that counts the rest.", Stuck],
  ["C", "White pencil on the card", "A tally written straight onto the black card. A third ink, so a new rule: white pencil, on card only.", Pencil],
  ["D", "A library pocket", "Pasted low on the card, the book's own card standing in it: since when, what, how many so far.", Pocket],
]

export default function InsideIdeas() {
  useLayoutEffect(() => layPaper(paperCss, bookCss, ideasCss), [])
  return (
    <main className="ii">
      <header className="ii-top">
        <h1>Inside the front cover</h1>
        <p className="ef">Four ways to say, at a glance, what the book holds. The underlined words open that section.</p>
      </header>
      {IDEAS.map(([letter, name, what, Idea]) => (
        <section className="ii-idea" key={letter} id={`idea-${letter}`}>
          <p className="ii-tag"><b>{letter}.</b> <span>{name}</span> <i className="ef">{what}</i></p>
          <div className="ii-fit">
            <div className="ii-spread">
              <div className="ii-half cover"><div className="face verso card"><Idea /></div></div>
              <div className="ii-half right"><div className="face recto paper"><AboutPage /><p className="foot ef">1</p></div></div>
            </div>
          </div>
        </section>
      ))}
    </main>
  )
}
