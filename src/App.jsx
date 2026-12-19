import { lazy, Suspense } from "react"
import { BrowserRouter as Router, Route, Routes } from "react-router-dom"
import { useSyncExternalStore } from "react"
import Book from "./pages/Book"
import Pad from "./pages/Pad"

// On a phone the book is bound across the middle (Pad); on anything wider it lies on the desk.
const narrow = matchMedia("(max-width: 700px)")
const watch = (tell) => { narrow.addEventListener("change", tell); return () => narrow.removeEventListener("change", tell) }
function Reader() {
  const phone = useSyncExternalStore(watch, () => narrow.matches)
  return phone ? <Pad /> : <Book />
}

// The admin page (change the book's contents) is fetched only when its address is opened. On the published site
// it shows nothing until the owner's passkey has answered.
const Admin = lazy(() => import("./admin/Admin"))
// A trial of the phone book's page turn, kept at its own address so it can be held against the published one.
const Lab = lazy(() => import("./lab/Lab"))
// Pages of ideas to choose from: on the dev server only, never in the published site.
const InsideIdeas = import.meta.env.DEV ? lazy(() => import("./pages/InsideIdeas")) : null

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/admin" element={<Suspense fallback={null}><Admin /></Suspense>} />
        <Route path="/lab" element={<Suspense fallback={null}><Lab /></Suspense>} />
        {InsideIdeas && <Route path="/inside-ideas" element={<Suspense fallback={null}><InsideIdeas /></Suspense>} />}
        {/* Every other address is the book, open at the spread the address names. */}
        <Route path="*" element={<Reader />} />
      </Routes>
    </Router>
  )
}
