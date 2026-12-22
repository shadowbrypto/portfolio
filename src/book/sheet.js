// The turning pages of the book on a phone: how it lies under the lamp (stage.js draws it), and how one of its pages is
// photographed. It is bound across the middle, so a leaf runs down the screen from the binding, and up it once turned.
import { drape } from "./leaf"
import { shoot } from "./shot"
import { createStage } from "./stage"

const COLS = 24, ROWS = 56
const PH = 600, ROOM = 48     // a page's height, and the room past its far edge, where its bookmark is
const LONG = (PH + ROOM) / PH
// The eye is very far above the book: the page is as wide as the screen, and a leaf in the air stays exactly the width
// of the book it is bound into.
const EYE = 60000

// The page as it lies, with its bookmark: a lower page has it past its foot; an upper page past its head, from behind.
const dress = `
  .snap .pad { position: relative; inset: auto; overflow: visible; }
  .snap .pad-book { position: relative; left: 0; top: 0; margin: 0; height: ${PH + ROOM}px; transform: none; }
  .snap .face { top: var(--room, 0px) !important; transform: none !important; visibility: visible !important; box-shadow: none !important; will-change: auto !important; }
  .snap .pad-mark { visibility: visible !important; }`

// pages: { face(side, i), written as large as it will be; mark(i); size() and prints(): what the whole book is enlarged by }. where(): how the book lies on the glass now, in screen pixels: { W, H: the glass;
// s: a book pixel; left, width: the book; bind: the binding; pw: a page's width in book pixels }.
export function createSheets(host, pages, where, { onLost } = {}) {
  const canvas = document.createElement("canvas")
  canvas.className = "pad-sheet"
  host.append(canvas)

  // Photographs are as sharp as the screen shows the page, no sharper.
  const sharp = () => Math.min(2, Math.max(1, Math.ceil(where().s * devicePixelRatio * 4) / 4))
  function copy(i, back) {
    const face = pages.face(back ? "verso" : "recto", i), mark = pages.mark(i), { pw } = where()
    const pad = document.createElement("div"), shell = document.createElement("div"), page = face.cloneNode(true)
    pad.className = "pad"; pad.dataset.sharp = sharp()
    shell.className = "pad-book"
    shell.style.cssText = `--pw: ${pw}px; width: ${pw}px; --corner: 5px; --room: ${back ? ROOM : 0}px; --m: ${pages.size()}; --tz: ${pages.prints()}`
    page.classList.remove("near"); page.classList.add("lies"); page.inert = false
    if (face.parentElement.classList.contains("cover")) { const cover = document.createElement("div"); cover.className = face.parentElement.className; cover.append(page); shell.append(cover) } else shell.append(page)
    if (mark) {
      const tag = mark.cloneNode(true)
      tag.className = `pad-mark ${back ? "turned" : "open"}`; tag.style.top = `${back ? 0 : PH - 36}px`
      tag.firstChild.removeAttribute("aria-current")
      shell.append(tag)
    }
    pad.append(shell)
    return pad
  }

  function view(look) {
    const { W, H, s, left, width, bind } = where(), eye = EYE * s, span = PH * s
    look(W, H, left + width / 2, bind, eye, eye - 2000, eye + 2000)
    return { s, x: left + width / 2, y: bind, left, span, tall: width, reach: Math.max(width, span * 2) * 0.8 }
  }
  // A leaf runs from the binding (x of leaf.js) down the screen. The corner that goes first is the one on the finger's
  // side: the right-hand one, or, with "fan" below nothing, the left.
  function shape(me, { s, y, left, span, tall }, pos, nor) {
    const across = tall / span, right = me.fan >= 0, at = drape(me.leaf, Math.abs(me.fan), across, LONG)
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
      const v = (j * (COLS + 1) + i) * 3, a = (i / COLS) * across, o = at((j / ROWS) * LONG, right ? a : across - a)
      pos[v] = left + (right ? o[1] : across - o[1]) * span; pos[v + 1] = -(y + o[0] * span); pos[v + 2] = me.z * s + Math.max(0, o[2]) * span
      nor[v] = right ? -o[4] : o[4]; nor[v + 1] = -o[3]; nor[v + 2] = o[5]
    }
    const o = at(1, across)
    me.corner.x = o[0]; me.corner.y = o[1]; me.corner.z = Math.max(0, o[2])
  }
  const beds = ({ s, x, y, span, tall }, piles) => ({
    upper: { x, y: y - span / 2, w: tall, h: span, z: piles.upper == null ? null : piles.upper * s },
    lower: { x, y: y + span / 2, w: tall, h: span, z: piles.lower == null ? null : piles.lower * s },
    desk: { x, y, w: tall * 1.4, h: span * 3.4, z: 0, desk: true },
  })
  return createStage(canvas, {
    cols: COLS, rows: ROWS, lamp: [-0.12, 0.4, 0.86], axis: "y", from: `(1.0 - vUv.y) * ${LONG.toFixed(4)}`, turned: "vec2(vUv.x, 1.0 - vUv.y)",
    // On the lower page the edge of the upper one lies over the first few pixels.
    fold: "(1.0 - smoothstep(0.0, 0.012, from)) * 0.42 * (1.0 - over)",
    // Never more pixels than the phone can fill at its own rate.
    ratio: (W, H) => Math.min(devicePixelRatio, 3, Math.sqrt(9e6 / Math.max(1, W * H))),
    thrifty: true, skins: 8, view, shape, beds, copy,
    shoot: (shell) => shoot(shell, { width: where().pw, height: PH + ROOM, k: +shell.dataset.sharp, dress }),
  }, { onLost })
}
