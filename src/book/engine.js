// The book as an object: which leaves lie on which side, how a leaf is taken, carried, let go and comes down.
// It works on the markup that Book.jsx renders, and tells the page which spread is open.
// What a leaf does in the air is not drawn up beforehand: it is a sheet with weight (leaf.js), and there is a hand on
// it (the pointer's own, or one that carries it over) or there is not.
import { still } from "./paper"
import { STEP, carry, createLeaf, height } from "./leaf"

export function mountBook(book, { start = 0, onTurn = () => {} } = {}) {
  let alive = true
  const leaves = [...book.querySelectorAll(".leaf")]
  const marks = [...book.querySelectorAll(".mark")]
  const $ = (q) => book.querySelector(q)
  const falls = { left: $(".fall.left"), right: $(".fall.right") }
  const casts = { left: $("#castl"), right: $("#castr") }, sides = { left: $("#left"), right: $("#right") }
  const N = leaves.length          // everything that turns: front cover, the pages, back cover
  const P = N - 2                  // the pages between the covers
  const CARD = 2, SHEETS = 1.2     // thickness of a cover, and of the pages each leaf here stands for: a thin book, so the two sides meet level at the spine
  const PAGE = 480, DEPTH = 3600   // a page's width, and how far above the desk the eye is
  const STRIPS = 24, SW = PAGE / STRIPS
  book.style.setProperty("--sw", `${SW}px`)
  const fit = book.parentElement
  const narrow = () => innerWidth < 900
  const card = (i) => leaves[i].classList.contains("cover")
  let turned = start                   // how many leaves lie on the left, or are on their way there
  let side = "right"               // on a narrow window one page shows at a time
  const clamp = (x) => Math.min(1, Math.max(0, x))
  const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t) }

  // How high each leaf lies in its pile: on the right before it is turned, on the left after.
  const zRight = (i) => i === 0 ? CARD * 2 + SHEETS * P : i === N - 1 ? CARD : CARD + SHEETS * (P + 1 - i)
  const zLeft = (i) => i === 0 ? CARD : i === N - 1 ? CARD * 2 + SHEETS * P : CARD + SHEETS * i
  const rest = (i, over) => over ? `rotateY(-180deg) translateZ(${-zLeft(i)}px)` : `translateZ(${zRight(i)}px)`
  // The side of a leaf that lies face down is put away (book.css: .over), not only turned away: Safari lets the
  // pictures on it show through the page that lies there.
  const lay = (i, over) => { leaves[i].style.transform = rest(i, over); leaves[i].classList.toggle("over", over) }
  leaves.forEach((_, i) => lay(i, i < start))

  // ---- The leaves in the air ----
  // Each is { i, el: its markup, body: its shape and weight, sheet: what draws it, left: the pile its markup lies in,
  // way: the pile it is bound for (1 the left, -1 the right), mode }. mode: "lift" (its corner is up, it lies otherwise), "held" (in the pointer's hand),
  // "sent" (carried over), "free" (let go, falling), "lain" (down, its sheet giving the page back).
  const turns = []
  const find = (i) => turns.find((T) => T.i === i)
  // Up: not to be counted among the leaves of a pile. A leaf with only its corner up still is.
  const up = (T) => T && T.shown && T.mode !== "lain" && T.mode !== "lift"
  // The uppermost leaf of each pile, whatever is in the air above it (bare: whatever has a sheet of its own, even one
  // that lies or has only its corner up).
  const tops = (bare) => {
    let left = -1, right = N
    for (let i = 0; i < N; i++) { const T = find(i); if (up(T) || (bare && T?.sheet && T.shown)) continue; if (T ? T.left : i < turned) left = Math.max(left, i); else right = Math.min(right, i) }
    return { left, right }
  }

  // The real sheet, where the browser can make one. Without it a page turns as a chain of strips, and no corner lifts.
  let GL = null
  const plainly = (err) => { console.warn("The book turns its pages the plain way:", err); lose() }
  if (!still) import("./turner.js").then((m) => { if (alive) { GL = m.createTurner(book, { onLost: () => alive && lose() }); ready() } }).catch(plainly)
  // The graphics chip has let go of everything: what is in the air is put where it was going.
  function lose() {
    const gone = GL
    GL = null
    for (const T of [...turns]) { T.sheet?.dispose(); T.sheet = null; if (T.mode === "lift") T.way = T.left ? 1 : -1; finish(T) }
    tidy()
    try { gone?.dispose() } catch { /* it is already gone */ }
  }

  // Take a leaf off its pile, or take over one that is already in the air.
  function take(i) {
    let T = find(i)
    if (T) {
      // Landed a moment ago: it is taken again as it lies.
      if (T.mode === "lain") { T.el.style.visibility = "hidden"; T.fade = 1 }
      return T
    }
    const over = i < turned
    T = { i, el: leaves[i], body: createLeaf({ card: card(i), over }), left: over, way: over ? 1 : -1, mode: "lift", curlTo: 0, fan: 0.3, fanTo: 0.3, at: 0, sheet: null, shown: false, fade: 0 }
    turns.push(T)
    turns.sort((a, b) => a.i - b.i)
    if (GL) {
      const got = GL.sheet(T.el)
      if (got.then) got.then((sheet) => { if (turns.includes(T) && GL) { T.sheet = sheet; wake() } else sheet.dispose() }, plainly)
      else T.sheet = got
    }
    return T
  }
  const wake = () => { if (alive) raf ||= requestAnimationFrame(frame) }

  // Send a leaf over (1) or back (-1), from wherever it is and however it is moving.
  function send(T, way, { at = performance.now(), quick = false } = {}) {
    if (!T.shown && T.mode === "sent" && way !== T.way) { drop(T); return }   // it had not set off yet
    Object.assign(T, { way, mode: "sent", at, quick, drive: null, curlTo: 0, fanTo: (card(T.i) ? 0.1 : 0.3) * (0.85 + Math.random() * 0.3) })
    wake()
  }
  function drop(T) {
    turns.splice(turns.indexOf(T), 1)
    T.root?.remove(); T.sheet?.dispose()
    T.el.classList.remove("peeking"); T.el.style.visibility = ""
  }
  // Down: the leaf itself is shown again under its sheet, which goes out over it: the browser can take a frame or two
  // to paint the leaf, and nothing about a page may change in one frame.
  const HOLD = 190, SURE = 50, FADE = 60
  function finish(T) {
    const left = T.way > 0
    T.body.lie(left); T.body.side = left ? -1 : 1; T.left = left
    lay(T.i, left)
    T.el.style.visibility = ""; T.el.classList.remove("peeking")
    if (T.mode !== "lift") { T.el.classList.add("landed"); setTimeout(() => T.el.classList.remove("landed"), 700) }
    T.root?.remove(); T.root = null
    if (!T.sheet) { turns.splice(turns.indexOf(T), 1); return }
    T.mode = "lain"; T.down = performance.now()
  }

  // Leaves are bound together: one that is turned pulls the page on either side of it up at the spine as it stands
  // up, most when it stands straight, and lets it lie as it comes down. The page says so by more shade at the gutter:
  // a sheet of its own over each pile (book.css: .swell), so the page itself is never drawn again for it.
  const swell = Object.fromEntries(["left", "right"].map((side) => { const el = document.createElement("div"); el.className = `swell ${side}`; el.inert = true; book.append(el); return [side, el] }))
  const said = {}
  const say = (key, el, name, value) => { if (said[key] !== value) { said[key] = value; el.style[name] = value } }

  // Two leaves in the air cannot pass through one another: the one further back presses on the one before it.
  const round = (L, j) => Math.atan2(Math.max(0, L.z[j]), L.x[j])   // how far round the spine a piece of a leaf has got
  function crowd(list) {
    for (const T of list) { if (T.push) { T.push.n.fill(0); T.push.k.fill(0) } T.body.push = null }
    for (let n = 1; n < list.length; n++) {
      const a = list[n - 1], b = list[n]          // a lies further left than b, always
      const many = a.body.x.length
      for (const T of [a, b]) T.push ||= { n: new Float64Array(many), k: new Float64Array(many) }
      for (let j = 3; j < many; j++) {
        const far = Math.hypot(b.body.x[j], b.body.z[j])
        // They keep a little apart in the air, and none at all once they lie on one another.
        const gap = (round(a.body, j) - round(b.body, j)) * far - 0.012 * clamp(Math.min(a.body.z[j], b.body.z[j]) / 0.08)
        if (gap >= 0) continue
        const force = -gap * 2400
        a.push.n[j] += force; a.push.k[j] = 2400; b.push.n[j] -= force; b.push.k[j] = 2400
        a.body.push = a.push; b.body.push = b.push
      }
    }
  }

  let raf = 0, last = 0, owed = 0
  function frame(now) {
    raf = 0
    if (!alive) return
    // Time is counted in small even steps, so a page moves the same on any screen; a long pause is not caught up.
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
    last = now; owed += dt
    let changed = false
    const going = []
    for (const T of [...turns]) {
      if (T.mode === "lain") {
        // Pages lie in the order of the book. One that is down while a leaf that belongs under it is still in the air
        // waits as the sheet it is: were its page put back now, the other's sheet would be drawn over it.
        if (turns.some((o) => up(o) && (T.way > 0 ? o.i < T.i : o.i > T.i))) { T.down = now; continue }
        const gone = now - T.down
        if (gone >= HOLD) { turns.splice(turns.indexOf(T), 1); T.sheet.dispose(); changed = true } else T.sheet.fade = 1 - clamp((gone - SURE) / (HOLD - SURE))
        continue
      }
      if (now + 8 < T.at || (GL && !T.sheet)) continue
      if (!T.shown) {
        T.shown = true; changed = true; T.born = now
        if (!T.sheet) { Object.assign(T, chain(T.el)); book.append(T.root) }
        else T.sheet.leaf = T.body
      }
      // The sheet comes in over the page it stands for, which is put away only once the sheet is all there. A page of
      // which only the corner is lifted stays where it is, unseen: it is still what is under the pointer.
      if (T.fade < 1) T.fade = T.sheet ? clamp((now - T.born) / FADE) : 1
      if (T.fade === 1) {
        if (T.mode === "lift") T.el.classList.add("peeking")
        else if (T.el.style.visibility !== "hidden") { T.el.style.visibility = "hidden"; T.el.classList.remove("peeking"); changed = true }
      }
      if (T.sheet) T.sheet.fade = T.fade
      if (T.mode === "sent" && !T.drive) T.drive = carry(T.body, T.way, { speed: T.quick ? 1.4 : 1 })
      if (T.mode === "held") follow(T, dt)
      // Card does not roll: lifted, it comes up whole, a hand's width.
      if (T.mode === "lift" && T.curlTo && T.body.card) T.body.hand = { x: (T.left ? -1 : 1) * 0.975, z: 0.22, vx: 0, vz: 0, grip: 180 }
      going.push(T)
    }
    for (; owed >= STEP; owed -= STEP) {
      if (going.length > 1) crowd(going.filter((T) => T.mode !== "lift")); else if (going[0]) going[0].body.push = null
      for (const T of going) {
        const L = T.body
        L.curl += (T.curlTo - L.curl) * (1 - Math.exp(-STEP / (T.curlTo ? 0.085 : 0.11)))
        T.fan += (T.fanTo - T.fan) * (1 - Math.exp(-STEP / 0.12))
        if (T.drive && T.drive(STEP)) { T.drive = null; T.mode = "free"; T.free = now; T.fanTo *= 0.75 }
        L.step()
      }
    }
    for (const T of going) {
      const L = T.body
      if (T.mode === "lift" && !T.curlTo && L.curl < 0.03 && L.top < 0.012) { T.way = T.left ? 1 : -1; finish(T); changed = true }
      if (T.mode !== "free") continue
      // Down when it lies flat and is still, on the side it was sent to. Pushed back by another leaf, it is sent again.
      const home = T.way > 0 ? L.tx < -0.9 : L.tx > 0.9
      if ((home && L.top < 0.012 && L.pace < 0.9) || now - T.free > 2200) { finish(T); changed = true }
      else if (T.way * L.tx > 0.25 && T.way * L.vx > 0.4) send(T, T.way)
    }
    draw(now)
    if (changed) tidy()
    // A corner held up, and a page held still, are drawn once and wait.
    const quiet = turns.every((T) => T.shown && T.fade === 1 && (T.mode === "lift" || T.mode === "held") && T.body.pace < 0.02 && Math.abs(T.curlTo - T.body.curl) < 0.004 && Math.abs(T.fanTo - T.fan) < 0.004 && !T.moving)
    if (turns.length && !quiet) wake()
    else { last = 0; owed = 0; if (!turns.length) { settled = true; ready() } }
  }

  // How far a leaf is over: 0 lying on the right, 1 lying on the left. A leaf that lands gives a hair below the paper it
  // lands on: that is still lying there, not gone all the way round to the other side.
  const over = (T) => clamp(Math.atan2(Math.max(0, T.body.tz), T.body.tx) / Math.PI)
  function draw() {
    const pulls = { left: 0, right: 0 }, fell = { left: 0, right: 0 }, top = tops()
    for (const T of turns) {
      if (!T.shown) continue
      const spine = T.body.at(0), pull = up(T) ? Math.sin(clamp(spine / Math.PI) * Math.PI) : 0
      // The page lying next to it on each side, if it is paper: card is stiff.
      for (const [j, side] of [[T.i - 1, "left"], [T.i + 1, "right"]]) if (pull > 0.002 && leaves[j] && !card(j) && !up(find(j))) pulls[side] = Math.max(pulls[side], pull)
      const z = zRight(T.i) + (zLeft(T.i) - zRight(T.i)) * ease(spine / Math.PI)
      if (T.sheet) { T.sheet.fan = T.fan; T.sheet.z = z; T.sheet.air = T.mode === "lain" ? 0 : Math.min(1, T.body.top * 1.25); continue }
      if (!T.root) continue
      T.root.style.transform = `translateZ(${z}px)`
      let before = 0
      T.strips.forEach(({ strip, shades }, k) => {
        const a0 = T.body.at(k / STRIPS) * 180 / Math.PI, a1 = T.body.at((k + 1) / STRIPS) * 180 / Math.PI, a = (a0 + a1) / 2
        strip.style.transform = `rotateY(${(before - a).toFixed(3)}deg)`
        before = a
        shades[0].style.setProperty("--a0", dark(a0, false)); shades[0].style.setProperty("--a1", dark(a1, false))
        shades[1].style.setProperty("--a0", dark(a1, true)); shades[1].style.setProperty("--a1", dark(a0, true))
      })
      const lean = over(T)
      if (top.right < N) fell.right = Math.max(fell.right, Math.sin(Math.PI * clamp(lean * 1.7)) * 0.7)
      if (top.left >= 0) fell.left = Math.max(fell.left, Math.sin(Math.PI * clamp((lean - 0.42) * 1.7)) * 0.7)
    }
    for (const side of ["left", "right"]) {
      say(`swell ${side}`, swell[side], "opacity", pulls[side] ? pulls[side].toFixed(2) : "")
      say(`fall ${side}`, falls[side], "opacity", fell[side].toFixed(2))
    }
    // The shadow a half of the book throws on the desk is that of a book lying there. Where a cover is all there is on
    // a side, it is there only as far as the cover lies down: the moment it is lifted, even by a corner, its shadow is
    // the one it throws from the air (turner.js), and the one gives way to the other at the same height.
    const lies = (i, on) => {
      const T = find(i)
      if (!T?.shown || T.mode === "lain") return (T ? T.left : i < turned) === on ? 1 : 0
      return (over(T) > 0.5) === on ? 1 - ease(T.body.top / 0.08) : 0
    }
    const left = (top.left > 0 ? 1 : lies(0, true)).toFixed(2), right = (top.right < N - 1 ? 1 : lies(N - 1, false)).toFixed(2)
    say("cast left", casts.left, "opacity", left); say("side left", sides.left, "opacity", left)
    say("cast right", casts.right, "opacity", right); say("side right", sides.right, "opacity", right)
    slide()
    const under = tops(true)
    GL?.draw({ left: under.left >= 0 ? zLeft(under.left) : null, right: under.right < N ? zRight(under.right) : null })
  }

  // Shut, the book lies in the middle of the desk; as a cover opens it moves over to make room, exactly as far as the
  // cover has gone. On a narrow window it moves to the page that is read, by itself (book.css).
  let shift = 0
  function slide() {
    if (narrow()) shift = turned === N || (side === "left" && turned > 0) ? 240 : -240
    else {
      const part = (i) => { const T = find(i); return up(T) ? ease(over(T)) : (T ? T.left : i < turned) ? 1 : 0 }
      shift = -240 * (1 - part(0)) + 240 * part(N - 1)
    }
    if (said.shift === shift) return
    said.shift = shift
    book.classList.toggle("slides", narrow())
    book.style.transform = `translateX(${shift}px)`
  }

  // ---- What lies there while the book is still ----
  function tidy() {
    const top = tops(), hr = top.right < N ? zRight(top.right) : 0, hl = top.left >= 0 ? zLeft(top.left) : 0
    sides.right.style.visibility = hr ? "" : "hidden"; sides.left.style.visibility = hl ? "" : "hidden"
    sides.right.style.setProperty("--h", `${hr}px`); sides.right.style.setProperty("--cap", top.right === 0 ? `${CARD}px` : "0px")
    sides.left.style.setProperty("--h", `${hl}px`); sides.left.style.setProperty("--cap", top.left === N - 1 ? `${CARD}px` : "0px")
    falls.right.style.transform = `translateZ(${hr + 0.4}px)`; falls.left.style.transform = `translateZ(${hl + 0.4}px)`
    swell.right.style.transform = `translateZ(${hr + 0.3}px)`; swell.left.style.transform = `translateZ(${hl + 0.3}px)`
    // How many pages lie on top of each bookmark's own page, in whichever pile it is in.
    marks.forEach((m) => { const i = leaves.indexOf(m.closest(".leaf")); m.style.setProperty("--deep", Math.max(0, i <= top.left ? top.left - i : i - top.right)) })
    // The fore-edge: the cut edges of the pages show beside an open pile, more of them the more pages lie there.
    casts.right.style.setProperty("--edge", `${Math.min(3.2, (top.right > 0 ? Math.max(0, N - 1 - top.right) : 0) * 0.8)}px`)
    casts.left.style.setProperty("--edge", `${Math.min(3.2, (top.left < N - 1 ? Math.max(0, top.left) : 0) * 0.8)}px`)
    // Only what is seen can be used.
    const showing = [leaves[top.left]?.querySelector(".verso"), leaves[top.right]?.querySelector(".recto")]
    for (const face of book.querySelectorAll(".face")) face.inert = !showing.includes(face)
    if (turns.some((T) => T.mode !== "lift")) { settled = false; book.classList.add("turning") }
    draw()
  }
  function tell() {
    marks.forEach((m, k) => m.setAttribute("aria-current", turned === k + 1))
    onTurn(turned)
  }

  // Every leaf is photographed while the book lies still, nearest first, so the next turn starts at once.
  let warming = 0
  function ready(ms = 250) {
    clearTimeout(warming)
    const near = leaves.map((leaf, i) => [Math.abs(i - turned + 0.4), leaf]).sort((a, b) => a[0] - b[0]).map(([, leaf]) => leaf)
    warming = setTimeout(() => GL?.warm(near, () => turns.length > 0), ms)
  }
  // A page that changes (a stamp picked, another photograph laid down) is photographed again.
  const changing = new MutationObserver((list) => {
    const which = new Set()
    for (const { target } of list) { const el = target.nodeType === 1 ? target : target.parentElement; if (el && !el.closest(".mark") && !el.matches(".leaf, .face")) which.add(el.closest(".leaf")) }
    which.delete(null)
    if (!which.size) return
    for (const leaf of which) GL?.changed(leaf)
    if (!turns.length) ready(500)
  })
  for (const leaf of leaves) changing.observe(leaf, { subtree: true, childList: true, characterData: true, attributes: true })
  const changed = () => { if (!turns.length) ready() }
  book.addEventListener("pagechange", changed)

  // ---- Turning ----
  // Open the book with "target" leaves on the left. Whatever is in the air is taken along: a leaf already on its way
  // there goes on, one going the other way is called back, and the rest set off one after another.
  function go(target) {
    target = Math.max(0, Math.min(N, target))
    if (still) { turned = target; leaves.forEach((_, i) => lay(i, i < turned)); tidy(); tell(); return }
    const now = performance.now(), was = turned
    const bound = (i) => { const T = find(i); return T && T.mode !== "lift" && T.mode !== "held" ? T.way > 0 : i < was }
    const on = [], back = []
    for (let i = 0; i < N; i++) { const held = find(i)?.mode === "held"; if (i < target && (!bound(i) || held)) on.push(i); if (i >= target && (bound(i) || held)) back.unshift(i) }
    // A corner that was only lifted, of a leaf that is not going anywhere, lies down.
    lower()
    for (const [list, way] of [[on, 1], [back, -1]]) {
      // Each sets off a moment after the one before it, also after one sent a moment ago by an earlier press.
      let at = now
      for (const T of turns) if (T.mode === "sent" && T.way === way && !list.includes(T.i)) at = Math.max(at, T.at + (card(T.i) ? 420 : 130))
      const quick = list.length > 1 || turns.some((T) => up(T) && T.way === way && !list.includes(T.i))
      for (const i of list) { const T = take(i); send(T, way, { at: T.mode === "held" ? now : at, quick }); at += card(i) ? 420 : 150 }
    }
    turned = target
    tidy()
    if (turned !== was) tell()
  }

  // On a narrow window the reading goes page by page: right page, turn, left page, right page.
  function flip(to) { side = to; tidy(); return true }
  function next() {
    if (narrow() && side === "left" && turned > 0 && turned < N) return flip("right")
    side = turned === 0 ? "right" : "left"
    go(turned + 1)
  }
  function prev() {
    if (narrow() && side === "right" && turned > 1 && turned < N) return flip("left")
    side = "right"
    go(turned - 1)
  }
  function openAt(target) { side = "right"; go(target) }

  // Held down, an arrow under the book keeps the pages coming, a little faster as they go.
  let keeping = 0, kept = 0
  function keep(way) {
    letGo()
    let n = 0
    const again = () => { kept = performance.now(); if (way > 0) next(); else prev(); keeping = setTimeout(again, Math.max(150, 300 - n++ * 30)) }
    keeping = setTimeout(again, 380)
  }
  const letGo = () => { if (keeping) { clearTimeout(keeping); keeping = 0; if (kept) kept = performance.now() } }
  // A press on one of those arrows: one page, unless it was held and the pages have already gone.
  const step = (way) => { if (performance.now() - kept < 400) return; if (way > 0) next(); else prev() }

  // ---- The hand ----
  // A page is turned by its bottom outer corner: the right-hand page by its bottom right corner (on), the left-hand
  // page by its bottom left (back). A press or a rest of the pointer anywhere else on the paper is never taken for a
  // turn. The shut book is the exception: its cover opens from anywhere on it.
  const nook = (e, face, CORNER = 0.3) => {
    const r = face.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
    return y > 1 - CORNER && (face.classList.contains("verso") ? x < CORNER : x > 1 - CORNER)
  }
  // What is used by itself, and is not a place to turn the page. The bare paper round a page's things (the ground of the
  // scrapbook, of the map and the stamps) is kept still too, so that a print just missed turns nothing, but not right in
  // the corner.
  const used = (e, face) => e.target.closest("a, button, [tabindex], .worldbox, .mark") || (face && nook(e, face, 0.2) ? null : e.target.closest("[data-still]"))
  const corner = (e, face) => !turned || turned === N || nook(e, face)
  // Where the pointer is, in pages: across from the middle of the window and down from the head of the book.
  const scale = () => parseFloat(fit.style.getPropertyValue("--s")) || 1
  const spot = (e) => { const s = scale(); return { x: (e.clientX - fit.offsetLeft - 480) / (PAGE * s), y: (e.clientY - fit.offsetTop - 300) / (PAGE * s) + 0.625 } }

  let hand = null, swallow = 0
  // Take the leaf the pointer means: the one ahead (1) or the one behind (-1).
  function grab(e, way) {
    const i = way > 0 ? turned : turned - 1
    if (still || i < 0 || i >= N) return false
    const T = take(i), at = spot(e), tip = T.body.tx + shift / PAGE, from = way > 0 ? 1 : -1
    // At the corner the paper is where the pointer is. Taken further in, it goes faster than the pointer, so that a
    // stroke from anywhere on the page can carry it all the way.
    const reach = (at.x - shift / PAGE) * from
    Object.assign(T, { mode: "held", drive: null, moving: true, fanTo: 0.4 })
    Object.assign(hand, { T, way, tip, x0: hand.x0 ?? at.x, y0: hand.y0 ?? at.y, k: reach > 0.02 ? Math.min(2, Math.max(1, (T.body.tx * from + 1) / (2 * reach))) : 1.6, x: at.x, y: at.y, v: 0, miss: 0 })
    getSelection()?.removeAllRanges()
    book.style.userSelect = "none"; book.style.webkitUserSelect = "none"
    try { book.setPointerCapture(e.pointerId) } catch { /* the pointer has already gone */ }
    wake()
    return true
  }
  // A held leaf goes where the pointer goes: its corner is kept under it. How high the hand is cannot be told from
  // above, so it is where a hand would be: low at either side, high over the spine.
  function follow(T, dt) {
    const L = T.body, c = L.card, h = hand
    if (!h || h.T !== T) return
    const want = Math.max(-1, Math.min(1, h.tip + (h.x - h.x0) * h.k - shift / PAGE))
    const rise = Math.abs(h.x - h.x0) < 0.012 && T.curlTo ? 0 : 1
    if (!rise) return
    // What is seen of it is a little further from the middle than it is, the higher the more.
    const flat = Math.max(-0.985, Math.min(0.985, want * (1 - height(want, c) * PAGE * scale() / DEPTH) + h.miss)), z = height(flat, c)
    const was = L.hand || { x: L.tx, z: L.tz }
    // It comes after the pointer with a very little weight, which is also what hides a hand's tremble.
    const soft = 1 - Math.exp(-dt / 0.028), x = was.x + (flat - was.x) * soft, y = was.z + (z - was.z) * soft
    L.hand = { x, z: y, vx: (x - was.x) / dt, vz: (y - was.z) / dt, grip: c ? 2200 : 1300 }
    T.moving = Math.abs(flat - x) > 0.0006 || Math.abs(z - y) > 0.0006
    // The thumb lets the corner unroll as the page comes up.
    T.curlTo = 0
    // The strip's edge and the sheet's corner are not quite the same place: what is left over is made up slowly.
    // Up and down it is found by how slantwise the page is drawn over: the more the corner is drawn up, the more.
    if (!T.sheet) return
    const s = T.sheet.corner, near = s.z * PAGE * scale() / DEPTH, eye = (parseFloat(getComputedStyle(fit.parentElement).perspectiveOrigin.split(" ")[1]) - fit.offsetTop - 300) / (PAGE * scale()) + 0.625
    h.miss = Math.max(-0.14, Math.min(0.14, h.miss + (want - s.x * (1 + near)) * Math.min(1, dt * 7)))
    if (!c) T.fanTo = Math.max(0.1, Math.min(1.3, T.fanTo + (s.y - (eye - s.y) * near - (1.25 + h.y - h.y0)) * Math.min(1, dt * 9)))
    if (Math.abs(T.fanTo - T.fan) > 0.01) T.moving = true
  }

  const down = (e) => {
    if (!e.isPrimary || e.button || still || book.classList.contains("drop")) return
    const face = e.target.closest(".leaf .face")
    if (e.target.closest(".worldbox, .mark") || !face) return
    const at = spot(e)
    hand = { id: e.pointerId, cx: e.clientX, cy: e.clientY, x0: at.x, y0: at.y, t: e.timeStamp, T: null }
    // At a corner the page is in the hand at once; elsewhere it is taken when the pointer plainly draws across it.
    if (!used(e, face) && corner(e, face) && grab(e, face.classList.contains("verso") ? -1 : 1)) { hand.free = true; if (nook(e, face)) hand.T.curlTo = hand.T.body.card ? CARDLIFT : CURL }
  }
  const move = (e) => {
    const h = hand
    if (!h || e.pointerId !== h.id) return
    if (e.pointerType === "mouse" && !e.buttons) return let_(e)
    const dx = e.clientX - h.cx, dy = e.clientY - h.cy
    if (Math.hypot(dx, dy) > 5) h.moved = true
    if (!h.T) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.2) return
      // On a narrow window a stroke may only go over to the other page of the spread: that is done as it ends.
      if (narrow() && turned > 0 && turned < N && (side === "right") !== (dx < 0)) { h.across = true; return }
      if (!grab(e, dx < 0 ? 1 : -1)) hand = null
      return
    }
    const at = spot(e), dt = Math.max(0.004, (e.timeStamp - (h.seen || e.timeStamp - 16)) / 1000)
    h.v += ((at.x - h.x) * h.k / dt - h.v) * Math.min(1, dt / 0.04); h.seen = e.timeStamp
    h.x = at.x; h.y = at.y; h.T.moving = true
    wake()
  }
  // Let go, a page goes the way it was going; let go slowly, to the side it is on.
  const let_ = (e) => {
    const h = hand
    if (!h || e.pointerId !== h.id) return
    hand = null
    book.style.userSelect = ""; book.style.webkitUserSelect = ""
    const dx = e.clientX - h.cx, off = e.type === "pointercancel"
    if (!h.T) {
      if (h.across && !off && Math.abs(dx) >= 44) { swallow = e.timeStamp; if (dx < 0) next(); else prev() }
      return
    }
    swallow = e.timeStamp
    const T = h.T
    if (T.mode !== "held") return
    T.moving = false
    const x = h.tip + (h.x - h.x0) * h.k - shift / PAGE, v = e.timeStamp - (h.seen || 0) > 90 ? 0 : h.v
    const tapped = h.free && !h.moved && e.timeStamp - h.t < 600
    // Pages a second, back towards where it came from: a flick decides by itself, however short it was.
    const back = h.way * v
    const goes = !off && (tapped || back < -1.2 || (back < 1.2 && h.way * (x + v * 0.18) < 0.25))
    T.body.hand = null
    side = goes ? (h.way > 0 && turned > 0 ? "left" : "right") : side
    if (goes) return go(h.way > 0 ? T.i + 1 : T.i)
    // Back where it came from. Barely lifted, it just lies down.
    if (T.body.top < 0.2 && T.shown) { Object.assign(T, { mode: "free", free: performance.now(), way: -h.way, curlTo: 0 }); wake() }
    else if (!T.shown) drop(T); else send(T, -h.way)
    tidy()
  }

  const click = (e) => {
    // The end of a stroke is not also a click on what lay under it.
    if (e.timeStamp - swallow < 400) { e.preventDefault(); return }
    const mark = e.target.closest(".mark")
    if (mark) return openAt(marks.indexOf(mark) + 1)
    if (e.target.closest("#again")) return openAt(0)
    const face = e.target.closest(".leaf .face")
    if (!face || used(e, face) || !corner(e, face)) return
    if (face.classList.contains("verso")) prev(); else next()
  }

  // Two fingers drawn across a trackpad turn the page as well: one page for one stroke, however long it coasts.
  // The map is left alone (it is moved about that way itself).
  let slid = 0, turnedBy = false, lull = 0
  const wheel = (e) => {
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

  // Where a page can be turned it says so itself: under the pointer its corner rolls up, showing its back and the page
  // beneath, and lies down again when the pointer leaves. Not over something that is used there, which it would hide,
  // and only one corner at a time: two moving against each other is a juggle. The pointer is a hand there, as on
  // everything that can be pressed.
  const CURL = 2.7, CARDLIFT = 0.2
  let cornered = null, rise = 0, sink = 0, wanted = null
  const lower = () => {
    clearTimeout(rise); wanted = null
    for (const T of turns) if (T.mode === "lift" && T.curlTo) { T.curlTo = 0; T.body.hand = null; wake() }
  }
  const hover = (e) => {
    if (hand) return
    const face = e.pointerType === "mouse" && !e.buttons ? e.target.closest?.(".leaf .face") : null
    const at = face && !face.inert && !used(e, face) && !book.classList.contains("drop") && nook(e, face) ? face : null
    if (at !== cornered) { cornered?.classList.remove("at-corner"); at?.classList.add("at-corner"); cornered = at }
    const i = !at ? null : at.classList.contains("verso") ? turned - 1 : turned
    if (i == null || !GL || still || leaves[i] !== at.closest(".leaf")) { clearTimeout(rise); wanted = null; if (!sink) sink = setTimeout(() => { sink = 0; lower() }, 90); return }
    clearTimeout(sink); sink = 0
    const T = find(i)
    if (T?.mode === "lift" && T.curlTo) return
    if (wanted === i) return
    clearTimeout(rise); wanted = i
    rise = setTimeout(function lift() {
      if (!alive || hand || !GL) return
      if (turns.some((o) => o.i !== i && o.mode === "lift")) { lower(); wanted = i; rise = setTimeout(lift, 50); return }
      wanted = null
      const T = find(i)
      if (T && T.mode !== "lift" && T.mode !== "lain") return
      const L = take(i)
      Object.assign(L, { mode: "lift", curlTo: card(i) ? CARDLIFT : CURL, fan: L.shown ? L.fan : card(i) ? 0.5 : 0.8, fanTo: card(i) ? 0.5 : 0.8 })
      wake()
    }, 60)
  }

  let keyed = 0
  const key = (e) => {
    if (e.target.closest?.("input, textarea, select")) return
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return
    // Held down, the pages keep coming, but not as fast as a keyboard can say so.
    if (e.repeat && e.timeStamp - keyed < 170) return
    keyed = e.timeStamp
    if (e.key === "ArrowRight") next(); else prev()
  }
  // Bookmarks stay down until the pointer next moves: a bookmark that happens to lie under it must not stir the moment
  // the pages have landed.
  let settled = false
  const stir = () => { if (settled && !turns.some((T) => T.mode !== "lift")) { settled = false; book.classList.remove("turning") } }

  function size() {
    const s = narrow() ? Math.min((innerWidth - 20) / 480, (innerHeight - 190) / 600) : Math.min((innerWidth - 80) / 960, (innerHeight - 200) / 600, 1.3)
    fit.style.setProperty("--s", s.toFixed(4))
    tidy()
  }

  // ---- The plain way: a chain of narrow strips ----
  // Each is hinged to the one before, so the page bends and keeps its length whatever shape it takes.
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
        if (mark) { const m = mark.cloneNode(true); m.removeAttribute("aria-current"); m.style.removeProperty("--deep"); copy.append(m) }
        copy.append(f)
        const shade = document.createElement("div"); shade.className = "shade"
        win.append(copy, shade); strip.append(win); shades.push(shade)
      }
      parent.append(strip); parent = strip
      strips.push({ strip, shades })
    }
    return { root, strips }
  }
  // How much darker a face is at this angle than when it lies flat under the lamp (top left).
  const dark = (a, back) => {
    const lit = (0.4 * Math.sin(a * Math.PI / 180) + 0.86 * Math.cos(a * Math.PI / 180)) * (back ? -1 : 1)
    return (clamp((0.86 - lit) / 0.86) * 0.46).toFixed(3)
  }

  // A stroke that starts on a link or a picture is still a stroke across the page: the browser does not carry the
  // link or the picture off instead.
  const stay = (e) => e.preventDefault()
  const away = () => { cornered?.classList.remove("at-corner"); cornered = null; lower() }
  const heard = [
    [book, "click", click], [book, "pointerdown", down], [book, "pointermove", move], [book, "pointerup", let_], [book, "pointercancel", let_],
    [book, "pointerleave", away], [book, "dragstart", stay], [window, "pointermove", hover, { passive: true }], [window, "pointermove", stir, { passive: true }],
    [window, "pointerup", letGo], [window, "pointercancel", letGo], [window, "blur", letGo], [window, "wheel", wheel, { passive: false }], [window, "keydown", key], [window, "resize", size],
  ]
  for (const [on, what, fn, how] of heard) on.addEventListener(what, fn, how)
  size()
  tell()

  return {
    next, prev, open: openAt, keep, step,
    turned: () => turned,
    count: N,
    // For tests: the leaves in the air, and a way to draw a chosen moment.
    turns, frame, draw, get gl() { return GL },
    destroy() {
      alive = false
      cancelAnimationFrame(raf)
      for (const [on, what, fn] of heard) on.removeEventListener(what, fn)
      book.removeEventListener("pagechange", changed); changing.disconnect()
      cornered?.classList.remove("at-corner"); letGo()
      for (const t of [rise, sink, lull, warming]) clearTimeout(t)
      for (const T of turns) { T.root?.remove(); T.sheet?.dispose() }
      turns.length = 0
      const gone = GL
      GL = null; gone?.dispose()
      for (const leaf of leaves) { leaf.style.transform = ""; leaf.style.visibility = ""; leaf.classList.remove("peeking", "landed", "over") }
      book.style.transform = ""; book.classList.remove("turning", "slides")
      swell.left.remove(); swell.right.remove()
      for (const face of book.querySelectorAll(".face")) face.inert = false
    },
  }
}
