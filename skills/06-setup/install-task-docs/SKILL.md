---
name: install-task-docs
description: >-
  Install the HamsterChat-style documentation architecture (AGENTS.md, CLAUDE.md,
  docs/README.md, docs/WORKFLOW.md, docs/VERIFICATION.md) and GitHub Issues task
  management system (scripts/task.mjs, scripts/sync-skills.mjs, .agents/skills/task-*)
  into a project repository. Use when setting up or bootstrapping docs, task
  workflow, verification protocol, or agent skills in a repository.
---

# Install Task & Docs System

Bootstrap a repository with a single-source-of-truth GitHub Issues task register (`scripts/task.mjs`), lean `AGENTS.md` + `docs/` router architecture, verification protocol (`docs/VERIFICATION.md`), and `.agents/skills/` mirrored to `.claude/skills/`.

## Steps

1. **Inspect target repository**:
   - Check `package.json` (or build config), `git status --short`, `git remote -v`, and any existing `AGENTS.md`, `CLAUDE.md`, `docs/`, or `.agents/skills/`.
   - Pick the project name and default verification command (for example `npm run verify:all`, `npm test`, or `npm run build`).
2. **Run installer**:
   - Preview first with `--dry-run` if the target already contains docs or skills:
     ```powershell
     node "C:\Users\ADMIN\.agents\skills\install-task-docs\scripts\install.mjs" "<target-dir>" --name "<ProjectName>" --verify-cmd "<cmd>" --packs all --dry-run
     ```
   - Run the actual install (omit `--dry-run`; pass `--force` only when overwriting is explicitly desired):
     ```powershell
     node "C:\Users\ADMIN\.agents\skills\install-task-docs\scripts\install.mjs" "<target-dir>" --name "<ProjectName>" --verify-cmd "<cmd>" --packs all
     ```
   - Pack options: `core` (`AGENTS.md`, `CLAUDE.md`, `docs/*`, `scripts/task.mjs`, `scripts/sync-skills.mjs`, `task-*`, `verify-before-done`), `team` (`agent-team`, `manager`), `daily` (`daily-report`), or `all` (default).
3. **Merge & customize**:
   - Merge any skipped files (such as existing `AGENTS.md` or `docs/README.md`) without dropping existing project rules or links.
   - Populate the `Project Guardrails` section in `AGENTS.md` and the `Project Feature Map` table in `docs/VERIFICATION.md` using real repository paths.
   - Re-run `node scripts/sync-skills.mjs` in `<target-dir>` if you edited any `.agents/skills/` file.
4. **Verify installation**:
   - Run `node scripts/sync-skills.mjs --check` in `<target-dir>` and confirm it outputs `PASS`.
   - If the repository has a GitHub remote and `gh auth status` succeeds, run `node scripts/task.mjs init` and `node scripts/task.mjs check`.
