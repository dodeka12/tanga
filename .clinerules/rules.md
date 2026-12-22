The canonical rule set for this repository is [AGENTS.md](../AGENTS.md) — read it before changing code. It covers the project layout, tooling defaults (`uv run ...` only), the validation gate, the reporting shape, the documentation map, the skills index, planning, and the critical rules.

This file is intentionally a thin Cline adapter. Do not duplicate project rules here; update `AGENTS.md`, the canonical skill under `ai/skills/`, or `docs/dev/` instead.

- **Skills:** canonical in [ai/skills/](../ai/skills/); the Cline wrappers in [.cline/skills/](../.cline/skills/) keep each skill's frontmatter and link to the canonical `SKILL.md`. The authoritative procedures live in [dev/workflows/](../dev/workflows/).
- **Git boundary:** commits are the default job; a branch, push, tag, merge or pull request needs the user's own instruction in the same turn. Git runs only in the terminal, and pre-commit hooks are never bypassed (`--no-verify`).
- **Plans:** in `dev/todos/`; multi-phase plans carry a cumulative `handoff.md` that each phase ends by writing and committing. See the [create-plan skill](../ai/skills/create-plan/SKILL.md) and the [implement-plan skill](../ai/skills/implement-plan/SKILL.md).
