// A link in profile.json is kept as the owner writes it: a username, an email address, or a whole address. This
// turns it into the address the slip opens. The label says which service a bare username belongs to.
const SERVICES = [
  ["github", (name) => `https://github.com/${name}`],
  ["linkedin", (name) => `https://www.linkedin.com/in/${name}/`],
  ["instagram", (name) => `https://www.instagram.com/${name}/`],
  ["twitter", (name) => `https://x.com/${name}`],
  ["x", (name) => `https://x.com/${name}`],
]

export function linkHref({ label = "", href = "" } = {}) {
  const value = String(href).trim()
  if (!value) return ""
  if (/^(https?:\/\/|mailto:|\/)/i.test(value)) return value
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(value)) return `mailto:${value}`
  const word = label.trim().toLowerCase()
  const service = SERVICES.find(([key]) => (key === "x" ? word === "x" : word.includes(key)))
  // A username: "@name", "name", or the tail of a pasted address without its "https://".
  const name = value.replace(/^@/, "").replace(/^(www\.)?[a-z]+\.com\/(in\/)?/i, "").replace(/\/+$/, "")
  if (service && /^[\w.-]+$/.test(name)) return service[1](name)
  // Anything else that looks like a site ("example.com/me") is taken as one.
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(value) ? `https://${value}` : ""
}
