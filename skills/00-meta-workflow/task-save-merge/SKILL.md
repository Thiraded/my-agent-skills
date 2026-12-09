---
name: task-save-merge
description: Safely merge a source branch into main via a local <branch>-main staging branch, commit-and-task-aware conflict resolution, full verification, local backup/main-<branch>-dd-mm-yy backup, and fast-forward merge into main.
---

# Safe Merge into Main

Merge a source `<branch>` into `main` through a local staging branch `<branch>-main` so `main` stays backed up, verified, and gains at most one merge task commit beyond `<branch>` (zero if already fast-forwardable).

## Steps

1. **Check preconditions**
   - Confirm `<branch>` (source) and `main` (target, default `main`) exist and the working tree is clean (`git status --short` is empty).
   - Compute today's local date as `dd-mm-yy` and normalize `<safe-branch>` by replacing any `/` in `<branch>` with `-`.

2. **Create a merge tracking task**
   - If the repository has a task CLI or issue tracker (e.g., `node scripts/task.mjs create`), create a scoped merge task tracking the integration of `<branch>` into `main` and record the task ID. Otherwise track the merge intent in the merge commit message.

3. **Create the local staging branch**
   - Run `git checkout -b <branch>-main <branch>`.
   - Keep `main` and `<branch>` untouched.

4. **Merge `main` into `<branch>-main`**
   - Run `git merge main`.
   - **If already up to date (`merge_needed = false`)**: Create zero new commits.
   - **If `main` has diverged (`merge_needed = true`)**:
     - Inspect commits on both sides (`git log --left-right --oneline HEAD...MERGE_HEAD`, `git show <sha>`).
     - Inspect related tasks/issues referenced by those commits or the repo's task tracker.
     - Resolve every conflict according to the intent of both the commits and their tasks.
     - Record each conflict point's file, colliding commits/tasks, root cause, and resolution for the final report.
     - Finish as **one single merge commit** referencing the merge task ID (if created).

5. **Verify on `<branch>-main`**
   - Run the project's full verification suite (typecheck, lint, tests, build, and runtime sanity checks) until there are zero errors and everything works normally.
   - **Single-commit invariant**:
     - If `merge_needed == true` and verification reveals a defect caused by the merge, fix it and fold the fix into the single merge commit with `git commit --amend --no-edit`, then re-run verification.
     - If `merge_needed == false` and verification fails, stop and report the failure instead of adding extra commits.

6. **Back up `main` locally**
   - Before advancing `main`, create a local backup branch at `main`'s current tip:
     `git branch backup/main-<safe-branch>-<dd-mm-yy> main`

7. **Fast-forward `main` from `<branch>-main`**
   - Run `git checkout main && git merge --ff-only <branch>-main`.
   - Verify the commit count invariant with `git rev-list --count main --not <branch> backup/main-<safe-branch>-<dd-mm-yy>`:
     - `0` when `merge_needed == false` (no new commit not from `<branch>` / `main`).
     - `1` when `merge_needed == true` (only the single merge task commit).

8. **Preserve local-only branches**
   - Keep `<branch>`, `<branch>-main`, and `backup/main-<safe-branch>-<dd-mm-yy>` intact; delete none of them.
   - Keep `<branch>-main` and `backup/main-<safe-branch>-<dd-mm-yy>` strictly local and private to the creator; push neither branch to any remote.
   - Push `main` only when the user explicitly asks to push.

9. **Record and report**
   - If a merge task was created, record the verification evidence, backup branch name, final `main` SHA, and merge/conflict causes in that task.
   - Report to the user:
     - Branches (`<branch>`, local `<branch>-main`, local `backup/main-<safe-branch>-<dd-mm-yy>`) and final `main` SHA.
     - Count of commits added to `main` outside `<branch>` (`0` or `1`).
     - Every merge/conflict point's cause and resolution (citing commits and tasks), or confirm a clean fast-forward with no merge commit.
     - Fresh verification results.
