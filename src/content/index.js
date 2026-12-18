// The site's words and pictures. They live in the four JSON files beside this one (see README.md there) and are
// changed either by hand or from the admin page; nothing here needs touching.
import profile from "./profile.json"
import work from "./work.json"
import photos from "./photos.json"
import coffees from "./coffee.json"

export { profile, photos, coffees }
export { linkHref } from "./links"
export const { jobs, projects } = work

// Where each kind of picture is kept, under public/.
const file = (folder) => (name) => (name ? `${import.meta.env.BASE_URL}${folder}/${name}` : "")
export const portraitUrl = file("about")
export const shotUrl = file("work")
export const photoUrl = file("photos")
export const bagUrl = file("coffee")
