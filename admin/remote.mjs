// The admin page's back end on the published site. Nobody is let in without the owner's passkey (Face ID, Touch
// ID or a security key); what is saved becomes a commit in the site's GitHub repository, and the host rebuilds
// the site from it. The same addresses as the local back end (server.mjs), so the page is the same in both.
//
// What keeps it shut:
//  - A passkey is the only way in. Its secret half never leaves the owner's device; only its public half is kept
//    here. The device must check who is holding it (face, finger or PIN) every time.
//  - A passkey can be added only with the setup code (ADMIN_SETUP_CODE). Take the code away and none can be added.
//  - Being signed in is a cookie the page's scripts cannot read, sent only to this site and only over HTTPS, signed
//    with SESSION_SECRET and good for twelve hours.
//  - Every request must come from the admin page on this site: another site cannot send the header it carries.
//  - The GitHub token stays on the host. It is never sent to the browser.
import { createHash, createHmac, timingSafeEqual } from "node:crypto"
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server"
import { DOCUMENT_FOLDER, FILES, FOLDERS, checked, freeName, isPdf, isPicture, refuse } from "./rules.mjs"

const HOURS = 12                    // how long a sign-in lasts
const MINUTES = 5                   // how long there is to answer the passkey prompt
const MOST = { json: 2 << 20, picture: 4 << 20, passkeys: 5 }

const same = (a, b) => timingSafeEqual(createHash("sha256").update(String(a)).digest(), createHash("sha256").update(String(b)).digest())

/*
  env:   ADMIN_ORIGIN or URL (the site's address), SESSION_SECRET, ADMIN_SETUP_CODE, GITHUB_TOKEN, GITHUB_REPO
         ("owner/name"), GITHUB_BRANCH (main unless said)
  store: { get(key), set(key, value) } for the passkeys' public halves
*/
export function createAdmin({ env, store, fetch: net = fetch, now = () => Date.now() }) {
  const origin = String(env.ADMIN_ORIGIN || env.URL || "").trim().replace(/\/+$/, "")
  const secret = String(env.SESSION_SECRET || "")
  const setup = String(env.ADMIN_SETUP_CODE || "")
  const repo = String(env.GITHUB_REPO || ""), token = String(env.GITHUB_TOKEN || ""), branch = String(env.GITHUB_BRANCH || "main")
  let site = null
  try { site = new URL(origin) } catch { /* not set */ }
  // HTTPS, except on this machine where it is tried out.
  const ready = !!site && site.origin === origin && (site.protocol === "https:" || site.hostname === "localhost") && secret.length >= 32
  const canSave = /^[\w.-]+\/[\w.-]+$/.test(repo) && token.length > 0
  const canAdd = setup.length >= 16
  const rpID = site?.hostname
  const https = site?.protocol === "https:"
  const COOKIE = { session: https ? "__Host-admin" : "admin", ask: https ? "__Host-admin-ask" : "admin-ask" }

  // ---- Signed notes kept in cookies: who is signed in, and the question a passkey was asked ----
  const mac = (text) => createHmac("sha256", secret).update(text).digest("base64url")
  const seal = (note) => { const text = Buffer.from(JSON.stringify(note)).toString("base64url"); return `${text}.${mac(text)}` }
  function unseal(sealed, kind) {
    const [text, sig] = String(sealed || "").split(".")
    if (!text || !sig || !same(sig, mac(text))) return null
    try { const note = JSON.parse(Buffer.from(text, "base64url").toString("utf8")); return note.k === kind && note.exp > now() ? note : null } catch { return null }
  }
  const cookie = (name, value, seconds) => `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${https ? "; Secure" : ""}`
  const cookies = (request) => Object.fromEntries((request.headers.get("cookie") || "").split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf("="); return [c.slice(0, i), c.slice(i + 1)] }))
  const signedIn = (request) => !!unseal(cookies(request)[COOKIE.session], "in")
  const letIn = () => cookie(COOKIE.session, seal({ k: "in", exp: now() + HOURS * 3600e3 }), HOURS * 3600)
  const asked = (kind, challenge) => cookie(COOKIE.ask, seal({ k: kind, c: challenge, exp: now() + MINUTES * 60e3 }), MINUTES * 60)
  const answerTo = (request, kind) => { const note = unseal(cookies(request)[COOKIE.ask], kind); if (!note) throw refuse(400, "That took too long. Try again."); return note.c }
  const forget = (name) => cookie(name, "", 0)

  const passkeys = async () => (await store.get("passkeys")) || []
  const code = (given) => { if (!canAdd) throw refuse(403, "Adding a passkey is switched off."); if (!same(given, setup)) throw refuse(403, "That is not the setup code.") }

  // ---- The repository ----
  async function github(path, init = {}) {
    if (!canSave) throw refuse(503, "The site is not connected to its repository yet.")
    const res = await net(`https://api.github.com/repos/${repo}/${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "site-admin", ...(init.body ? { "Content-Type": "application/json" } : {}) } })
    if (res.status === 401 || res.status === 403) throw refuse(502, "GitHub refused. The token may have run out or lack access to the repository.")
    return res
  }
  const at = (path) => `contents/${path.split("/").map(encodeURIComponent).join("/")}`
  async function look(path) {
    const res = await github(`${at(path)}?ref=${encodeURIComponent(branch)}`)
    if (res.status === 404) return null
    if (!res.ok) throw refuse(502, "GitHub did not answer as expected.")
    return res.json()
  }
  async function put(path, bytes, message) {
    for (let tries = 0; ; tries++) {
      const there = await look(path)
      const res = await github(at(path), { method: "PUT", body: JSON.stringify({ message, branch, content: Buffer.from(bytes).toString("base64"), ...(there ? { sha: there.sha } : {}) }) })
      if (res.ok) return
      // Somebody else saved in the same moment: look again, once.
      if ((res.status === 409 || res.status === 422) && tries === 0) continue
      throw refuse(502, "GitHub did not take the save.")
    }
  }
  const content = (name) => `src/content/${name}.json`
  async function read(name) {
    const file = await look(content(name))
    if (!file) throw refuse(502, `${name}.json is not in the repository.`)
    return JSON.parse(Buffer.from(file.content, "base64").toString("utf8"))
  }

  return async function handle(request) {
    const send = (status, value, set = []) => {
      const headers = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" })
      set.forEach((c) => headers.append("Set-Cookie", c))
      return new Response(JSON.stringify(value), { status, headers })
    }
    try {
      const url = new URL(request.url), method = request.method
      const [what, name, step] = url.pathname.replace(/^\/__admin\/?/, "").split("/")
      if (request.headers.get("x-admin") !== "1") throw refuse(403, "Not allowed.")
      if (!ready) { if (what === "session" && method === "GET") return send(200, { signedIn: false, local: false, ready: false }); throw refuse(503, "The admin is not set up on this site yet.") }
      // Only the admin page on this very site may ask.
      const from = request.headers.get("origin"), fetchSite = request.headers.get("sec-fetch-site")
      if (from ? from !== origin : method !== "GET") throw refuse(403, "Not allowed.")
      if (fetchSite && fetchSite !== "same-origin") throw refuse(403, "Not allowed.")
      const text = async (most) => { const t = await request.text(); if (t.length > most) throw refuse(413, "That is too large."); return t }
      const said = async () => { try { return JSON.parse(await text(64 << 10)) || {} } catch { throw refuse(400, "That could not be read.") } }

      if (what === "session" && method === "GET") return send(200, { signedIn: signedIn(request), local: false, ready: true, hasPasskey: (await passkeys()).length > 0, canAdd, canSave })
      if (what === "signout" && method === "POST") return send(200, { signedIn: false }, [forget(COOKIE.session)])

      // ---- A new passkey: only with the setup code ----
      if (what === "passkey" && name === "new" && method === "POST") {
        const body = await said(), all = await passkeys()
        code(body.code)
        if (all.length >= MOST.passkeys) throw refuse(409, "There are already enough passkeys.")
        if (step === "options") {
          const options = await generateRegistrationOptions({
            rpName: "Contents of the book", rpID, userName: "owner", userDisplayName: "Owner", userID: new TextEncoder().encode("owner"), attestationType: "none",
            excludeCredentials: all.map((p) => ({ id: p.id, transports: p.transports })),
            authenticatorSelection: { residentKey: "required", userVerification: "required" },
          })
          return send(200, options, [asked("new", options.challenge)])
        }
        if (step === "verify") {
          const result = await verifyRegistrationResponse({ response: body.response, expectedChallenge: answerTo(request, "new"), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }).catch(() => null)
          if (!result?.verified) throw refuse(400, "The passkey could not be checked.")
          const { credential } = result.registrationInfo
          await store.set("passkeys", [...all.filter((p) => p.id !== credential.id), { id: credential.id, key: Buffer.from(credential.publicKey).toString("base64url"), counter: credential.counter, transports: credential.transports || [], added: new Date(now()).toISOString() }])
          return send(200, { signedIn: true }, [letIn(), forget(COOKIE.ask)])
        }
      }

      // ---- Signing in with a passkey ----
      if (what === "signin" && name === "options" && method === "POST") {
        const options = await generateAuthenticationOptions({ rpID, userVerification: "required", allowCredentials: [] })
        return send(200, options, [asked("in?", options.challenge)])
      }
      if (what === "signin" && name === "verify" && method === "POST") {
        const body = await said(), all = await passkeys()
        const expectedChallenge = answerTo(request, "in?")
        const mine = all.find((p) => p.id === body.response?.id)
        const result = mine && await verifyAuthenticationResponse({
          response: body.response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
          credential: { id: mine.id, publicKey: new Uint8Array(Buffer.from(mine.key, "base64url")), counter: mine.counter, transports: mine.transports },
        }).catch(() => null)
        if (!result?.verified) return send(401, { error: "That passkey is not the owner's." }, [forget(COOKIE.ask)])
        await store.set("passkeys", all.map((p) => (p === mine ? { ...p, counter: result.authenticationInfo.newCounter, used: new Date(now()).toISOString() } : p)))
        return send(200, { signedIn: true }, [letIn(), forget(COOKIE.ask)])
      }

      // ---- Everything below is for the owner, signed in ----
      if (!signedIn(request)) throw refuse(401, "Sign in first.")
      if (what === "content" && !name && method === "GET") {
        const all = await Promise.all(FILES.map(read))
        return send(200, Object.fromEntries(FILES.map((f, i) => [f, all[i]])))
      }
      if (what === "content" && FILES.includes(name) && method === "PUT") {
        const value = checked(name, await text(MOST.json))
        await put(content(name), JSON.stringify(value, null, 2) + "\n", `Update ${name}.json from the admin page`)
        return send(200, value)
      }
      if (what === "upload" && FOLDERS.includes(name) && method === "POST") {
        const bytes = new Uint8Array(await request.arrayBuffer())
        // doc: the CV, a PDF, kept in public/about/ and nowhere else.
        const doc = url.searchParams.has("doc")
        if (bytes.length > MOST.picture) throw refuse(413, doc ? "That PDF is too large (4 MB at most)." : "That picture is too large.")
        if (doc) { if (name !== DOCUMENT_FOLDER || url.searchParams.has("small")) throw refuse(400, "A PDF is kept only as the CV."); if (!isPdf(bytes)) throw refuse(400, "The CV must be a PDF.") }
        else if (!isPicture(bytes)) throw refuse(400, "Pictures must be JPEG, PNG or WebP.")
        // small: the little copy of a picture already kept, under <folder>/small/ with the same name; it replaces an
        // earlier one of that name.
        const small = url.searchParams.has("small"), dir = `public/${name}${small ? "/small" : ""}`
        const file = await freeName(url.searchParams.get("name") || "picture.jpg", async (n) => !small && !!(await look(`${dir}/${n}`)), doc)
        // The picture alone does not rebuild the site: the save that names it does, and takes the picture with it.
        await put(`${dir}/${file}`, bytes, `Add ${name}${small ? "/small" : ""}/${file} from the admin page [skip netlify]`)
        return send(200, { name: file })
      }
      throw refuse(404, "No such thing.")
    } catch (err) {
      return send(err.status || 500, { error: err.status ? err.message : "Something went wrong." })
    }
  }
}
