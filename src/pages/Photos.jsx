import { useEffect, useRef } from "react"
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react"
import { orFull, photos, photoUrl, smallPhotoUrl } from "../content"
import { takeUp } from "./lift"

// Each print was cut and stuck down by hand: its own slight lean, its own not-quite-square edges. The same every visit.
const rnd = (i) => { const s = Math.sin((i + 1) * 78.233) * 43758.5453; return s - Math.floor(s) }
const lean = (i, most) => ((rnd(i) - 0.5) * 2 * most).toFixed(2)
// The four corners of a print, each a hair off true.
const cut = (i) => {
  const j = (k) => (rnd(i * 7 + k) * 1.3).toFixed(2)
  return `polygon(${j(1)}px ${j(2)}px, calc(100% - ${j(3)}px) ${j(4)}px, calc(100% - ${j(5)}px) calc(100% - ${j(6)}px), ${j(7)}px calc(100% - ${j(8)}px))`
}
const FIRST = Math.max(0, photos.findIndex((p) => p.featured))
// The large print fits a place on the page 380 wide and 272 high, whatever its shape.
const fit = (p) => { const k = Math.min(380 / p.width, 272 / p.height); return [Math.round(p.width * k), Math.round(p.height * k)] }
const where = (p) => [p.place, p.year].filter(Boolean).join(" · ")
// The longest thing that will ever be written in a place, so that a phone can find out how large to write (book/padfit.js).
const most = (of) => photos.reduce((long, p) => { const s = of(p) || ""; return s.length > long.length ? s : long }, "")

// The left page: one print taped in, large, and under it its title, where and when, a line about it and what it
// was taken with. PhotoSheet changes it.
export function PhotoPrint() {
  const p = photos[FIRST]
  if (!p) return null
  const [w, h] = fit(p)
  return (
    <div className="album" data-still="" data-photo-album="">
      <div className="place">
        <button type="button" className="bigprint" aria-label="See it large" style={{ width: w, height: h, "--room": (272 / h).toFixed(3), rotate: `${lean(FIRST, 2.4)}deg` }}>
          <span className="pcard" style={{ clipPath: cut(FIRST) }}><img src={photoUrl(p.src)} alt={p.title} draggable="false" /></span>
          <span className="tape tl" aria-hidden="true"></span><span className="tape tr" aria-hidden="true"></span>
          <span className="slip" data-most={most(where)}>{where(p)}</span>
        </button>
      </div>
      <p className="title" aria-live="polite" data-most={most((p) => p.title)}>{p.title}</p>
      <p className="about ef" data-most={most((p) => p.note)}>{p.note || ""}</p>
      <p className="with ef" data-most={most((p) => p.camera)}>{p.camera || ""}</p>
      <p className="pager">
        <button type="button" className="prev" aria-label="The photograph before"><ArrowLeft weight="fill" size={16} aria-hidden="true" /></button>
        <span className="count ef">{FIRST + 1} of {photos.length}</span>
        <button type="button" className="next" aria-label="The next photograph"><ArrowRight weight="fill" size={16} aria-hidden="true" /></button>
      </p>
    </div>
  )
}

// The right page: every photograph as a small print, laid out loosely. A click on one puts it on the left page,
// large, with what there is to say about it. The print on the left, clicked, is taken up to be seen larger still.
// The page is rendered once and the book works on it directly, so this moves by hand, not through React.
export function PhotoSheet() {
  const root = useRef(null)

  useEffect(() => {
    const el = root.current, album = document.querySelector("[data-photo-album]")
    if (!album) return
    const thumbs = [...el.querySelectorAll(".thumb")], big = album.querySelector(".bigprint"), card = big.querySelector(".pcard"), img = big.querySelector("img")
    const title = album.querySelector(".title"), place = album.querySelector(".slip"), count = album.querySelector(".count"), about = album.querySelector(".about"), gear = album.querySelector(".with")
    let kept = FIRST, shown = -1, told = 0
    // The book keeps photographs of its pages for turning; it is told when these have changed.
    const tell = () => { clearTimeout(told); told = setTimeout(() => el.dispatchEvent(new CustomEvent("pagechange", { bubbles: true })), 700) }
    function show(i) {
      thumbs.forEach((t, k) => t.classList.toggle("kept", k === kept))
      if (i === shown) return
      const first = shown < 0
      shown = i
      const p = photos[i], [w, h] = fit(p)
      title.textContent = p.title; place.textContent = where(p); about.textContent = p.note || ""; gear.textContent = p.camera || ""; count.textContent = `${i + 1} of ${photos.length}`
      if (first) return
      // The print is laid down afresh: it comes up pale and warm, as a print does in the tray, then clears.
      big.style.width = `${w}px`; big.style.height = `${h}px`; big.style.setProperty("--room", (272 / h).toFixed(3)); big.style.rotate = `${lean(i, 2.4)}deg`
      card.style.clipPath = cut(i)
      img.src = photoUrl(p.src); img.alt = p.title
      big.classList.remove("fresh"); void big.offsetWidth; big.classList.add("fresh")
      tell()
    }
    const at = (target) => thumbs.indexOf(target.closest?.(".thumb"))
    const press = (e) => { const i = at(e.target); if (i >= 0) { kept = i; show(i) } }
    // The large print, clicked, is taken up off the page and held to the eye (lift.js).
    const next = () => takeUp(card, big)
    const step = (e) => { const b = e.target.closest(".pager button"); if (b) { kept = (kept + (b.classList.contains("next") ? 1 : photos.length - 1)) % photos.length; show(kept) } }
    album.addEventListener("click", step)
    el.addEventListener("click", press); big.addEventListener("click", next)
    show(kept)
    return () => {
      clearTimeout(told)
      el.removeEventListener("click", press); big.removeEventListener("click", next); album.removeEventListener("click", step)
    }
  }, [])

  return (
    <div className="prints" data-still="" ref={root}>
      {photos.map((p, i) => {
        // Stuck in as they came: each its own size and angle, edges over one another, every third or so taped.
        const shape = Math.max(0.7, Math.min(1.9, p.width / p.height))
        const h = Math.round(70 + rnd(i + 31) * 30), tape = [null, "", null, "tr", null, null, "tl", null][i % 8]
        return (
          <button type="button" className="thumb" key={p.src} aria-label={`${p.title}${p.place ? `, ${p.place}` : ""}`}
            style={{ width: Math.round(h * shape), "--h": `${h}px`, "--mt": `${Math.round(rnd(i + 50) * 12 - 2)}px`, "--mb": `${p.scribble ? 16 : Math.round(rnd(i + 60) * 8 - 6)}px`, "--z": i % 3 === 1 ? 2 : 1 }}>
            {/* The lean is on the print inside: the button itself lies flat on the page, so the pointer always finds it. */}
            <span className="lie" style={{ rotate: `${lean(i + 20, 6)}deg` }}>
              <span className="pcard" style={{ clipPath: cut(i + 9) }}><img src={smallPhotoUrl(p.src)} onError={orFull(photoUrl(p.src))} alt="" draggable="false" /></span>
              {tape != null && <span className={`tape ${tape}`} aria-hidden="true"></span>}
            </span>
            {p.scribble && <span className="scribble" style={{ rotate: `${lean(i + 70, 3)}deg` }}>{p.scribble}</span>}
          </button>
        )
      })}
    </div>
  )
}
