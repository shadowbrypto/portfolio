import { ArrowUpRight, Camera, Code, Coffee, CoffeeBean, EnvelopeSimple, GithubLogo, Globe, InstagramLogo, LinkedinLogo, MapPin, XLogo } from "@phosphor-icons/react"
import { jobs, linkHref, portraitUrl, profile, projects, shotUrl } from "../content"
import CoffeeMap, { CoffeeNote } from "./CoffeeMap"
import { PhotoPrint, PhotoSheet } from "./Photos"

/*
  What is written on each page of the book, apart from the book itself: the same pages whether they lie side by
  side in the book on the desk (Book.jsx) or one above the other in the pad on a phone (Pad.jsx).
*/

// The sign each link is shown with, picked by a word in its label (Phosphor, fill).
const WAYS = [["mail", EnvelopeSimple], ["github", GithubLogo], ["linkedin", LinkedinLogo], ["instagram", InstagramLogo], ["twitter", XLogo], ["x.com", XLogo]]
const today = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date())

// A small drawing before a section's heading, as one is doodled in a margin, in the blue pen and a little off
// level. All Phosphor: code brackets in the regular line for Work, a camera in duotone (a wash of ink) for Photos,
// and for Coffee three beans in duotone, stacked: two lying and one on top.
export const Doodle = {
  work: <span className="doodle" aria-hidden="true"><Code weight="regular" size={40} /></span>,
  photos: <span className="doodle" aria-hidden="true"><Camera weight="duotone" size={40} /></span>,
  coffee: <span className="doodle beans" aria-hidden="true"><CoffeeBean weight="duotone" size={26} /><CoffeeBean weight="duotone" size={26} /><CoffeeBean weight="duotone" size={26} /></span>,
}

// The front cover: the band round it, with my name on it. Its ends are folded in over the edges of the cover that are cut:
// the outer one on the desk, both on a phone, where the book is bound across.
export const Tucks = ({ at }) => at.map((side) => <span className={`tuck ${side}`} aria-hidden="true" key={side} />)
export function CoverPage({ hint = "open it" }) {
  return (
    <>
      <div className="band"><h1>{profile.name}</h1>{profile.cover && <p>{profile.cover}</p>}</div>
      <p className="open-hint ef">{hint}</p>
    </>
  )
}

// The portrait taped in beside the greeting; where else to find me, a torn slip each, along the foot.
export function AboutPage() {
  return (
    <>
      <p className="date ef">{profile.city}, {today}</p>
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
      {profile.about && <p className="gap">{profile.about}</p>}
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
    </>
  )
}

// Where a job was: a town after a pin, ringed with the pen. Work done from anywhere has no town to mark.
export const Where = ({ children }) => /^remote$/i.test(children.trim())
  ? <span className="ef">{children}</span>
  : <span className="ef"><MapPin weight="fill" size={14} aria-hidden="true" /><span className="ringed">{children}</span></span>
// A word with a hyphen in it is kept on one line: the mark put after the hyphen is unseen and holds the two halves together.
export const whole = (text) => String(text).replace(/(\w)-(?=\w)/g, "$1-\u2060")
// In what is said about a job, *stars* put the words that matter in the other ink.
const inked = (text) => whole(text).split("*").map((part, i) => (i % 2 ? <span className="fact" key={i}>{part}</span> : part))

// One place worked at, on the line of years down the page.
function Job({ job }) {
  return (
    <li>
      <p className="years ef">{job.from} – {job.to}</p>
      <p className="role">{job.role}</p>
      <p className="at fact">
        {job.href ? <a className="link" href={job.href} target="_blank" rel="noopener noreferrer">{job.at}</a> : job.at}
        {job.where && <Where>{job.where}</Where>}
      </p>
      <p className="what">{inked(job.what)}</p>
    </li>
  )
}
export function JobsPage() {
  return (
    <>
      <h2>{Doodle.work}Work</h2>
      <ol className="line">{jobs.slice(0, 4).map((job) => <Job key={job.from + job.at} job={job} />)}</ol>
    </>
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
export function SidePage() {
  return (
    <>
      <h3 className="onside">On the side</h3>
      <div className="clips">{projects.slice(0, 4).map((item, k) => <Clip key={item.title} item={item} k={k} />)}</div>
    </>
  )
}

export function PhotoPage() {
  return (
    <>
      <h2>{Doodle.photos}Photos</h2>
      <PhotoPrint />
    </>
  )
}
export const PrintsPage = PhotoSheet

export function CoffeePage() {
  return (
    <>
      <h2>{Doodle.coffee}Coffee</h2>
      <p className="ef note one">I collect coffee beans like stamps, wherever I go.</p>
      <CoffeeMap />
    </>
  )
}
export function CoffeeNotePage() {
  return (
    <>
      <CoffeeNote />
      <div className="writeback">
        <p>Want to work on something together? <span className="offer"><Coffee weight="fill" size={20} aria-hidden="true" />The first coffee is on me.</span></p>
        <p className="links">
          <span><MapPin weight="fill" size={19} aria-hidden="true" />{profile.city}</span>
        </p>
      </div>
    </>
  )
}
