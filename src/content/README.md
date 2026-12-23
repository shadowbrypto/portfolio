# The book's contents

Everything the site says and shows is in the four JSON files here, and its pictures are in four folders under
`public/`. Change them in either of two ways; both end in the same files.

## From the admin page

Run `npm start` and open http://localhost:3100/admin. Pick a section, pick an entry (or "Add a …"), fill in the
card and save. Pictures are made smaller and saved as JPEG for you. A book open in another tab reloads with the
change. Each save keeps the version it replaced in `admin/history/` (the last 30 of each file).

The same page is on the published site at `/admin`, behind your passkey, for changes from a phone or anywhere
else: there each save is a commit and the site rebuilds in a minute or two. `admin/README.md` has the setup.

## By hand

Drop the picture in its folder, add or change the entry in the JSON file, save. Leave out any field marked optional.

| What | File | Pictures go in |
| --- | --- | --- |
| Name, portrait, links (About Me, cover) | `profile.json` | `public/about/` |
| Jobs and side projects (Work) | `work.json` | `public/work/` |
| Photographs (Photos) | `photos.json` | `public/photos/` |
| Coffees (Coffee) | `coffee.json` | `public/coffee/` |

Pictures are named in the JSON by file name only (`"fuji.jpg"`), never with the folder.

Photographs and coffee bags also have a little copy with the same name in `public/photos/small/` and
`public/coffee/small/`: the small prints and the stamps show that one, so a phone never has to hold a page of
full-size pictures. The admin page makes both for you (a photograph no more than 2400 px on its longer
side and a bag 2000 px, so that either can be picked up off the page and seen large; the little copy 360 px and
240 px). A picture dropped in by hand works without one: it is then shown from the picture
itself. Keep such pictures to about that size or run them through the admin page.

### profile.json

- `name`: on the cover's band and in the browser tab. `cover`: a few words under it on the band (optional). `short`: as the
  greeting says it.
- `headline`: the first sentence of About Me. `about`: a little more about you, under it, two lines or about 75 letters (optional).
  `city`: where you are.
- `photo`: your photograph, in `public/about/` (optional). `caption`: the words under it (optional).
- `cv`: your CV, a PDF in `public/about/` (optional). With one, a kraft pocket is glued inside the back cover with the CV in it;
  a click on it downloads the file. Without one the back cover is plain card. The admin page takes a PDF of up to 4 MB.
- `details`: a list of `{ "group", "title", "text" }` (neighbours with the same `group` share one inked box), the small things that went into the book. They are listed on the last
  page ("Well, if you've come this far"), which holds about seven. In `text`, `*stars*` put the words that matter in black ink. A colour
  written as `#27459b` gets a dab of that colour before it. It is written in that colour. A detail whose title has "bookmark" in it shows the
  four drawings, which can be pressed to see one large; one with "coffee" in it shows six of the stamps.
- `links`: a list of `{ "label", "href" }`. `href` is just the username for GitHub, LinkedIn, Instagram and X, or
  just the email address for Email; the site makes the full link (a whole address works too). GitHub, LinkedIn, Instagram, X and Email get their own sign. A link
  with an empty `href` is shown on About Me as a placeholder and cannot be clicked.

### work.json

- `jobs` (left page, newest first, up to four fit): `from`, `to` (a year, or `"now"`), `role`, `at` (the company),
  `where` (optional; a town is ringed on the page, "Remote" is only written), `what` (a sentence or two; `*stars*` put the
  few words that matter in black), `href` (the company's website, optional).
- `projects` (right page, up to four fit): `title`, `summary`, `year`, `href` (optional; `"/"` reloads this site),
  `site` (the address as written on the slip, optional), `shot` (a screenshot in `public/work/`, optional).

### photos.json

A list, in the order shown. `src` (the file in `public/photos/`), `width` and `height` (the file's size in pixels;
the print takes its shape from them), `title`, and optionally `place`, `year`, `note`, `camera`, `scribble` (two or
three words beside its small print) and `featured: true` on the one that is on the page when the book opens there.

### coffee.json

A list. `name`, `origin`, `roast` (`"light"`, `"medium"` or `"dark"`), `brew`, `rating` (1 to 5 beans), `place`
(the town it was bought in), `at` (`[longitude, latitude]` of that town; coffees with the same `at` share one dot on
the map), and optionally `roaster` (the roastery, the brand on the bag: shown as "Roastery", above "Origin"), `note` (your one line), `when` (for your own record, not shown) and `photo` (the bag, in
`public/coffee/`).
