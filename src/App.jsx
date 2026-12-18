import { lazy, Suspense } from "react"
import { BrowserRouter as Router, Route, Routes } from "react-router-dom"
import Book from "./pages/Book"

// The admin page (change the book's contents) is fetched only when its address is opened. On the published site
// it shows nothing until the owner's passkey has answered.
const Admin = lazy(() => import("./admin/Admin"))

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/admin" element={<Suspense fallback={null}><Admin /></Suspense>} />
        {/* Every other address is the book, open at the spread the address names. */}
        <Route path="*" element={<Book />} />
      </Routes>
    </Router>
  )
}
