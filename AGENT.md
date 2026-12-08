# Bookstore Table — Feature Plan & Context

Planning decisions for the first feature, agreed with the user (Barney) on 2025 planning session.
Stack: T3 — Next.js 15 (App Router), tRPC v11, Prisma + PostgreSQL, Better Auth, Tailwind v4, zod.
No auth is needed yet (single user); keep procedures public and easy to protect later.

## Product concept

The core object is a **"Table"** — a named, ordered list of books. The home screen lists the
user's tables. Book details are NOT stored as full records: each entry stores an **Open Library
work ID** (e.g. `OL45804W`) plus a **snapshot** of its details captured at add time.

Naming: the Prisma model `Table` stays `Table`; the per-table book entry model is named `Book`
(NOT `TableEntry`). "Table" is also the UI label.

## Data decisions

- Book identifier: Open Library **work ID** (not edition ID, not ISBN).
- External data: **cache a snapshot at add time** (title, author, cover URL). Do not fetch live on
  every view — Open Library is slow and rate-limited. The work ID stays canonical, so a
  "refresh from Open Library" action can be added later.
- Ordering: books within a table are ordered (integer `position` scoped per table); duplicates of
  the same work within one table are prevented by a unique constraint.

## Feature 1 scope (Tables CRUD only)

- Prisma models `Table` and `Book`; Better Auth models untouched.
- tRPC `table` router following the existing `src/server/api/routers/post.ts` pattern:
  `list`, `create` (zod-validated name), `rename`, `delete` (cascades to books).
- No Open Library calls in this feature — the work ID is just a string for now.
- Home page `/`: replace the T3 demo page — list of tables (name, created date), create form,
  rename inline, delete with confirm, click through to a table.
- `/tables/[id]`: stub page showing the table name and an empty book area ("Books coming next").
- Remove the demo `post` router and `src/app/_components/post.tsx` once unreferenced.

**Deliberately out of scope:** adding books, Open Library search/proxy route, cover images,
drag-to-reorder, auth.

## Feature 2 preview (next up)

Adding books to a table: search Open Library or paste work IDs; store the snapshot at add time.

## Sequencing for implementation

1. Prisma schema for `Table` + `Book`, then migration (`npm run db:generate` runs
   `prisma migrate dev` in this repo; client output goes to `generated/`, which is tsconfig-excluded).
2. tRPC `table` router; register it in `src/server/api/root.ts`.
3. Home page.
4. `/tables/[id]` stub page.
5. Verify with `npm run check` (next lint + tsc) and `npm run typecheck`.

## Conventions

- Path alias `~/*` → `./src/*`.
- Match existing T3 patterns: env in `src/env.js`, db client in `src/server/db.ts`, routers under
  `src/server/api/routers/`.
