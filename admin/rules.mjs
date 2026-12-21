// What both of the admin's back ends agree on: the local one inside the dev server (server.mjs) and the one on
// the published site (remote.mjs). Which files may be written, what they must look like, what counts as a picture.
export const FILES = ["profile", "work", "photos", "coffee"]            // src/content/<name>.json
export const FOLDERS = ["about", "work", "photos", "coffee"]            // public/<folder>/
export const PICTURE = /\.(jpe?g|png|webp)$/
// The one thing kept that is not a picture: the owner's CV, a PDF, in public/about/ only.
export const DOCUMENT = /\.pdf$/
export const DOCUMENT_FOLDER = "about"

export const refuse = (status, message) => Object.assign(new Error(message), { status })

// A file name that is safe to keep and to put in an address: lower case, no spaces, no path.
export const tidy = (name) => String(name).split(/[\\/]/).pop().toLowerCase().normalize("NFKD").replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+(?=\.)|\.+$/g, "").replace(/-+/g, "-")

// A content file as text, checked, and returned as the value to keep.
export function checked(name, text) {
  let value
  try { value = JSON.parse(text) } catch { throw refuse(400, "That is not valid JSON.") }
  if (typeof value !== "object" || value === null) throw refuse(400, "The content must be a list or an object.")
  if ((name === "photos" || name === "coffee") !== Array.isArray(value)) throw refuse(400, `${name}.json has the wrong shape.`)
  return value
}

// A picture is known by its first bytes, not by what it is called.
export function isPicture(bytes) {
  const b = bytes, at = (i, ...v) => v.every((x, k) => b[i + k] === x)
  return at(0, 0xff, 0xd8, 0xff) || at(0, 0x89, 0x50, 0x4e, 0x47) || (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50))
}

// A PDF likewise: by its first bytes ("%PDF-").
export const isPdf = (b) => b.length > 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d

// The name a picture is kept under: tidy, and never over another picture ("bag.jpg", then "bag-2.jpg").
// With `doc` it is the CV's name instead, which must end in .pdf.
export async function freeName(asked, taken, doc = false) {
  let name = tidy(asked)
  if (doc ? !DOCUMENT.test(name) : !PICTURE.test(name)) throw refuse(400, doc ? "The CV must be a PDF." : "Pictures must be JPEG, PNG or WebP.")
  const ext = name.slice(name.lastIndexOf(".")), stem = name.slice(0, -ext.length) || "picture"
  name = stem + ext
  for (let n = 2; await taken(name); n++) { if (n > 200) throw refuse(409, "Too many pictures with that name."); name = `${stem}-${n}${ext}` }
  return name
}
