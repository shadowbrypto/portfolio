// A page photographed: the page's own HTML drawn into a picture, so that what turns is what was read.
// Everything the photograph needs has to travel inside it: styles, the hand font, textures, pictures.
const dataUrl = async (url) => {
  const blob = await (await fetch(url)).blob()
  return await new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(blob) })
}

let sheetCss
async function css() {
  let text = ""
  for (const sheet of document.styleSheets) {
    let rules
    try { rules = sheet.cssRules } catch { continue }
    const base = sheet.href || location.href
    for (const rule of rules) text += rule.cssText.replace(/url\("?([^")]+)"?\)/g, (all, u) => u.startsWith("data:") ? all : `url("${new URL(u, base).href}")`) + "\n"
  }
  const urls = [...new Set([...text.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]).filter((u) => !u.startsWith("data:")))]
  const got = await Promise.all(urls.map((u) => dataUrl(u).catch(() => "")))
  urls.forEach((u, k) => { text = text.split(`url("${u}")`).join(`url("${got[k]}")`) })
  return text + `
    .snap { position: relative; height: 648px; overflow: hidden; }
    .snap .pad { position: relative; inset: auto; overflow: visible; }
    .snap .pad-book { position: relative; left: 0; top: 0; margin: 0; height: 648px; transform: none; perspective: none; transition: none; }
    .snap .face { top: var(--room, 0px) !important; transform: none !important; visibility: visible !important; box-shadow: none !important; will-change: auto !important; }
    .snap .pad-mark { visibility: visible !important; }
    .snap * { animation: none !important; transition: none !important; }`
}

const pictures = new Map()
const kept = new WeakMap()

// The picture of one page (a .face of the phone book), `k` times the page's own size. Kept for as long as the
// page looks the same. The picture is a page and a bookmark's height tall (ROOM): a lower page has the room past
// its foot, where its bookmark hangs; an upper page has it past its head, where the bookmark is seen from behind.
export const ROOM = 48
export async function shoot(face, k = 2, mark = null) {
  sheetCss ||= css()
  const text = await sheetCss
  const book = face.closest(".pad-book"), pw = parseFloat(book.style.getPropertyValue("--pw")) || 480
  const body = getComputedStyle(document.body), root = document.documentElement
  const snap = document.createElement("div")
  snap.className = "snap"
  snap.dataset.paper = root.dataset.paper; snap.dataset.ground = root.dataset.ground
  snap.style.cssText = `width: ${pw}px; font-family: ${body.fontFamily}; font-size: ${body.fontSize}; line-height: ${body.lineHeight}; font-weight: ${body.fontWeight}; color: ${body.color}; margin: 0`
  const pad = document.createElement("div"), shell = document.createElement("div")
  pad.className = "pad"; shell.className = "pad-book"
  const upper = face.dataset.verso !== undefined
  shell.style.cssText = `--pw: ${pw}px; width: ${pw}px; --corner: 5px; --room: ${upper ? ROOM : 0}px; --m: ${book.style.getPropertyValue("--m") || 1}`
  const copy = face.cloneNode(true)
  copy.classList.remove("near"); copy.classList.add("lies")
  copy.inert = false
  // A page pulled up by the leaf beside it is photographed as it lies.
  copy.style.removeProperty("--tug"); if (!copy.getAttribute("style")) copy.removeAttribute("style")
  for (const el of copy.querySelectorAll("[id]")) el.removeAttribute("id")
  for (const img of copy.querySelectorAll("img")) {
    const src = img.currentSrc || img.src
    if (!pictures.has(src)) pictures.set(src, dataUrl(src))
    img.removeAttribute("loading"); img.removeAttribute("srcset"); img.setAttribute("src", await pictures.get(src))
  }
  if (face.parentElement.classList.contains("cover")) { const cover = document.createElement("div"); cover.className = face.parentElement.className; cover.append(copy); shell.append(cover) } else shell.append(copy)
  if (mark) {
    const tag = mark.cloneNode(true)
    tag.className = `pad-mark ${upper ? "turned" : "open"}`
    tag.style.top = `${upper ? 0 : 600 - 36}px`
    shell.append(tag)
  }
  const style = document.createElement("style")
  style.textContent = text
  pad.append(shell); snap.append(style, pad)
  const xml = new XMLSerializer().serializeToString(snap)
  const last = kept.get(face)
  if (last && last.xml === xml && last.k === k) return last.canvas
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${600 + ROOM}"><foreignObject width="${pw}" height="${600 + ROOM}">${xml}</foreignObject></svg>`
  const img = new Image()
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
  await img.decode()
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(pw * k); canvas.height = Math.round((600 + ROOM) * k)
  const ctx = canvas.getContext("2d")
  // Safari draws a photograph before the pictures inside it are ready: it is drawn until they are.
  for (let n = 0; n < 3; n++) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    if (n < 2) await new Promise((ok) => setTimeout(ok, 60))
  }
  ctx.getImageData(0, 0, 1, 1)   // throws where the browser will not let a photographed page be read back
  kept.set(face, { xml, k, canvas })
  return canvas
}
