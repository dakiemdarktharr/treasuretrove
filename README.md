# TreasureTrove

[Open TreasureTrove](https://treasuretrove-tau.vercel.app) · [Source](https://github.com/dakiemdarktharr/treasuretrove)

An inventory for electronic parts, built around a 3D cabinet with 56 labelled drawers. Search a part number and its drawer slides out. A drawer gains its colours when it holds a part.

[Try the demo](https://treasuretrove-tau.vercel.app/demo) without an account. Its stock lives in your browser tab and is never sent to the server.

## Features

- Search by ID, name, type, purpose or shelf. Spaces, hyphens and case in part numbers do not matter, and an exact ID comes first.
- 56 drawers in eight families. A new part is filed under the drawer its ID suggests, and you can pick another.
- Take or add one piece from any list, or a larger amount on the part page. Stock never goes below zero.
- A photo is optional: every part starts with a drawing of its kind. Upload, drop or paste your own.
- Every screen has its own address, so Back, refresh and bookmarks work.
- Keyboard: `/` or `Ctrl K` to search, `N` for a new part, `Enter` to open a single result or add an unknown ID, `Esc` to clear the search.
- Works without WebGL (a still picture of the cabinet stays clickable) and respects reduced motion.

## How the cabinet works

`src/lib/cabinet.ts` holds the geometry. `src/three` builds every model from code, with no downloaded assets, and draws them with one ink-and-halftone shader. One canvas stays mounted across all screens; a screen moves the cabinet by setting a pose in `src/lib/stage.ts`. It draws only while something moves.

The posters in `public/posters`, the part drawings in `public/objects` and the still cabinet are rendered from the same models:

```sh
node scripts/render-art.mjs
```

## Run locally

Requires Node.js 22 or 24 and MongoDB Atlas (or a compatible MongoDB deployment).

```sh
npm ci
# Copy .env.example to .env.local and fill in MONGODB_URI.
npm run dev
```

Open http://localhost:3000 and create an account. Save the recovery key: it replaces an email-based password reset. Email ownership verification and transactional email are not configured.

| Variable      | Purpose                                    |
| ------------- | ------------------------------------------ |
| `MONGODB_URI` | Server-only database connection string     |
| `MONGODB_DB`  | Database name, defaults to `treasuretrove` |

Never commit `.env.local`. The app does not expose the connection string in browser code.

## Data and authentication

MongoDB stores `users`, `sessions`, `parts`, and expiring `limits` records. Parts and their image bytes share one document with a server-assigned `ownerId`. All list, update, deletion and image requests use the signed-in owner's ID in their database filters. A unique compound owner/normalized-ID index prevents duplicates within an account.

Passwords use salted scrypt hashes. Random session tokens are hashed in the database and delivered through HTTP-only, SameSite cookies, secure on production HTTPS. Remembered sessions last 30 days; other sessions expire after 12 hours and use a browser-session cookie. Recovery rotates the recovery key and revokes previous sessions. Authentication is rate-limited. Mutation endpoints validate the request origin and input. Stock uses atomic increments with bounds checks, without recording a stock history.

Each account can hold 500 parts and 60 MB of pictures. Pages send a Content Security Policy with a fresh nonce per request.

Images are stored in MongoDB to avoid a separate paid image service. Browser uploads accept JPG, PNG or WebP up to 15 MB and resize before transfer. The server checks the bytes, strips metadata and recompresses each picture to 300 KB or less. Free database storage and hosting quotas still apply; no paid add-ons are required by this code. Atlas network access must allow the deployed application's connections.

Inventory refreshes on window focus and every 20 seconds while visible. Stock writes are immediate; other devices see changes on their next refresh.

## Validate

```sh
npm test
npm run typecheck
npm run build
npm run test:e2e
```

The browser tests start the app with an empty in-memory database and never touch the real one. They use installed Microsoft Edge; set `PLAYWRIGHT_CHANNEL=chrome` for Chrome. To try the whole app without MongoDB, run `npm run dev:memory`.
