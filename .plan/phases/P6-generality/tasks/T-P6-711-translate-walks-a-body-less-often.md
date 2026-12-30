---
id: T-P6-711
title: "translate walks a body less often: two functions take up to a third of its time on long programs"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T16:12Z
size: M
priority: normal
depends_on: [T-P6-690, T-P6-708]
human_gate: null
touches:
  - "packages/tsir/src/shared-types.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/**"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/large-types.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-711 — translate walks a body less often: two functions take up to a third of its time on long programs

> **Filed 2026-12-30T15:42Z under PROTOCOL §16** (O7) from the study of the translate suite that the coordinator ordered on 2026-12-30.

## Goal
`translate` is faster on long programs, for users as well as in the tests, with the same output byte for byte.

## Why
Profiles of 2026-12-30 on 21e916e0d. The seconds are clock time under load, so only their relation counts. "Itself" is the time in the function without what it calls.

| Test file | in `translate` | `findNode` itself | `childFields` itself |
|---|---|---|---|
| name-capture | 110.7 | 9.4 | 6.7 |
| scale-translate | 53.6 | 3.4 | 3.8 |
| concatenation-of-many-parts | 52.2 | 5.0 | 7.8 |
| long-function-body | 26.1 | 5.0 | 3.6 |
| literal-of-many-elements | 25.9 | 3.2 | 2.7 |

The two are in packages/tsir/src/shared-types.ts and flows.ts. They take 13 to 33 % of `translate`, most in long-function-body. In scale-translate `classOf` and `renderMade` of packages/translate/src/oracle.ts take 12.9 s more, with what they call.

## Scope
1. Who asks `findNode` and `childFields`, how often for the same body, and what of it can be asked once.
2. `classOf` and `renderMade` in the same way.
3. Change the largest one first. Stop where a change saves less than it makes the code harder to read.

## Acceptance criteria
- [ ] Processor time of the five files before and after, measured in the same way, three runs each.
- [ ] The recorded outputs do not change.
- [ ] No answer is kept beyond the program that it was made from.
