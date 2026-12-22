# Changes since version 2.28.1

## Refactor
- **Canonical AI skill layout** — the agent guidance now lives in one
  harness-agnostic place: `AGENTS.md` carries the project rules, `ai/skills/`
  the canonical `SKILL.md` files, and thin Cline (`.cline/skills/`) and GitHub
  Copilot (`.github/skills/`, `.github/copilot-instructions.md`) adapters link
  to them instead of duplicating the content.
- **Three plan forms with a handoff protocol** — plans under `dev/todos/` are
  now a short single file, a multi-phase folder, or an iterative folder;
  multi-phase plans keep a cumulative `handoff.md` that every phase ends by
  writing and committing, so a later phase or a fresh session can resume from
  the plan files alone. The implement-plan workflow commits to the current
  branch only and never creates a branch, pushes or opens a PR on its own.
