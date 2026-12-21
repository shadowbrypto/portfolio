// The admin page's back end on this machine: a small service inside the dev server (`npm start`) that reads and
// writes the four content files and puts uploaded pictures in their folders. It needs no sign-in because it
// answers only this computer. The published site has its own back end, behind a passkey (remote.mjs).
import fs from "node:fs/promises"
import path from "node:path"

import { DOCUMENT_FOLDER, FILES, FOLDERS, checked, freeName, isPdf, isPicture, refuse } from "./rules.mjs"

const MOST = { json: 2 << 20, picture: 20 << 20 }
const KEPT = 30                                                  // earlier versions kept of each file

const body = (req, most) => new Promise((done, fail) => {
  const parts = []; let size = 0
  req.on("data", (c) => { size += c.length; if (size > most) { fail(Object.assign(new Error("That is too large."), { status: 413 })); req.destroy() } else parts.push(c) })
  req.on("end", () => done(Buffer.concat(parts))); req.on("error", fail)
})

export default function adminApi() {
  let root
  const content = (name) => path.join(root, "src/content", `${name}.json`)
  const read = async (name) => JSON.parse(await fs.readFile(content(name), "utf8"))

  async function save(name, text) {
    const value = checked(name, text)
    // The version being replaced is kept, so a wrong save can be taken back by hand.
    const dir = path.join(root, "admin/history")
    await fs.mkdir(dir, { recursive: true })
    await fs.copyFile(content(name), path.join(dir, `${name}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`)).catch(() => {})
    const old = (await fs.readdir(dir)).filter((f) => f.startsWith(`${name}-`)).sort()
    for (const f of old.slice(0, Math.max(0, old.length - KEPT))) await fs.rm(path.join(dir, f))
    // Written beside the file and moved into place, so a half-written file is never read.
    const tmp = content(name) + ".tmp"
    await fs.writeFile(tmp, JSON.stringify(value, null, 2) + "\n")
    await fs.rename(tmp, content(name))
    return value
  }

  // small: the little copy of a picture already kept (for the small prints and stamps), under <folder>/small/ with
  // the same name; it replaces an earlier one of that name.
  // doc: the CV, a PDF, kept in public/about/ and nowhere else.
  async function upload(folder, asked, bytes, small, doc) {
    if (doc) { if (folder !== DOCUMENT_FOLDER || small) throw refuse(400, "A PDF is kept only as the CV."); if (!isPdf(bytes)) throw refuse(400, "The CV must be a PDF.") }
    else if (!isPicture(bytes)) throw refuse(400, "Pictures must be JPEG, PNG or WebP.")
    const dir = path.join(root, "public", folder, small ? "small" : "")
    await fs.mkdir(dir, { recursive: true })
    const name = await freeName(asked, (n) => !small && fs.stat(path.join(dir, n)).then(() => true, () => false), doc)
    await fs.writeFile(path.join(dir, name), bytes)
    return name
  }

  return {
    name: "admin-api",
    apply: "serve",
    configResolved(config) { root = config.root },
    // A saved content file reloads the book in any open tab, but not the admin page itself (see src/main.jsx).
    handleHotUpdate({ file, server }) {
      if (file.startsWith(path.join(root, "src/content") + path.sep) && file.endsWith(".json")) { server.ws.send({ type: "custom", event: "content-changed" }); return [] }
    },
    configureServer(server) {
      server.middlewares.use("/__admin", async (req, res) => {
        const send = (status, value) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(value)) }
        try {
          // Only this machine's own admin page may ask: the request must come from the page (a header another
          // site cannot send without being let in) and be addressed to this computer.
          const host = (req.headers.host || "").replace(/:\d+$/, "")
          if (!["localhost", "127.0.0.1", "[::1]"].includes(host) || req.headers["x-admin"] !== "1") throw refuse(403, "Not allowed.")
          const url = new URL(req.url, "http://localhost"), [, what, name] = url.pathname.split("/")
          if (what === "session" && req.method === "GET") return send(200, { signedIn: true, local: true })
          if (what === "content" && !name && req.method === "GET") {
            const all = {}; for (const f of FILES) all[f] = await read(f)
            return send(200, all)
          }
          if (what === "content" && FILES.includes(name) && req.method === "PUT") return send(200, await save(name, (await body(req, MOST.json)).toString("utf8")))
          if (what === "upload" && FOLDERS.includes(name) && req.method === "POST") return send(200, { name: await upload(name, url.searchParams.get("name") || "picture.jpg", await body(req, MOST.picture), url.searchParams.has("small"), url.searchParams.has("doc")) })
          throw refuse(404, "No such thing.")
        } catch (err) { send(err.status || 500, { error: err.message || "Something went wrong." }) }
      })
    },
  }
}
