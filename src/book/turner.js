// The turning pages of the book on the desk: how it lies under the lamp (stage.js draws it), and how one of its pages is
// photographed. If any step fails, the book falls back to its CSS strips.
import { drape } from "./leaf"
import { shoot } from "./shot"
import { createStage } from "./stage"

const COLS = 56, ROWS = 26
const PW = 480, PH = 600, TOP = 110     // a page, and the room above it for a bookmark
const DEPTH = 3600                       // the CSS perspective of the desk

// The page as it lies in its leaf, bookmark and all.
const dress = () => `
    .snap { --corner: ${getComputedStyle(document.querySelector(".book")).getPropertyValue("--corner").trim() || "5px"}; }
    .snap .leaf { left: 0 !important; top: ${TOP}px !important; transform: none !important; }
    .snap .face { transform: none !important; backface-visibility: visible !important; -webkit-backface-visibility: visible !important; }
    .snap .mark { z-index: 2; transform: none !important; }
    .snap .mark span + span { display: none; }
    .snap.back .mark { right: auto; left: var(--at); }
    .snap.back .mark span:first-child i { background: var(--art) center top / 84px 42.5px no-repeat, var(--art) center -8px / 176px 89px no-repeat var(--paper); }
    .snap.back .mark span:first-child i::after { display: block; top: 42px; height: 42.5px; background: var(--art) center top / 84px 42.5px no-repeat; scale: 1 -1; transform-origin: 50% 0; translate: 0 42.5px; }
    /* Seen from behind, the page covers its bookmark: only what stands above the top edge shows. */
    .snap.back .mark span:first-child i { inset: 0 0 12px 0; clip-path: var(--tri); }
    .snap.back .mark span:first-child::before { inset: -1px -1px 12px -1px; clip-path: var(--tri-line); }`
function copy(leaf, back) {
  const shell = document.createElement("div")
  shell.className = "leaf" + (leaf.classList.contains("cover") ? " cover" : "") + (leaf.classList.contains("rear") ? " rear" : "")
  const mark = leaf.querySelector(":scope > .mark")
  if (mark) {
    const own = mark.cloneNode(true)
    own.removeAttribute("aria-current"); own.style.removeProperty("--deep")
    shell.append(own)
  }
  const face = leaf.querySelector(back ? ":scope > .verso" : ":scope > .recto").cloneNode(true)
  face.inert = false
  shell.append(face)
  return shell
}

export function createTurner(book, { onLost } = {}) {
  const canvas = document.createElement("canvas")
  canvas.className = "turner"
  canvas.style.cssText = "position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 2; pointer-events: none;"
  document.body.append(canvas)
  const fit = book.parentElement

  // The same eye the CSS uses: above the desk, at the perspective origin. at x, y: where the middle of the spine is.
  function view(look) {
    const [px, py] = getComputedStyle(fit.parentElement).perspectiveOrigin.split(" ").map(parseFloat)
    look(innerWidth, innerHeight, px, py, DEPTH, 400, DEPTH + 80)
    const s = parseFloat(fit.style.getPropertyValue("--s")) || 1
    const shift = new DOMMatrixReadOnly(getComputedStyle(book).transform).m41
    return { s, x: fit.offsetLeft + 480 + shift * s, y: fit.offsetTop + 300, span: PW * s, tall: PH * s, reach: PW * s * 1.3 }
  }
  function shape(me, { s, x, y }, pos, nor) {
    const at = drape(me.leaf, me.fan, PH / PW), w = PW * s, head = y - 300 * s
    for (let j = 0; j <= ROWS; j++) {
      const ly = (-TOP + (j / ROWS) * (PH + TOP)) / PW
      for (let i = 0; i <= COLS; i++) {
        const v = (j * (COLS + 1) + i) * 3, o = at(i / COLS, ly)
        pos[v] = x + o[0] * w; pos[v + 1] = -(head + o[1] * w); pos[v + 2] = me.z * s + Math.max(0, o[2]) * w
        nor[v] = o[3]; nor[v + 1] = o[4]; nor[v + 2] = o[5]
        // Its bottom outer corner, from the spine and from the page's head.
        if (i === COLS && j === ROWS) Object.assign(me.corner, { x: o[0], y: o[1], z: Math.max(0, o[2]) })
      }
    }
  }
  // piles: how high the pages lie on each side, in book pixels (null: none do).
  const beds = ({ s, x, y, span, tall }, piles) => ({
    left: { x: x - span / 2, y, w: span, h: tall, z: piles.left == null ? null : piles.left * s },
    right: { x: x + span / 2, y, w: span, h: tall, z: piles.right == null ? null : piles.right * s },
    desk: { x, y, w: span * 3.4, h: tall * 1.8, z: 0, desk: true },
  })
  return createStage(canvas, {
    cols: COLS, rows: ROWS, lamp: [-0.4, 0.16, 0.9], axis: "x", from: "vUv.x", turned: "vec2(1.0 - vUv.x, vUv.y)",
    ratio: () => Math.min(devicePixelRatio, 2), view, shape, beds, copy,
    shoot: (shell, back) => shoot(shell, { width: PW, height: PH + TOP, dress: dress(), name: back ? "back" : "" }),
  }, { onLost })
}
