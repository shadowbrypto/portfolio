// The paper: its styles, the two inks, and the pen.
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches

// Put the paper's styles on the page while a paper page is shown, and take them off after.
// The sheet is smooth and the desk is kraft: that pairing is fixed.
export function layPaper(...sheets) {
  const root = document.documentElement
  const tags = sheets.map((css) => { const tag = document.createElement("style"); tag.dataset.paper = ""; tag.textContent = css; document.head.append(tag); return tag })
  root.dataset.paper = "smooth"; root.dataset.ground = "kraft"
  return () => { tags.forEach((tag) => tag.remove()); delete root.dataset.paper; delete root.dataset.ground }
}

// The pen: a nib for a pointer where there is a mouse, a finger that writes where there is not. Started once, kept for the whole visit.
export function takeUpPen() {
  import("./nib.js").then((nib) => nib.startCursor()).catch(() => {})
}
