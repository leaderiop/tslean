---
id: D-NN
title: "<the question, phrased as a question>"
status: decided            # decided | superseded
decided_by: <agent id>
date: 2026-09-30
epics: [<EPIC>]            # epic codes this decision governs (see .tasks/README.md)
adrs: []                   # ADR-EL-NNN this decision implements, restores or touches
reopens: []                # earlier decisions it overturns (e.g. "T-P3-14: black-box guard over a shared flow table")
human_gate: null           # H-n only if an ADR must change or a human-only call is involved
---

# D-NN — <short title>

## Question
<what had to be decided and why it could not be left to the implementer>

## Constraints
- <ADRs, package dependency rules (.plan/ARCHITECTURE.md §3), in-flight .plan tasks, evidence>

## Options considered
<At least two radically different designs (design-it-twice). For each: interface sketch, where the seam sits,
depth / leverage / locality, dependency category, what gets deleted, cost, risks.>

### Option A — <name>
### Option B — <name>

## Decision
<the chosen option, stated so an implementer cannot misread it>

## Rationale
<why this option wins on depth, locality, seam placement, soundness and cost>

## Interface sketch
```ts
// the chosen module's interface: types, functions, invariants, error modes
```

## Consequences for the plan
- Tasks that must exist (what each delivers), their order, and what each deletes.
- Tests: which new tests live at the new interface; which old tests become waste and are deleted (replace, don't layer).
- Spec / ADR / CCR impact.

## Migration path
1. <steps, each of which keeps `pnpm check` green>

## Verification
- <how we know the deepening worked: probes, gates, metrics>

## Open risks
- <what could still go wrong, and the mitigation>
