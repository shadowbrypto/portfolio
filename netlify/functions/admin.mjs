// The admin page's back end, as the host runs it (see admin/remote.mjs for what it does and how it is kept shut).
// The passkeys' public halves are kept in the host's own store; the secrets are the site's environment variables.
import { getStore } from "@netlify/blobs"
import { createAdmin } from "../../admin/remote.mjs"

export default async function admin(request) {
  const blobs = getStore({ name: "admin", consistency: "strong" })
  const store = { get: (key) => blobs.get(key, { type: "json" }), set: (key, value) => blobs.setJSON(key, value) }
  return createAdmin({ env: process.env, store })(request)
}

export const config = { path: "/__admin/*" }
