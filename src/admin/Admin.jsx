import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, ArrowUpRight, CaretRight, Check, CoffeeBean, FilePdf, Fingerprint, MapPin, Plus, SignOut, Star, Trash, UploadSimple, WarningCircle } from "@phosphor-icons/react"
import { startAuthentication, startRegistration } from "@simplewebauthn/browser"
import paperCss from "../book/paper.css?inline"
import adminCss from "./admin.css?inline"
import { layPaper } from "../book/paper"
import { LAND_FINE, place } from "../book/world"
import { linkHref } from "../content/links"

/*
  The admin page: everything the book says and shows, to change without opening a file. What is saved here goes
  into the JSON files in src/content/ and the pictures into their folders under public/.

  On this machine (`npm start`, then /admin) admin/server.mjs writes the files straight away and the book in any
  other tab reloads. On the published site the page opens only to the owner's passkey, and admin/remote.mjs turns
  each save into a commit that the host rebuilds the site from.

  What can be edited is described below, not built by hand: each tab has parts, a part is one form or one list
  kept in a content file, and each field says what kind of thing it holds.
*/
const YEAR = new Date().getFullYear()
const TABS = [
  {
    id: "about", name: "About Me", path: "/about",
    parts: [
      {
        id: "you", kind: "form", file: "profile", title: "You", folder: "about",
        fields: [
          { key: "photo", label: "Your photograph", type: "picture", edge: 1200, hint: "Upright works best. It is shown as an instant print." },
          { key: "caption", label: "Written under the photograph", type: "text" },
          { key: "cv", label: "Your CV, in the pocket inside the back cover", type: "document", hint: "A PDF, 4 MB at most. Without one the back cover has no pocket." },
          { key: "name", label: "Name, on the cover and in the browser tab", type: "text", need: true },
          { key: "cover", label: "Under it on the cover", type: "text", hint: "A few words, about 30 letters." },
          { key: "short", label: "Name, as the greeting says it", type: "text", need: true },
          { key: "headline", label: "First sentence of the page", type: "long", need: true },
          { key: "about", label: "A little more about you, under it", type: "long", hint: "The page holds two lines here, about 75 letters." },
          { key: "city", label: "Where you are", type: "text", need: true },
        ],
      },
      {
        id: "links", kind: "list", file: "profile", at: "links", title: "Where else to find you", noun: "link",
        blank: { label: "", href: "" }, head: (e) => e.label, sub: (e) => (linkHref(e) || "no address yet").replace(/^(https?:\/\/(www\.)?|mailto:)/, "").replace(/\/$/, ""),
        fields: [
          { key: "label", label: "Name", type: "text", need: true, hint: "GitHub, LinkedIn, Instagram, X or Email get their own sign." },
          { key: "href", label: "Username, email or address", type: "text", plain: true,
            hint: (e) => (!e.href ? "Just the username (or the email address). Left empty, the slip is shown but cannot be clicked." : linkHref(e) ? `Opens ${linkHref(e)}` : "That does not make a link yet. Write a username, an email address or a whole address.") },
        ],
      },
      {
        id: "details", kind: "list", file: "profile", at: "details", title: "The last page: what went into the book", noun: "detail",
        blank: { group: "", title: "", text: "" }, head: (e) => e.title, sub: (e) => e.text,
        fields: [
          { key: "group", label: "Kept with", type: "text", hint: "Entries next to each other with the same word here share one inked box: The book, The pen." },
          { key: "title", label: "The thing", type: "text", need: true, hint: "Two or three words: The inks, The paper." },
          { key: "text", label: "What to know about it", type: "long", need: true, hint: "One or two short sentences. Put *stars* round the words that matter to write them in black. The page holds about seven of these." },
        ],
      },
    ],
  },
  {
    id: "work", name: "Work", path: "/work",
    parts: [
      {
        id: "jobs", kind: "list", file: "work", at: "jobs", title: "Where I have worked", noun: "job", most: 4,
        blank: { from: YEAR, to: "now", role: "", at: "", where: "", what: "" }, head: (e) => e.role, sub: (e) => `${e.at} · ${e.from} – ${e.to}`,
        fields: [
          { key: "role", label: "What you were", type: "text", need: true },
          { key: "at", label: "Company", type: "text", need: true },
          { key: "from", label: "From (year)", type: "number", need: true, half: true },
          { key: "to", label: "To (year, or now)", type: "text", need: true, half: true },
          { key: "where", label: "Town, or Remote", type: "text" },
          { key: "what", label: "What you did there, in a sentence or two", type: "long", need: true, hint: "Put *stars* round the few words that matter to write them in black." },
          { key: "href", label: "Company website", type: "text" },
        ],
      },
      {
        id: "projects", kind: "list", file: "work", at: "projects", title: "On the side", noun: "project", most: 4, folder: "work", picture: "shot",
        blank: { title: "", summary: "", year: YEAR }, head: (e) => e.title, sub: (e) => e.site || (e.href || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") || "no address yet",
        fields: [
          { key: "shot", label: "Screenshot", type: "picture", edge: 1280, hint: "Wider than tall, about 3 to 2." },
          { key: "title", label: "Name", type: "text", need: true },
          { key: "summary", label: "What it is, in one sentence", type: "long", need: true },
          { key: "year", label: "Year", type: "number", half: true },
          { key: "site", label: "Address as written on the slip", type: "text", half: true },
          { key: "href", label: "Website", type: "text", hint: "The whole clipping becomes the link." },
        ],
      },
    ],
  },
  {
    id: "photos", name: "Photos", path: "/photos",
    parts: [
      {
        id: "photos", kind: "list", file: "photos", title: "Photographs", noun: "photograph", folder: "photos", picture: "src",
        blank: { src: "", title: "" }, head: (e) => e.title, sub: (e) => [e.place, e.year].filter(Boolean).join(" · "),
        fields: [
          { key: "src", label: "The photograph", type: "picture", edge: 2400, small: 360, size: true, need: true },
          { key: "title", label: "Title", type: "text", need: true },
          { key: "place", label: "Where", type: "text", half: true },
          { key: "year", label: "Year", type: "number", half: true },
          { key: "note", label: "A line or two about it", type: "long" },
          { key: "camera", label: "Taken with", type: "text" },
          { key: "scribble", label: "Two or three words beside its small print", type: "text" },
          { key: "featured", label: "On the page when the book opens here", type: "flag", only: true },
        ],
      },
    ],
  },
  {
    id: "coffee", name: "Coffee", path: "/coffee",
    parts: [
      {
        id: "coffee", kind: "list", file: "coffee", title: "Coffees", noun: "coffee", folder: "coffee", picture: "photo",
        blank: { name: "", roaster: "", origin: "", roast: "light", brew: "filter", rating: 3, place: "", at: null }, head: (e) => e.name, sub: (e) => [e.roaster, e.origin, e.place].filter(Boolean).join(" · "),
        fields: [
          { key: "photo", label: "Picture of the bag", type: "picture", edge: 2000, small: 240, hint: "Upright works best." },
          { key: "name", label: "What the coffee is called", type: "text", need: true },
          { key: "roaster", label: "Roastery", hint: "The brand on the bag.", type: "text" },
          { key: "origin", label: "Origin", hint: "Where it grew, and how it was processed.", type: "text", need: true },
          { key: "roast", label: "Roast", type: "choice", of: ["light", "medium", "dark"], half: true },
          { key: "brew", label: "Made as", type: "text", half: true },
          { key: "rating", label: "Review, in beans", type: "beans" },
          { key: "note", label: "Review, in one line", type: "long" },
          { key: "place", label: "Town it was bought in", type: "text", need: true, towns: true },
          { key: "at", label: "Where that is", type: "spot", need: true },
          { key: "when", label: "When (for your own record, not shown)", type: "text" },
        ],
      },
    ],
  },
]

// ---- Talking to the back end (admin/server.mjs here, admin/remote.mjs on the published site) ----
async function ask(method, path, body, type) {
  const res = await fetch(`/__admin/${path}`, { method, credentials: "same-origin", headers: { "X-Admin": "1", ...(type ? { "Content-Type": type } : {}) }, body }).catch(() => { throw new Error("No answer. Check the connection and try again.") })
  const answer = await res.json().catch(() => ({ error: "The admin's service did not answer." }))
  // The sign-in ran out while the page was open: ask for it again, over what is being written, and lose nothing.
  if (res.status === 401 && !path.startsWith("signin")) { window.dispatchEvent(new Event("admin-lapsed")); throw new Error("Your sign-in has run out. Sign in again, then save.") }
  if (!res.ok) throw new Error(answer.error || "Something went wrong.")
  return answer
}
const post = (path, value) => ask("POST", path, JSON.stringify(value), "application/json")

// A picture just sent is shown from the copy in hand: on the published site it is not served until the next build.
const fresh = new Map()
const pictureUrl = (folder, name) => fresh.get(`${folder}/${name}`) || `/${folder}/${name}`

// A picture is made smaller in the browser before it is sent, and saved as a JPEG: that also drops what the
// camera wrote into it (place, time).
async function shrink(file, edge) {
  let bitmap
  try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }) } catch { throw new Error("This browser cannot read that picture. Export it as JPEG or PNG first.") }
  const k = Math.min(1, edge / Math.max(bitmap.width, bitmap.height)), width = Math.round(bitmap.width * k), height = Math.round(bitmap.height * k)
  const canvas = Object.assign(document.createElement("canvas"), { width, height })
  canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height)
  const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.86))
  if (!blob) throw new Error("The picture could not be prepared.")
  return { blob, width, height }
}

// ---- The world, for putting a coffee's town on it ----
const WORLD_BOX = "0 -6 1000 446"
// place() runs one way; the other way is found by looking: up and down for the latitude, then along for the longitude.
function unplace([x, y]) {
  let lo = -89, hi = 89
  for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (place([0, mid])[1] > y) lo = mid; else hi = mid }
  const lat = (lo + hi) / 2, x0 = place([0, lat])[0], per = place([1, lat])[0] - x0
  return [Math.max(-180, Math.min(180, (x - x0) / per)), lat].map((v) => Math.round(v * 100) / 100)
}

// ---- Fields ----
// A picture just sent may not be served for a moment: it is asked for again, a few times, before giving up.
function Shown({ src, lazy }) {
  const [tries, setTries] = useState(0)
  useEffect(() => setTries(0), [src])
  return <img src={tries && !src.startsWith("blob:") ? `${src}?again=${tries}` : src} alt="" loading={lazy ? "lazy" : undefined} onError={() => { if (tries < 5) setTimeout(() => setTries((n) => n + 1), 350) }} />
}
const filled = (v) => !(v === undefined || v === null || v === "" || (Array.isArray(v) && v.length !== 2))

function Picture({ field, part, value, onPick }) {
  const [state, setState] = useState({ busy: false, error: "" })
  const [over, setOver] = useState(false)
  const input = useRef(null)
  async function take(file) {
    if (!file) return
    setState({ busy: true, error: "" })
    try {
      const { blob, width, height } = await shrink(file, field.edge)
      const stem = file.name.replace(/\.[^.]+$/, "") || part.noun || "picture"
      const { name } = await ask("POST", `upload/${part.folder}?name=${encodeURIComponent(stem + ".jpg")}`, blob, "image/jpeg")
      // The small prints and the stamps show a little copy, kept beside it under the same name.
      if (field.small) await ask("POST", `upload/${part.folder}?small&name=${encodeURIComponent(name)}`, (await shrink(file, field.small)).blob, "image/jpeg")
      fresh.set(`${part.folder}/${name}`, URL.createObjectURL(blob))
      onPick(name, field.size ? { width, height } : {})
      setState({ busy: false, error: "" })
    } catch (err) { setState({ busy: false, error: err.message }) }
  }
  return (
    <div className={over ? "picture over" : "picture"} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]) }}>
      <span className="print">{value ? <Shown src={pictureUrl(part.folder, value)} /> : <i className="ef">no picture yet</i>}</span>
      <div>
        <button type="button" className="btn" disabled={state.busy} onClick={() => input.current.click()}><UploadSimple weight="fill" size={17} aria-hidden="true" />{state.busy ? "Sending…" : value ? "Change the picture" : "Choose a picture"}</button>
        <p className="hint ef">Or drop one here. {field.hint}</p>
        {value && <p className="hint ef">Kept as public/{part.folder}/{value}</p>}
        {state.error && <p className="wrong"><WarningCircle weight="fill" size={17} aria-hidden="true" />{state.error}</p>}
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { take(e.target.files[0]); e.target.value = "" }} />
      </div>
    </div>
  )
}

// The one file that is not a picture: the CV, a PDF, sent as it is.
function Document({ field, part, value, onPick }) {
  const [state, setState] = useState({ busy: false, error: "" })
  const [over, setOver] = useState(false)
  const input = useRef(null)
  async function take(file) {
    if (!file) return
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return setState({ busy: false, error: "The CV must be a PDF." })
    if (file.size > 4 << 20) return setState({ busy: false, error: "That PDF is too large (4 MB at most)." })
    setState({ busy: true, error: "" })
    try {
      const { name } = await ask("POST", `upload/${part.folder}?doc&name=${encodeURIComponent("cv.pdf")}`, file, "application/pdf")
      onPick(name)
      setState({ busy: false, error: "" })
    } catch (err) { setState({ busy: false, error: err.message }) }
  }
  return (
    <div className={over ? "picture over" : "picture"} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]) }}>
      <div>
        <button type="button" className="btn" disabled={state.busy} onClick={() => input.current.click()}><FilePdf weight="fill" size={17} aria-hidden="true" />{state.busy ? "Sending…" : value ? "Change the PDF" : "Choose a PDF"}</button>
        {value && <button type="button" className="quiet" onClick={() => onPick("")}>Take it out of the book</button>}
        <p className="hint ef">Or drop one here. {field.hint}</p>
        {value && <p className="hint ef">Kept as public/{part.folder}/{value}</p>}
        {state.error && <p className="wrong"><WarningCircle weight="fill" size={17} aria-hidden="true" />{state.error}</p>}
        <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { take(e.target.files[0]); e.target.value = "" }} />
      </div>
    </div>
  )
}

function Spot({ value, onChange }) {
  const svg = useRef(null)
  const at = Array.isArray(value) && value.length === 2 ? value : null
  const dot = at ? place(at) : null
  function click(e) {
    const p = svg.current.createSVGPoint(); p.x = e.clientX; p.y = e.clientY
    const q = p.matrixTransform(svg.current.getScreenCTM().inverse())
    onChange(unplace([q.x, q.y]))
  }
  const num = (k) => (e) => { const v = parseFloat(e.target.value); const next = at ? [...at] : [0, 0]; next[k] = Number.isFinite(v) ? v : 0; onChange(next) }
  return (
    <div className="spot">
      <svg ref={svg} viewBox={WORLD_BOX} onClick={click} role="img" aria-label="The world: click where the town is">
        <path d={LAND_FINE} />
        {dot && <circle cx={dot[0]} cy={dot[1]} r="9" />}
      </svg>
      <p className="hint ef">Click the map where the town is, or type it: east and north are positive.</p>
      <p className="pair">
        <label><span className="ef">Longitude</span><input type="number" step="0.01" value={at ? at[0] : ""} onChange={num(0)} /></label>
        <label><span className="ef">Latitude</span><input type="number" step="0.01" value={at ? at[1] : ""} onChange={num(1)} /></label>
      </p>
    </div>
  )
}

// ---- A town, with suggestions right under the line as it is typed ----
// Towns already used come first, then the world's towns and cities (src/admin/cities.json, from Natural Earth,
// public domain), fetched the first time a town is typed. Choosing one puts it on the map as well.
let world = null
const allTowns = () => (world ||= import("./cities.json").then((m) => m.default.map(([name, country, lon, lat, alts]) => ({ place: name, country, at: [lon, lat], keys: [name, ...(alts ? alts.split("|") : [])].map(plainText) }))))
const plainText = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()

function Town({ id, value, used, onType, onPick }) {
  const [open, setOpen] = useState(false)
  const [cities, setCities] = useState([])
  const [at, setAt] = useState(0)
  const q = plainText(value || "")
  useEffect(() => { if (open && q) allTowns().then(setCities, () => {}) }, [open, !!q])
  const found = useMemo(() => {
    if (!q) return []
    const mine = used.filter((t) => plainText(t.place).includes(q)).map((t) => ({ ...t, country: "used before" })).sort((a, b) => plainText(b.place).startsWith(q) - plainText(a.place).startsWith(q))
    const seen = new Set(mine.map((t) => plainText(t.place)))
    const starts = [], holds = []
    for (const c of cities) {
      if (seen.has(c.keys[0])) continue
      if (c.keys.some((k) => k.startsWith(q))) starts.push(c); else if (q.length > 2 && c.keys.some((k) => k.includes(q))) holds.push(c)
      if (starts.length >= 6) break
    }
    const list = [...mine, ...starts, ...holds].slice(0, 6)
    // Nothing to offer once the line says exactly the one town found.
    return list.length === 1 && list[0].place === value ? [] : list
  }, [q, cities, used, value])
  useEffect(() => setAt(0), [q])
  const pick = (t) => { onPick(t); setOpen(false) }
  const key = (e) => {
    if (!open || !found.length) return
    if (e.key === "ArrowDown") { e.preventDefault(); setAt((n) => (n + 1) % found.length) }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((n) => (n - 1 + found.length) % found.length) }
    else if (e.key === "Enter") { e.preventDefault(); pick(found[at]) }
    else if (e.key === "Escape") setOpen(false)
  }
  const shown = open && found.length > 0
  return (
    <span className="town">
      <input id={id} type="text" value={value ?? ""} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" role="combobox" aria-expanded={shown} aria-controls={`${id}-list`} aria-autocomplete="list"
        onChange={(e) => { onType(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={key} />
      {shown && (
        <span className="found" id={`${id}-list`} role="listbox">
          {found.map((t, i) => (
            // Chosen on the press, before the line loses the cursor and the list goes.
            <button type="button" key={`${t.place}-${t.at}`} role="option" aria-selected={i === at} tabIndex={-1} onPointerDown={(e) => { e.preventDefault(); pick(t) }}>
              <MapPin weight="fill" size={17} aria-hidden="true" /><b>{t.place}</b><span className="ef">{t.country}</span>
            </button>
          ))}
        </span>
      )}
    </span>
  )
}

// What was written in this field in the other entries of the list, each once with how often, the most used first.
const said = (list, key) => {
  const n = new Map()
  for (const e of list || []) { const v = typeof e[key] === "string" ? e[key].trim() : ""; if (v) n.set(v, (n.get(v) || 0) + 1) }
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

// A line that offers what was written in it before: the list opens under it as soon as it has the cursor, narrows as
// it is typed in, and a press (or the arrows and Enter) writes the one picked. It is the town field's list.
function Said({ id, value, offers, onChange }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(-1)
  const q = plainText(value || "")
  const found = useMemo(() => {
    const hit = offers.filter(([v]) => plainText(v).includes(q)).sort((a, b) => plainText(b[0]).startsWith(q) - plainText(a[0]).startsWith(q)).slice(0, 7)
    return hit.length === 1 && hit[0][0] === value ? [] : hit
  }, [q, offers, value])
  useEffect(() => setAt(-1), [q])
  const pick = (v) => { onChange(v); setOpen(false) }
  const key = (e) => {
    if (!open || !found.length) return
    if (e.key === "ArrowDown") { e.preventDefault(); setAt((n) => (n + 1) % found.length) }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((n) => (n - 1 + found.length) % found.length) }
    else if (e.key === "Enter" && at >= 0) { e.preventDefault(); pick(found[at][0]) }
    else if (e.key === "Escape") setOpen(false)
  }
  const shown = open && found.length > 0
  return (
    <span className="town">
      <input id={id} type="text" value={value ?? ""} autoComplete="off" role="combobox" aria-expanded={shown} aria-controls={`${id}-list`} aria-autocomplete="list"
        onChange={(e) => { onChange(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={key} />
      {shown && (
        <span className="found" id={`${id}-list`} role="listbox">
          {found.map(([v, n], i) => (
            <button type="button" key={v} role="option" aria-selected={i === at} tabIndex={-1} onPointerDown={(e) => { e.preventDefault(); pick(v) }}>
              <b>{v}</b><span className="ef">{n === 1 ? "used once" : `used ${n} times`}</span>
            </button>
          ))}
        </span>
      )}
    </span>
  )
}

function Field({ field, part, entry, set, towns, list }) {
  const value = entry[field.key]
  const id = `f-${part.id}-${field.key}`
  const put = (v, more = {}) => set({ ...entry, ...more, [field.key]: v })
  if (field.type === "picture") return <div className="field"><span className="k ef">{field.label}</span><Picture field={field} part={part} value={value} onPick={(name, more) => put(name, more)} /></div>
  if (field.type === "document") return <div className="field"><span className="k ef">{field.label}</span><Document field={field} part={part} value={value} onPick={(name) => put(name)} /></div>
  if (field.type === "spot") return <div className="field"><span className="k ef">{field.label}</span><Spot value={value} onChange={put} /></div>
  if (field.type === "choice") return (
    <div className={field.half ? "field half" : "field"}><span className="k ef">{field.label}</span>
      <p className="choice">{field.of.map((o) => <button type="button" key={o} aria-pressed={value === o} onClick={() => put(o)}>{o}</button>)}</p>
    </div>
  )
  if (field.type === "beans") return (
    <div className="field"><span className="k ef">{field.label}</span>
      <p className="beans">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-label={`${n} of 5`} aria-pressed={value >= n} onClick={() => put(n)}><CoffeeBean weight="fill" size={26} aria-hidden="true" /></button>)}</p>
    </div>
  )
  if (field.type === "flag") return (
    <div className="field"><button type="button" className="flag" aria-pressed={!!value} onClick={() => put(!value)}><Star weight="fill" size={19} aria-hidden="true" />{field.label}</button></div>
  )
  if (field.towns) return (
    <div className="field">
      <label className="k ef" htmlFor={id}>{field.label}{field.need && <b aria-hidden="true"> *</b>}</label>
      <Town id={id} value={value} used={towns} onType={(v) => put(v)} onPick={(t) => put(t.place, { at: t.at })} />
    </div>
  )
  const change = (e) => put(field.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)
  const offers = field.type === "text" && !field.plain ? said(list, field.key) : []
  if (offers.length) return (
    <div className={field.half ? "field half" : "field"}>
      <label className="k ef" htmlFor={id}>{field.label}{field.need && <b aria-hidden="true"> *</b>}</label>
      <Said id={id} value={value} offers={offers} onChange={put} />
      {field.hint && <span className="hint ef">{typeof field.hint === "function" ? field.hint(entry) : field.hint}</span>}
    </div>
  )
  return (
    <label className={field.half ? "field half" : "field"} htmlFor={id}>
      <span className="k ef">{field.label}{field.need && <b aria-hidden="true"> *</b>}</span>
      {field.type === "long"
        ? <textarea id={id} rows={2} value={value ?? ""} onChange={change} />
        : <input id={id} type={field.type === "number" ? "number" : "text"} value={value ?? ""} onChange={change} autoComplete="off" {...(field.plain ? { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } : {})} />}
      {field.hint && <span className="hint ef">{typeof field.hint === "function" ? field.hint(entry) : field.hint}</span>}
    </label>
  )
}

// What is still missing before an entry can be saved, and the entry as it is written to the file.
const missing = (part, entry) => part.fields.filter((f) => f.need && !filled(entry[f.key])).map((f) => f.label.split(",")[0].toLowerCase())
const clean = (entry) => Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== "" && v !== null && v !== undefined && v !== false))

function Fields({ part, entry, set, towns, list }) {
  return <div className="fields">{part.fields.map((f) => <Field key={f.key} field={f} part={part} entry={entry} set={set} towns={towns} list={list} />)}</div>
}

// ---- A part that is one form ----
function FormPart({ part, value, save, towns }) {
  const own = useMemo(() => Object.fromEntries(part.fields.map((f) => [f.key, value[f.key]])), [part, value])
  const [draft, setDraft] = useState(own)
  const [state, setState] = useState({ busy: false, error: "" })
  useEffect(() => setDraft(own), [own])
  const changed = JSON.stringify(draft) !== JSON.stringify(own), lack = missing(part, draft)
  async function keep() {
    setState({ busy: true, error: "" })
    try { await save(part, (file) => ({ ...file, ...draft })); setState({ busy: false, error: "" }) } catch (err) { setState({ busy: false, error: err.message }) }
  }
  return (
    <section className="part">
      <h2>{part.title}</h2>
      <div className="card form">
        <Fields part={part} entry={draft} set={setDraft} towns={towns} />
        <Foot state={state} lack={lack}>
          <button type="button" className="btn main" disabled={!changed || state.busy || lack.length > 0} onClick={keep}>{state.busy ? "Saving…" : changed ? "Save" : "Saved"}</button>
          {changed && <button type="button" className="quiet" onClick={() => setDraft(own)}>Undo changes</button>}
        </Foot>
      </div>
    </section>
  )
}

function Foot({ state, lack, children }) {
  return (
    <div className="foot">
      <p className="acts">{children}</p>
      {lack.length > 0 && <p className="hint ef">Still needed: {lack.join(", ")}.</p>}
      {state.error && <p className="wrong"><WarningCircle weight="fill" size={17} aria-hidden="true" />{state.error}</p>}
    </div>
  )
}

// ---- A part that is a list ----
function ListPart({ part, list, save, towns, setEditing }) {
  const [open, setOpen] = useState(null)          // { i: index or "new", draft }
  const [state, setState] = useState({ busy: false, error: "" })
  const [sure, setSure] = useState(false)
  const editor = useRef(null)
  const pick = (i) => { setOpen({ i, draft: i === "new" ? { ...part.blank } : { ...list[i] } }); setState({ busy: false, error: "" }); setSure(false) }
  // On a phone the entry being changed is a page of its own: the rest of the admin is put away while it is open.
  const isOpen = !!open
  useEffect(() => { setEditing(isOpen ? part.id : null); return () => setEditing(null) }, [isOpen, part.id, setEditing])
  useEffect(() => {
    if (!open) return
    if (matchMedia("(max-width: 700px)").matches) scrollTo(0, 0)
    else editor.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [open?.i])
  const lists = (file, next) => (part.at ? { ...file, [part.at]: next } : next)
  const full = part.most && list.length >= part.most

  async function run(change, then) {
    setState({ busy: true, error: "" })
    try { await save(part, (file) => lists(file, change(part.at ? file[part.at] : file))); setState({ busy: false, error: "" }); then() } catch (err) { setState({ busy: false, error: err.message }) }
  }
  const keep = () => {
    const entry = clean(open.draft), only = part.fields.find((f) => f.only && entry[f.key])
    run((all) => {
      // A flag only one may carry is taken from the others.
      const rest = only ? all.map((e) => { const { [only.key]: _, ...o } = e; return o }) : all
      return open.i === "new" ? [...rest, entry] : rest.map((e, k) => (k === open.i ? entry : e))
    }, () => setOpen(null))
  }
  const remove = () => run((all) => all.filter((_, k) => k !== open.i), () => setOpen(null))
  const move = (by) => { const to = open.i + by; run((all) => { const next = [...all]; next.splice(to, 0, next.splice(open.i, 1)[0]); return next }, () => setOpen({ ...open, i: to })) }

  const old = open && open.i !== "new" ? list[open.i] : null
  const changed = open && (open.i === "new" || JSON.stringify(clean(open.draft)) !== JSON.stringify(clean(old || {})))
  const lack = open ? missing(part, open.draft) : []
  return (
    <section className={open ? "part busy" : "part"}>
      <h2>{part.title} <span className="ef">{list.length}{part.most ? ` of ${part.most} that fit` : ""}</span></h2>
      <div className={open ? "split open" : "split"}>
        <ul className={part.picture ? "cards prints" : "cards"}>
          {list.map((e, i) => (
            <li key={i}>
              <button type="button" className={open?.i === i ? "entry on" : "entry"} onClick={() => pick(i)} style={{ "--lean": `${((i * 37) % 5 - 2) * 0.5}deg` }}>
                {part.picture && <span className="print">{e[part.picture] ? <Shown src={pictureUrl(part.folder, e[part.picture])} lazy /> : <i className="ef">no picture</i>}</span>}
                <b>{part.head(e) || "untitled"}{e.featured && <Star weight="fill" size={15} aria-label="shown first" />}</b>
                <span className="ef">{part.sub(e)}</span>
                <CaretRight className="go" weight="fill" size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
          <li className="first">
            <button type="button" className={open?.i === "new" ? "entry add on" : "entry add"} disabled={full} onClick={() => pick("new")}>
              <Plus weight="fill" size={22} aria-hidden="true" /><b>Add a {part.noun}</b>
              {full && <span className="ef">The page is full: remove one first.</span>}
            </button>
          </li>
        </ul>
        {open && (
          <div className="card editor" ref={editor}>
            {/* On a phone: the way back to the list, and on through the entries one page at a time. */}
            <p className="pagehead">
              <button type="button" className="quiet" onClick={() => setOpen(null)}><ArrowLeft weight="fill" size={17} aria-hidden="true" />{part.title}</button>
              {open.i !== "new" && (
                <span className="ef">
                  <button type="button" aria-label={`The ${part.noun} before`} disabled={changed || open.i === 0} onClick={() => pick(open.i - 1)}><ArrowLeft weight="fill" size={17} aria-hidden="true" /></button>
                  {open.i + 1} of {list.length}
                  <button type="button" aria-label={`The next ${part.noun}`} disabled={changed || open.i === list.length - 1} onClick={() => pick(open.i + 1)}><ArrowRight weight="fill" size={17} aria-hidden="true" /></button>
                </span>
              )}
            </p>
            <h3>{open.i === "new" ? `A new ${part.noun}` : part.head(old) || `This ${part.noun}`}</h3>
            <Fields part={part} entry={open.draft} set={(draft) => setOpen({ ...open, draft })} towns={towns} list={list} />
            <Foot state={state} lack={lack}>
              <button type="button" className="btn main" disabled={!changed || state.busy || lack.length > 0} onClick={keep}>{state.busy ? "Saving…" : open.i === "new" ? `Add the ${part.noun}` : "Save"}</button>
              <button type="button" className="quiet" onClick={() => setOpen(null)}>{changed ? "Cancel" : "Close"}</button>
            </Foot>
            {open.i !== "new" && (
              <div className="more">
                <p className="acts">
                  <button type="button" className="quiet" disabled={state.busy || changed || open.i === 0} onClick={() => move(-1)}><ArrowLeft weight="fill" size={16} aria-hidden="true" />Earlier</button>
                  <button type="button" className="quiet" disabled={state.busy || changed || open.i === list.length - 1} onClick={() => move(1)}>Later<ArrowRight weight="fill" size={16} aria-hidden="true" /></button>
                  {sure
                    ? <span className="sure">Remove it for good? <button type="button" className="quiet danger" disabled={state.busy} onClick={remove}>Yes, remove</button><button type="button" className="quiet" onClick={() => setSure(false)}>No</button></span>
                    : <button type="button" className="quiet danger" onClick={() => setSure(true)}><Trash weight="fill" size={16} aria-hidden="true" />Remove</button>}
                </p>
                {changed && <p className="hint ef">Save or cancel your changes before moving it.</p>}
                {part.picture && <p className="hint ef">Removing takes it out of the book. Its picture stays in public/{part.folder}/.</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

// ---- The door: on the published site, nothing is shown or fetched until the owner's passkey has answered ----
const reason = (err) => (err?.name === "NotAllowedError" || err?.name === "AbortError" ? "The passkey prompt was closed or ran out of time. Try again." : err?.message || "Something went wrong.")

function SignIn({ session, onIn, again }) {
  const [state, setState] = useState({ busy: "", error: "" })
  const [adding, setAdding] = useState(!session.hasPasskey)
  const [code, setCode] = useState("")
  const run = (busy, job) => async (e) => {
    e?.preventDefault()
    setState({ busy, error: "" })
    try { await job(); onIn() } catch (err) { setState({ busy: "", error: reason(err) }) }
  }
  const signIn = run("in", async () => {
    const response = await startAuthentication({ optionsJSON: await post("signin/options", {}) })
    await post("signin/verify", { response })
  })
  const add = run("add", async () => {
    const response = await startRegistration({ optionsJSON: await post("passkey/new/options", { code: code.trim() }) })
    await post("passkey/new/verify", { code: code.trim(), response })
  })
  const closed = !session.ready || (!session.hasPasskey && !session.canAdd)
  return (
    <div className={again ? "door again" : "door"}>
      <div className="card paper">
        <h1>Contents of the book</h1>
        {closed
          ? <p className="wrong"><WarningCircle weight="fill" size={18} aria-hidden="true" />{session.ready ? "No passkey has been made yet, and making one is switched off. Set the setup code on the host first." : "The admin is not set up on this site yet. The steps are in admin/README.md."}</p>
          : (
            <>
              <p className="ef">{again ? "Your sign-in has run out. What you were writing is still here." : "Only its owner can open this."}</p>
              {session.hasPasskey && <button type="button" className="btn main" disabled={!!state.busy} onClick={signIn}><Fingerprint weight="fill" size={20} aria-hidden="true" />{state.busy === "in" ? "Waiting for your passkey…" : "Sign in with your passkey"}</button>}
              {adding && session.canAdd && (
                <form className="fields" onSubmit={add}>
                  <label className="field" htmlFor="setup-code">
                    <span className="k ef">{session.hasPasskey ? "Setup code, to add a passkey on this device" : "Setup code, to make your passkey"}</span>
                    <input id="setup-code" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
                    <span className="hint ef">The code you set on the host as ADMIN_SETUP_CODE.</span>
                  </label>
                  <button type="submit" className={session.hasPasskey ? "btn" : "btn main"} disabled={!!state.busy || code.trim().length < 16}><Fingerprint weight="fill" size={20} aria-hidden="true" />{state.busy === "add" ? "Waiting for your device…" : "Make a passkey"}</button>
                </form>
              )}
              {session.hasPasskey && session.canAdd && !adding && <button type="button" className="quiet" onClick={() => setAdding(true)}>Add a passkey on this device</button>}
              {state.error && <p className="wrong" role="alert"><WarningCircle weight="fill" size={18} aria-hidden="true" />{state.error}</p>}
            </>
          )}
      </div>
    </div>
  )
}

export default function Admin() {
  const [session, setSession] = useState(null)
  const [failed, setFailed] = useState("")
  const [lapsed, setLapsed] = useState(false)
  useLayoutEffect(() => layPaper(paperCss, adminCss), [])
  useEffect(() => { document.title = "Contents of the book" }, [])
  const look = () => ask("GET", "session").then(setSession, (err) => setFailed(err.message))
  useEffect(() => { look() }, [])
  useEffect(() => { const on = () => setLapsed(true); window.addEventListener("admin-lapsed", on); return () => window.removeEventListener("admin-lapsed", on) }, [])
  const signOut = async () => { await post("signout", {}).catch(() => {}); fresh.clear(); setSession((s) => ({ ...s, signedIn: false })) }
  if (failed) return <main className="admin"><p className="wrong big"><WarningCircle weight="fill" size={20} aria-hidden="true" />{failed}</p></main>
  if (!session) return <main className="admin"><p className="waiting ef">Opening…</p></main>
  if (!session.signedIn) return <SignIn session={session} onIn={() => { setLapsed(false); return look() }} />
  return (
    <>
      <Contents local={!!session.local} signOut={signOut} />
      {lapsed && <SignIn again session={session} onIn={() => setLapsed(false)} />}
    </>
  )
}

function Contents({ local, signOut }) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState("")
  const [tab, setTab] = useState(() => TABS.find((t) => t.id === location.hash.slice(1))?.id || "about")
  const [said, setSaid] = useState("")
  const [editing, setEditing] = useState(null)
  useEffect(() => { ask("GET", "content").then(setData, (err) => setFailed(err.message)) }, [])
  useEffect(() => { history.replaceState(null, "", `#${tab}`) }, [tab])
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(""), 2600); return () => clearTimeout(t) }, [said])

  // Every save writes one whole file: the file as it is now, with the change made to it.
  async function save(part, change) {
    const next = await ask("PUT", `content/${part.file}`, JSON.stringify(change(data[part.file])), "application/json")
    setData((d) => ({ ...d, [part.file]: next }))
    setSaid(local ? `Saved to src/content/${part.file}.json. The book has it.` : "Saved. The published book has it in a minute or two.")
  }

  const towns = useMemo(() => { const seen = new Map(); (data?.coffee || []).forEach((c) => { if (c.place && filled(c.at) && !seen.has(c.place)) seen.set(c.place, { place: c.place, at: c.at }) }); return [...seen.values()] }, [data])
  const now = TABS.find((t) => t.id === tab)
  const count = (t) => t.parts.filter((p) => p.kind === "list").reduce((n, p) => n + (p.at ? data[p.file][p.at] : data[p.file]).length, 0)
  return (
    <main className={editing ? "admin editing" : "admin"}>
      <header>
        <div>
          <h1>Contents of the book</h1>
          <p className="ef">Change what the book says and shows. {local ? "Every save is written to its file and appears in the book at once." : "Every save is published: the book has it in a minute or two."}</p>
        </div>
        <p className="acts">
          <a className="btn" href={now.path} target="book" rel="noopener"><ArrowUpRight weight="fill" size={17} aria-hidden="true" />See {now.name} in the book</a>
          {!local && <button type="button" className="quiet" onClick={signOut}><SignOut weight="fill" size={17} aria-hidden="true" />Sign out</button>}
        </p>
      </header>
      {failed && <p className="wrong big"><WarningCircle weight="fill" size={20} aria-hidden="true" />{failed}</p>}
      {!data && !failed && <p className="waiting ef">Fetching the contents…</p>}
      {data && (
        <>
          <nav className="tabs" aria-label="Sections">
            {TABS.map((t) => <button type="button" key={t.id} aria-current={t.id === tab} onClick={() => setTab(t.id)}>{t.name}{count(t) > 0 && <span className="ef">{count(t)}</span>}</button>)}
          </nav>
          <div className="sheet paper" key={tab}>
            {now.parts.map((part) => part.kind === "form"
              ? <FormPart key={part.id} part={part} value={data[part.file]} save={save} towns={towns} />
              : <ListPart key={part.id} part={part} list={part.at ? data[part.file][part.at] : data[part.file]} save={save} towns={towns} setEditing={setEditing} />)}
          </div>
        </>
      )}
      <p className={said ? "said paper in" : "said paper"} role="status"><Check weight="fill" size={18} aria-hidden="true" />{said}</p>
    </main>
  )
}
