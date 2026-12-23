// One leaf of the book as a thing with weight: a strip of paper bound at the spine, which bends and never stretches,
// is moved by a hand, falls, and is slowed by the air. Nothing here draws; turner.js and engine.js ask it for its shape.
//
// Lengths are in pages (from the spine to the outer edge is 1), time in seconds. Right of the spine is +x, up is +z.
// The strip is described by its headings: which way it is going at each of a few places from the spine (0) to the edge.
// Lying on the right-hand pile it heads 0 all along, lying on the left-hand pile it heads PI. Because only headings are
// ever changed, and the places are found by walking along them, it keeps its length whatever is done to it.

const K = 12                       // places with a heading of their own, besides the one at the spine
const N = K + 1
const J = 36                       // pieces it is weighed in
const DS = 1 / J
export const STEP = 1 / 240        // one step of time
const PI = Math.PI

// Paper gives and floats; card is stiff and heavy, and pushes the air out from under it as it comes down.
const PAPER = { bend: 0.55, slack: 0.035, weight: 15, air: 2.6, gust: 2.1, skin: 0.35, cushion: 1.5, floor: 30000, thud: 160, spine: 0.012 }
const CARD = { bend: 26, slack: 0.6, weight: 11, air: 0.5, gust: 0.16, skin: 0.1, cushion: 1.6, floor: 60000, thud: 260, spine: 0.02 }

// How much each heading counts at each piece: the two nearest share it.
const KNOT = new Uint8Array(J), PART = new Float64Array(J)
for (let j = 0; j < J; j++) { const u = ((j + 0.5) / J) * K; KNOT[j] = Math.min(K - 1, Math.floor(u)); PART[j] = u - KNOT[j] }

// Working room, shared: only one leaf is worked out at a time.
const Jx = new Float64Array(J * N), Jz = new Float64Array(J * N), sx = new Float64Array(N), sz = new Float64Array(N)
const A = new Float64Array(N * N), b = new Float64Array(N), th = new Float64Array(J), om = new Float64Array(J)
const px = new Float64Array(J), pz = new Float64Array(J)

export function createLeaf({ card = false, over = false } = {}) {
  const m = card ? CARD : PAPER
  const me = {
    card,
    q: new Float64Array(N).fill(over ? PI : 0),   // the headings
    w: new Float64Array(N),                       // and how fast they change
    hand: null,        // what holds its outer edge: { x, z, vx, vz, grip }
    curl: 0,           // how far a thumb under the corner has rolled it up (radians, all told)
    side: over ? -1 : 1,   // which pile the thumb lifts it from
    push: null,        // what other leaves press on it: { n: Float64Array(J), k: Float64Array(J) }
    x: new Float64Array(J), z: new Float64Array(J),   // where its pieces are
    // Its outer edge.
    get tx() { return me.x[J - 1] }, get tz() { return me.z[J - 1] },
    vx: 0, vz: 0,
    top: 0,            // how high its highest piece is
    pace: 0,           // its fastest piece
  }

  // Forward by one step. The stiff things (bending, the pile, the hand, the air close to the page) are worked out for
  // the end of the step, not its beginning, so nothing can shake itself apart however stiff it is.
  me.step = (h = STEP) => {
    const { q, w } = me
    A.fill(0); b.fill(0); sx.fill(0); sz.fill(0)
    let x = 0, z = 0, cx = 0, cz = 0
    for (let j = 0; j < J; j++) {
      const k = KNOT[j], f = PART[j], t = q[k] * (1 - f) + q[k + 1] * f, o = w[k] * (1 - f) + w[k + 1] * f
      const c = Math.cos(t) * DS, s = Math.sin(t) * DS
      // To the middle of the piece, then on to its end.
      const at = j * N
      for (let i = 0; i < N; i++) { Jx[at + i] = sx[i]; Jz[at + i] = sz[i] }
      Jx[at + k] -= s * (1 - f) / 2; Jx[at + k + 1] -= s * f / 2; Jz[at + k] += c * (1 - f) / 2; Jz[at + k + 1] += c * f / 2
      sx[k] -= s * (1 - f); sx[k + 1] -= s * f; sz[k] += c * (1 - f); sz[k + 1] += c * f
      px[j] = x + c / 2; pz[j] = z + s / 2
      const ax = cx - c * o * o / 2, az = cz - s * o * o / 2
      cx -= c * o * o; cz -= s * o * o; x += c; z += s
      th[j] = t; om[j] = o
      // How fast this piece moves, and how much of that is against the air (across the paper).
      let vx = 0, vz = 0
      for (let i = 0; i <= k + 1; i++) { vx += Jx[at + i] * w[i]; vz += Jz[at + i] * w[i] }
      const nx = -Math.sin(t), nz = Math.cos(t), vn = vx * nx + vz * nz
      const drag = m.air + m.gust * Math.abs(vn)
      // The air under a page has to get out from between it and the pile: the closer, the harder it is to press down.
      const low = Math.max(0, pz[j]), hush = vz < 0 ? m.cushion * Math.min(40, 0.05 / (low + 0.004)) : 0
      let kn = 0, fn = 0
      if (me.push) { kn = me.push.k[j]; fn = me.push.n[j] }
      let kz = 0, dz = hush, fz = -m.weight
      if (pz[j] < 0) { kz = m.floor; fz += m.floor * -pz[j]; dz += m.thud }
      const last = k + 1
      for (let i = 0; i <= last; i++) {
        const xi = Jx[at + i], zi = Jz[at + i], ni = xi * nx + zi * nz, ti = xi * nz - zi * nx
        b[i] += DS * (xi * -ax + zi * (fz - az) + ni * fn)
        for (let l = 0; l <= i; l++) {
          const xl = Jx[at + l], zl = Jz[at + l], nl = xl * nx + zl * nz, tl = xl * nz - zl * nx
          // Its mass, and what grows with speed (h) and with place (h h) in this step.
          A[i * N + l] += DS * (xi * xl + zi * zl + h * (drag * ni * nl + m.skin * ti * tl + dz * zi * zl) + h * h * (kz * zi * zl + kn * ni * nl))
        }
      }
      me.x[j] = px[j]; me.z[j] = pz[j]
    }
    // What is asked of each heading so far is a force; the mass already moving is added below.
    // The hand holds the outer edge.
    if (me.hand) {
      const { grip = 900 } = me.hand, hold = 2 * Math.sqrt(grip) * 0.9, at = (J - 1) * N
      let vx = 0, vz = 0
      for (let i = 0; i < N; i++) { vx += Jx[at + i] * w[i]; vz += Jz[at + i] * w[i] }
      const fx = grip * (me.hand.x - px[J - 1]) + hold * (me.hand.vx || 0), fz = grip * (me.hand.z - pz[J - 1]) + hold * (me.hand.vz || 0)
      for (let i = 0; i < N; i++) {
        b[i] += Jx[at + i] * fx + Jz[at + i] * fz
        for (let l = 0; l <= i; l++) A[i * N + l] += (h * hold + h * h * grip) * (Jx[at + i] * Jx[at + l] + Jz[at + i] * Jz[at + l])
      }
    }
    // It wants to lie as it was made: flat, or rolled up at the outer part where a thumb is under it.
    const B = m.bend * K, D = m.slack * K
    for (let k = 0; k < K; k++) {
      const u = (k + 0.5) / K, roll = me.curl ? me.side * me.curl * thumb(u) / K : 0
      const e = q[k + 1] - q[k] - roll, f = -B * e
      b[k + 1] += f; b[k] -= f
      const s = h * D + h * h * B
      A[k * N + k] += s; A[(k + 1) * N + k + 1] += s; A[(k + 1) * N + k] -= s
    }
    // The binding: a little friction, so it does not flap about the spine.
    A[0] += h * m.spine
    // M w + h F, with M w taken from the masses alone.
    const Mw = massTimes(w)
    for (let i = 0; i < N; i++) b[i] = Mw[i] + h * b[i]
    solve(w)
    let top = 0, pace = 0
    for (let i = 0; i < N; i++) { q[i] += h * w[i]; pace = Math.max(pace, Math.abs(w[i])) }
    for (let j = 0; j < J; j++) top = Math.max(top, pz[j])
    let vx = 0, vz = 0
    const at = (J - 1) * N
    for (let i = 0; i < N; i++) { vx += Jx[at + i] * w[i]; vz += Jz[at + i] * w[i] }
    me.vx = vx; me.vz = vz; me.top = top; me.pace = pace
  }

  // Lying flat on one of the piles.
  me.lie = (left) => { me.q.fill(left ? PI : 0); me.w.fill(0); me.top = 0; me.pace = 0; for (let j = 0; j < J; j++) { me.x[j] = (left ? -1 : 1) * (j + 0.5) * DS; me.z[j] = 0 } }
  // The heading at a place between the spine (0) and the outer edge (1), as one smooth curve through the places.
  me.at = (u) => {
    const f = Math.min(1, Math.max(0, u)) * K, k = Math.min(K - 1, Math.floor(f)), t = f - k, q = me.q
    const a = q[Math.max(0, k - 1)], c = q[k], d = q[k + 1], e = q[Math.min(K, k + 2)]
    return c + 0.5 * t * (d - a + t * (2 * a - 5 * c + 4 * d - e + t * (3 * (c - d) + e - a)))
  }
  me.lie(over)
  return me
}

// A hand that carries a leaf over by its outer edge (way 1: from the right-hand pile to the left, -1: back) and lets it
// go. It takes the edge from wherever it is, at whatever speed it has, so a leaf can be sent on, or called back, at any
// moment. Held nearer the spine than the paper is long, the paper bows. No two turns are quite alike.
// Paper it lets go of once it is past the top: that floats down by itself. A cover would drop like a board, so the hand
// stays under it, goes slower and slower, and lays it down: it lets go a finger's breadth above what it comes to lie on.
export function carry(leaf, way, { speed = 1 } = {}) {
  const some = (much) => 1 + (Math.random() - 0.5) * 2 * much
  const card = leaf.card, cruise = (card ? 2.9 : 4.6) * speed * some(0.05), push = (card ? 6 : 17) * speed * some(0.08)
  const bow = card ? 0.004 : 0.2 * some(0.14), go = card ? PI * 0.985 : PI * 0.63 * some(0.03)
  let turn = Math.atan2(Math.max(0, leaf.tz), leaf.tx), r = Math.hypot(leaf.tx, leaf.tz)
  let v = (leaf.vz * Math.cos(turn) - leaf.vx * Math.sin(turn)) / Math.max(0.3, r)
  leaf.hand = { x: leaf.tx, z: leaf.tz, vx: leaf.vx, vz: leaf.vz, grip: card ? 1500 : 700 }
  return (h) => {
    // How fast it may still go and be nearly still when it lies down (card only).
    const left = Math.max(0, way > 0 ? go - turn : turn - (PI - go)), most = card ? Math.min(cruise, speed * Math.sqrt(0.36 + 5.6 * left)) : cruise
    const dv = way * most - v
    // A cover flung over by a quick finger is caught: what it has too much of is gone in a twentieth of a second.
    if (card && dv * way < 0) v += dv * (1 - Math.exp(-h / 0.05))
    else v += Math.sign(dv) * Math.min(Math.abs(dv), push * h)
    turn += v * h
    if (way > 0 ? turn >= go : turn <= PI - go) { leaf.hand = null; return true }
    const at = Math.max(0, Math.min(PI, turn)), want = 0.985 - bow * Math.sin(at) ** 1.3
    const was = r
    r += (want - r) * Math.min(1, h * 9)
    const hand = leaf.hand
    hand.x = r * Math.cos(turn); hand.z = Math.max(0, r * Math.sin(turn))
    hand.vx = -r * v * Math.sin(turn) + (r - was) / h * Math.cos(turn); hand.vz = r * v * Math.cos(turn) + (r - was) / h * Math.sin(turn)
    return false
  }
}

// Where a hand has to be for the outer edge to be seen, from above, at x: low at either side, high over the spine.
export const height = (x, card) => { const e = Math.max(0, 1 - x * x); return card ? Math.sqrt(e) : 0.8 * e ** 0.75 }

// Where a thumb rolls the paper: in one soft bend a little way in from the outer edge. What is beyond it folds back and
// shows its other side.
const thumb = (u) => u > 0.72 && u < 1 ? 7.143 * Math.sin((u - 0.72) / 0.28 * PI) ** 2 : 0

// The whole sheet from the strip. A page taken by its bottom corner does not rise evenly from top to foot: the corner
// goes first and the head of the page follows. It still may not stretch, so it is bent as a cone is: along straight
// lines that all run to one point on the spine's own line, below the foot. "fan" is how much of a cone it is (0: the
// lines are level with the spine and the page rises evenly; 0.8: only the corner comes up). Every such line keeps its
// length and its distance from the next, so the page keeps its size, whatever the strip does.
// tall: the page's height, in pages. long: how far from the spine it is still wanted (a bookmark stands past the edge).
const M = 72
export function drape(leaf, fan, tall, long = 1) {
  const far = 1 / Math.max(0.002, fan), full = Math.atan(long / far), d = full / M
  const g = new Float64Array((M + 1) * 6)     // for each line: which way it runs, and which way is up from the paper there
  let a = leaf.at(0)
  let gx = 0, gy = 1, gz = 0, tx = Math.cos(a), ty = 0, tz = Math.sin(a), ux = -Math.sin(a), uy = 0, uz = Math.cos(a)
  const cd = Math.cos(d), sd = Math.sin(d)
  for (let m = 0; m <= M; m++) {
    g.set([gx, gy, gz, ux, uy, uz], m * 6)
    // On to the next line, half the turn before the step and half after it.
    const next = leaf.at(far * Math.tan(Math.min(full, (m + 1) * d))), half = (next - a) / 2, c = Math.cos(half), s = Math.sin(half)
    let nx = tx * c + ux * s, ny = ty * c + uy * s, nz = tz * c + uz * s
    ux = ux * c - tx * s; uy = uy * c - ty * s; uz = uz * c - tz * s
    tx = nx * cd - gx * sd; ty = ny * cd - gy * sd; tz = nz * cd - gz * sd
    gx = gx * cd + nx * sd; gy = gy * cd + ny * sd; gz = gz * cd + nz * sd
    nx = tx * c + ux * s; ny = ty * c + uy * s; nz = tz * c + uz * s
    ux = ux * c - tx * s; uy = uy * c - ty * s; uz = uz * c - tz * s
    tx = nx; ty = ny; tz = nz; a = next
  }
  // Where a point of the page is: x from the spine, y down from its head. out: x, y (down), z, and the paper's up there.
  const out = new Float64Array(6)
  return (x, y) => {
    const deep = far + tall - y, r = Math.hypot(x, deep), f = Math.min(M, Math.atan2(x, deep) / d), m = Math.min(M - 1, Math.floor(f)), t = f - m, i = m * 6
    // Between two lines, round the bend and not straight across it.
    const w0 = Math.sin((1 - t) * d) / sd, w1 = Math.sin(t * d) / sd
    out[0] = r * (g[i] * w0 + g[i + 6] * w1); out[1] = tall + far - r * (g[i + 1] * w0 + g[i + 7] * w1); out[2] = r * (g[i + 2] * w0 + g[i + 8] * w1)
    out[3] = g[i + 3] * (1 - t) + g[i + 9] * t; out[4] = g[i + 4] * (1 - t) + g[i + 10] * t; out[5] = g[i + 5] * (1 - t) + g[i + 11] * t
    return out
  }
}

const Mout = new Float64Array(N)
function massTimes(w) {
  Mout.fill(0)
  for (let j = 0; j < J; j++) {
    const at = j * N, n = KNOT[j] + 2
    let vx = 0, vz = 0
    for (let i = 0; i < n; i++) { vx += Jx[at + i] * w[i]; vz += Jz[at + i] * w[i] }
    for (let i = 0; i < n; i++) Mout[i] += DS * (Jx[at + i] * vx + Jz[at + i] * vz)
  }
  return Mout
}

// A w = b, A being symmetric (only its lower half is filled in).
function solve(out) {
  for (let i = 0; i < N; i++) A[i * N + i] += 1e-7
  for (let i = 0; i < N; i++) for (let j = 0; j <= i; j++) {
    let s = A[i * N + j]
    for (let k = 0; k < j; k++) s -= A[i * N + k] * A[j * N + k]
    A[i * N + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / A[j * N + j]
  }
  for (let i = 0; i < N; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * N + k] * out[k]; out[i] = s / A[i * N + i] }
  for (let i = N - 1; i >= 0; i--) { let s = out[i]; for (let k = i + 1; k < N; k++) s -= A[k * N + i] * out[k]; out[i] = s / A[i * N + i] }
}
