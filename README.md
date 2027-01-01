# Family Map

A React + React Flow family tree viewer with cloud or self-hosted persistence.

## Features

- Family tree with one card per person. Families without any relation are drawn apart from each other.
- Right-click a card (or long-press it on Android) to center it, follow that person in time travel, or edit them. If the app is read-only, the last option unlocks it first.
- Person panel with dates, description, photos, family and a timeline of their life. Every person has their own address (`#/person/<id>`).
- Photos for each person, with tagged faces. Point at the picture (or tap it) to see the tags, or at a name to see just that one. Click a tag to go to that person.
- Slideshow: all the photos in fullscreen, oldest first, moving on by themselves, with their place, date and people. It is in the "View" menu, together with time travel and printing (on small screens, all of them are in "More").
- Historical events each person lived through (world, Spain, Catalonia; choose them in Settings). Each one links to Wikipedia. To add events, edit `src/events.js` and `src/wikipedia.js`.
- Choose in Settings who the tree is centered on when the app opens. Each browser remembers its own choice. Without one, it shows the whole tree, or its middle if it does not fit. Links to a person still open that person.
- Time travel: move through the years to see who was alive and what happened. Follow one person to go from their birth to their death (or today), with their age and what happened in their family.
- Opens read-only. Use the lock button in the top bar to allow editing. This prevents accidental changes; it is not a password.
- Family in numbers: totals, records, births by decade, common places and names, and what is still missing.
- Coming up: the birthdays and union anniversaries of the next 12 months, for living people with full dates. 29 February shows on the 28th in years without it. It is in the "More" menu.
- Recent changes: the last 50 things added, edited or deleted, with their date and what was edited. Steps of the same task, such as tagging several faces, count as one. It is in the "More" menu.
- Quick ways to add a father, mother, partner, sibling or child from someone's panel.
- Couples with or without children. Link two people who are already in the tree from either one's panel.
- Date and place of each union (wedding, engagement or moving in together), under the partner in someone's panel. Knowing only the year is fine. They also show in the timeline of each partner, in time travel and in the PDF, and in the tree when pointing at the circle that joins the two.
- Birth and union places open in Google Maps.
- Fill in details: go through the people who lack a birth date, birth place, portrait or description one by one, saving as you press Next. It is in the "More" menu when editing is unlocked.
- Enhance a description with AI: Claude improves the writing in the style of the other descriptions, without adding facts, and links the institutions, companies, schools and projects it mentions, for you to check before saving. Only with your own server and a Claude API key ([how to set it up](#enhance-descriptions-with-ai)).
- English, Spanish, Catalan and Portuguese; light and dark themes; works on phones.
- About: project name, source code, commit and build date of the running version, in the "More" menu.
- Export everything (people and photos) as a ZIP file, CSV import, and printing.
- Export as PDF: the whole family as one document to print or archive.
- Data kept in the browser, or on your own server (SQLite and files).

Descriptions can have bold, italic and links. They are stored as plain text, also in CSV files: `**bold**`, `*italic*` and `[text](https://example.org)`.

### Keyboard

- `/` or `Ctrl+K`: search
- `e`: edit the open person (when unlocked)
- `Shift+F10` or the menu key: options of the focused card
- `Ctrl+B`, `Ctrl+I`, `Ctrl+K`: bold, italic and link in a description
- `Ctrl+Enter`: save a description
- `Enter`: save and go to the next person while filling in details (`Ctrl+Enter` from the description)
- `←`, `→` and `Space`: previous photo, next photo, and pause or play in the slideshow
- `Esc`: close the open panel or dialog

## Local development

```bash
npm install
npm run dev
```

To run the API server locally:

```bash
npm run server
```

## Data modes

### Cloud mode (`VITE_DATA_MODE=cloud`, default)

- Storage: IndexedDB in the current browser profile, photos included.
- Sync: none; data stays on that browser/device.
- Import and export are handled fully in the browser.
- Best for: offline or single-user usage.

### Self-hosted mode (`VITE_DATA_MODE=self-hosted`)

- Storage: REST API + SQLite on your server (`/data/family-map.db`) and `/data/uploads`.
- Sync: shared across all clients that connect to the same deployment.
- Import uploads a CSV to `/api/import`; export downloads a ZIP from `/api/export`.
- Best for: multi-device or multi-user usage with centralized data.

### Related env vars

- `VITE_API_BASE_URL` sets the API base URL prefix. It is joined with `VITE_BASE_PATH` for relative paths; leave empty to use same-origin under the app base path.
- `VITE_BASE_PATH` sets the build base path when serving the app from a subpath (example: `/family-map/`). Use `relative` to emit relative asset URLs.
- `ALLOWED_ORIGINS` (API server, runtime) is a comma-separated list of other websites allowed to call the API, such as `https://family.example.com`. Only needed when the UI is served from a different origin than the API; by default other websites are blocked. Behind a reverse proxy over plain HTTP, forward the original `Host` (or `X-Forwarded-Host`) header, or list your address here.
- `ANTHROPIC_API_KEY` (API server, runtime) turns on "Enhance with AI" in the description editor. See below.
- `VITE_GIT_COMMIT` sets the commit shown under "About" in the "More" menu; if omitted, Vite tries `git rev-parse HEAD` and falls back to `unknown`.

Note: The Vite config uses the default `VITE_` env prefix; custom prefixes are not supported here.

## Enhance descriptions with AI

Needs self-hosted mode and a [Claude API key](https://platform.claude.com/). The key stays on the server. With Docker Compose, put it in a `.env` file next to `docker-compose.yml` (git ignores it) and start the app again:

```
ANTHROPIC_API_KEY=sk-ant-...
```

With `docker run`, add `-e ANTHROPIC_API_KEY`. Without a key the button is not shown.

- Pressing the button sends the text, the person's name and up to six other descriptions, as examples of style, to Anthropic. Nothing is sent before that. The model used requires Anthropic to keep requests for 30 days.
- To find links, Claude searches the web for the institutions and projects in the text, up to five times per use. It is told to search only for their names, plus a town or field when needed, and never for relatives, dates or sentences of the text. That is an instruction to the model, not a guarantee.
- A new link is kept only if its address was in the search results or in your text; otherwise only its words stay. Your own links are kept as long as their words are still in the text. Check where the links go before saving.
- Web search must be allowed in the [Claude Console](https://platform.claude.com/settings/capabilities). If it is not, or a search fails, you still get the better text, without new links.
- It can take a minute, and stops after three minutes. "Cancel" leaves your text as it was; what Claude had already done may still be charged.
- Every use is charged to your key: the tokens, which include the search results Claude reads, and on top of them each search ($10 per 1,000 searches in January 2027, so at most $0.05 per use). Anyone who can open the app can use it, so set a spending limit in the Claude Console if the app is open to the internet.
- The instructions for Claude are in `PROMPT`, in `server/enhance.js`.

## Export and import

"Export data" downloads `family-map.zip`:

- `people.csv`: everyone in the tree.
- `photos.csv`: file, caption, date, place and people of each photo. `tags` holds the person IDs and face positions as JSON. `file` is empty if the image is missing on the server.
- `photos/`: all the photos, named after the first person tagged in them.
- `portraits/`: portraits stored with the app, named after the person's ID. Portraits that link to another website stay as links in `people.csv`.

"Export as PDF" in the "More" menu downloads `family-map.pdf`, in the language of the app. It is made in the browser and has:

- The family tree, as a drawing that stays sharp when zoomed in.
- A record of each person: dates, places, family, description, portrait, and the photos they are in.
- A chronology with the family, the photos and the historical events chosen in Settings.
- The photos (up to 1600 pixels per side) with their date, place and people. The ZIP file has them in their stored size.
- The family in numbers, and what is still missing.
- `people.csv` and `photos.csv` as attachments. `people.csv` can be imported again; `file` in `photos.csv` is the place of the photo in the PDF.

Its font covers the Latin, Greek and Cyrillic alphabets. Other characters, such as Chinese or emoji, show as empty boxes in the pages, but are kept in the attached files. Portraits from websites that do not allow copying them appear as links.

"Import CSV" replaces everyone in the tree:

- To bring people back, unzip an export and import its `people.csv`. Photos are not imported.
- `partners` holds the IDs of someone's partners, separated by semicolons. Writing it on one of the two is enough, and parents of the same child are partners without it. Files without this column still work.
- `unions` holds when and where someone joined their partners, as JSON: `[{"partner":"ann","date":"1965-06-12","place":"Roses"}]`. Writing it on one of the two is enough. Files without this column still work.
- Files with missing `id`/`name` columns, missing or repeated IDs, unbalanced quotes, or unreadable `unions` are rejected and your current data is kept.
- Importing keeps the stored photos; their tags reappear for people with the same ID.
- For a backup you can restore in full in self-hosted mode, copy the whole `/data` folder.

## Tests

```bash
npm test
```

## Docker

Build the image:

```bash
docker build \
  --build-arg VITE_GIT_COMMIT=$(git rev-parse HEAD) \
  -t family-map .
```

Run the container:

```bash
docker run --rm -p 8080:3001 -v $(pwd)/data:/data family-map
```

Open `http://localhost:8080` in your browser.

## Docker Compose

Use the included `docker-compose.yml` to run the API + UI with a persisted volume:

```bash
VITE_GIT_COMMIT=$(git rev-parse HEAD) docker compose up --build
```

The `family-map-data` volume stores `/data/family-map.db` and `/data/uploads`.

## Contributing

1. Fork the repo.
2. Create a feature branch (`git checkout -b feat/my-change`).
3. Commit your changes.
4. Open a pull request.

## License

MIT
