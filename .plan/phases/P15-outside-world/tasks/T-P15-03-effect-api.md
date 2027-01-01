---
id: T-P15-03
title: "More of the Effect API: `pipe`, `tap`, `forEach`, `Layer`, `Option.*`, `Schedule`"
phase: P15
lane: adapters
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P11-21, T-P9-08]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/registry/effect.ts"
  - "lean/TsLean/Lib/Effect.lean"
  - "packages/front/test/effect-api.test.ts"
  - "packages/front/test/fixtures/effect-api/**"
  - "packages/translate/test/effect-api.test.ts"
  - "packages/translate/test/fixtures/effect-api/**"
  - "fixtures/README.md"
  - "docs/supported-effect-api.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P15-03 — More of the Effect API: `pipe`, `tap`, `forEach`, `Layer`, `Option.*`, `Schedule`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Real Effect code such as qadi extracts.

## Why
120 qadi declarations wait for it; 11 operations are modelled.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Effect
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/adapters/effect.ts`
- `packages/front/src/registry/effect.ts`

## Instructions
1. Rank the operations by their use in qadi, and take them in that order. Never change `../qadi`.
2. `pipe` is an ordinary generic function once generics land.

## Counted on 2027-01-01 (obj-O7)
Source: `.reports/tsl/census/qadi.json` of that day, 73 files of qadi core at e0365e0d, 65 with a refusal. That census holds codes and no messages, so the cause was read from the text of each refused declaration, and single entries can be wrong. Only the first reason of a declaration is known.

`Match` is not part of this task: it has gone to objective O5 (unions), by order of the coordinator (37 declarations in 15 files).

| Cause | Files | Declarations | Files where it is the only cause | Example in `packages/core/src` |
|---|---|---|---|---|
| A Schema used as a value: `Schema.is`, `encodeEffect`, objects of schemas (E401, E107) | 12 | 19 | `SecurityLabel.ts`, `PortSpan.ts` | `SecurityLabel.ts:85` `isSecurityLabel` |
| `Effect.fn("name")(function* …)`, `Effect.fnUntraced` (E251, E401) | 10 | 19 | `GuardHealthCheck.ts`, `EncodeRefusalReport.ts` | `GuardHealthCheck.ts:94`; behind it stand `Effect.timed`, `Effect.result`, `annotateCurrentSpan`, `Clock` |
| Small pure helpers: `Arr`, `Equal`, `Order`, `Predicate`, `Record.keys` (E401) | 10 | 11 | none | `Obligation.ts:76` `unionObligations` |
| A port outside its admitted shape (E403) | 7 | 7 | none | `AttributeResolver.ts:163`; behind it stand `Cause.squash` and a Schema used as a value |
| `Metric` constants (E401) | 5 | 18 | `HydrationMetrics.ts` | `HydrationMetrics.ts:219` |

The next candidate after `Match` is a Schema used as a value.

## Counted again on 2027-01-01, with `Match` (obj-O7)
Source: the front end of T-P6-825 (45ad92492) on qadi's core at e0365e0d. 132 of 995 declarations are extracted; 495 are refused, 309 are types only and 59 re-exports. The front end names the first reason of a declaration; further ones come from a scan of its text. So "at all" can be too low, and "freed" is an upper limit: what the front end would accept if that cause alone were gone, with the declarations that only wait for such a one.

| Cause | At all | Freed |
|---|---|---|
| `unknown` stored, passed on or handed to an operation | 114 | 70 |
| `Brand.nominal` (T-P6-827) | 8 | 15 |
| `Metric` | 24 | 12 |
| A Schema used as a value | 49 | 10 |
| Pure helpers (`Option`, `Record`, `Equal`, `Array` …) | 27 | 9 |
| Generic function that nobody calls with fixed types | 54 | 8 |
| **Built-in that writes in place** | 9 | 7 |
| `new` of a data class | 31 | 1 |
| Pure `Result.*` | 40 | 1 |
| `Layer` | 27 | 1 |
| Call of a function in a record field or of one that an expression gives | 46 | 0 |
| More `Effect.*` and `Cause.*` | 42 | 0 |
| `Effect.fn` | 21 | 0 |

Of the 70 for `unknown`, fields and constants are 51 (T-P6-828); the operations that look at the value are a later step.

**The built-ins that write in place come after T-P6-828.** They are the one larger cause that the outside projects share:

| Project | At all | Freed | Form |
|---|---|---|---|
| qadi | 9 | 7 | `push` on a local that is used as a whole or is a field of a parameter |
| tempo | 8 | 9 | `setDate`, `setMonth`, `setFullYear` on a local; in `addMonth`, `addYear` and `setMonth` inside a callback, which is the hard form |
| std-semver | 1 | 1 | `push` on a local whose element is also assigned |
| compare-versions | 1 | 0 | `pop` on a local that is used as a whole |
| zod | 0 | 0 | |

luxon is refused as a whole project (`TSL-E007`) and has no count. None of the outside projects imports effect.

## Acceptance criteria
- [ ] the count of qadi declarations end to end, before and after
- [ ] `npx vitest run packages/front/test/effect-api.test.ts packages/translate/test/effect-api.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
