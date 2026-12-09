# {{PROJECT_NAME}}

> Last Updated: {{DATE}}

## Orientation & Documentation
- Read `AGENTS.md` and the assigned GitHub Issue first. Consult [docs/README.md](docs/README.md) as a topic router only when the path is unknown; read only the specific doc needed.
- Treat `docs/history/` as historical evidence, not active instructions.
- Write all engineering and AI-consumed documentation in **English**, include `> Last Updated: YYYY-MM-DD` at the top, keep it concise and accurate to live code, and update affected docs in the same task whenever architecture, ownership, UI boundaries, APIs, or commands change.

## Work Register & Task Lifecycle
- GitHub Issues (`node scripts/task.mjs`) is the sole work register (`docs/tasks/` is retired).
- Before editing, run `git status --short` and `node scripts/task.mjs list`; respect other owners' `files_areas` and leave unrequested backlog items untouched.
- Read [docs/WORKFLOW.md](docs/WORKFLOW.md) once for new work. Every new ticket must be authored from creation as an execution-ready English handoff spec (`node scripts/task.mjs create --body-file ...`) with exact `file:line` context, ordered implementation steps (files & symbols), pitfalls & re-plan triggers, acceptance criteria, and verification plan. When the user reviews completed work and requests follow-up edits, continue inside the existing Task ID (reopen if closed; create no duplicate tasks) and close as `DONE` only after user acceptance is confirmed.

## Research & Skills
- Locate symbols with `rg` and read only needed line ranges; load skills on demand.
- Edit project skills only under `.agents/skills/`, then run `node scripts/sync-skills.mjs` (`.claude/skills/` is an auto-generated mirror).

## Verification & Safety
- Follow [docs/VERIFICATION.md](docs/VERIFICATION.md): run fresh surface checks (`{{VERIFY_CMD}}`), report actual post-edit results and untested caveats honestly, and never reuse stale check outputs.
- Build for release, commit, or deploy only on explicit user request.
- Keep secrets, API keys, and private infrastructure IPs out of documentation and source files.

## Multi-Agent Teams
- One owner handles ordinary tasks; spawn extra agents only when the user explicitly requests a team workflow.

## Project Guardrails
- Add project-specific architecture, UI/theme, API, or style guardrails here as they emerge.
