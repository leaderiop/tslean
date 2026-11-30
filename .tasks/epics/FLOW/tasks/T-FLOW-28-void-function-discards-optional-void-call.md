---
id: T-FLOW-28
title: "A function declared `void` may discard the value of an optional void call (`(cb?: () => void): void => cb?.()` is refused TSL-E512)"
phase: FLOW
lane: translate
status: in-progress
owner: wf7-impl-T-FLOW-28
claimed_at: "2026-11-30T00:10:11Z"
size: S
priority: normal
depends_on: [T-FLOW-26, T-FLOW-17, T-FLOW-27]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/void-discards-option-void.test.ts"
  - "packages/translate/test/fixtures/void-discards-option-void/**"
  - "vitest.config.ts"          # §6.3 scope amendment: void-discards-option-void.test.ts reaches the Lean toolchain, so it is listed in SPAWNING_TESTS (tests/vitest-projects.test.ts rule (d))
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.22]
fulfils: []
relates: [T-FLOW-17, T-FLOW-05]
---

# T-FLOW-28 — A void function discards `void | undefined`

> **Filed 2026-10-10 under PROTOCOL §6.5** ([claude-filer-flow17-chk35-gaps]) from the T-FLOW-17 reviewer's handoff (gap (b)). Pre-existing on main; sound and loud (a refusal at translate), a completeness gap on the commonest optional call. Order: V8 on `convert.ts` / `convert.test.ts` after T-FLOW-26 (which follows T-FLOW-24).

## Goal
A function whose declared result is `void` and whose body returns the value of an optional void call (`(cb?: () => void): void => cb?.()`, `{ return cb?.() }`) is translated, discarding the value as TypeScript does, and agrees with Node. No refusal for a shape TypeScript accepts and whose value cannot be observed.

## Why
Reproduced 2026-10-10 on main at 54e86f71 (`extractProgram` + `translate`):

```ts
export const f = (cb?: () => void): void => cb?.()
export const g = (cb?: () => void): void => { return cb?.() }
```

The front extracts both; `translate()` refuses both `TSL-E512` "result at body[0].value: void | undefined -> void has no conversion". With an inferred result (`(cb?: () => void) => cb?.()`) the function is emitted with result `Option Unit` and elaborates (T-FLOW-17 review), so only the declared-`void` result is refused. The conversion catalogue (`convert.ts`) has no rule from `void | undefined` to `void`; in a position whose target is `void` the source's value cannot be observed (no caller can read it), so the rule is total and safe: the value is discarded. (The value `cb?.()` carries no information beyond whether `cb` was present, and that is already the effect.)

## Findings addressed
- **C01.22** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02 Decision 6:** one conversion point; add the rule to the catalogue (`convert.ts`) with its probe, never a special case at the call. The rule applies to a `void` TARGET only (a result, a callback result whose target is `void`); `void | undefined` into `number`, `string`, `Option _` stays refused or unchanged.

## Read first
- `packages/translate/src/convert.ts` (rule list, the `void` rows, `refusal` at about line 338); T-FLOW-05 (the catalogue), T-FLOW-17 handoff (gap (b)).

## Deliverables
- The catalogue rule `void | undefined -> void` (discard) and its row in the rule table test.
- `void-discards-option-void.test.ts` + fixture: both shapes above, a callback whose declared result is `void` returning `cb?.()`, the callee present (it runs, its throw agrees) and absent, a loop and a `try` around it; Node-vs-real-Lean rows and a refusal control for `void | undefined -> number`.

## Instructions
1. Reproduce; red first.
2. Implement; mutation (rule for every target, rule dropped, the callee not run when present, the callee run when absent): each fails a named test.
3. Translate suite, five generators `--check`, census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `void-discards-option-void.test.ts`, rule rows in `convert.test.ts`.
- **Deleted (waste):** none.
- **Kept unchanged (regression guards):** `callee-option-unwrap.test.ts` (`voidArg`, `voidNone`, `voidKept`), `flow-conversions.test.ts`.

## Acceptance criteria
- [ ] Both shapes are emitted, elaborate in real Lean and agree with Node (present and absent); `void | undefined -> number` is still refused.
- [ ] Mutations as in step 2 each fail a named test.
- [ ] Goldens, corpus and census unchanged or justified; generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- A module constant initialised by an optional call (`export const R0 = OPTF?.(4)`, `TSL-E502`): spec 008 specifies that every fallible constant initialiser is refused ("Make it a function"), `dbl(4)` is refused the same way, so this is not a hole of `?.()`; no task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
