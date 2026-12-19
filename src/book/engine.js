// The book as an object: which leaves lie on which side, how a leaf turns, what gets written when.
// It works on the markup that Book.jsx renders, and tells the page which spread is open.
import { still } from "./paper"

export function mountBook(book, { start = 0, onTurn = () => {} } = {}) {
  let alive = true, queued = null
  const leaves = [...book.querySelectorAll(".leaf")]
  const marks = [...book.querySelectorAll(".mark")]
  const falls = { left: book.querySelector(".fall.left"), right: book.querySelector(".fall.right") }
  const N = leaves.length          // everything that turns: front cover, the pages, back cover
  const P = N - 2                  // the pages between the covers
  const CARD = 2, SHEETS = 1.2     // thickness of a cover, and of the pages each leaf here stands for: a thin book, so the two sides meet level at the spine
  const STRIPS = 24, SW = 480 / STRIPS
  book.style.setProperty("--sw", `${SW}px`)
  const narrow = () => innerWidth < 900
  let turned = start                   // how many leaves lie on the left
  let side = "right"               // on a phone one page shows at a time

  // How high each leaf lies in its pile: on the right before it is turned, on the left after.
  const zRight = (i) => i === 0 ? CARD * 2 + SHEETS * P : i === N - 1 ? CARD : CARD + SHEETS * (P + 1 - i)
  const zLeft = (i) => i === 0 ? CARD : i === N - 1 ? CARD * 2 + SHEETS * P : CARD + SHEETS * i
  const rest = (i, over) => over ? `rotateY(-180deg) translateZ(${-zLeft(i)}px)` : `translateZ(${zRight(i)}px)`
  leaves.forEach((leaf, i) => { leaf.style.transform = rest(i, i < start) })

  // A sheet of paper cannot stretch, only bend. So a turning page is a chain of narrow strips,
  // each hinged to the one before, and the whole keeps its length whatever shape it takes.
  const HOLD = 130   // how long a landed sheet stays over its leaf, ms
  function chain(leaf) {
    const root = document.createElement("div")
    root.className = "bend"; root.inert = true
    const recto = leaf.querySelector(".recto"), verso = leaf.querySelector(".verso"), mark = leaf.querySelector(".mark")
    const strips = []
    let parent = root
    for (let k = 0; k < STRIPS; k++) {
      const strip = document.createElement("div")
      strip.className = "strip"
      const shades = []
      for (const [name, face, left] of [["front", recto, -k * SW], ["back", verso, -(STRIPS - 1 - k) * SW]]) {
        const win = document.createElement("div"); win.className = `win ${name}`
        const copy = document.createElement("div"); copy.className = "copy"; copy.style.left = `${left}px`
        const f = face.cloneNode(true)
        f.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"))
        if (mark) { const m = mark.cloneNode(true); m.removeAttribute("aria-current"); m.setAttribute("data-away", ""); m.style.removeProperty("--deep"); copy.append(m) }
        copy.append(f)
        const shade = document.createElement("div"); shade.className = "shade"
        win.append(copy, shade); strip.append(win); shades.push(shade)
      }
      parent.append(strip); parent = strip
      strips.push({ strip, shades })
    }
    return { root, strips }
  }

  // The hand takes the outer edge and carries it over; the paper at the spine is held, so it follows late.
  // Between the two the sheet takes the curve of a strip held at one end: most of the bend is near the spine.
  const smooth = (x) => x * x * x * (x * (x * 6 - 15) + 10)
  const clamp = (x) => Math.min(1, Math.max(0, x))
  function angle(u, p, lag, over) {
    const edge = 180 * smooth(clamp(p * (1 + lag)))
    const spine = 180 * smooth(clamp(p * (1 + lag) - lag))
    const a = spine + (edge - spine) * (1 - (1 - u) * (1 - u))
    return over ? a : 180 - a
  }
  // How much darker a face is at this angle than when it lies flat under the lamp (top left).
  const dark = (a, back) => {
    const lit = (0.4 * Math.sin(a * Math.PI / 180) + 0.86 * Math.cos(a * Math.PI / 180)) * (back ? -1 : 1)
    return (clamp((0.86 - lit) / 0.86) * 0.46).toFixed(3)
  }

  // The real sheet, where the browser can make one.
  let GL = null
  // Safari will not photograph a page with its pictures in it, so there the page turns the plain way.
  const safari = /^((?!chrome|chromium|android).)*safari/i.test(navigator.userAgent)
  if (!still && !safari) import("./turner.js").then((m) => { if (alive) { GL = m.createTurner(book, angle); ready() } }).catch((err) => console.warn("The book turns its pages the plain way:", err))
  const turns = []
  let raf = 0, due = false
  function frame(now) {
    raf = 0
    if (!alive) return
    const shadow = { left: 0, right: 0 }
    const flying = new Set(turns.filter((t) => performance.now() >= t.at).map((t) => t.i))
    for (let n = turns.length - 1; n >= 0; n--) {
      const t = turns[n]
      const p = (now - t.at) / t.time
      if (p < 0) continue
      if (GL && !t.plain && !t.sheet) {
        // The page is photographed onto a sheet; the turn starts when the sheet is ready.
        if (!t.wait) {
          for (const face of t.leaf.querySelectorAll(".face.seen")) face.classList.add("done")
          t.wait = GL.sheet(t.leaf, t.lit).then(
            (sheet) => { t.sheet = sheet; sheet.under = t.under; t.at = performance.now(); t.fresh = true },
            (err) => { console.warn("The book turns its pages the plain way:", err); GL = null; t.plain = true; t.at = performance.now() })
        }
        continue
      }
      // The sheet takes the leaf's place in the same frame the leaf is hidden, so the page beneath never shows for a moment.
      if (t.fresh) { t.fresh = false; t.leaf.style.visibility = "hidden" }
      if (!t.root && !t.sheet) {
        for (const face of t.leaf.querySelectorAll(".face.seen")) face.classList.add("done")
        Object.assign(t, chain(t.leaf))
        book.append(t.root)
        t.leaf.style.visibility = "hidden"
      }
      if (p >= 1) {
        // Pages come down in the order they went up. A page that is through its turn while one that left before it is
        // still coming down (the cover takes longer than the paper behind it) waits lying on its pile as the sheet it
        // is, above that one: were its leaf put back now, the other's sheet would be drawn over it for a moment.
        if (!t.down && n > 0) {
          if (t.sheet) t.sheet.set(1, { over: t.over, lag: t.lag, twist: t.twist, z: (t.over ? zLeft(t.i) : zRight(t.i)) })
          continue
        }
        // Landed: the leaf itself is shown again, and the sheet stays lying on it for a moment, because the browser
        // can take a frame or two to paint the leaf. Without this the page beneath shows through for an instant.
        if (!t.down) {
          t.down = now
          t.leaf.style.transform = rest(t.i, t.over)
          t.leaf.style.visibility = ""
          // Its bookmark's shadow on the desk comes in as it settles, not all at once.
          light(); t.leaf.classList.add("landed"); setTimeout(() => t.leaf.classList.remove("landed"), 700)
          const lie = t.over ? zLeft(t.i) : zRight(t.i)
          if (t.sheet) t.sheet.set(1, { over: t.over, lag: t.lag, twist: t.twist, z: lie })
        }
        if (now - t.down < HOLD) continue
        t.root?.remove(); t.sheet?.dispose()
        turns.splice(n, 1)
        continue
      }
      // A shadow only falls where a page already lies: on each side, a leaf that is not itself in the air.
      t.under = { right: leaves.some((_, j) => j > t.i && !flying.has(j)), left: leaves.some((_, j) => j < t.i && !flying.has(j)) }
      if (t.sheet) t.sheet.under = t.under
      const from = t.over ? zRight(t.i) : zLeft(t.i), to = t.over ? zLeft(t.i) : zRight(t.i)
      if (t.sheet) {
        t.sheet.zl = t.i > 0 ? zLeft(t.i - 1) : 0; t.sheet.zr = t.i < N - 1 ? zRight(t.i + 1) : 0
        t.sheet.set(p, { over: t.over, lag: t.lag, twist: t.twist, z: from + (to - from) * smooth(p) + Math.sin(Math.PI * p) * 3 })
        continue
      }
      t.root.style.transform = `translateZ(${from + (to - from) * smooth(p)}px)`
      let before = 0
      t.strips.forEach(({ strip, shades }, k) => {
        const a0 = angle(k / STRIPS, p, t.lag, t.over), a1 = angle((k + 1) / STRIPS, p, t.lag, t.over)
        const a = (a0 + a1) / 2
        strip.style.transform = `rotateY(${(before - a).toFixed(3)}deg)`
        before = a
        shades[0].style.setProperty("--a0", dark(a0, false)); shades[0].style.setProperty("--a1", dark(a1, false))
        shades[1].style.setProperty("--a0", dark(a1, true)); shades[1].style.setProperty("--a1", dark(a0, true))
      })
      const lean = t.over ? p : 1 - p
      if (t.under.right) shadow.right = Math.max(shadow.right, Math.sin(Math.PI * clamp(lean * 1.7)) * 0.7)
      if (t.under.left) shadow.left = Math.max(shadow.left, Math.sin(Math.PI * clamp((lean - 0.42) * 1.7)) * 0.7)
    }
    GL?.draw()
    falls.left.style.opacity = shadow.left.toFixed(3); falls.right.style.opacity = shadow.right.toFixed(3)
    if (turns.length) raf = requestAnimationFrame(frame)
    // Nothing is written until the page has landed: the pen starts on a page that lies still.
    else {
      // Bookmarks stay down until the pointer next moves: a bookmark that happens to lie under it must not jump up
      // the moment the pages have landed.
      settled = true; ready()
      if (due) { due = false; arrive() }
      // A turn asked for while another was under way happens now.
      if (queued != null) { const q = queued; queued = null; go(q) }
    }
  }

  book.addEventListener("pagechange", () => { if (!turns.length) ready() })
  // While the book lies still its leaves are photographed, nearest first, so the next turn starts at once.
  // Again a little later, once what is being written on arrival is on the page.
  let warming = []
  function ready() {
    warming.forEach(clearTimeout)
    const near = leaves.map((leaf, i) => [Math.min(Math.abs(i - turned), Math.abs(i - turned + 1)), leaf, i]).sort((a, b) => a[0] - b[0])
    // The open page leaves with its bookmark in full light; a turned page may come back as the open one, or not.
    const shots = near.flatMap(([, leaf, i]) => i === turned ? [[leaf, false, true], [leaf, true]] : i > turned ? [[leaf, false, false], [leaf, true]] : [[leaf, true], [leaf, false, true], [leaf, false, false]])
    warming = [250, 4500].map((ms) => setTimeout(() => GL?.warm(shots, () => turns.length > 0), ms))
  }

  function swing(leaf, i, over, delay, quick, lit) {
    const cover = leaf.classList.contains("cover")
    if (still) { leaf.style.transform = rest(i, over); return 0 }
    // Card is stiff: it swings almost in one piece, and slowly. Paper gives.
    const time = cover ? 1450 : quick ? 820 : 1150
    // A shadow only falls where there is a page for it to fall on.
    const under = { right: false, left: false }
    turns.push({ leaf, i, over, lit, at: performance.now() + delay, time, lag: cover ? 0.05 : quick ? 0.26 : 0.3, twist: cover ? 0.02 : quick ? 0.1 : 0.16, under })
    raf ||= requestAnimationFrame(frame)
    return delay + time
  }

  function arrive() {
    const showing = []
    if (turned > 0) showing.push(leaves[turned - 1].querySelector(".verso"))
    if (turned < N) showing.push(leaves[turned].querySelector(".recto"))
    for (const face of book.querySelectorAll(".face")) face.inert = !showing.includes(face)
    for (const face of showing) {
      if (face.dataset.seen) continue
      if (narrow() && turned > 0 && turned < N && face.classList.contains(side === "left" ? "recto" : "verso")) continue
      face.dataset.seen = "1"
      face.classList.add("seen")
    }
  }

  // A pile's edge and its shadow on the desk only appear once the first leaf has come down on that side.
  const waits = {}
  function pile(el, h, key) {
    clearTimeout(waits[key])
    if (!h) el.style.visibility = "hidden"
    else if (el.style.visibility === "hidden" && turns.length) waits[key] = setTimeout(() => { el.style.visibility = "" }, 1300)
    else el.style.visibility = ""
  }
  // The open section's bookmark is marked; the others are marked as lying back, but only while one is open.
  function light() {
    const open = turned >= 1 && turned <= marks.length
    marks.forEach((m, k) => { m.setAttribute("aria-current", turned === k + 1); m.toggleAttribute("data-away", open && turned !== k + 1) })
  }
  function place() {
    const shift = narrow() ? (turned === N || (side === "left" && turned > 0) ? 240 : -240) : turned === 0 ? -240 : turned === N ? 240 : 0
    book.style.setProperty("--shift", `${shift}px`)
    // The two piles: one shrinks as the other grows.
    const right = book.querySelector("#right"), left = book.querySelector("#left")
    const hr = turned === N ? 0 : zRight(turned), hl = turned === 0 ? 0 : zLeft(turned - 1)
    pile(right, hr, "right"); pile(left, hl, "left")
    right.style.setProperty("--h", `${hr}px`); right.style.setProperty("--cap", turned === 0 ? `${CARD}px` : "0px")
    left.style.setProperty("--h", `${hl}px`); left.style.setProperty("--cap", turned === N ? `${CARD}px` : "0px")
    book.querySelector("#castr").classList.toggle("on", turned < N)
    book.querySelector("#castl").classList.toggle("on", turned > 0)
    falls.right.style.transform = `translateZ(${hr + 0.4}px)`; falls.left.style.transform = `translateZ(${hl + 0.4}px)`
    // While pages are in the air no bookmark changes its look: the page that leaves is carried off as it lay, and
    // the others change only once a page has come down (see light).
    if (!turns.length) light()
    // How many pages lie on top of each bookmark's own page, in whichever pile it is in.
    marks.forEach((m) => { const i = leaves.indexOf(m.closest(".leaf")); m.style.setProperty("--deep", i < turned ? turned - 1 - i : i - turned) })
    // The fore-edge: the cut edges of the pages show beside an open pile, more of them the more pages lie there.
    const pr = turned >= 1 ? Math.max(0, N - 1 - turned) : 0, pl = turned <= N - 1 ? Math.max(0, turned - 1) : 0
    book.querySelector("#castr").style.setProperty("--edge", `${Math.min(3.2, pr * 0.8)}px`)
    book.querySelector("#castl").style.setProperty("--edge", `${Math.min(3.2, pl * 0.8)}px`)
    onTurn(turned)
  }

  function go(target) {
    target = Math.max(0, Math.min(N, target))
    if (turns.length) { queued = target; return }
    if (target === turned) { place(); arrive(); return }
    const over = target > turned
    const list = over ? leaves.slice(turned, target).map((l, k) => [l, turned + k]) : leaves.slice(target, turned).map((l, k) => [l, target + k]).reverse()
    let end = 0, delay = 0
    for (const [leaf, i] of list) {
      // Its bookmark is in full light if this is the open page leaving, or the page that will be open when it lands.
      let lands = swing(leaf, i, over, delay, list.length > 1, i === (over ? turned : target))
      // No page overtakes the one turned before it. Card turns more slowly than paper, so a paper page sent off after
      // a cover would come down first and the cover would then pass through it: such a page is held back until it
      // comes down a little after the one before.
      const held = end + 140 - lands
      if (end && held > 0) { turns[turns.length - 1].at += held; lands += held }
      end = Math.max(end, lands)
      delay += leaf.classList.contains("cover") ? 560 : 160
    }
    turned = target
    if (turns.length) { settled = false; book.classList.add("turning") }
    place()
    if (turns.length) due = true; else arrive()
  }

  // On a phone the reading goes page by page: right page, turn, left page, right page.
  function next() {
    if (turns.length) { queued = Math.min(N, (queued ?? turned) + 1); return }
    if (!narrow()) return go(turned + 1)
    if (turned === 0) { side = "right"; return go(1) }
    if (side === "left" && turned < N) { side = "right"; place(); arrive(); return }
    side = "left"; go(turned + 1)
  }
  function prev() {
    if (turns.length) { queued = Math.max(0, (queued ?? turned) - 1); return }
    if (!narrow()) return go(turned - 1)
    if (side === "right" && turned > 1 && turned < N) { side = "left"; place(); arrive(); return }
    side = "right"; go(turned - 1)
  }
  function openAt(target) { if (narrow()) side = "right"; go(target) }

  let settled = false
  const stir = () => { if (settled && !turns.length) { settled = false; book.classList.remove("turning") } }
  addEventListener("pointermove", stir, { passive: true })
  const click = (e) => {
    // The lift of a finger that has just turned the page is not also a tap on what lay under it.
    if (e.timeStamp - swiped < 400 || e.timeStamp - held < 400) { e.preventDefault(); return }
    const mark = e.target.closest(".mark")
    if (mark) return openAt(marks.indexOf(mark) + 1)
    if (e.target.closest("#again")) { side = "right"; return go(0) }
    // Something on the page that is used in place (the map) keeps its clicks: the page does not turn.
    if (e.target.closest("a, button, [data-still]")) return
    const face = e.target.closest(".leaf .face")
    if (!face) return
    if (face.classList.contains("verso")) prev(); else next()
  }
  // A finger drawn across the page turns it, as on paper: to the left for what comes next, to the right to go back.
  // It goes the same way as the arrows: on a phone, first to the other side of the open spread, then over the page.
  // The map is left alone (it is moved about with a finger itself), and so is a second finger (pinching).
  // Held down on a page, the pointer keeps the pages coming, a little faster as they go, until it is let go or
  // moved away. Not on anything that is used in place.
  let hold = null, held = 0
  const letGo = (e) => { if (hold) { if (hold.fired && e) held = e.timeStamp; clearTimeout(hold.timer); hold = null } }
  const keepOn = () => {
    if (!hold) return
    hold.fired = true
    if (hold.back) prev(); else next()
    hold.timer = setTimeout(keepOn, Math.max(170, 330 - hold.n++ * 28))
  }
  const press = (e) => {
    letGo()
    const face = e.isPrimary && !e.button && e.target.closest(".leaf .face")
    if (!face || e.target.closest("a, button, [data-still], .worldbox, .mark")) return
    hold = { back: face.classList.contains("verso"), n: 0, x: e.clientX, y: e.clientY, fired: false, timer: setTimeout(keepOn, 260) }
  }
  const drift = (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > (hold.fired ? 40 : 8)) letGo(e) }
  let stroke = null, swiped = 0
  // The same stroke with the mouse held down turns the page too. While it is drawn it does not select the words.
  const down = (e) => { stroke = e.isPrimary && !e.button && !e.target.closest(".worldbox") ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp } : null }
  const drawn = (e) => {
    if (!stroke || e.pointerId !== stroke.id || e.pointerType === "touch" || stroke.held || Math.abs(e.clientX - stroke.x) < 8) return
    stroke.held = true
    book.style.userSelect = "none"; book.style.webkitUserSelect = "none"
    getSelection()?.removeAllRanges()
  }
  // Let go off the book, the stroke is over and turns nothing.
  const outside = (e) => { if (stroke?.held && !book.contains(e.target)) { stroke = null; book.style.userSelect = ""; book.style.webkitUserSelect = "" } }
  const up = (e) => {
    const s = stroke
    stroke = null
    if (s?.held) { book.style.userSelect = ""; book.style.webkitUserSelect = "" }
    if (!s || e.pointerId !== s.id || e.type === "pointercancel") return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.4 || e.timeStamp - s.t > 900) return
    swiped = e.timeStamp
    if (dx < 0) next(); else prev()
  }
  // Two fingers drawn across a trackpad turn the page as well: one page for one stroke, however long it coasts.
  // The map is left alone (it is moved about that way itself).
  let slid = 0, turnedBy = false, lull = 0
  const slide = (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.target.closest?.(".worldbox, input, textarea, select")) return
    e.preventDefault()   // or the browser takes the stroke for "back"
    clearTimeout(lull)
    lull = setTimeout(() => { slid = 0; turnedBy = false }, 160)
    if (turnedBy) return
    slid += e.deltaX
    if (Math.abs(slid) < 50) return
    turnedBy = true
    if (slid > 0) next(); else prev()
  }
  const key = (e) => {
    if (e.target.closest?.("input, textarea, select")) return
    if (e.key === "ArrowRight") next()
    if (e.key === "ArrowLeft") prev()
  }

  function fit() {
    const s = narrow() ? Math.min((innerWidth - 20) / 480, (innerHeight - 190) / 600) : Math.min((innerWidth - 80) / 960, (innerHeight - 200) / 600, 1.3)
    book.parentElement.style.setProperty("--s", s.toFixed(4))
    place()
  }

  book.addEventListener("click", click)
  book.addEventListener("pointerdown", down); book.addEventListener("pointerup", up); book.addEventListener("pointercancel", up)
  book.addEventListener("pointermove", drawn); addEventListener("wheel", slide, { passive: false }); addEventListener("pointerup", outside)
  book.addEventListener("pointerdown", press); book.addEventListener("pointermove", drift); addEventListener("pointerup", letGo); addEventListener("pointercancel", letGo)
  addEventListener("keydown", key)
  addEventListener("resize", fit)
  fit()
  arrive()

  return {
    next, prev, open: openAt,
    turned: () => turned,
    count: N,
    // For tests: the turns under way, and a way to draw a chosen moment.
    turns, frame, get gl() { return GL },
    destroy() {
      alive = false; removeEventListener("pointermove", stir)
      cancelAnimationFrame(raf)
      book.removeEventListener("click", click)
      book.removeEventListener("pointerdown", down); book.removeEventListener("pointerup", up); book.removeEventListener("pointercancel", up)
      removeEventListener("keydown", key); removeEventListener("wheel", slide); removeEventListener("pointerup", letGo); removeEventListener("pointercancel", letGo); removeEventListener("pointerup", outside)
      book.removeEventListener("pointerdown", press); book.removeEventListener("pointermove", drift); book.removeEventListener("pointermove", drawn); letGo()
      removeEventListener("resize", fit)
      clearTimeout(waits.left); clearTimeout(waits.right)
      for (const t of turns) { t.root?.remove(); t.sheet?.dispose() }
      turns.length = 0
      GL?.dispose(); GL = null
      for (const leaf of leaves) { leaf.style.transform = ""; leaf.style.visibility = "" }
      for (const face of book.querySelectorAll(".face")) { face.classList.remove("seen", "done"); delete face.dataset.seen; face.inert = false }
    },
  }
}
