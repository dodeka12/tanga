# Workflow: Create a Plan

How to author a tracked implementation plan under `dev/todos/`. Plans come in
three forms — short, multi-phase, and iterative. This workflow tells you how to
choose the form and gives the templates; the plan is later executed step by step
by `dev/workflows/implement-plan.md`.

## Step 1 — Ask which plan type to use

Before creating anything, ask the user to choose a plan type:

| Option | Form | Use when |
|--------|------|----------|
| **Short plan** | single file `dev/todos/<slug>.md` | a small, flat change that fits one ordered step list with no natural phases |
| **Multi-phase plan** | folder `dev/todos/<slug>/` with `README.md`, `handoff.md`, and numbered phase files | several independently shippable phases; a contract that later phases implement against; work spread over several subsystems |
| **Iterative plan** | folder `dev/todos/<slug>/` with a top-level `README.md` and `iteration-<N>/` subfolders | the full scope cannot be determined up front; each iteration ships a working increment and updates the overview |

Also settle (ask if it is not already clear from the request):

- **Plan name** — `<scope>-<topic>`, lowercase, hyphen-separated (e.g.
  `viz-split-view`, `viz-control-value-api`, `docs-example-gallery`).
- **Goal** — one sentence on what the plan delivers.
- **Test thoroughness** — how much unit testing each step plans for:

| Option | Meaning |
|--------|---------|
| `none` | no tests planned per step (the phase validation gate still runs) |
| `basic` | 1–3 happy-path tests per step |
| `standard` | happy path + key edge cases and error paths |
| `thorough` | happy path, edge cases, error paths, and boundary conditions |

- **Developer doc updates** — how the plan handles `docs/dev/`:

| Option | Meaning |
|--------|---------|
| `yes-inline` | add a `**Docs:**` note to every step that introduces a structural change, naming the `docs/dev/` file to create or update |
| `yes-phase` | cover all structural changes in the plan's final docs + changelog phase |
| `no` | plan no developer-doc updates |

TanGA's last phase is docs + changelog in every case (see *Authoring
principles*); `yes-inline` adds per-step notes on top.

## Step 2 — Gather ordering context

Before writing any plan content, work out the full scope and a dependency order
in which:

- no step or phase requires modifying, refactoring, or undoing work from a prior
  step or phase;
- foundation comes first (data model, wire contract, Python API), then the
  frontend and integration, then docs + changelog;
- each phase is a vertical slice that leaves the suite green.

Record that rationale explicitly — the `Phases` table plus `## Architecture
(short)` and `## Decisions (confirmed)` in the `README.md`.

Also identify the steps that introduce a **structural change** — a new module or
package, a new public interface or a changed one, a new protocol/contract, or a
cross-cutting design decision. Those are the steps that carry a `**Docs:**` note
under `yes-inline`.

Check the developer documentation for every subsystem the plan touches —
`docs/dev/` in general and, for anything architectural,
`docs/dev/architecture/` (`system-overview.md`, `type-system-and-storage.md`,
`geometry-module-layering.md`, `quadric-module.md`, `viz-architecture.md`,
`viz-controls-and-interactions.md`, `viz-theme-system.md`,
`typing-and-annotations.md`) and the language style guides in
`docs/dev/guides/` (`py-coding-style-guide.md`, `js-coding-style-guide.md`,
`cpp-coding-style-guide.md`). If the plan would **extend or modify** the
documented architecture — a new seam, protocol, wire message, control/view
pattern, or a change to a documented contract — stop and ask the user to confirm
before writing the whole plan.

### Multi-phase plans: every phase boundary is a context boundary

A fresh or compacted agent must be able to continue from `README.md` +
`handoff.md` + the next phase file alone. Design the phases so that no later
phase depends on facts that exist only in the chat, and note the
compaction-sensitive facts each phase has to record at its end: exact file names
(new modules, tests, fixtures), symbol names, contract shapes, and the exact
commands that passed. See [`handoff.md` — the phase handoff](#handoffmd--the-phase-handoff).

## Folder layout

### Multi-phase plan

```
dev/todos/<slug>/
├── README.md          # overview: goal, contract, phases table, handoff link
├── handoff.md         # cumulative context bridge across phases
├── 01-<phase-slug>.md
├── 02-<phase-slug>.md
└── ...
```

### Iterative plan

```
dev/todos/<slug>/
├── README.md          # overall intent; updated every iteration
├── iteration-1/
│   ├── README.md      # this iteration's goal, phases table, handoff link
│   ├── handoff.md     # this iteration's context bridge
│   ├── 01-<phase-slug>.md
│   └── 02-<phase-slug>.md
└── iteration-2/
    ├── README.md
    ├── handoff.md
    └── 01-<phase-slug>.md
```

- `<slug>` is `<scope>-<topic>`, e.g. `viz-split-view`,
  `docs-example-gallery`, `viz-control-value-api`.
- Phase files are **zero-padded two-digit** numbers in implementation order:
  `01-….md`, `02-….md`, ….
- A phase split into sibling pieces uses a **letter suffix**:
  `06a-….md`, `06b-….md`, `06c-….md` (still read in numeric-then-letter order).
- A phase that grows too large becomes a **nested folder**
  (`13-<slug>/README.md` + `part-a-….md`, `part-b-….md`, …) with a `## Parts`
  table instead of `## Phases`. See
  `dev/todos/_done/viz-sdf-viewer/13-algebra-result-mask-analytic-gradient/`
  for an example.
- Each `iteration-<N>/` folder has its own `README.md` + `handoff.md`; the
  top-level `README.md` links to the iterations and is updated as the plan
  develops. Finishing an iteration never requires refactoring a completed one.

## `README.md` — the overview

The `README.md` is the single place that explains *what* and *why*; the phase
files explain *how*. Use this shape:

```markdown
# <Name> — Overview

**Created:** YYYY-MM-DD | **Status:** Planned | **Branch:** `<branch-name>`

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular the
> [Python coding style guide](../../docs/dev/guides/py-coding-style-guide.md)
> and the
> [system overview](../../docs/dev/architecture/system-overview.md). See the
> subsystem docs for the area the step touches.

## Goal

<What the plan delivers, in plain language.>

## Architecture (short)

<The design in a few bullets: key files, data flow, the contract fixed up front.>

## Decisions (confirmed)

- <Decisions fixed before any implementation. Later phases do not reopen them.>

## Context Protocol

Each phase ends by recording its outcome in [handoff.md](./handoff.md), the
single cumulative context bridge for this plan. Before implementing a phase,
read `README.md` → **Decisions (confirmed)**, then the completed sections in
`handoff.md`, then the phase file itself. Chat history is not authoritative
across phases.

## Phases

| Phase | File | Summary |
|-------|------|---------|
| 1 | [01-<slug>.md](./01-<slug>.md) | <one-line summary> |
| 2 | [02-<slug>.md](./02-<slug>.md) | <one-line summary> |

**Context handoff:** [handoff.md](./handoff.md)

## Testing as you go

- <Per-subsystem validation commands, run each phase.>

## Non-goals

- <Explicitly out-of-scope items.>
```

Guidance:

- **`Status:`** starts `Planned`, moves to `In progress` while implementing, and
  `Done` when the plan is finished (see `dev/workflows/implement-plan.md`).
- **`Branch:`** names the branch the plan is expected to land on (e.g.
  `feat/viz-split-view`). The implementer suggests this name and asks before
  creating or switching a branch, and never implements a plan on `main`.
- **Developer docs block** — required in the `README.md` and in every phase file
  (short plans: at the top of the single file). Adjust the relative link depth
  to the file's location:

| File location | Relative prefix to `docs/dev/` |
|---------------|--------------------------------|
| `dev/todos/<slug>.md` | `../../docs/dev/` |
| `dev/todos/<slug>/README.md`, `dev/todos/<slug>/NN-*.md` | `../../../docs/dev/` |
| `dev/todos/<slug>/iteration-N/README.md`, `.../NN-*.md` | `../../../../docs/dev/` |

- **`Goal`** states the outcome, not the steps. If there are two competing
  approaches, pick one and record it under `Decisions (confirmed)`.
- **`Architecture (short)`** — enough design that each phase file can stay
  focused. For wire/API changes, include the canonical contract here (the exact
  JSON/API shape) and mark it as fixed up front.
- **`Decisions (confirmed)`** is the *Locked Decisions* list: the fixed contract
  every phase reads first. A decision recorded here is not reopened by a later
  phase.
- **`Phases` table** — one row per phase file, in order; the index an implementer
  reads first. A finished phase gets ` ✓` appended to its link cell.
- **`Testing as you go`** — the validation commands per subsystem:

  | Area | Command |
  |------|---------|
  | Python tests | `uv run pytest -rs` (or a narrower `uv run pytest py/tests/viz -q`) |
  | Python lint | `uv run ruff check .`, `uv run ruff format --check .` |
  | Python types | `uv run ty check` |
  | JS tests | `npm --prefix js/dev test` |
  | JS syntax | `npm --prefix js/dev run check` |
  | Viewer bundle | `uv run python tools/build-viewer-js.py --check` |
  | Example docs | `uv run python tools/generate-example-docs.py --check` |
  | Docs | `uv run mkdocs build --strict` |

- **`Non-goals`** — what is deliberately out of scope, so the plan has a hard
  edge.

## Short plan file

A single file, `dev/todos/<slug>.md`, for work that fits one ordered list:

```markdown
# <Plan Title>

**Created:** YYYY-MM-DD | **Status:** Planned | **Branch:** `<branch-name>`

> **Always consider the developer docs** under `docs/dev/` ... <same block as above>

## Goal

<One paragraph: what this plan delivers and why.>

## Steps

- [ ] **1 — <Step title>**
  - <Concrete, checkable detail.>
  - **Tests:** <What to test, scaled to the agreed thoroughness. Omit if `none`.>
  - **Docs:** <`docs/dev/` file to update. Omit unless `yes-inline` and structural.>
- [ ] **2 — <Step title>**
  - <...>

## Validation

<The gate to run before the last step is committed.>
```

## Phase files

Each phase is one file named `NN-<slug>.md` (or `NNa-<slug>.md`). Use this
shape:

```markdown
# Phase N — <Title>

← [Back to Overview](./README.md) · [Phase handoff](./handoff.md)

> **Always consider the developer docs** under `docs/dev/` ... <same block, adjusted depth>

## Goal

<What this phase delivers. How the system state changes by the end of this phase.>

---

## Inputs From Previous Phase

<Phase 1: no prior phases — read `README.md` → **Decisions (confirmed)**, then
this file. Phase 2+: read `README.md` → **Decisions (confirmed)**, then
`handoff.md` → the completed Phases 1..N-1 sections, then this file. Chat
history is not a source of truth.>

---

## Files

- New: `<path>`
- Edit: `<path>`

## Steps

- [ ] **N.1 — <Step title>**
  - <Concrete, checkable detail.>
  - **Tests:** <What to test for this step, scaled to thoroughness. Omit if `none`.>
  - **Docs:** <`docs/dev/` file to create or update. Omit unless `yes-inline` and structural.>
- [ ] **N.2 — <Step title>**
  - <...>
- [ ] **N.M — Record phase handoff**
  - Run the `## Validation` gate below exactly as written.
  - Write this phase's section in `handoff.md` (every field — see below).
  - Commit code, plan files and `handoff.md` together on the checked-out branch
    (commit only — no push, no pull request).
  - Mark this step `- [x]` only after the handoff section is written and
    committed; if a validation command fails, record `blocked` in `handoff.md`
    and leave this step unchecked.

## Validation

`<command>`

## Notes

- <Anything the implementer needs to know.>
```

Guidance:

- **Number steps `N.M`** to match the phase number (`1.1`, `1.2`, …; `6a.1`,
  …). The commit message for a step is `type(scope): N.M — <summary>` with a
  `Plan:` trailer (see `dev/workflows/implement-plan.md`).
- **One step = one committable, checkable unit.** Each `- [ ]` step must be
  small enough to implement, validate, and commit alone. Nested list items are
  for the step's concrete details, not separate steps.
- **`## Inputs From Previous Phase`** is mandatory in every phase file of a
  multi-phase (or iterative) plan, between `## Goal` and `## Steps`, and must
  state that chat history is not a source of truth.
- **`## Validation` is mandatory** — the runnable command(s) that gate the
  phase. Every phase ends with a runnable validation; there is no "test phase
  at the end".
- **The final `N.M — Record phase handoff` step is mandatory** in every phase
  file of a multi-phase (or iterative) plan.
- **`## Files`** (optional) — list the new/edited files up front so the
  implementer knows the blast radius.
- **`## Notes`** (optional) — caveats, references, or decisions specific to the
  phase.

## `handoff.md` — the phase handoff

The single, cumulative context bridge for a multi-phase plan: it lets a fresh or
compacted context continue from durable files instead of chat history. Short
plans have no phase boundary and no `handoff.md`; iterative plans keep one
`handoff.md` per iteration folder.

### Lifecycle

- `create-plan` creates it with the context protocol, a status table listing
  every phase as `Not started`, and empty phase sections — never pre-filled
  results.
- Each phase writes or updates its own `## Phase N — <Title>` section at its
  phase end, inside the `Record phase handoff` step.
- The implementer commits it with the phase-completion commit, on the branch
  that is already checked out and without pushing.
- It moves with the plan to `dev/todos/_done/` when the plan completes.

### Reading order (every phase)

1. `README.md` → **Decisions (confirmed)**
2. `handoff.md` → status table and the completed phase sections
3. the phase file being implemented

Chat history and compacted summaries are not authoritative. If a stable contract
from an earlier phase is missing or unclear, stop and record an open issue
rather than guessing.

### `handoff.md` template

```markdown
# <Plan Title> — Phase Handoff

> Context bridge for this plan. Read `README.md` → **Decisions (confirmed)**
> first, then the completed sections below, then the phase file you are about to
> implement. Chat history is not authoritative.

## Status

| Phase | State | Notes |
|-------|-------|-------|
| 1 | Not started | |
| 2 | Not started | |
| ... | ... | ... |

## Phase <N> — <Phase Title>

**State:** `complete` | `blocked`

**Changed files:** exact paths created, modified, renamed, or deleted.

**Stable contracts:** exact type ids, function/helper names, event/message
names, data shapes, and file paths a later phase must reuse verbatim.

**Tests:** test file names, fixture/helper names, and the exact commands run
with pass/fail/skipped results.

**Deviations:** any divergence from the plan and why, or `None`.

**Carry-forward:** facts the next phase must use.

**Open issues:** unresolved questions or risks that do not block this phase, or
`None`.
```

### Status values

- `Not started` — the phase has not begun.
- `In progress` — its steps are being implemented.
- `Complete` — every step, including the handoff step, is `- [x]` and validation
  passed.
- `Blocked` — validation or a step failed; the failure is recorded in the phase
  section.

The `README.md` phase row gets ` ✓` only when the handoff status is `Complete`.

### Writing rules

- Write exact, reusable facts, not narrative. A later agent must be able to
  resume without redoing discovery.
- Record the compaction-sensitive details explicitly: file names, fixture/helper
  names, generated or schema strings, deviations, and the exact commands that
  passed.
- Do not invent results. An unrun command or unknown state is recorded as such,
  never as a pass.
- Do not paste full diffs or logs; link to files and commits.
- Corrections to an earlier section go in the current phase section; history is
  not silently edited.
- `handoff.md` is the durable record for identifiers — paths, hashes, commands,
  counts. The chat summary is its plain-language counterpart and never replaces
  it.

## Iterative plans

An iterative plan holds a top-level `README.md` plus `iteration-<N>/` folders:

- The **top-level `README.md`** holds the overall intent and an iterations table
  and is updated at the end of every iteration:

  ```markdown
  # <Plan Title> — Overview

  **Created:** YYYY-MM-DD | **Status:** In progress (iteration 2)

  > **Always consider the developer docs** ... <developer-docs block>

  ## Intent
  <Overall goal in plain language.>

  ## Iterations

  | Iteration | Goal | Status |
  |-----------|------|--------|
  | [1](./iteration-1/README.md) | <goal> | Complete ✓ |
  | [2](./iteration-2/README.md) | <goal> | In progress |
  ```

- **Starting iteration N** — create `iteration-<N>/README.md` (own goal, phases
  table, `Branch:` line, `Context handoff:` link), `iteration-<N>/handoff.md`
  (fresh status table, all phases `Not started`), and its phase files. Use the
  same templates as a multi-phase plan; the developer-docs block uses one extra
  `../` level (`../../../../docs/dev/`).
- **Finishing iteration N** — write its final phase handoff, then update the
  top-level iterations table and record what the iteration discovered (what
  changed in the plan, what the next iteration should focus on).
- Each iteration is **independently shippable**: a completed iteration is never
  reopened for refactoring by a later one.

## Authoring principles

- **Foundation before surfaces.** Data model, wire contract, or Python API
  first; frontend, integration, and examples after.
- **One step = one committable unit.** A step small enough to implement,
  validate, and commit alone.
- **Each phase ends green.** Every phase file has a runnable `## Validation`
  gate; there is no "test phase at the end".
- **Docs + changelog are the last phase.** The final phase of every plan updates
  the affected `docs/dev/` pages and the branch changelog per
  `dev/workflows/changelog.md`. Under `yes-inline`, steps that introduce a
  structural change carry a `**Docs:**` note as well.
- **Never guess.** If the scope, a design decision, the plan type, or the
  architecture extension is ambiguous, stop and ask.
- **The plan file is the contract.** The plan carries exact paths, names, and
  commands; the chat message about the plan does not.
- **Lock decisions up front.** Anything settled during planning goes into
  `Decisions (confirmed)` so later phases do not reopen it.
- **Compaction-safe.** Every fact a later phase needs must live in a durable
  file (`README.md`, `handoff.md`, the phase file) — never only in the chat.
- **Examples.** Plans that add or edit `py/examples/` follow
  `dev/workflows/example-docs.md` (description + `Keywords:` header).
- **Changelog.** A branch changelog entry follows `dev/workflows/changelog.md`
  (title rule via `tools/last-release.py`); the PR follows
  `dev/workflows/pull-request.md`.

## Talking to the user about the plan

Lead with what the plan achieves and the decisions that need the user's
agreement. Keep exact paths and step lists in the plan files; read them
yourself before answering. When the user must choose something (plan type, test
thoroughness, an architectural extension), ask **one** question with plain-word
options instead of a wall of prose. Do not paste plan files into the chat.

## Checklist before you stop

- [ ] Plan type confirmed by the user; plan name, goal, test thoroughness, and
      developer-doc strategy agreed
- [ ] Ordering: no step or phase reworks a prior one; foundation first; each
      phase ends green
- [ ] `docs/dev/` read for the touched subsystems; any architecture extension
      confirmed with the user
- [ ] `README.md`: goal, architecture, decisions (confirmed), context protocol,
      phases table, testing as you go, non-goals, developer-docs block, branch
      line
- [ ] `handoff.md` exists with the context protocol, a status table (all phases
      `Not started`), and empty phase sections — nothing pre-filled
- [ ] Every phase file: developer-docs block, inputs from previous phase,
      numbered steps with tests/docs notes per the agreed options, a final
      `Record phase handoff` step, a runnable `## Validation`
- [ ] Final phase covers docs + changelog
- [ ] `README.md` links every phase file and `handoff.md`; every phase file links
      back to `README.md` and `handoff.md`
- [ ] Nothing invented or pre-filled
