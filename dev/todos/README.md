# Implementation Plans (`dev/todos/`)

Every non-trivial change is planned here before it is written. A plan is one of
three forms:

```
dev/todos/<plan-slug>.md              # short plan: flat step list

dev/todos/<plan-slug>/                # multi-phase plan
├── README.md          # goal, fixed contract, phase table, "testing as you go"
├── handoff.md         # cumulative phase handoff (context bridge across phases)
├── 01-<slug>.md       # one file per phase
├── 02-<slug>.md
└── ...

dev/todos/<plan-slug>/                # iterative plan
├── README.md          # overall intent, updated each iteration
├── iteration-1/
│   ├── README.md
│   ├── handoff.md
│   └── 01-<slug>.md
└── iteration-2/
    └── ...
```

- Write plans with the [create-plan skill](../../ai/skills/create-plan/SKILL.md)
  and `dev/workflows/create-plan.md` — it asks for the plan type, test
  thoroughness, and developer-doc strategy before creating anything.
- Execute plans with the [implement-plan skill](../../ai/skills/implement-plan/SKILL.md)
  and `dev/workflows/implement-plan.md`:
  one step at a time, validation per phase, commit per step on the current branch
  (never push, never on `main`).
- Multi-phase plans keep a cumulative `handoff.md`. Every phase ends with a
  `Record phase handoff` step that runs the validation gate and writes the phase
  section (changed files, stable contracts, tests, deviations, carry-forward,
  open issues). The next phase reads `README.md` → **Decisions (confirmed)**,
  `handoff.md`, then its phase file; chat history is not authoritative across a
  phase boundary.
- Keep a branch changelog per `dev/workflows/changelog.md` and open the pull
  request per `dev/workflows/pull-request.md`; the last phase of every plan is
  docs + changelog.
- Finished plans move to `dev/todos/_done/` (with their `handoff.md`).

Large design notes and research that is not yet a plan live in `dev/notes/`.
