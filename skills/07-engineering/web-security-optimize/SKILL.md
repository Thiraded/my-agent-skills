---
name: web-security-optimize
description: >-
  Enforce server-authoritative security and bandwidth/database/request
  optimization for web applications. Use when designing, implementing,
  reviewing, or hardening web APIs, authentication (JWT/sessions), bulk/batch
  endpoints, database queries, caching, rate limiting, realtime streams,
  outbound proxies, or image/asset delivery.
---

# Web Security & Optimization

Apply these rules when building, reviewing, or refactoring web APIs, backend services, database access, realtime streams, and frontend data/asset loading.

---

## Part 1: Security (Server-Authoritative & Least-Privilege)

### 1. Authentication, Handoff & Session Lifecycle
- Require server-side authentication on every non-public endpoint via centralized auth middleware (e.g., signed JWT or opaque server session).
- Verify token signature, expiration (`exp`), issuer/audience (`aud`), and authoritative role/ban state before business logic (do not trust stale JWT claims for role revocation). Return `401 Unauthorized` for missing/invalid tokens and `403 Forbidden` for insufficient permissions.
- Prefer `HttpOnly; Secure; SameSite` cookies over `localStorage` for token storage, keep access tokens short-lived, clamp exchanged SSO/handoff ticket `exp` to the shorter of ticket TTL and parent session `exp`, and restrict `CORS` to explicit allowed origins.
- Never auto-`POST` account linking, login approval, or state-changing actions inside `useEffect` solely from URL parameters (require an explicit user confirmation click).
- Scrub `?token=`, `?ticket=`, or `#token=` from the URL via `history.replaceState` before scene/API boot, send `Referrer-Policy: no-referrer` on auth pages, require a tab-scoped pending `state` nonce (guarded with `useRef` against React StrictMode double-invoke), and never allow a raw-JWT cross-origin fallback when an exchange ticket flow exists.

### 2. Feature-Scoped APIs, Anti-IDOR & Canonicalization
- Never accept `userId`, `ownerId`, or `role` from request body, query, or params in self-actions (e.g., `POST /skills/use`, `POST /shop/buy`). Always derive `actorId` from the verified token/session.
- Scope each endpoint strictly to one feature intent; never expose generic `PATCH /user` mass-assignment routes. Enforce resource ownership (`resource.ownerId === actorId`) or explicit role/permission checks server-side.
- Canonicalize identifiers, paths, and URLs once before dedupe/allowlist/ownership checks (`ObjectId.toLowerCase()`, `path.resolve()` + `path.relative()` with `/` normalization, `new URL()`).
- Enforce one shared predicate across payout, quota, and stats paths (no split logic where one path skips a guard), default privilege/eligibility flags fail-closed (`default: false`), and apply daily caps to loss/secondary reward paths as well as primary wins.

### 3. Server-Authoritative Logic & Atomic Concurrency
- Treat all client input as untrusted intent only (`itemId`, `skillId`, `quantity`). Never trust client-computed prices, balances, damage, cooldowns, XP, discounts, or eligibility flags.
- Prevent race conditions and double-spend using conditional atomic updates (e.g., `WHERE id = ? AND coins >= ?` or MongoDB `{ coins: { $gte: cost } }` with `$inc`), database transactions, or idempotency keys.

### 4. Strict Input Validation & Reverse-Proxy Rate Limiting
- Validate request schemas (types, bounds, enums, array lengths) at every API boundary (e.g., reject negative/fractional `quantity`, enforce `>= 1` and upper caps). Always use parameterized queries.
- Apply rate limiting per IP and per `actorId`, with stricter limits on auth and economy writes.
- Behind a reverse proxy (Nginx/Caddy), trust `X-Real-IP` / `X-Forwarded-For` **only** when `socket.remoteAddress` is loopback/trusted proxy; bound fallback in-memory rate-limit maps (`maxSize`) and fail safely instead of silently disabling limits on store outage.

### 5. Response Filtering, Realtime Broadcasts & Redaction
- Return only UI-needed fields via an explicit DTO/serializer on **both** initial HTTP `GET` responses and live SSE/WebSocket broadcasts—never broadcast raw state objects containing `sessionToken`, `clientId`, `userId`, or internal flags.
- Emit global/user realtime events only to an authenticated room (and ensure receive-only/sub-app sockets join that room explicitly so global events don't leak to unauthenticated sockets or drop for sub-apps).
- Log full errors server-side with tokens/cookies/session IDs redacted (never print secrets to stdout or forward raw stack traces / client error URLs containing credentials).

### 6. Outbound Fetch (SSRF), Image Proxy & Cloud Storage
- For any server-side URL fetch or image proxy: enforce `https:`, default port `443`, no `username`/`password` in URL, explicit host allowlist, `redirect: 'error'`, and resolve DNS to block private/loopback/CGNAT/link-local IPv4 & IPv6 ranges (including IPv4-mapped `::ffff:`).
- Validate image response magic bytes (`PNG`/`JPEG`/`WebP`/`GIF`), enforce a streaming byte cap, and bind cleanup to `res.on('close')` (Node 18+/24) while settling `drain` promises on `close`/`error`/`abort` so aborted clients never leak memory or hang proxies.
- Before deleting objects from R2/S3, validate strict bucket origin + allowed key prefix and verify the key is not still referenced by another DB record.

### 7. Browser Framing, `postMessage`, Localhost Bridges & CLI/Desktop
- Prefer `Content-Security-Policy: frame-ancestors <allowlist>` over blanket `X-Frame-Options` when authorized subdomains/embeds need framing.
- Always validate `event.origin` (and `event.source` where possible) in `message` handlers, and never pass `'*'` as `targetOrigin` when sending tokens, tickets, or sensitive user state via `postMessage`.
- Localhost helper/bridge servers (`127.0.0.1`): never set `Access-Control-Allow-Origin: *`, require a per-session Bearer token, reject unexpected browser `Origin` headers, and enforce root/extension allowlists on file operations.
- Desktop (Electron) & CLI scripts: restrict `shell.openExternal` to an explicit `http:`/`https:` allowlist, and invoke child processes via `execFileSync` / `spawn` with `{ shell: false }` and `--` argument separators instead of interpolated shell strings.

---

## Part 2: Optimization (Requests, Database & Bandwidth)

### 8. Dedicated Bulk / Batch Action APIs
- For multi-item actions ("Buy All", "Claim All", "Delete Selected"), provide a dedicated batch endpoint (`POST /shop/buy-bulk`) processed in one atomic DB operation instead of looping single-item client calls.
- Always enforce a maximum batch size per request to prevent payload abuse and DB lock contention.

### 9. Minimal DB Operations, Heavy-Array Filtering & Parallel Reads
- Project only required fields (`SELECT col1, col2` / `.select(...)` + `.lean()`); never load full heavy documents when a subset suffices.
- Filter or count large embedded arrays inside the database (`$filter`, `$size`, `$slice` in MongoDB) instead of shipping mega-arrays over the wire and filtering in Node.
- Bound list queries with pagination and hard limits, eliminate N+1 queries (`IN` / `$in`, `JOIN`, `bulkWrite`), ensure hot queries use indexes, and run independent queries concurrently with `Promise.all`.

### 10. Two-Tier Caching & Shared vs Per-User Split
- **Layer 1 — Frontend (UI) Cache**:
  - Cache read responses and catalogs on the client (`staleTime`/TTL, `ETag`/`304`), deduplicate concurrent reads, debounce search inputs, lock mutation buttons in flight, and invalidate affected keys after mutations. Never trust client cache for security checks.
  - **Never** send `Clear-Site-Data: "cache"` on HTML/SPA routes—it wipes immutable hashed JS/CSS/WASM bundles on every load.
- **Layer 2 — Server Cache**:
  - Cache read-heavy, semi-static data (catalogs, leaderboards, configs) in Redis/L1 with bounded TTL and explicit post-commit invalidation.
  - Split shared data from per-user data (e.g., `?includeSelf=0` for a shared global Top-50 cache vs per-user rank lookup) and coalesce concurrent cache misses with single-flight promises—**without** caching or propagating one caller's `401`/`403` to other waiters, and without deduplicating WebSocket gap-recovery reads that require fresh sequence state.

### 11. Realtime Consolidation & Tab-Lifecycle Hygiene
- Consolidate overlapping SSE/WebSocket streams onto one connection per client and memoize serialized broadcast frames per room/house instead of calling `JSON.stringify` per recipient.
- Pause non-critical polling while `document.hidden` is true, cooldown `focus`/`pageshow` resyncs (e.g., 15s), and add reconnect jitter (`2–8s`) to avoid thundering herds after deploys.

### 12. Image, Asset, Payload & Bundle Optimization
- Set explicit HTTP cache headers: `public, max-age=31536000, immutable` for content-hashed assets; `public, max-age=3600, stale-while-revalidate=86400` + `ETag` for mutable assets.
- Serve resized `WebP`/`AVIF` via CDN/object storage, enable `gzip`/`brotli`, and apply `loading="lazy"` on below-the-fold images (especially long lists like 50-row leaderboards behind per-IP image proxies).
- Code-split heavy overlays, cutscenes, dev panels, and secondary routes with `React.lazy` / dynamic `import()` so initial page load stays lean.

---

## Anti-Pattern Quick Reference

| Anti-Pattern | Fix |
| :--- | :--- |
| `POST /buy { userId, itemId, price }` | `POST /buy { itemId, qty }` — read `userId` from session, `price` from DB/cache |
| Auto-`POST` account link/approval in `useEffect` on URL params | Require explicit user click + scrub URL params + tab-scoped `state` nonce |
| `read -> check coins -> write` separately | Conditional atomic update or DB transaction |
| Raw state object pushed to SSE/WS or broadcast to all sockets | Explicit public DTO projection + emit only to `authenticated` room |
| Image proxy without IPv4/IPv6/magic-byte check or `drain` abort handling | Allowlist `https:443`, block private/`::ffff:` IPs, check magic bytes, settle on `close`/`error` |
| `Clear-Site-Data: "cache"` on HTML response | Use `Cache-Control: no-cache` on HTML + `immutable` on hashed assets |
| Fetching full leaderboard + per-user rank on every ambient poll | Split `?includeSelf=0` shared single-flight cache (isolate `401`/`403`) |
| Loading whole `User` doc / mega-arrays in Node to count/filter | Project minimal fields + `$filter`/`$size` in DB + `Promise.all` |
| 50 eager `<img>` rows hitting per-IP image proxy at once | Add `loading="lazy"` on below-the-fold rows + `WebP`/`AVIF` + `ETag` |
| Monolithic initial bundle with cutscenes/modals/dev panels | `React.lazy` / dynamic `import()` for non-critical routes & overlays |
| `execSync(\`cmd ${arg}\`)` or localhost bridge with `ACAO: *` | `execFileSync(..., { shell: false })` + `--`; per-session Bearer + reject browser `Origin` |

---

## Execution Workflow
1. **Audit**: Inspect auth/handoff, canonicalization, rate limits, DTO/realtime projection, SSRF/storage/framing, DB queries/caching, tab lifecycle, and bundle/asset delivery against Sections 1–12.
2. **Harden & Optimize**: Fix violations with minimal, centralized changes (middleware, shared predicates/validators, cache helpers, dedicated batch routes).
3. **Verify**:
   - Spoofed `userId`, uncanonicalized IDs/paths, client-computed values, and negative/oversized quantities are rejected or ignored.
   - Protected routes return `401`/`403` without a valid scoped token; concurrent spend requests cannot double-spend; auth redirects scrub URL secrets and require explicit confirmation for linking.
   - Live SSE/WS frames and HTTP responses expose only public DTO fields; outbound fetches block private IPs/redirects/invalid magic bytes and release resources on client disconnect.
   - Bulk UI actions send one batch request; DB queries project minimal fields (`$filter`/`$size`, no N+1, parallel independent reads); unchanged reads hit frontend + server cache (with shared vs per-user split and write invalidation); heavy UI chunks and below-the-fold images lazy-load with proper `Cache-Control` / `ETag`.
