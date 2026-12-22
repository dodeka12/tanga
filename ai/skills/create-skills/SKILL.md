---
name: create-skills
description: 'Workflow for creating or updating AI agent skills in this repository: the canonical ai/skills/<name>/SKILL.md layout, the thin Cline and GitHub Copilot adapters under .cline/skills/ and .github/skills/, the required frontmatter, the split between a skill summary and the authoritative dev/workflows/ procedure, and the validation steps.'
---

# Create Skills

Use when asked to create or update an AI skill (or the workflow doc behind it).

## Goals

- Keep one canonical place for the instructions an agent loads:
  `ai/skills/<name>/SKILL.md`.
- Keep the full procedure in `dev/workflows/<name>.md` (or `docs/dev/`) as the
  authoritative source, and the skill a short, actionable summary that links to it.
- Keep harness adapters thin so the Cline and Copilot setups cannot drift apart.
- Keep skills practical, concise, and repository-specific.

## Required structure

1. Canonical skill: `ai/skills/<skill-name>/SKILL.md`, lowercase and hyphenated;
   the directory name matches `name` in the frontmatter.
2. Frontmatter:

   ```yaml
   ---
   name: <skill-name>
   description: '<what the skill does and when to use it — max 1024 chars>'
   ---
   ```

3. Body: the procedure summary, an explicit "read the full workflow first" link
   when a `dev/workflows/` doc exists, do/don't rules, and the concrete repo
   paths and commands. Keep exact step detail in the workflow doc, not the skill.
4. Adapters, one per harness, with the **same frontmatter** and a link to the
   canonical file — never a copy of the body:
   - `.cline/skills/<skill-name>/SKILL.md` (Cline)
   - `.github/skills/<skill-name>/SKILL.md` (GitHub Copilot)

   Each adapter links to `../../../ai/skills/<name>/SKILL.md` and
   `../../../AGENTS.md`.
5. Add the skill to the skills table in `AGENTS.md`, and to `ai/README.md` if
   the adapter story changes.
6. Long reference material belongs in the workflow doc (`dev/workflows/`) or a
   `references/` subfolder next to the canonical skill, not inline in the skill.

## Authoring checklist

- Name the skill after the workflow it supports (`create-plan`,
  `implement-plan`, `pull-request`).
- Say both what the skill does and when to use it in `description`.
- Never contradict `dev/workflows/` or `AGENTS.md` — update both in the same
  change.
- No harness-specific instructions (slash commands aside, e.g. `/smol`) unless
  labelled as such.
- Use `uv run ...` for every Python command, and never a bare `python`.

## Validation steps

- The canonical path is exactly `ai/skills/<name>/SKILL.md`.
- The frontmatter parses and `name` matches the directory in the canonical file
  and in both adapters.
- Both adapters exist and their `../../../ai/skills/<name>/SKILL.md` and
  `../../../AGENTS.md` links resolve.
- Every path and command named in the skill exists in the repository.
- The skill and its `dev/workflows/` doc agree.
- The skill is listed in the skills table in `AGENTS.md`.
- `uv run mkdocs build --strict` stays clean if a `docs/` page was touched.
