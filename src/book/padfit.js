// How large the book on a phone is, and how large what is written on each of its pages. The whole open book is always on
// the screen, so its height sets the scale; its pages are then made as wide as the screen. Every page is written as large
// as it will hold, whatever the screen's shape: that is found by trying, for a page at a time and only when it is needed.
const PH = 600

export function createFit(el, host) {
  const me = { W: 0, H: 0, s: 0.6, pw: 480, y: 0, m: 1, tz: 1 }
  let fitted = new WeakSet()    // the pages that have been tried at this size

  // Safari measures an enlarged thing in its own enlarged pixels; other browsers measure it as it is seen.
  const probe = document.createElement("div")
  probe.style.cssText = "position: absolute; width: 10px; height: 10px; zoom: 2; visibility: hidden"
  el.append(probe)
  const own = probe.getBoundingClientRect().width < 15 * (el.getBoundingClientRect().width / el.offsetWidth)
  probe.remove()

  // The book on this screen. True if it is not the size it was.
  me.size = (again) => {
    const W = host.clientWidth, H = host.clientHeight
    if (!again && W === me.W && H === me.H) return false
    // Room for a bookmark past the head and past the foot.
    const s = Math.min((W - 8) / 480, (H - 8) / 1300), pw = +Math.max(480, Math.min(780, (W - 8) / s)).toFixed(1)
    Object.assign(me, { W, H, s, pw, y: Math.max(4, (H - 1300 * s) / 2) + 50 * s, m: Math.max(0.8, Math.min(1.3, pw / PH)) })
    el.style.setProperty("--pw", `${pw}px`); el.style.setProperty("--m", me.m.toFixed(4)); el.style.setProperty("--tap", `${(44 / s).toFixed(1)}px`); el.style.top = `${me.y.toFixed(1)}px`
    fitted = new WeakSet()
    return true
  }

  // The largest of the sizes from "most" down to "least" that fits.
  const largest = (most, least, set, fits) => {
    let low = 0, high = Math.round((most - least) / 0.05)
    const at = (n) => +(least + n * 0.05).toFixed(2)
    while (low < high) { const mid = Math.ceil((low + high) / 2); set(at(mid)); if (fits(at(mid))) low = mid; else high = mid - 1 }
    set(at(low))
    return at(low)
  }
  // A page: everything on it inside its edges, nothing under the slips at its foot or under its bookmark's fold. Where
  // the words change (another photograph, another coffee) it is tried with the longest there are (data-most), so what is
  // picked later is written as large and still fits.
  me.page = (page) => {
    if (fitted.has(page) || !page.classList.contains("paper") || !page.firstElementChild) return
    fitted.add(page)
    const box = page.getBoundingClientRect(), foot = box.bottom - box.height * 0.045, right = box.right - box.width * 0.02
    const sheet = page.querySelector(".prints")
    // The sheet of prints fills its page: the prints are as large as still leaves every row on it, clear of the
    // bookmark's fold.
    if (sheet) { me.tz = largest(1.5, 0.6, (z) => el.style.setProperty("--tz", z.toFixed(2)), () => sheet.getBoundingClientRect().height * (own ? me.m : 1) <= box.height * 0.83); return }
    const parts = [...page.querySelectorAll("*")].filter((part) => !part.closest(".full, .tape, svg, [hidden]"))
    const slips = page.querySelector(".slips"), mark = page.dataset.recto && el.querySelector(`.pad-mark[data-at="${page.dataset.recto}"]`)
    const fold = mark && { ...((r) => ({ left: r.left, right: r.right }))(mark.getBoundingClientRect()), top: box.bottom - box.height * 0.07 }
    const things = parts.filter((part) => !part.firstElementChild || part.matches(".lie"))
    const now = [...page.querySelectorAll("[data-most]")].map((part) => [part, part.textContent])
    for (const [part] of now) part.textContent = part.dataset.most
    largest(1.6, 0.8, (m) => page.style.setProperty("--m", m.toFixed(2)), (m) => {
      const f = own ? m : 1
      for (const part of parts) { const r = part.getBoundingClientRect(); if (r.width && (r.right * f > right || r.bottom * f > foot)) return false }
      if (slips && slips.previousElementSibling.getBoundingClientRect().bottom > slips.getBoundingClientRect().top - box.height * 0.02 / f) return false
      return !fold || !things.some((part) => { const r = part.getBoundingClientRect(); return r.width && r.bottom * f > fold.top && r.right * f > fold.left && r.left * f < fold.right })
    })
    for (const [part, text] of now) part.textContent = text
  }
  return me
}
