---
id: T-<EPIC>-<NN>
title: "<imperative title>"
phase: <EPIC>                 # the epic code; must equal the id's prefix
lane: <process|front|lean|translate|drt|smt|adapters|evidence|legacy>
status: todo
owner: null
claimed_at: null
size: <S|M|L>                 # S ≤ ½ day · M 1–2 days · L 3–5 days (split anything bigger)
priority: <critical-path|normal>   # critical-path = soundness-bearing (D-01 §1)
depends_on: []                # ids from either root (.tasks or .plan); in-flight .plan claims whose files you touch MUST be listed (V10)
human_gate: null
touches:                      # every path the task creates/modifies/deletes (globs allowed); shared files need an ordering edge (V8)
  - <path or glob>
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
decision: [D-NN]              # ≥1 decided record in .tasks/decisions/
findings: [C01.1]             # atomic ids from .tasks/FINDINGS.md this task closes (EXIT tasks may be empty)
fulfils: []                   # .plan tasks whose acceptance this task delivers (claimed and merged together, D-01 §3)
relates: []                   # informational links, either root
---

# T-<EPIC>-<NN> — <title>

## Goal
<one or two sentences: the observable outcome>

## Why
<context: which findings, which decision, what breaks without it; cite file:line on main @ 87316129>

## Findings addressed
- <finding id>: <how this task closes it (fully, or which part)>

## Decision
- <D-NN §section>: <the binding choice this task implements; never re-decide it here (PROTOCOL §10 if it is wrong)>

## Read first
- <files, spec sections, decision sections, with line anchors>

## Deliverables
- <exact files created, modified or deleted, and what each contains>

## Interface
```ts
// the interface this task introduces or changes (types, functions, invariants, error modes)
```

## Instructions
1. <concrete, ordered steps; name functions, commands and data shapes; each step keeps the build green>

## Tests replaced (deleted / moved)
- **New at the interface:** <test files, and what they pin>
- **Deleted (waste once the interface tests exist):** <test files or cases, with the reason>
- **Kept unchanged (regression guards):** <tests that must pass untouched>

## Acceptance criteria
- [ ] <verifiable statement> — `<command>` → <expected result>
- [ ] Deletion check: `rg '<symbol>' packages/` → no match (for every shallow module, table or walker this task removes)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- <known traps, with the finding or evidence that revealed them>

## Out of scope
- <what NOT to do here, and which task does it>

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
