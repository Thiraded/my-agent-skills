# Verification & Slop-Prevention Protocol

> Last Updated: {{DATE}}

## 1. The Upside-Down Pyramid of Verification

Invest effort from top to bottom — never treat a longer prompt rule as a substitute for a failing automated check:

1. **Deterministic Enforcement (Widest — Invest Most Here):** Compilers, typecheckers, linters, schema/guardrail checks, and automated integration/E2E tests (`{{VERIFY_CMD}}`). When something fails here, delivery is blocked deterministically.
2. **Evidence-Based Review (Middle):** Show pasted tool outputs, real HTTP/WebSocket responses, UI screenshots, and CI/release asset verification rather than verbal claims.
3. **Minimal Rules Files (Narrowest — Use Sparingly):** Keep `AGENTS.md` concise and focused on boundaries requiring human judgment.

> **Core Rule:** Every time an issue has to be fixed or corrected more than once, turn that fix into an automated check in `scripts/` instead of adding more prose rules.

---

## 2. Project Feature Map

Keep feature boundaries clear so changes do not guess locations or break sibling surfaces (populate this table for your repository):

| Feature Area | Source & Runtime Boundaries |
| --- | --- |
| **Core / Domain** | Add core modules and entrypoints |
| **API / Backend** | Add routes, controllers, models, and auth middleware |
| **UI / Frontend** | Add views, modals, state stores, and theme files |
| **CI / Release** | Add workflow files and build/deploy scripts |

---

## 3. Mandatory Verification & Evidence by Changed Surface

Run and report verbatim outputs before claiming completion:

1. **Application / Library Code Changed:**
   - Run `{{VERIFY_CMD}}` (plus any surface-specific typecheck, lint, or unit/integration suites).
2. **UI / Visual Surfaces Changed:**
   - Run automated UI/style guardrails if configured.
   - Capture live UI inspection/screenshots after the final edit (covering Light and Dark modes if applicable).
3. **API / Contract / Auth / Persistence Changed:**
   - Run affected consumer/contract tests and verify backward compatibility or migration behavior.
4. **CI / Release Changed:**
   - Verify workflow runs (`gh run list`) and release assets (`gh release view <tag>`) after publishing.
5. **Documentation Changed (`docs/`, `AGENTS.md`, `README.md`):**
   - Verify `Last Updated` dates are current, links resolve, and no outdated symbols remain in AI-facing docs.
6. **Honest Caveat Reporting:**
   - Explicitly list every path, OS target, or live server/DB environment that was **not** tested after the final edit. Never extrapolate a partial pass as a full pass.

---

## 4. Required Handoff Format: Audit Trail, Visual Proof & Independent Verification

A "done" report without reproducible proof and an audit trail is incomplete. Every task handoff MUST include all 4 blocks below so the user can inspect **what changed**, **what evidence supports it**, **how to inspect screenshots/visuals**, and **how to verify every claim independently**:

### A. Audit Trail of Changes
1. **Changed Files & Symbols Table:** List every modified/created/deleted file with a clickable link, modified function/component names, and the *reason* for each change.
2. **Diff Verification Command:** Provide the exact `git diff --stat` / `git status --short` command for the changed files so the user can inspect the exact scope untouched by unrelated WIP files.

### B. Visual & Screenshot Evidence
- Required whenever a task touches visible UI, theme CSS, or layout behavior:
  - Save screenshots under `docs/evidence/<issue-or-topic>/` (or reference verified runtime captures) covering applicable visual states (e.g., Light Mode and Dark Mode).
  - Under each screenshot, explicitly state:
    1. **What it shows** (exact screen/state visible).
    2. **Where the capture came from** (real browser / app screen after the final edit — never an old screenshot).
    3. **How to re-capture it** (exact URL/route/click path).

### C. Independent Verification Steps
Give the user a **1–3 minute copy-paste / click checklist** to spot-check every claim directly:
- **Re-run Commands:** Exact shell commands the user can paste (`{{VERIFY_CMD}}`, `git diff <file>`).
- **Live Spot-Check Steps:** Step-by-step clicks/endpoints to inspect the change.
- **Source Links:** Clickable links/timestamps when citing documentation or external specs.

### D. Copy-Ready Final Report Structure

```markdown
### 1. Audit Trail
- `<file>` (`<symbol>`) — <what changed & why>

### 2. Evidence & Visual Proof
- Command outputs (run AFTER the final edit): `<exact command>` -> `<pass/fail counts>`
- Visual captures: `<screenshot link or runtime proof>` — <what it proves>

### 3. Independent Verification
1. Re-run checks: `<exact command>`
2. Inspect diff: `git diff -- <files>`
3. Live spot-check: <1-2-3 click/endpoint steps>

### 4. Honest Caveats
- <explicit list of untested OS, live server, or DB paths>
```
