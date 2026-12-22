---
name: create-plan
description: 'Author a tracked implementation plan under dev/todos/ — a short single-file plan, a multi-phase plan folder (README.md overview + handoff.md + numbered phase files), or an iterative plan folder (README.md + iteration-N/ subfolders). Multi-phase plans carry a cumulative handoff.md so later phases survive context compaction. Use when the user asks to plan, design, break down, or scope a task, feature, fix, or change before implementing. Asks the user which plan type to use before creating anything.'
---

# Create Plan

Author a tracked implementation plan under `dev/todos/` that `implement-plan`
executes phase by phase and step by step.

## Read the full workflow first

`dev/workflows/create-plan.md` is authoritative: plan forms and layout, the
`README.md` / phase / `handoff.md` templates, the handoff protocol, the authoring
principles, and the checklist. Follow it.

## Step 1 — Ask which plan type to use, before creating anything

| Option | Form |
|--------|------|
| **Short plan** | single file `dev/todos/<slug>.md` — small, flat change |
| **Multi-phase plan** | folder `dev/todos/<slug>/`: `README.md` overview + `handoff.md` + numbered phase files `01-*.md`, `02-*.md`, … |
| **Iterative plan** | folder `dev/todos/<slug>/`: top-level `README.md` + `iteration-<N>/` subfolders, each with its own `README.md`, `handoff.md`, and phase files |

Also settle (ask if not clear): the **plan name** (`<scope>-<topic>`), the
**goal**, the **test thoroughness** (`none` / `basic` / `standard` / `thorough`),
and the **developer-doc update strategy** (`yes-inline` / `yes-phase` / `no`).
TanGA's last phase is docs + changelog in every case.

## Step 2 — Check the developer documentation

Always read `docs/dev/` — especially `docs/dev/architecture/`
(`system-overview.md`, `type-system-and-storage.md`,
`geometry-module-layering.md`, `quadric-module.md`, `viz-architecture.md`,
`viz-controls-and-interactions.md`, `viz-theme-system.md`,
`typing-and-annotations.md`) and the language style guides in `docs/dev/guides/`
(`py-coding-style-guide.md`, `js-coding-style-guide.md`,
`cpp-coding-style-guide.md`) — for the subsystem(s) the plan touches, before
writing the plan files. The plan must make new code align with the documented
architecture, not silently diverge from it.

If the plan would **extend or modify** the documented architecture — a new seam,
protocol, wire message, control/view pattern, or a change to a documented
contract — **stop and ask the user to confirm before writing the whole plan.**
Never assume the extension is acceptable.

## Required block in every plan file

Every plan file (short plan, `README.md`, and every phase file) carries the
developer-docs block immediately after the title, with the relative link depth
adjusted to the file's location:

> **Always consider the developer docs** under `docs/dev/` when implementing any
> step in this plan — in particular the Python coding style guide and the
> architecture docs for the subsystem the step touches.

## Multi-phase plans: the handoff protocol

Every phase boundary is a context boundary: a fresh or compacted agent must be
able to continue from `README.md` + `handoff.md` + the next phase file alone.

- Create `handoff.md` with the context protocol, a status table listing every
  phase as `Not started`, and empty phase sections. Never pre-fill results.
- Link `handoff.md` from the `README.md` (`Context handoff:` line) and from
  every phase file.
- Give every phase file a `## Inputs From Previous Phase` section (between
  `## Goal` and `## Steps`, stating that chat history is not a source of truth)
  and a final `- [ ] **N.M — Record phase handoff**` step.
- `handoff.md` and the exact section fields (`State`, `Changed files`,
  `Stable contracts`, `Tests`, `Deviations`, `Carry-forward`, `Open issues`) live
  in `dev/workflows/create-plan.md`.

## Hard rules

- **Never guess.** If the task, scope, a design decision, or the architecture
  extension is ambiguous, stop and ask the user a specific question.
- The plan files carry exact paths, names, and commands; the chat message about
  the plan does not — lead with what the plan achieves and the decisions that
  need agreement, and ask a question as one question with plain-word options.

## Repo conventions

- Plans live under `dev/todos/`; finished plans move to `dev/todos/_done/`.
- The plan is executed later by `dev/workflows/implement-plan.md`.
- Run Python with `uv run python ...` / `uv run pytest ...` (never bare `python`).
- Final phase is always docs + changelog (`dev/workflows/changelog.md`,
  `dev/workflows/pull-request.md`); plans that touch `py/examples/` also follow
  `dev/workflows/example-docs.md`.
