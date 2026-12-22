---
name: implement-plan
description: 'Implement a tracked plan from dev/todos/ — short file, multi-phase folder (README.md + handoff.md + phase files), or iterative folder. Checks the checked-out branch and asks before any branch change, asks how much to implement (step, phase, all phases) and for full-plan runs whether to compact after each phase, then implements each step sequentially: verifies, marks it complete, commits to the current branch, and writes the cumulative handoff.md at each phase end. Never creates or switches a branch, never pushes, merges, tags, or opens a pull request — those are the user''s own steps. Use when the user asks to implement, execute, or work through a plan, or references a file or folder under dev/todos/.'
---

# Implement Plan

This is the GitHub Copilot adapter for the harness-agnostic skill. Read the canonical instructions before acting:

- [Canonical skill](../../../ai/skills/implement-plan/SKILL.md)
- [Project AI guidance](../../../AGENTS.md)

The canonical file is the source of truth. Update the canonical skill, not this adapter, except when changing the frontmatter or this link.
