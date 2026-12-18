import React from "react"
import ReactDOM from "react-dom/client"
import App from "./App"

// While the site is being edited (dev server), a saved content file reloads the book where it lies open. The
// admin page is left alone: it has its own copy of what was saved.
if (import.meta.hot) {
  import.meta.hot.on("content-changed", () => {
    if (location.pathname.startsWith("/admin")) return
    sessionStorage.setItem("book-keep", "1")
    location.reload()
  })
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
