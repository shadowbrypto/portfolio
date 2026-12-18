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

### profile.json

- `name`: on the cover's label and in the browser tab. `short`: as the greeting says it.
- `headline`: the first sentence of About Me. `city`: where you are.
- `photo`: your photograph, in `public/about/` (optional). `caption`: the words under it (optional).
- `links`: a list of `{ "label", "href" }`. `href` is just the username for GitHub, LinkedIn, Instagram and X, or
  just the email address for Email; the site makes the full link (a whole address works too). GitHub, LinkedIn, Instagram, X and Email get their own sign. A link
  with an empty `href` is shown on About Me as a placeholder and cannot be clicked.

### work.json

- `jobs` (left page, newest first, up to four fit): `from`, `to` (a year, or `"now"`), `role`, `at` (the company),
  `where` (optional), `what` (a sentence or two), `href` (the company's website, optional).
- `projects` (right page, up to four fit): `title`, `summary`, `year`, `href` (optional; `"/"` reloads this site),
  `site` (the address as written on the slip, optional), `shot` (a screenshot in `public/work/`, optional).

### photos.json

A list, in the order shown. `src` (the file in `public/photos/`), `width` and `height` (the file's size in pixels;
the print takes its shape from them), `title`, and optionally `place`, `year`, `note`, `camera`, `scribble` (two or
three words beside its small print) and `featured: true` on the one that is on the page when the book opens there.

### coffee.json

A list. `name`, `origin`, `roast` (`"light"`, `"medium"` or `"dark"`), `brew`, `rating` (1 to 5 beans), `place`
(the town it was bought in), `at` (`[longitude, latitude]` of that town; coffees with the same `at` share one dot on
the map), and optionally `note` (your one line), `when` (for your own record, not shown) and `photo` (the bag, in
`public/coffee/`).
