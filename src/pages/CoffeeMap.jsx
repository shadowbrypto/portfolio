import { useEffect, useRef } from "react"
import { ArrowLeft, ArrowRight, CoffeeBean, MapPin } from "@phosphor-icons/react"
import { bagUrl, coffees as listed, orFull, smallBagUrl } from "../content"
import { takeUp } from "./lift"

// The stamps are stuck in afresh on every visit, in no order, but never two from one roastery side by side or one
// above the other: on the desk a row holds seven, on a phone the pile is filled two to a column, so a stamp is kept
// apart from the ones 1, 2, 6, 7 and 8 places before it. If the list makes that impossible, the nearest places
// are kept apart first.
const coffees = (() => {
  const who = (c) => (c.roaster || "").trim().toLowerCase()
  const shuffled = () => listed.map((c) => [c, Math.random()]).sort((a, b) => a[1] - b[1]).map(([c]) => c)
  for (const apart of [[1, 2, 6, 7, 8], [1, 2, 7], [1, 7], [1]]) {
    for (let go = 0; go < 60; go++) {
      const left = shuffled(), out = []
      while (left.length) {
        const k = left.findIndex((c) => !who(c) || apart.every((d) => !out[out.length - d] || who(out[out.length - d]) !== who(c)))
        if (k < 0) break
        out.push(left.splice(k, 1)[0])
      }
      if (!left.length) return out
    }
  }
  return shuffled()
})()
import { BORDERS, LAND_FINE, place } from "../book/world"

// Only the part of the sheet the land is on, so the map is as large as the page allows.
const BOX = { x: 129, y: -8, w: 824, h: 448 }
const MOST = 9          // how close it goes
const NEAR = 1.7        // from here on the borders between countries are pencilled in
// One dot for each town, however many coffees were bought there.
const TOWNS = []
coffees.forEach((c, i) => {
  const key = c.at.join(",")
  let town = TOWNS.find((t) => t.key === key)
  if (!town) TOWNS.push(town = { key, name: c.place, at: place(c.at), coffees: [] })
  town.coffees.push(i)
})
const townOf = (i) => TOWNS.findIndex((t) => t.coffees.includes(i))
// Where most of the coffee is from, and how close the map must come for it to fill its place: the middle of all the
// coffees (half lie either side of it, so one bought at the end of the world does not drag it there) and round it the
// nearest four fifths of them. The first step closer goes there.
const HOME = (() => {
  const all = TOWNS.flatMap((t) => t.coffees.map(() => t.at))
  if (!all.length) return { x: BOX.x + BOX.w / 2, y: BOX.y + BOX.h / 2, k: 1.9 }
  const half = (axis) => all.map((p) => p[axis]).sort((a, b) => a - b)[all.length >> 1]
  const m = [half(0), half(1)]
  const near = all.sort((a, b) => Math.hypot(a[0] - m[0], a[1] - m[1]) - Math.hypot(b[0] - m[0], b[1] - m[1])).slice(0, Math.ceil(all.length * 0.8))
  const [xs, ys] = [0, 1].map((axis) => near.map((p) => p[axis])).map((v) => [Math.min(...v), Math.max(...v)])
  return { x: (xs[0] + xs[1]) / 2, y: (ys[0] + ys[1]) / 2, k: Math.max(1.9, Math.min(5, BOX.w / (xs[1] - xs[0] + 60), BOX.h / (ys[1] - ys[0] + 60))) }
})()
// What the beans say, where nothing was written.
const VERDICT = ["", "Bad. Never again.", "Not for me.", "Fine. Nothing to write home about.", "Good. I would buy it again.", "Would buy it again tomorrow."]
// Each stamp was stuck down by hand: none quite straight, none quite in line. The same every visit.
const lean = (i) => { const s = Math.sin((i + 1) * 12.9898) * 43758.5453; return s - Math.floor(s) }

// A small round button drawn with the pen: a sign from the handwriting inside a ring that does not quite close true.
function InkButton({ sign, label, className = "" }) {
  return <button type="button" className={`ink ${className}`} aria-label={label}><span aria-hidden="true">{sign}</span></button>
}

// How large the stamps on the desk are: as they are (59 wide with their edge, 52 from row to row) while three rows hold
// them all, then only as much smaller as keeps the last row above the page's foot.
const FIT = (() => {
  let z = 1
  while (z > 0.5 && (Math.ceil(coffees.length / Math.floor(426 / (59 * z))) * 52 + 25) * z > 182) z -= 0.02
  return +z.toFixed(2)
})()

// The world drawn with the pen and a blue dot wherever coffee was bought; beneath it the coffees as stamps.
// Pointing at a stamp or a dot writes the coffee on the facing page and lifts its stamp; a click keeps it there.
// The map can be looked at closer: wheel or pinch, drag to move, the two buttons, a double click.
// The page is rendered once and the book works on it directly, so all of this moves by hand, not through React.
export default function CoffeeMap() {
  const root = useRef(null)

  useEffect(() => {
    const el = root.current, box = el.querySelector(".worldbox"), svg = el.querySelector("svg"), sheet = el.querySelector(".sheet")
    const dots = [...el.querySelectorAll(".dot")], stamps = [...el.querySelectorAll(".stamp")]
    const all = el.querySelector(".all"), out = el.querySelector(".out"), into = el.querySelector(".in")
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    const mid = { x: BOX.x + BOX.w / 2, y: BOX.y + BOX.h / 2 }
    let k = 1, cx = mid.x, cy = mid.y, raf = 0, told = 0
    // The book keeps photographs of its pages for turning; it is told when this one has changed.
    const tell = () => { clearTimeout(told); told = setTimeout(() => el.dispatchEvent(new CustomEvent("pagechange", { bubbles: true })), 500) }

    function draw() {
      k = Math.max(1, Math.min(MOST, k))
      cx = Math.max(BOX.x + BOX.w / (2 * k), Math.min(BOX.x + BOX.w - BOX.w / (2 * k), cx))
      cy = Math.max(BOX.y + BOX.h / (2 * k), Math.min(BOX.y + BOX.h - BOX.h / (2 * k), cy))
      sheet.setAttribute("transform", `translate(${(mid.x - cx * k).toFixed(2)} ${(mid.y - cy * k).toFixed(2)}) scale(${k.toFixed(4)})`)
      // The pen is the same pen however close: the lines are drawn thinner on the sheet by as much as it is enlarged.
      sheet.style.setProperty("--k", k.toFixed(4))
      dots.forEach((dot, i) => dot.setAttribute("transform", `translate(${TOWNS[i].at[0].toFixed(1)} ${TOWNS[i].at[1].toFixed(1)}) scale(${(1 / k).toFixed(4)})`))
      box.classList.toggle("near", k >= NEAR)
      box.classList.toggle("zoomed", k > 1.01)
      all.hidden = k <= 1.01
      out.disabled = k <= 1.01; into.disabled = k >= MOST - 0.01
      tell()
    }

    // The point of the drawing under a place on the screen.
    function under(clientX, clientY) {
      const r = svg.getBoundingClientRect()
      const u = BOX.x + ((clientX - r.left) / r.width) * BOX.w, v = BOX.y + ((clientY - r.top) / r.height) * BOX.h
      return { u, v, x: (u - mid.x) / k + cx, y: (v - mid.y) / k + cy, per: BOX.w / r.width }
    }
    // Closer or further, keeping what is under the pointer where it is.
    function zoomAt(to, clientX, clientY) {
      const p = under(clientX, clientY)
      k = Math.max(1, Math.min(MOST, to))
      cx = p.x - (p.u - mid.x) / k; cy = p.y - (p.v - mid.y) / k
      draw()
    }
    function glide(to, x, y) {
      cancelAnimationFrame(raf)
      to = Math.max(1, Math.min(MOST, to))
      if (still) { k = to; cx = x; cy = y; draw(); return }
      const from = { k, cx, cy }, start = performance.now()
      const step = (now) => {
        const t = Math.min(1, (now - start) / 420), e = t * t * (3 - 2 * t)
        // The scale goes evenly to the eye (by ratio), and the middle travels with it.
        k = from.k * Math.pow(to / from.k, e); cx = from.cx + (x - from.cx) * e; cy = from.cy + (y - from.cy) * e
        draw()
        if (t < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }

    // What the facing page says: one coffee in full.
    const note = () => document.querySelector("[data-coffee-note]")
    let kept = { coffee: 0 }, shown
    function show(what) {
      what ||= kept
      const same = JSON.stringify(what) === JSON.stringify(shown)
      shown = what
      stamps.forEach((s, i) => s.classList.toggle("lit", what.coffee === i || (what.town != null && TOWNS[what.town].coffees.includes(i))))
      // A town on the map picks out every coffee bought there: those stamps come to the top of the pile together.
      stamps.forEach((s, i) => s.classList.toggle("same", what.town != null && TOWNS[what.town].coffees.includes(i)))
      dots.forEach((d, i) => d.classList.toggle("here", what.town === i || (what.coffee != null && townOf(what.coffee) === i)))
      const to = note()
      // No coffee yet: the facing page says so and shows nothing else.
      if (to && !coffees.length) { to.classList.add("none"); to.querySelector(".name").textContent = "No beans stuck in yet"; return }
      if (!to || same) return
      const $ = (q) => to.querySelector(q)
      // A town shows the coffee bought there in full (the first, where there were several: the arrows go on from it).
      {
        const i = what.coffee ?? TOWNS[what.town].coffees[0], c = coffees[i]
        $(".name").textContent = c.name; $(".name").style.setProperty("--chars", c.name.length)
        $(".by").textContent = c.roaster || ""
        $(".by").parentElement.hidden = !c.roaster
        $(".sub").textContent = `${i + 1} of ${coffees.length}`
        const pack = $(".pack"), img = pack.querySelector("img")
        pack.classList.toggle("bare", !c.photo)
        pack.querySelector(".lie").style.rotate = `${((lean(i + 11) - 0.5) * 5).toFixed(1)}deg`
        if (c.photo) { img.src = bagUrl(c.photo); img.alt = `The bag of ${c.name}` } else img.removeAttribute("src")
        pack.querySelector(".stand b").textContent = c.name
        pack.querySelector(".stand i").textContent = c.origin.split(",")[0]
        $(".from").textContent = c.origin
        $(".bought").textContent = c.place
        // From a dot, the pen goes round the town again, heavier: the dot is where this coffee was bought.
        const town = $(".bought")
        town.classList.remove("drawn")
        if (what.town != null) { void town.offsetWidth; town.classList.add("drawn") }
        $(".brew").textContent = c.brew || ""
        $(".brew").parentElement.hidden = !c.brew
        to.querySelectorAll(".roast i").forEach((el) => el.classList.toggle("is", el.dataset.roast === c.roast))
        $(".roast").parentElement.hidden = !c.roast
        to.querySelectorAll(".score svg").forEach((el, k) => el.classList.toggle("on", k < (c.rating || 0)))
        $(".score").hidden = !c.rating
        $(".score").setAttribute("aria-label", `${c.rating} of 5`)
        // One line: what was written about it, or, where nothing was, what the beans mean.
        $(".verdict").textContent = c.note || VERDICT[c.rating] || ""
        $(".review").hidden = !c.rating && !c.note
      }
      tell()
    }
    const pick = (target) => {
      const stamp = target.closest?.(".stamp"), dot = target.closest?.(".dot")
      return stamp ? { coffee: stamps.indexOf(stamp) } : dot ? { town: dots.indexOf(dot) } : null
    }
    // Pointing is for a mouse. A finger only picks: under one, a stamp shown for the length of the touch and then
    // taken back would flicker between the old coffee and the new.
    const over = (e) => { if (e.pointerType === "touch") return; const what = pick(e.target); if (what) show(what) }
    const away = (e) => { if (e.pointerType === "touch") return; if (pick(e.target) && !pick(e.relatedTarget || el)) show(kept) }

    const wheel = (e) => { e.preventDefault(); cancelAnimationFrame(raf); zoomAt(k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0024)), e.clientX, e.clientY) }
    const fingers = new Map()
    let grip = null, moved = 0
    const down = (e) => {
      if (e.target.closest("button")) return
      cancelAnimationFrame(raf)
      fingers.set(e.pointerId, [e.clientX, e.clientY]); moved = 0
      if (fingers.size === 2) { const [a, b] = [...fingers.values()]; grip = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k } }
    }
    const move = (e) => {
      const was = fingers.get(e.pointerId)
      if (!was) return
      fingers.set(e.pointerId, [e.clientX, e.clientY])
      moved += Math.abs(e.clientX - was[0]) + Math.abs(e.clientY - was[1])
      if (moved > 4 && !box.hasPointerCapture(e.pointerId)) box.setPointerCapture(e.pointerId)
      if (fingers.size === 2 && grip) {
        const [a, b] = [...fingers.values()]
        zoomAt(grip.k * (Math.hypot(a[0] - b[0], a[1] - b[1]) / grip.d), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      } else if (fingers.size === 1 && moved > 4) {
        const per = under(e.clientX, e.clientY).per
        cx -= ((e.clientX - was[0]) * per) / k; cy -= ((e.clientY - was[1]) * per) / k
        draw()
      }
    }
    const up = (e) => { fingers.delete(e.pointerId); grip = null }
    const twice = (e) => { if (e.target.closest("button, .dot")) return; const p = under(e.clientX, e.clientY); glide(k * 2.2, p.x, p.y) }
    const press = (e) => {
      const b = e.target.closest("button")
      // From the whole world, closer means to where the coffee is; after that, to the middle of what is seen.
      if (b === into) return k <= 1.01 ? glide(HOME.k, HOME.x, HOME.y) : glide(k * 1.9, cx, cy)
      if (b === out) return glide(k / 1.9, cx, cy)
      if (b === all) return glide(1, mid.x, mid.y)
      // A click that ends a drag of the map picks nothing. Only on the map: the stamps are never dragged, and a
      // drag of the map some time before must not make them deaf.
      if (moved > 4 && box.contains(e.target)) { moved = 0; return }
      // A click keeps a stamp or a dot on the facing page; a click on it again, or on bare map, lets it go.
      const what = pick(e.target)
      if (!what) return
      kept = what
      show(kept)
      // A stamp also brings its town into view if the map is looked at closely somewhere else.
      if (what?.coffee != null && k > 1.01) { const t = TOWNS[townOf(what.coffee)]; glide(k, t.at[0], t.at[1]) }
    }
    const key = (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches(".dot")) { e.preventDefault(); press(e) } }

    box.addEventListener("wheel", wheel, { passive: false })
    box.addEventListener("pointerdown", down); box.addEventListener("pointermove", move)
    box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up)
    box.addEventListener("dblclick", twice)
    // The two arrows beside "n of m" on the facing page go through the coffees one by one, from wherever one is.
    const step = (e) => {
      const b = e.target.closest(".pager button")
      if (!b) return
      const at = shown?.coffee ?? (shown?.town != null ? TOWNS[shown.town].coffees[0] : 0)
      if (!coffees.length) return
      kept = { coffee: (at + (b.classList.contains("next") ? 1 : coffees.length - 1)) % coffees.length }
      show(kept)
    }
    // The bag, clicked, is taken up off the page and held to the eye (lift.js).
    const bag = (e) => {
      const pack = e.target.closest(".pack")
      if (!pack || pack.classList.contains("bare") || (e.type === "keydown" && e.key !== "Enter" && e.key !== " ")) return
      e.preventDefault(); takeUp(pack.querySelector(".pcard"), pack)
    }
    note()?.addEventListener("click", bag); note()?.addEventListener("keydown", bag)
    note()?.addEventListener("click", step)
    el.addEventListener("click", press); el.addEventListener("keydown", key)
    el.addEventListener("pointerover", over); el.addEventListener("pointerout", away)
    el.addEventListener("focusin", over); el.addEventListener("focusout", away)
    draw(); show(kept)
    return () => {
      cancelAnimationFrame(raf); clearTimeout(told)
      box.removeEventListener("wheel", wheel); box.removeEventListener("pointerdown", down); box.removeEventListener("pointermove", move)
      box.removeEventListener("pointerup", up); box.removeEventListener("pointercancel", up); box.removeEventListener("dblclick", twice)
      note()?.removeEventListener("click", step); note()?.removeEventListener("click", bag); note()?.removeEventListener("keydown", bag)
      el.removeEventListener("click", press); el.removeEventListener("keydown", key)
      el.removeEventListener("pointerover", over); el.removeEventListener("pointerout", away)
      el.removeEventListener("focusin", over); el.removeEventListener("focusout", away)
    }
  }, [])

  return (
    <div className="atlas" data-still="" ref={root}>
      <div className="worldbox">
        <svg className="world" viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`} role="group" aria-label={`A map of the world with ${TOWNS.length} places marked`}>
          <g className="sheet">
            <path className="borders" d={BORDERS} />
            <path className="land" d={LAND_FINE} />
            {TOWNS.map((t) => (
              <g className="dot" key={t.key} role="button" tabIndex={0} aria-label={`${t.name}: ${t.coffees.length === 1 ? "one coffee" : `${t.coffees.length} coffees`}`}>
                <circle className="reach" r="17" />
                <circle className="ring" r={10 + Math.min(3, t.coffees.length - 1) * 1.6} />
                <circle className="spot" r={5.2 + Math.min(3, t.coffees.length - 1) * 1.1} />
              </g>
            ))}
          </g>
        </svg>
      </div>
      <div className="zoom">
        <InkButton className="in" sign="+" label="Look closer" />
        <InkButton className="out" sign="−" label="Step back" />
        <button type="button" className="all ef" hidden>whole world</button>
      </div>
      <div className={coffees.length > 14 ? "stamps many pile" : coffees.length > 7 ? "stamps many" : "stamps"} style={{ "--fit": FIT }}>
        {coffees.map((c, i) => (
          <button type="button" className="stamp" key={c.name + c.place} aria-label={`${c.name}${c.roaster ? `, by ${c.roaster}` : ""}, ${c.origin}, bought in ${c.place}`}
            style={{ "--lean": `${((lean(i) - 0.5) * 6.5).toFixed(1)}deg`, "--drop": `${((lean(i + 40) - 0.5) * 6).toFixed(1)}px`, "--tint": `${Math.round(lean(i + 80) * 5)}`, "--dx": `${((lean(i + 120) - 0.5) * 13).toFixed(1)}px` }}>
            <span className="perf">
              {/* The coffee's name at the top (its picture, once there is one), and where it was bought at the foot. */}
              <span className={c.photo ? "blank shot" : "blank"}>
                {c.photo ? <img src={smallBagUrl(c.photo)} onError={orFull(bagUrl(c.photo))} alt="" draggable="false" /> : <b>{c.name}</b>}
                <i><MapPin weight="regular" size={9} aria-hidden="true" />{c.place}</i>
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

// The facing page: the coffee that was picked, in full. CoffeeMap fills it in. data-most: the longest thing that will ever
// be written in a place, so that a phone can find out how large to write (book/padfit.js).
const most = (of) => coffees.reduce((long, c) => { const s = of(c) || ""; return s.length > long.length ? s : long }, "")
export function CoffeeNote() {
  return (
    <div className="coffee-note" data-coffee-note="" data-still="" aria-live="polite">
      <p className="pager">
        <button type="button" className="prev" aria-label="The coffee before"><ArrowLeft weight="fill" size={16} aria-hidden="true" /></button>
        <span className="sub ef"></span>
        <button type="button" className="next" aria-label="The next coffee"><ArrowRight weight="fill" size={16} aria-hidden="true" /></button>
      </p>
      <p className="name"></p>
      <div className="one">
        <div className="pack" role="button" tabIndex={0} aria-label="See the bag large">
          {/* The lean is on what is inside: the bag itself lies flat on the page, so the pointer always finds it. */}
          <span className="lie">
            <span className="pcard"><img alt="" draggable="false" /><span className="stand"><b></b><i></i></span></span>
            <span className="tape" aria-hidden="true"></span>
          </span>
        </div>
        <div className="facts">
          <p><span className="k ef">Roastery</span><span className="by" data-most={most((c) => c.roaster)}></span></p>
          <p><span className="k ef">Origin</span><span className="from" data-most={most((c) => c.origin)}></span></p>
          <p><span className="k ef">Roast</span><span className="roast"><i data-roast="light">light</i><i data-roast="medium">medium</i><i data-roast="dark">dark</i></span></p>
          <p><span className="k ef">Made as</span><span className="brew" data-most={most((c) => c.brew)}></span></p>
          <p><span className="k ef">Bought at</span><span className="at"><MapPin weight="fill" size={17} aria-hidden="true" /><span className="bought ringed" data-most={most((c) => c.place)}></span></span></p>
          {/* The review: the beans, and one line under them. Nothing else is said about it. */}
          <p className="review">
            <span className="k ef">Review</span>
            <span className="score" role="img">{[0, 1, 2, 3, 4].map((k) => <CoffeeBean key={k} weight="fill" size={19} aria-hidden="true" />)}</span>
            <span className="verdict" data-most={most((c) => c.note || VERDICT[c.rating])}></span>
          </p>
        </div>
      </div>
    </div>
  )
}
