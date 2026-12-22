# AGENTS.md

Maintainer and agent rule set for the TanGA repository. This is the canonical,
harness-agnostic guidance: Cline, GitHub Copilot, and any other agent setup link here. Do not
duplicate these rules in harness-specific files — update this file or a canonical skill instead.

## Project purpose and layout

- TanGA is a Python and C++ library for **interactive technical visualization** and **geometric
  algebra (Clifford algebra)** — two independent toolkits under one roof. Visualization builds
  animated, interactive 3D and 2D scenes in the browser (live WebSocket-driven Three.js viewer,
  standalone HTML export with animation, glTF/GLB, PNG, MP4). Geometric algebra provides sparse
  multivectors over vector spaces of up to 31 dimensions with arbitrary signature (Euclidean,
  projective, conformal: E2/E3, P2/P3, N2/N3, PGA2/PGA3), backed by a C++17 template core with a
  zero-setup Python interface (`pytanga`).
- The C++ core lives in `cpp/`: `Tan.Core` (bit utilities, assertions, value formatting), `Tan.Math`
  (matrices, Gaussian elimination, congruence), `Tan.GA` (blades, multivectors, GA products,
  inversion), `Tan.Crypt` / `Tan.Crypt.Test` (key-material stubs and NTRU-style experiments), and
  `Tan.App.Test` (executable examples and experiments).
- The Python package lives in `py/pytanga/` (pybind11 bindings over the C++ core, auto-compiled via
  `codegen/`): `algebra/`, `basis/`, `blade_mask/`, `codegen/`, `matrix/`, `solver/`, `tensor/`,
  `geometry/`, `expression.py`, and `viz/` (scene/layout/overlay model, viewer template JS,
  export). The pytest suite in `py/tests/` mirrors the package layout; runnable demos live in
  `py/examples/`.
- The live frontend JavaScript is `py/pytanga/viz/templates/**/*.js`; `js/dev/` holds its node-only
  toolchain (`tests/*.test.mjs` unit tests, `check-syntax.mjs`, `reconcile-smoke.mjs`,
  `anim-export-smoke.mjs`); `js/tanga-viewer.js` is a build artifact of
  `tools/build-viewer-js.py`.
- C++ dependency direction is strictly downward: `Tan.Core` → `Tan.Math` → `Tan.GA` →
  `Tan.App.Test`. The Python geometry layering is in
  [docs/dev/architecture/geometry-module-layering.md](docs/dev/architecture/geometry-module-layering.md).
  `py/pytanga/viz/` follows the unified controls/interactions architecture in
  [docs/dev/architecture/viz-controls-and-interactions.md](docs/dev/architecture/viz-controls-and-interactions.md)
  (one `(id, event)` registry, `ControlView` wraps a `Control`, events sent via `sendEvent`).
- `docs/` is the MkDocs Material documentation site (`docs/dev/` developer docs, `docs/py/` and
  `docs/cpp/` API guides, `docs/changelog/`); `dev/` holds tracked plans (`dev/todos/`), design
  notes (`dev/notes/`), and the contributor + AI procedures (`dev/workflows/`); `tools/` holds
  build, packaging, viewer-bundle, example-docs, changelog, and license-header scripts; `ai/skills/`
  holds the canonical AI skills.
- `precompiled/` holds platform-wheel build output (git-ignored). The package ships its docs and
  examples through `py/pytanga/install_docs.py`, `install_examples.py`, and `install_info.py`.

## Tooling defaults

- Run Python through `uv run ...` — `uv run python ...`, `uv run pytest`, `uv run ruff`, `uv run ty`,
  `uv run mkdocs` — never a bare `python ...`, so the project virtual environment and its
  dependencies are used.
- Never install or upgrade a package, and never add a dependency, without asking the user first: no
  `uv add`, `uv pip install`, `pip install`, or a global tool install. Name the package, say in one
  sentence why the task needs it and what it costs (a `uv.lock` change, a new published dependency),
  and wait for approval. Until then use only what the lockfile already provides, or ask how to
  proceed.
- The gate, before a change is complete: `uv run pytest -rs`, `uv run ruff check .`,
  `uv run ruff format --check .`, `uv run ty check`, `uv run python tools/build-viewer-js.py --check`,
  `uv run python tools/generate-example-docs.py --check`, `uv run mkdocs build --strict`. The JS
  gate is local only (CI is Python-only): `npm --prefix js/dev test` and
  `npm --prefix js/dev run check` (equivalently `node --test 'js/dev/tests/*.test.mjs'` and
  `node js/dev/tests/check-syntax.mjs`). Run the narrower command when a full gate is not practical.
- `uv run pytest -rs` prints the reason for every skipped test: confirm each skip is expected. The
  only expected skips are the offline-export tests in `py/tests/viz/test_export_delivery.py` (they
  need the Node.js/esbuild toolchain); investigate anything else.
- Every new source file starts with the two-line header `# SPDX-License-Identifier: Apache-2.0` /
  `# Copyright 2021 Christian Perwass`. Run `uv run python tools/add_license_headers.py` to stamp
  missing headers.
- Use git only in the terminal. Pre-commit hooks are never bypassed with `--no-verify`; the
  `no-commit-to-branch` hook blocks commits on `main` by design.
- **Implementing a plan is implementing a plan.** A plan run commits to the branch that is already
  checked out and stops there. It never creates, switches or deletes a branch on its own: on `main`,
  stop and ask whether to open a branch, with a proposed name; on a feature branch whose name does
  not match the plan, ask whether to use it or to branch from it. It never pushes, never pushes to
  `main`, never merges and never opens or edits a pull request — pushing during a plan
  implementation, the pull request and any publication are the user's own steps, taken only on an
  explicit request in that turn.

## Reporting to the user

The user wants the gist first and the references on demand. Every report — progress, a problem, a
design choice — leads with the outcome in plain language, not with the work that produced it.

Shape:

1. **Verdict** — one or two sentences: did it work, and what is the one thing the user must know.
2. **What happened** — at most five bullets, each an outcome ("the viewer now keeps the hidden
   control's state across a scene switch"), never a log of edits and commands.
3. **What remains** — what is still owed, whether it is the agent's step or the user's, and what is
   blocked.

Rules:

- No file paths, symbol names, commit hashes, branch names, or command lines in the report. Describe
  the effect, not the identifier: "the type checker refused the new call signature", not the file
  and line that encodes it.
- Numbers only when they carry a decision ("all tests pass", "two phases left"), never as a
  scoreboard of counts.
- Explain a problem as cause → consequence → fix, in that order, with every needed term defined in
  the same sentence.
- Present a design choice as a trade-off the user can judge ("keep one big feature step, or split it
  into two phases that each ship"), not as implementation options.
- Length: a routine report fits on one screen; a problem report adds at most one short paragraph of
  diagnosis. Never paste logs — say what they showed.
- The identifiers belong in the durable record: the plan handoff, the commit message, the change
  description. Point at that record and offer the specifics instead of shipping them unasked.

## Documentation map

Load only the documents needed for the current task to avoid context bloat. The full index is
[docs/dev/index.md](docs/dev/index.md).

| Area | Start here |
|------|------------|
| Architecture overview, layers, module map | [docs/dev/architecture/system-overview.md](docs/dev/architecture/system-overview.md) |
| Type system and storage | [docs/dev/architecture/type-system-and-storage.md](docs/dev/architecture/type-system-and-storage.md) |
| Geometry module layering (import DAG) | [docs/dev/architecture/geometry-module-layering.md](docs/dev/architecture/geometry-module-layering.md) |
| Quadric module | [docs/dev/architecture/quadric-module.md](docs/dev/architecture/quadric-module.md) |
| Viz architecture (scene/layout/overlay ownership) | [docs/dev/architecture/viz-architecture.md](docs/dev/architecture/viz-architecture.md) |
| Viz controls and interactions | [docs/dev/architecture/viz-controls-and-interactions.md](docs/dev/architecture/viz-controls-and-interactions.md) |
| Viz theme system (CSS registry, layers, export packing) | [docs/dev/architecture/viz-theme-system.md](docs/dev/architecture/viz-theme-system.md) |
| Typing policy (`ty` + ruff `ANN` gates) | [docs/dev/architecture/typing-and-annotations.md](docs/dev/architecture/typing-and-annotations.md) |
| GA operation pipeline | [docs/dev/ga/operation-pipeline.md](docs/dev/ga/operation-pipeline.md) |
| Conic/quadric math | [docs/dev/ga/conic-quadric-space.md](docs/dev/ga/conic-quadric-space.md) |
| Build, test, and navigation | [docs/dev/workflows/build-test-and-navigation.md](docs/dev/workflows/build-test-and-navigation.md) |
| JS frontend testing (node toolchain, smokes) | [docs/dev/workflows/js-frontend-testing.md](docs/dev/workflows/js-frontend-testing.md) |
| Use-case examples | [docs/dev/workflows/use-case-examples.md](docs/dev/workflows/use-case-examples.md) |
| Precompiled platform wheels | [docs/dev/workflows/precompiled-wheels.md](docs/dev/workflows/precompiled-wheels.md) |
| Semver from commits | [docs/dev/workflows/version-tagging.md](docs/dev/workflows/version-tagging.md) |
| MkDocs + mike publishing | [docs/dev/workflows/mkdocs-publishing.md](docs/dev/workflows/mkdocs-publishing.md) |
| Documentation publishing pipeline | [docs/dev/workflows/docs-publishing-workflows.md](docs/dev/workflows/docs-publishing-workflows.md) |
| Python coding style | [docs/dev/guides/py-coding-style-guide.md](docs/dev/guides/py-coding-style-guide.md) |
| JS/TS coding style | [docs/dev/guides/js-coding-style-guide.md](docs/dev/guides/js-coding-style-guide.md) |
| C++ coding style | [docs/dev/guides/cpp-coding-style-guide.md](docs/dev/guides/cpp-coding-style-guide.md) |
| Setup, pre-commit, branches | [docs/dev/guides/contributing.md](docs/dev/guides/contributing.md) |

Contributor and AI workflows live outside the site in `dev/workflows/`: `create-plan.md`,
`implement-plan.md`, `changelog.md`, `pull-request.md`, `example-docs.md`.

## Skills

Canonical skills live under [ai/skills/](ai/skills/). Each is a standard `SKILL.md` directory (the
Agent Skills specification) with optional `references/`. Cline adapters under
[.cline/skills/](.cline/skills/), Copilot adapters under [.github/skills/](.github/skills/), and the
Copilot instructions at [.github/copilot-instructions.md](.github/copilot-instructions.md) link to
the canonical files. See [ai/README.md](ai/README.md) for the adapter rules.

| Skill | Use when |
|-------|----------|
| [code-style](ai/skills/code-style/SKILL.md) | Writing, editing, or reviewing Python, JS/TS, or C++ code |
| [create-plan](ai/skills/create-plan/SKILL.md) | Planning work as a short, multi-phase, or iterative plan; multi-phase plans include a cumulative `handoff.md` |
| [create-skills](ai/skills/create-skills/SKILL.md) | Creating or updating skills and harness adapters |
| [implement-plan](ai/skills/implement-plan/SKILL.md) | Executing steps from a plan in `dev/todos/`, including per-phase handoffs and optional context compaction; commits to the current branch only, never a branch, push or pull request |
| [pull-request](ai/skills/pull-request/SKILL.md) | Creating or updating a pull request |

## Planning

- Plans live in `dev/todos/`; completed plans move to `dev/todos/_done/`. `dev/notes/` holds design
  notes and research that is not yet a plan.
- A plan is one of three forms: a **short** single file, a **multi-phase** folder (`README.md` +
  `handoff.md` + numbered phase files), or an **iterative** folder (top-level `README.md` +
  `iteration-<N>/` subfolders). See [dev/todos/README.md](dev/todos/README.md).
- Use the [create-plan](ai/skills/create-plan/SKILL.md) and
  [implement-plan](ai/skills/implement-plan/SKILL.md) skills for plan structure and execution; the
  authoritative procedures are [dev/workflows/create-plan.md](dev/workflows/create-plan.md) and
  [dev/workflows/implement-plan.md](dev/workflows/implement-plan.md).
- Multi-phase plans carry a cumulative `handoff.md`. Each phase ends by writing its handoff section
  and committing it; the next phase re-reads `README.md` (**Decisions (confirmed)**), `handoff.md`,
  and the phase file before editing. Manual context compaction (`/smol` / `/newtask`) happens only
  after the handoff is committed.
- A plan is implemented on the branch it was written on or names in its `Branch:` line. Ask before
  creating or switching a branch, and never implement a plan on `main`; see the
  [implement-plan](ai/skills/implement-plan/SKILL.md) scope boundary.
- The last phase of every plan is docs + changelog
  ([dev/workflows/changelog.md](dev/workflows/changelog.md)). A branch becomes a pull request only
  when the user asks ([dev/workflows/pull-request.md](dev/workflows/pull-request.md)).

## Critical rules

- **Annotate everything, always.** Every function, method, dataclass field, and module-level
  constant declares its types — including `-> None` and private helpers. `uv run ty check`
  (correctness) and ruff `ANN` (coverage) enforce it, and an annotation that disagrees with the
  runtime is worse than none. See
  [docs/dev/architecture/typing-and-annotations.md](docs/dev/architecture/typing-and-annotations.md).
- **Avoid `Any`.** Exhaust a real type, a union (`A | B`), `object`, a `Protocol`, or a `TypeVar`
  first and keep `Any` at the boundary where a value is genuinely untyped (`ANN401` is off, so
  review must catch it).
- **Docstrings.** Every public symbol and every private function/method gets a docstring saying what
  and why; public docstrings use Sphinx field lists (`:param:`, `:returns:`, `:raises:`) after a
  one-line summary. Describe *what* and *why*, not *how*.
- Never access private members (`_field`) of another class; use its public API.
- Reuse the existing pattern and the exact variant of the surrounding module before writing
  something new, and do not restyle or re-architect code the change does not name. See the coding
  style guides under [docs/dev/guides/](docs/dev/guides/).
- Update developer docs when a change adds a module, public interface, protocol, contract, or
  cross-cutting design decision. See [docs/dev/index.md](docs/dev/index.md).
- New or changed examples under `py/examples/` carry the description + `Keywords:` header in
  [dev/workflows/example-docs.md](dev/workflows/example-docs.md), then regenerate with
  `uv run python tools/generate-example-docs.py`.
- New or changed controls, views, or interactive elements in `py/pytanga/viz/` follow
  [docs/dev/architecture/viz-controls-and-interactions.md](docs/dev/architecture/viz-controls-and-interactions.md).
- Changelog entries follow [dev/workflows/changelog.md](dev/workflows/changelog.md): one branch
  changelog per branch, title taken from `uv run python tools/last-release.py`, never a predicted
  version number.
- Never commit on `main`; the `no-commit-to-branch` pre-commit hook blocks it. Never bypass the
  hooks with `--no-verify`.

## Harness adapters

- **Cline:** reads this file natively as a workspace rule; [.cline/skills/](.cline/skills/) holds
  thin wrappers with frontmatter that link to `ai/skills/`, and
  [.clinerules/rules.md](.clinerules/rules.md) points here. The canonical skill body is not
  duplicated.
- **GitHub Copilot:** [.github/copilot-instructions.md](.github/copilot-instructions.md) points here
  and [.github/skills/](.github/skills/) holds the thin skill wrappers.
- **Other harnesses:** link to this file and the relevant canonical skill. Do not create a new source
  of truth.
