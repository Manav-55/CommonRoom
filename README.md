# Commonroom

A collaborative whiteboard built with Next.js, React, TypeScript, Yjs, WebSockets, and containerized Redis. Draw together, leave sticky notes, move shapes, and share a board with a link.

## Run everything in Docker

Requirements: Docker Desktop with the Linux engine running.

```sh
docker compose up --build -d
```

Open **http://localhost:3000**. Create a board and open its shared link in two browser windows. Redis runs in its own container; the Next.js app and WebSocket relay run together in another container.

```sh
docker compose logs -f app
docker compose down
```

Stopping containers preserves your boards in the `board-data` volume. `docker compose down -v` permanently deletes that volume and all boards.

## Develop locally with Redis in Docker

Node.js 22+ and npm are required. Port 3000 must be free (stop the app container first if necessary).

```sh
docker compose up -d redis
npm ci
npm run dev
```

The default Redis connection is `redis://127.0.0.1:6379`. For another instance, set `REDIS_URL` in your shell or `.env.local`; see `.env.example`. The custom server is required: use `npm run dev` / `npm start`, rather than `next dev` / `next start`.

## Features

- Freehand drawing, text, sticky notes, and a shape picker with rectangles, ellipses, triangles, diamonds, hexagons, and arrows.
- Partial eraser (**E**) for pencil strokes, with an adjustable 8–64px brush. Drag to cut away ink; the surviving pieces remain editable strokes. The brush keeps its screen size when zooming. An erase drag commits as one undo step on release; Escape or pointer cancellation discards its preview. Notes, text, and geometric shapes are unaffected.
- Drag objects to move; use any corner or edge to resize. Handles keep their screen size at different zoom levels. Focus a handle and use arrow keys (Shift for larger steps) to resize with the keyboard.
- Text wraps using measured font widths and shrinks to fit. Text boxes keep a content-aware minimum size at a readable 10px font, so shrinking does not cut off lines.
- Edit color/content/dimensions and delete selections.
- Double-click text or a sticky note to edit directly on the canvas. Enter inserts a new line; click outside or press Ctrl/Cmd+Enter to save; Escape cancels. A completed editing session is one board undo step. Other collaborators receive the text when you save.
- Local undo and redo that do not undo another user's transactions.
- Pan tool and zoom controls; SVG export of the visible viewport.
- Shared title, live cursors, participant indicators, and editable display names.
- Automatic reconnect and resend of edits that have not been acknowledged.
- Recent boards saved locally in your browser.
- Responsive layout, labeled tools, keyboard shortcuts, and connection/save status.

## How synchronization works

```mermaid
flowchart LR
  A[Browser A / Yjs document] <-->|WebSocket| S1[Next.js custom server]
  B[Browser B / Yjs document] <-->|WebSocket| S2[Another server instance]
  S1 <-->|append update + Pub/Sub| R[(Redis)]
  S2 <-->|replay + Pub/Sub| R
  R --> V[Docker volume / AOF]
```

Shapes live in a Yjs map. A completed gesture commits one shape update; freehand previews are local until pointer release. Each object is one map value, so concurrent edits to different objects merge. Concurrent edits to the same object resolve as a whole value according to Yjs ordering; text inside a sticky note is not character-level collaborative text.

The browser sends binary CRDT updates encoded as base64 over WebSockets. A Redis Lua operation appends each update to the board log and publishes it atomically. The server acknowledges the client only after Redis accepts that operation. Each server subscribes to the room channel and merges remote updates. On connection, the server replays the saved log and sends the merged state. Yjs tolerates duplicate/reordered delivery, including retries after a lost acknowledgement.

Redis is the primary board store and collaboration relay, not a cache. Cursor presence is ephemeral and expires after a disconnected participant stops sending heartbeats. Boards have no automatic expiry. AOF with `appendfsync everysec` persists data in the Docker volume, with a possible last-second loss after a machine crash. An acknowledgement means Redis accepted the write, not that it has been fsynced.

## Checks

```sh
npm run build
npm run typecheck
npm test
npx playwright install chromium
# With the application and Redis running:
npx playwright test
# Optional integration check: restarts the project's app and Redis containers.
node scripts/persistence-check.mjs
```

Protocol tests cover convergence, duplicate delivery, malformed update rejection, room IDs, and cursor input. Browser checks cover collaboration in separate browser contexts, undo/redo, an offline edit followed by reconnect, reload persistence, sharing, and the mobile viewport.

`GET /api/health` reports whether the Redis connections are ready. Screenshots from browser checks are written to `test-results/`.

## Scope and next steps

This is a portfolio application with link-based access: anyone who has a board URL can edit it. Board IDs contain 128 random bits. There are no accounts, private workspaces, or read-only roles. Deploy behind HTTPS, set `ALLOWED_ORIGINS` to your public origin, and keep Redis on a private network.

The update log grows with edits; replay loads the full log and active rooms stay in server memory until restart. Before larger deployments, add snapshot compaction, room eviction, quotas, and backups. In-memory edits survive a network interruption while the tab stays open; closing or refreshing a tab before changes are acknowledged can lose those pending edits. IndexedDB persistence is a future improvement. The app needs a long-running Node server with WebSocket support, so deploy the Docker container rather than a function-only host.

## Useful references

- [Yjs document updates](https://docs.yjs.dev/api/document-updates)
- [Redis Pub/Sub](https://redis.io/docs/latest/develop/pubsub/)
- [Next.js custom server](https://nextjs.org/docs/app/guides/custom-server)

Only put performance figures on a resume after measuring your own deployment. Useful measurements include simultaneous collaborators, edit propagation latency, reconnect duration, and cold board replay time at a stated log size.
