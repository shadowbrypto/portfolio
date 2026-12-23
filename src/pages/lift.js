// A print taken up off the page and held to the eye: it rises from where it lies to as large as the window allows,
// and the book under it falls back, darker and out of focus. Its tape and its slip are stuck to the page and stay
// there. A click anywhere, or a key, lays it back. `card` is the print's white card (`.pcard`) with its picture.
// `most`: how wide it may become, for a small thing seen many times its size. It is then built at that size and shown
// smaller, so that it is sharp all the way up.
let held = null

// On a phone what is written on a page is enlarged with `zoom`, and Safari measures such an element in its own
// enlarged pixels, not the screen's. Where that is so, a measurement is brought back by the zoom above it.
let plain = null
function zoomed(el) {
  if (plain == null) {
    const probe = document.createElement("div")
    probe.style.cssText = "position: absolute; width: 10px; height: 10px; zoom: 2; visibility: hidden"
    document.body.append(probe); plain = probe.getBoundingClientRect().width > 15; probe.remove()
  }
  let z = 1
  if (!plain) for (let at = el; at && at.nodeType === 1; at = at.parentElement) z *= parseFloat(getComputedStyle(at).zoom) || 1
  return z
}

export function takeUp(card, from, most) {
  const img = card.querySelector("img"), on = card.parentElement
  if (held || !img?.getAttribute("src")) return
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches
  const k = most ? most / on.offsetWidth : 1, w = on.offsetWidth * k, h = on.offsetHeight * k
  // Where it lies on the screen: its middle, its lean, and how large the book is shown.
  const lies = () => {
    const r = on.getBoundingClientRect(), lean = parseFloat(getComputedStyle(on).rotate) || 0, a = (Math.abs(lean) * Math.PI) / 180, z = zoomed(on)
    return `translate(${(r.left + r.width / 2) * z}px, ${(r.top + r.height / 2) * z}px) rotate(${lean}deg) scale(${(r.width * z) / (w * Math.cos(a) + h * Math.sin(a))})`
  }
  const lean = parseFloat(getComputedStyle(on).rotate) || 0
  const veil = document.createElement("div")
  veil.className = "taken"; veil.dataset.hand = ""; veil.tabIndex = 0
  veil.setAttribute("role", "button"); veil.setAttribute("aria-label", `${img.alt || "The picture"}, large. Lay it back`)
  const dim = document.createElement("span"); dim.className = "dim"
  const hold = document.createElement("span"); hold.className = "hold"
  hold.style.cssText = `width:${w}px;height:${h}px;margin:${-h / 2}px 0 0 ${-w / 2}px;transform:${lies()}`
  hold.style.setProperty("--k", k)
  const copy = document.createElement("span"); copy.className = card.className; copy.style.clipPath = card.style.clipPath
  const pic = new Image(); pic.src = img.src; pic.alt = ""; pic.draggable = false
  copy.append(pic); hold.append(copy); veil.append(dim, hold)
  if (still) veil.classList.add("still")
  document.body.append(veil)
  card.style.visibility = "hidden"

  const raise = () => {
    const edge = Math.max(14, Math.min(innerWidth, innerHeight) * 0.045), z = Math.min((innerWidth - 2 * edge) / w, (innerHeight - 2 * edge) / h, most ? 1 : Infinity)
    hold.style.transform = `translate(${innerWidth / 2}px, ${innerHeight / 2}px) rotate(${lean < 0 ? 0.5 : -0.5}deg) scale(${z})`
  }
  void hold.offsetWidth
  veil.classList.add("up"); raise()
  veil.focus({ preventScroll: true })

  let going = 0
  function done() {
    clearTimeout(going)
    removeEventListener("keydown", key, true); removeEventListener("resize", raise)
    veil.remove(); card.style.visibility = ""; held = null
    from?.focus?.({ preventScroll: true })
  }
  function down() {
    if (going) return
    veil.classList.remove("up"); hold.style.transform = lies()
    going = setTimeout(done, still ? 0 : 640)
  }
  // While it is held nothing under it is used: no key turns a page, no wheel moves the map or the book.
  function key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.key === "Tab" && !going) { if (e.key === "Tab") e.preventDefault(); return }
    e.stopPropagation(); e.preventDefault(); down()
  }
  veil.addEventListener("click", down)
  veil.addEventListener("wheel", (e) => { e.stopPropagation(); e.preventDefault() }, { passive: false })
  veil.addEventListener("contextmenu", (e) => e.preventDefault())
  addEventListener("keydown", key, true); addEventListener("resize", raise)
  held = veil
}
