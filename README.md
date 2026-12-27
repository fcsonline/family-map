# Family Map

A React + React Flow family tree viewer with cloud or self-hosted persistence.

## Features

- Local IndexedDB mode with CSV import/export.
- Self-hosted API mode backed by SQLite and uploads.
- Editor for adding, editing, and deleting people.
- Search with keyboard navigation and live match highlighting.
- Settings for locale, theme, and warning visibility (saved to localStorage).
- Printable layout with fit-to-view controls.
- Optional info modal for rich biographies.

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

- Storage: IndexedDB in the current browser profile.
- Sync: none; data stays on that browser/device.
- CSV: import and export are handled fully in the browser.
- Best for: offline or single-user usage.

### Self-hosted mode (`VITE_DATA_MODE=self-hosted`)

- Storage: REST API + SQLite on your server (`/data/family-map.db`) and `/data/uploads`.
- Sync: shared across all clients that connect to the same deployment.
- CSV: import uploads to `/api/import`; export downloads from `/api/export`.
- Best for: multi-device or multi-user usage with centralized data.

### Related env vars

- `VITE_API_BASE_URL` sets the API base URL prefix. It is joined with `VITE_BASE_PATH` for relative paths; leave empty to use same-origin under the app base path.
- `VITE_BASE_PATH` sets the build base path when serving the app from a subpath (example: `/family-map/`). Use `relative` to emit relative asset URLs.
- `ALLOWED_ORIGINS` (API server, runtime) is a comma-separated list of other websites allowed to call the API, such as `https://family.example.com`. Only needed when the UI is served from a different origin than the API; by default other websites are blocked. Behind a reverse proxy over plain HTTP, forward the original `Host` (or `X-Forwarded-Host`) header, or list your address here.
- `VITE_GIT_COMMIT` sets the commit shown in the Data modes dialog; if omitted, Vite tries `git rev-parse HEAD` and falls back to `unknown`.

Note: The Vite config uses the default `VITE_` env prefix; custom prefixes are not supported here.

## CSV import/export

- Cloud mode imports into IndexedDB and exports from the browser.
- Files with missing `id`/`name` columns, missing or repeated IDs, or unbalanced quotes are rejected and your current data is kept.
- Self-hosted mode uploads the CSV to the server and downloads from `/api/export`.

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
