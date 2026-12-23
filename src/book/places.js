// Every opening of the book, in order: what it is called, and its address. The same for the book on the desk and the
// book on a phone. An opening is counted by how many leaves have been turned.
// The blank pages have no address of their own (they keep Coffee's), and the book shut on its back is shut: "/".
export const PLACES = [
  { path: "/", name: "", said: "closed" },
  { path: "/about", name: "About Me" },
  { path: "/work", name: "Work" },
  { path: "/photos", name: "Photos" },
  { path: "/coffee", name: "Coffee" },
  { path: "/coffee", name: "", said: "blank pages" },
  { path: "/last-page", name: "The last page", said: "the last page" },
  { path: "/", name: "", said: "closed" },
]
export const placeOf = (turned) => PLACES[Math.min(turned, PLACES.length - 1)]
// Where an address opens the book. It may be typed by hand, so capitals and a slash at the end are let pass; one that
// is nowhere in the book finds it shut.
export const turnedAt = (pathname) => {
  const asked = pathname.toLowerCase().replace(/\/+$/, "") || "/"
  return Math.max(0, PLACES.findIndex((p) => p.path === asked))
}
export const titleOf = (turned, whose) => (placeOf(turned).name ? `${placeOf(turned).name} · ${whose}` : whose)
