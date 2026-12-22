// A page photographed: its own HTML drawn into a picture, so that what turns is what was read.
// Everything a photograph needs has to travel inside it: styles, the hand font, textures, pictures. A photograph takes
// only the files its own page uses, and each of them once.
const dataUrl = async (url) => {
  const blob = await (await fetch(url)).blob()
  return await new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(blob) })
}
const files = new Map()
const file = (url) => { if (!files.has(url)) files.set(url, dataUrl(url).catch(() => "")); return files.get(url) }

// The styles on the page, once: their text, with each file in them replaced by a name (--file-0, --file-1 ...), and for
// each file the rules that use it. Pointers are left out: they are not in the picture.
let read
async function styles() {
  let text = "", fonts = ""
  const uses = []   // { url, rules: [selector] }
  const name = (url, selector) => {
    let k = uses.findIndex((f) => f.url === url)
    if (k < 0) k = uses.push({ url, rules: [] }) - 1
    uses[k].rules.push(selector)
    return `var(--file-${k})`
  }
  for (const sheet of document.styleSheets) {
    let rules
    try { rules = sheet.cssRules } catch { continue }
    const base = sheet.href || location.href
    for (const rule of rules) {
      const css = rule.cssText.replace(/cursor:\s*(?:url\("[^"]*"\)[^;}]*|[^;}]*);?/g, "")
      const parts = css.split(/url\("?([^")]+)"?\)/)
      if (parts.length === 1) { text += css + "\n"; continue }
      let out = ""
      for (let k = 0; k < parts.length; k++) {
        if (k % 2 === 0) out += parts[k]
        else if (parts[k].startsWith("data:")) out += `url("${parts[k]}")`
        else if (rule.type === CSSRule.FONT_FACE_RULE) out += `url("${await file(new URL(parts[k], base).href)}")`
        else out += name(new URL(parts[k], base).href, (rule.selectorText || "*").replace(/::?(before|after|hover|focus-visible|active)/g, ""))
      }
      if (rule.type === CSSRule.FONT_FACE_RULE) fonts += out + "\n"; else text += out + "\n"
    }
  }
  return { text: fonts + text, uses }
}

// Safari hands over a photograph before the pictures inside it are ready: there it is drawn until they are.
const slow = /apple/i.test(navigator.vendor)
let known = false

// The photograph of `shell`, a copy of a page with whatever is round it, `width` by `height` and `k` times its own
// size. dress: styles of its own, laid on last. name: what the snap is called, for those styles.
export async function shoot(shell, { width, height, k = 2, dress = "", name = "" }) {
  const { text, uses } = await (read ||= styles())
  const body = getComputedStyle(document.body), root = document.documentElement
  const snap = document.createElement("div")
  snap.className = `snap ${name}`
  snap.dataset.paper = root.dataset.paper; snap.dataset.ground = root.dataset.ground
  snap.style.cssText = `position: relative; width: ${width}px; height: ${height}px; overflow: hidden; font-family: ${body.fontFamily}; font-size: ${body.fontSize}; line-height: ${body.lineHeight}; font-weight: ${body.fontWeight}; color: ${body.color}; margin: 0`
  snap.append(shell)
  for (const el of shell.querySelectorAll("[id]")) el.removeAttribute("id")
  for (const img of shell.querySelectorAll("img")) {
    const src = new URL(img.currentSrc || img.getAttribute("src") || "", location.href).href
    img.removeAttribute("loading"); img.removeAttribute("srcset"); img.setAttribute("src", await file(src))
  }
  // The files its page uses. The desk is not in the picture, so its paper is not either.
  let own = ""
  for (const [n, { url, rules }] of uses.entries()) {
    if (rules.some((q) => { try { return !/data-ground/.test(q) && (snap.matches(q) || snap.querySelector(q)) } catch { return true } })) own += `--file-${n}: url("${await file(url)}"); `
  }
  const style = document.createElement("style")
  style.textContent = `${text}\n.snap { ${own}}\n.snap * { animation: none !important; transition: none !important; }\n${dress}`
  snap.prepend(style)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="${width}" height="${height}">${new XMLSerializer().serializeToString(snap)}</foreignObject></svg>`
  const img = new Image()
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
  await img.decode()
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(width * k); canvas.height = Math.round(height * k)
  const ctx = canvas.getContext("2d")
  for (let n = slow ? 3 : 1; n; n--) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    if (n > 1) await new Promise((done) => setTimeout(done, 60))
  }
  // Throws where the browser will not let a photographed page be read back. Once is enough to know: reading holds up the page.
  if (slow || !known) { ctx.getImageData(0, 0, 1, 1); known = true }
  return canvas
}
