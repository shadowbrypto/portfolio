// The leaves in the air: how one is taken, sent over, called back, let go and comes down, and how several keep out of
// one another's way. The book on the desk (engine.js) and the one on a phone (pad.js) both turn their pages with this.
// What a leaf does in the air is not drawn up beforehand: it is a sheet with weight (leaf.js), and there is a hand on
// it (the reader's own, or one that carries it over) or there is not.
//
// Leaves lie in two piles: the first (on the desk the right-hand one, on a phone the lower) and, turned, the second.
import { STEP, carry, createLeaf } from "./leaf"

const clamp = (x) => Math.min(1, Math.max(0, x))
// Down: the page itself is shown again under its sheet, which goes out over it: the browser can take a frame or two
// to paint the page, and nothing about a page may change in one frame.
const HOLD = 190, SURE = 50, FADE = 60

// N: how many leaves. card(i): whether one is stiff. start: how many are turned to begin with.
// The book tells what it does to its own pages:
//   sheet(i): what draws a leaf in the air: a sheet, the promise of one, or null (then plain(T) stands in for it);
//   away(T): its sheet is all there: the page is put away (true if that changed what is seen); lay(T): it lies again;
//   gone(T): it will not be turned after all; follow(T, dt): it is in the reader's hand;
//   draw(): the leaves have moved; tidy(): what lies there has changed; tell(turned): another opening is open;
//   rest(): nothing is in the air any more; fail(err): a sheet could not be made.
export function createFlight(N, { card, start = 0, sheet, plain = () => {}, away, lay, gone = () => {}, follow, draw, tidy, tell, rest = () => {}, fail }) {
  let turned = start                 // how many leaves lie in the second pile, or are on their way there
  let alive = true

  // Each is { i, body: its shape and weight, sheet: what draws it, left: whether its page lies in the second pile,
  // way: the pile it is bound for (1 the second, -1 the first), mode }. mode: "lift" (its corner is up, it lies otherwise), "held" (in the reader's hand),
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

  // Take a leaf off its pile, or take over one that is already in the air.
  function take(i) {
    let T = find(i)
    if (T) {
      // Landed a moment ago: it is taken again as it lies.
      if (T.mode === "lain") { T.fade = 1; T.sheet.fade = 1; if (away(T)) tidy() }
      return T
    }
    const over = i < turned
    T = { i, body: createLeaf({ card: card(i), over }), left: over, way: over ? 1 : -1, mode: "lift", curlTo: 0, fan: 0.3, fanTo: 0.3, at: 0, sheet: null, shown: false, fade: 0 }
    turns.push(T)
    turns.sort((a, b) => a.i - b.i)
    const got = sheet(i)
    if (got?.then) { T.waits = true; got.then((made) => { T.waits = false; if (turns.includes(T) && alive) { T.sheet = made; wake() } else made.dispose() }, fail) }
    else T.sheet = got
    return T
  }
  let raf = 0, last = 0, owed = 0
  const wake = () => { if (alive) raf ||= requestAnimationFrame(frame) }

  // Send a leaf over (1) or back (-1), from wherever it is and however it is moving.
  function send(T, way, { at = performance.now(), quick = false } = {}) {
    if (!T.shown && T.mode === "sent" && way !== T.way) { drop(T); return }   // it had not set off yet
    Object.assign(T, { way, mode: "sent", at, quick, drive: null, curlTo: 0, fanTo: Math.sign(T.fanTo || 1) * (card(T.i) ? 0.1 : 0.3) * (0.85 + Math.random() * 0.3) })
    wake()
  }
  function drop(T) {
    turns.splice(turns.indexOf(T), 1)
    gone(T); T.sheet?.dispose()
  }
  function finish(T) {
    const left = T.way > 0
    T.body.lie(left); T.body.side = left ? -1 : 1; T.left = left
    lay(T)
    if (!T.sheet) { turns.splice(turns.indexOf(T), 1); return }
    T.mode = "lain"; T.down = performance.now()
  }
  // Nothing can be drawn any more: what is in the air is put where it was going.
  function settle() {
    for (const T of [...turns]) { T.sheet?.dispose(); T.sheet = null; if (T.mode === "lift") T.way = T.left ? 1 : -1; finish(T) }
    tidy()
  }

  // Two leaves in the air cannot pass through one another: the one further back presses on the one before it.
  const round = (L, j) => Math.atan2(Math.max(0, L.z[j]), L.x[j])   // how far round the spine a piece of a leaf has got
  function crowd(list) {
    for (const T of list) { if (T.push) { T.push.n.fill(0); T.push.k.fill(0) } T.body.push = null }
    for (let n = 1; n < list.length; n++) {
      const a = list[n - 1], b = list[n]          // a lies further over than b, always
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
        const past = now - T.down
        if (past >= HOLD) { turns.splice(turns.indexOf(T), 1); T.sheet.dispose(); changed = true } else T.sheet.fade = 1 - clamp((past - SURE) / (HOLD - SURE))
        continue
      }
      if (now + 8 < T.at || T.waits) continue
      if (!T.shown) {
        T.shown = true; changed = true; T.born = now
        if (!T.sheet) plain(T); else T.sheet.leaf = T.body
      }
      // The sheet comes in over the page it stands for, which is put away only once the sheet is all there.
      if (T.fade < 1) T.fade = T.sheet ? clamp((now - T.born) / FADE) : 1
      if (T.fade === 1 && away(T)) changed = true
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
    else { last = 0; owed = 0; if (!turns.length) rest() }
  }

  // How far a leaf is over: 0 lying in the first pile, 1 lying in the second. A leaf that lands gives a hair below the
  // paper it lands on: that is still lying there, not gone all the way round to the other side.
  const over = (T) => clamp(Math.atan2(Math.max(0, T.body.tz), T.body.tx) / Math.PI)
  // The same of any leaf, in the air or not.
  const part = (i) => { const T = find(i); return up(T) ? over(T) : (T ? T.left : i < turned) ? 1 : 0 }

  // A corner that was only lifted lies down.
  function lower() { for (const T of turns) if (T.mode === "lift" && T.curlTo) { T.curlTo = 0; T.body.hand = null; wake() } }

  // Open the book with "target" leaves turned. Whatever is in the air is taken along: a leaf already on its way
  // there goes on, one going the other way is called back, and the rest set off one after another.
  // at once: without turning.
  function go(target, atOnce = false) {
    target = Math.max(0, Math.min(N, target))
    if (atOnce) { turned = target; return tell(turned) }
    const now = performance.now(), was = turned
    const bound = (i) => { const T = find(i); return T && T.mode !== "lift" && T.mode !== "held" ? T.way > 0 : i < was }
    const on = [], back = []
    for (let i = 0; i < N; i++) { const held = find(i)?.mode === "held"; if (i < target && (!bound(i) || held)) on.push(i); if (i >= target && (bound(i) || held)) back.unshift(i) }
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
    if (turned !== was) tell(turned)
  }

  return {
    turns, find, up, tops, over, part, take, send, drop, lower, go, wake, settle, frame,
    // Let go where it lies, or barely lifted: it lies down by itself.
    fall(T, way) { Object.assign(T, { mode: "free", free: performance.now(), way, curlTo: 0 }); wake() },
    get turned() { return turned },
    stop() { alive = false; cancelAnimationFrame(raf); for (const T of turns) { gone(T); T.sheet?.dispose() } turns.length = 0 },
  }
}
