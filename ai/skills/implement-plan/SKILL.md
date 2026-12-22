---
name: implement-plan
description: 'Implement a tracked plan from dev/todos/ — short file, multi-phase folder (README.md + handoff.md + phase files), or iterative folder. Checks the checked-out branch and asks before any branch change, asks how much to implement (step, phase, all phases) and for full-plan runs whether to compact after each phase, then implements each step sequentially: verifies, marks it complete, commits to the current branch, and writes the cumulative handoff.md at each phase end. Never creates or switches a branch, never pushes, merges, tags, or opens a pull request — those are the user''s own steps. Use when the user asks to implement, execute, or work through a plan, or references a file or folder under dev/todos/.'
---

# Implement Plan

Execute a tracked implementation plan from `dev/todos/` phase by phase and step
by step.

## Read the full workflow first

`dev/workflows/implement-plan.md` is authoritative: reading order, the branch
check, the scope boundary, completion marking, the commit convention, the phase
boundary procedure, and the reporting shape.

## Plan forms

1. **Short plan** — single file with a flat `- [ ]` step list.
2. **Multi-phase plan** — `README.md` + `handoff.md` + numbered phase files
   (`01-*.md`, …).
3. **Iterative plan** — top-level `README.md` + `iteration-<N>/` subfolders, each
   with its own `README.md`, `handoff.md`, and phase files.

A step is complete only when its checkbox is `- [x]`. If a multi-phase plan has
no `handoff.md` (a plan written before the handoff protocol), do not invent prior
results — initialize the scaffold, mark only unambiguous phases, and ask the
user to confirm anything reconstructed from git.

## Branch and scope (hard boundary)

- Run `git status --short --branch` before the first edit. Never implement on
  `main`: stop and ask, propose the branch named in the plan's `Branch:` line,
  and create it only after the user agrees. On a branch that does not clearly
  match the plan, ask which to use. On a detached HEAD, a rebase/merge in
  progress, or uncommitted work that is not yours, stop and report — never stash,
  reset, rebase or force.
- The output is commits on the checked-out branch — nothing else. **No push, no
  tag, no merge, no rebase of a shared branch, no branch deletion, no pull
  request, no publishing.** If the user asks for one mid-run, finish the step and
  commit, then do it as its own task.
- Git runs only in the terminal, and pre-commit hooks are never bypassed with
  `--no-verify`.

## Procedure

1. Ask how much to implement (single step / full phase / all phases) and, when
   the run crosses a phase boundary, whether to compact after each phase
   (`/smol` or `/newtask`) or run continuously.
2. At the start of each phase, re-read `README.md` → **Decisions (confirmed)**,
   `handoff.md` → completed sections, and the phase file. Chat history is not
   authoritative.
3. Implement **one step**; consult `docs/dev/` first (see the `code-style` skill).
4. Verify; continue only when the step's tests and validation pass.
5. Mark `- [ ]` → `- [x]` in the plan file.
6. Commit code + plan update with a conventional message and a `Plan:` trailer,
   e.g. `feat(viz): 2.3 — Button icon/icon_only` with
   `Plan: viz-split-view — phase 2 step 2.3`.
7. At the end of a phase, run its `## Validation` gate, write the phase section
   in `handoff.md`, mark the `Record phase handoff` step and the `README.md`
   phase row, and commit all of it together.
8. Repeat for the next step/phase.

## Hard rule — never guess

If the plan, a step, its acceptance criteria, or its validation command is
ambiguous, stop and ask the user one specific question. Do not implement and do
not invent details.

## Reporting

Lead with the outcome in plain language: what is now true that was not before,
what completed, what remains — and name the branch carrying the commits. Paths,
hashes, and commands belong in `handoff.md` and the commit messages.

## Repo conventions

- Run Python with `uv run python ...` / `uv run pytest ...` (never bare `python`).
  JS checks run with `npm --prefix js/dev test` and `npm --prefix js/dev run check`.
- Follow `dev/workflows/changelog.md` and `dev/workflows/pull-request.md` when
  relevant.
