# Workflow: Implement a Plan

How to execute a tracked implementation plan from `dev/todos/` phase by phase and
step by step. Plans come in three forms (see `dev/workflows/create-plan.md`):
short plan files, multi-phase plan folders, and iterative plan folders.

## Step 1 — Locate and read the plan

If the user did not name a plan, list `dev/todos/` and ask which one to work on.
Then read:

- **Short plan** — the single `<slug>.md` file.
- **Multi-phase plan** — `README.md`, `handoff.md` (all completed phase
  sections), and the relevant phase file(s).
- **Iterative plan** — the top-level `README.md`, the relevant
  `iteration-<N>/README.md`, `iteration-<N>/handoff.md`, and the relevant phase
  file(s).

If a multi-phase plan has **no `handoff.md`** (a plan written before the handoff
protocol), do **not** invent prior results. Initialize the scaffold from
`dev/workflows/create-plan.md`, mark phases that are already complete only where
their step checkboxes make it unambiguous, and ask the user to confirm anything
reconstructed from git history.

Identify every step that is **not yet `- [x]`**. A step is complete only when its
checkbox is `- [x]` (see *Completion marking*).

## Step 2 — Check the branch before touching any file

Run `git status --short --branch` and decide what the checked-out branch is, then
follow the matching row. Only the top row needs no question:

| Situation | Action |
|-----------|--------|
| On a branch that matches the plan | Implement — no question needed. |
| On `main` | **Stop and ask.** Never implement a plan on `main`. Propose the plan's `Branch:` name and create it only after the user agrees. |
| On a branch that does not clearly match the plan | Ask which branch to use. |
| Detached HEAD, a rebase or merge in progress, or uncommitted work that is not from this plan | **Stop and report.** Do not stash, reset, rebase, or force anything. |

The plan tree is history, not permission: a plan's `Branch:` line is a suggestion
for the branch *name*, not authorization to create, switch, or rename any branch.
Never create or switch a branch on your own, even when a plan is written for a
different branch. If the current branch is not the one the plan names — but is
clearly the right work branch — say so in the report rather than switching.

The **scope boundary**: implementing a plan produces commits on the checked-out
branch and nothing else. **No push, no tag, no merge, no rebase of a shared
branch, no branch deletion, no pull request, no publishing.** If the user asks
for one of those mid-run, finish the current step and commit it, then do the
requested action as its own task. Git runs only in the terminal, and pre-commit
hooks are never bypassed (no `--no-verify`; the `no-commit-to-branch` hook blocks
commits on `main` by design).

## Step 3 — Ask how much to implement

Ask the user to choose, unless their message already says:

| Option | Meaning |
|--------|---------|
| **A single step** | e.g. "implement 2.3" — the named step, then stop |
| **A phase** | every unchecked step of one phase, then stop |
| **All remaining phases** | run to the end of the plan |

For a run that crosses a phase boundary, also ask whether to compact after each
phase (`/smol` or `/newtask`) or run continuously. Record the answer for the rest
of the run; do not re-ask per phase.

## Step 4 — Context strategy for the run

- **Fresh context per phase** (the default for multi-phase runs) — at each phase
  start, re-read `README.md` → **Decisions (confirmed)**, then `handoff.md` →
  the status table and every completed phase section, then the phase file. The
  chat history and any compacted summary are not authoritative.
- **Continuous run** — still re-read the completed `handoff.md` sections at the
  phase boundary before starting the next phase.
- If a fact a phase depends on is missing or ambiguous in `handoff.md`, stop and
  record an open issue rather than guessing.

## Step 5 — Implement the steps sequentially

For each unchecked step in order:

1. Read the step (and the phase's `## Goal`, `## Files`, `## Notes`).
2. Consult `docs/dev/` first for the subsystem the step touches — the
   architecture docs (`docs/dev/architecture/`) and the language style guides
   (`docs/dev/guides/`); follow the `code-style` skill.
3. Implement the step's details.
4. Verify: run the step's tests (as planned per the agreed thoroughness) and
   any validation the step names.
5. Continue only when the step's tests and validation pass.
6. Mark the step `- [ ]` → `- [x]` in the plan file.
7. Commit the code change **and** the plan update together on the checked-out
   branch (see *Commit convention*).

Do not skip ahead to a later step, batch several steps into one commit, or
reorder steps without asking.

## Step 6 — Phase boundary procedure

At the end of a phase, before moving on:

1. Run the phase's `## Validation` command(s) exactly as written and record the
   exact commands and their results.
2. Write the phase's `## Phase N — <Title>` section in `handoff.md` — every field
   (`State`, `Changed files`, `Stable contracts`, `Tests`, `Deviations`,
   `Carry-forward`, `Open issues`) — and set its row in the status table.
3. Update the `README.md` phase row with ` ✓` and the plan `Status:` when it
   changes.
4. Mark `- [x]` on the phase's final `Record phase handoff` step.
5. Commit code, plan files, and `handoff.md` together:

   ```
   docs(viz): 3.4 — Record phase handoff

   Plan: viz-view-visibility — phase 3 handoff
   ```

6. If a validation command fails, record `blocked` in `handoff.md` with the
   failure, leave the handoff step unchecked, and report to the user — do not
   move to the next phase.

When the last phase of the plan is committed, set the plan `Status:` to `Done`
and ask the user whether to move the plan folder to `dev/todos/_done/` (do not
move it on your own).

## Completion marking

Checkboxes and the handoff status are the single source of truth for progress
across compactions:

- `- [ ]` → `- [x]` only after the step's tests/validation pass and its commit
  exists.
- The `README.md` phase row gets ` ✓` only when the handoff status is `Complete`.
- Never check a step or mark a phase complete that was not verified in this run
  or recorded as complete in `handoff.md`.

## Commit convention

One commit per step, conventional-commit style, with the step number and a
`Plan:` trailer:

```
<type>(<scope>): N.M — <short imperative summary>

<optional body: why, not what>

Plan: <plan-slug> — phase N step N.M
```

Examples:

```
feat(viz): 2.3 — Button icon and icon_only
Plan: viz-split-view — phase 2 step 2.3

fix(algebra): 1.4 — Preserve quadric sign in serialization
Plan: geometry-quadric-sign — phase 1 step 1.4

docs(viz): 3.4 — Record phase handoff
Plan: viz-view-visibility — phase 3 handoff

docs(changelog): 8.2 — Rename branch changelog to squashed hash
Plan: viz-act-polygon-vertex-tags — phase 8 step 8.2
```

`<scope>` is the touched subsystem (`viz`, `algebra`, `geometry`, `js`, `docs`,
…). Commit only code and the plan files for the step in question — never
unrelated work sitting in the tree.

## Context boundaries and compaction

- A phase boundary is a context boundary. After the handoff commit, the next
  phase can start in a fresh context: `README.md` → `handoff.md` → phase file is
  all it needs.
- If the context is compacted **mid-phase**, re-read the phase file and the
  completed `handoff.md` sections before continuing; do not redo already
  committed steps.
- If the user asked for compaction after each phase, stop at the phase boundary
  after the handoff commit and report so they can compact.

## Reporting

After each step or phase, lead with the outcome in plain language: what is now
true that was not before, what completed, what remains — and name the branch
carrying the commits. Paths, hashes, and commands belong in `handoff.md` and the
commit messages; do not paste diffs or logs. End with the next unchecked step (or
that the plan is done) and any open issue the user must decide.

## Checklist before you stop

- [ ] Branch check done; never committed on `main`; no branch created or switched
      without the user's agreement
- [ ] Scope respected: commits only — no push, tag, merge, PR
- [ ] Each committed step passed its tests/validation and is marked `- [x]`
- [ ] Phase validation gate run exactly as written
- [ ] `handoff.md` section written with every field; status table updated;
      `README.md` phase row marked ` ✓`; handoff step checked
- [ ] No hooks bypassed, no unrelated files mixed into a step commit
