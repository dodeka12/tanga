# Contributing

Contributions are welcome. Please follow the workflow below.

→ **[Full contributing guide](https://dodeka12.github.io/tanga/dev/guides/contributing/)**

## Quick Start

```bash
git clone https://github.com/dodeka12/tanga.git
cd tanga
uv sync --group dev
uv run pre-commit install
```

The last step activates pre-commit hooks that run `ruff` linting/formatting
and block direct commits to `main`.

## Branching Model

1. Create a feature branch from `main`
2. Make your changes and commit
3. Open a pull request to `main`
4. CI runs pytest + C++ tests automatically
5. Merge after PR is approved and CI passes

## AI-Assisted Development

The agent rule set is [AGENTS.md](AGENTS.md); the AI skills it indexes live in `ai/skills/`
(canonical, harness-agnostic) and are wrapped for Cline (`.cline/skills/`) and GitHub Copilot
(`.github/skills/`, `.github/copilot-instructions.md`).

Plans are tracked in `dev/todos/` — see `dev/todos/README.md` for the short, multi-phase, and
iterative forms and the `handoff.md` protocol. The procedures behind the skills live in
`dev/workflows/` (`create-plan.md`, `implement-plan.md`, `changelog.md`, `pull-request.md`,
`example-docs.md`).
