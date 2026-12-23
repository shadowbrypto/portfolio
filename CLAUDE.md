# CLAUDE.md

Personal portfolio: work and photographs, as a book on a desk. Client-only React app (Vite, React Router, three.js).

## Commands

- `npm start`: dev server at http://localhost:3100
- `npm run build`: production build in `build/` (`npm run preview` serves it)

## Design

**Read `DESIGN.md` before any change to how something looks or moves.** It is the one design document: the taste, the tokens, the rules and the list of components. It is internal and is not shown on the site.

- Every component takes its rules from `DESIGN.md`. If a rule is missing, write it there first.
- A new component is added to the table in `DESIGN.md` in the same change.
- When direction changes, rewrite the section. No amendments, no second document.

## Content

Words and pictures live apart from components, in four JSON files in `src/content/` (`profile.json`, `work.json`, `photos.json`, `coffee.json`) with pictures in `public/about/`, `public/work/`, `public/photos/`, `public/coffee/`. `src/content/README.md` lists every field. Updating the site should not need a component change.

`/admin` edits the same files from the browser. `src/admin/` is the page. It has two back ends that answer at the same addresses (`/__admin/*`) and share `admin/rules.mjs`:

- `admin/server.mjs`: on the dev server, a Vite plugin that writes the files and saves uploads (earlier versions are kept in `admin/history/`). No sign-in; it answers only this machine.
- `admin/remote.mjs`, run by `netlify/functions/admin.mjs`: on the published site. Opens only to the owner's passkey and commits each save to GitHub, which rebuilds the site. `admin/README.md` has the setup and what keeps it shut; read it before changing anything there. Secrets are the host's environment variables only.

A new content field is added in three places together: the page that shows it, the field list in `src/admin/Admin.jsx`, and `src/content/README.md`.

## Layout

- `src/App.jsx`: routes. Every address is the book, except `/admin`.
- `netlify.toml`: how the host builds and serves the site (every address answers with the app).
- `src/pages/Book.jsx`: the book's leaves and the addresses (`/`, `/about`, `/work`, `/photos`, `/coffee`, `/last-page`)
- `src/book/places.js`: every opening's name and address, for the book on the desk and on a phone
- `src/pages/Photos.jsx`, `src/pages/CoffeeMap.jsx`: the parts of the Photos and Coffee spreads that respond to a click. They change their own DOM and tell the engine with a `pagechange` event.
- `src/book/world.js`: the world map's outline, generated (the script is in the archive, `map/make-world.py`)
- `src/book/engine.js`: the book on the desk as an object (piles, the hand). It works on the DOM that `Book.jsx` renders once; React must not re-render the leaves.
- Shared by the book on the desk and the book on a phone:
  - `src/book/leaf.js`: one leaf as a sheet with weight (bends, falls, lands)
  - `src/book/flight.js`: the leaves in the air (taken, sent, held, let go, landed)
  - `src/book/stage.js`: draws them (WebGL), with `src/book/shot.js`, which photographs a page
- `src/book/turner.js`: how the desk book lies on that stage, and how its pages are photographed
- `src/pages/Pad.jsx`, `src/book/pad.js`, `pad.css`: the book on a phone (below 700 px), bound across the middle: its pages, its engine, its styles. `src/book/padfit.js` finds how large each page can be written and `src/book/sheet.js` is how the book lies on the stage.
- `src/book/nib.js`: the nib pointer, the ink and the pen-test slip
- `src/book/paper.css`, `book.css`, `paper.js`: paper, inks, the book's styles. The styles are put on the page only while a paper page is shown (`layPaper`).
- `tools/handwriting/`: the owner's handwriting as it was traced, and `make-nibs.py`, which makes the fonts in `public/paper/` from it (the command is at its top). Never edit those fonts by hand.
- `public/paper/`: fonts, paper scans, bookmark drawings, pointer artwork
- The prototypes the book came from, the trial and concept pages (bookmarks, photos, coffee, About Me and Work, cover), the retired sidebar shell with its design page, and unused artwork are kept outside the repo, in `../portfolio-archive-2026-12-18/`.

## Rules

- Icons are Phosphor in the fill weight. Never draw an icon, a nib or an illustration by hand: use a designed source and note its licence.
- Nothing is requested from another origin at runtime: fonts, textures and photographs are all served from this site.
- External links use `target="_blank"` with `rel="noopener noreferrer"`.
- Do not commit unless asked.
