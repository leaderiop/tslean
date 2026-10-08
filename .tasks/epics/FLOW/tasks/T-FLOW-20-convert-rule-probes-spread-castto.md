---
id: T-FLOW-20
title: "End-to-end probes that kill a castTo rule-skip and a spreadReadAt identity-skip, and a tripwire for the thrown conversion rule"
phase: FLOW
lane: translate
status: claimed
owner: impl-flow20
claimed_at: 2026-10-08T13:43:20Z
size: S
priority: normal
depends_on: [T-FLOW-16, T-FLOW-19, T-OUT-08]
human_gate: null
touches:
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/fixtures/flow-rule-probes/**"
  - "packages/translate/test/convert.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-10]
findings: [C01.5]
fulfils: []
relates: [T-FLOW-05, T-FLOW-07, T-FLOW-19, T-OUT-08, T-P2-06]
---

# T-FLOW-20 — probes for the conversion rules T-FLOW-19 left unkilled

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-19 review (`[claude-filer20]`). T-FLOW-19 is `done`.

## Goal
Three mutations that the T-FLOW-19 reviewer found surviving both `flow-conversions.test.ts` and `conversion-point-guard.test.ts` are killed by named tests: (1) skipping the `castTo` rule in `emitExpr`; (2) replacing the `identity` early return in `spreadReadAt` (`packages/translate/src/convert.ts:364`) with `return read`; (3) the `thrown` rule stays an equivalent mutant on real TypeScript while TSL-E240 refuses two distinct thrown types, and a tripwire test says so, so the day that changes the retarget probe is replaced.

## Why
- **castTo.** `castTo` is a `checkOnly` rule outside T-FLOW-19's four; a rule-skip survives both files (T-FLOW-19 review, independent mutation).
- **spreadReadAt.** The second slot-rule emitter, used for a multi-source spread merge (`expr.ts:882`), survives both files; it is killed only by 4 translator unit tests (`convert.test.ts`). Two end-to-end attempts by the reviewer were refused TSL-E305 or took the record-rebuild path. T-OUT-08 (spread merge with an optional source) may change which forms are reachable, hence the dependency.
- **thrown.** T-FLOW-19 showed `thrown` is the identity in every program extracted today (a function's thrown type is the union of its thrown value types and two distinct types are refused TSL-E240), so its probe re-targets TSIR after extraction. `.plan` T-P2-06 is `done` without throw sums, and no planned task lifts E240; when one does, the real-TS probe is owed and must replace the retarget probe.

## Findings addressed
- **C01.5:** the per-rule coverage of the conversion point, completed for `castTo`, the `spreadReadAt` slot emitter, and the `thrown` equivalence.

## Decision
- D-02, D-10 (the conversion point; no new decision).

## Read first
- `packages/translate/src/convert.ts` (`siteOf`, the rules, `spreadReadAt` `:364`), `expr.ts` (`emitExpr`'s site lookup, `:882`).
- `packages/translate/test/flow-conversions.test.ts` (both `describe`s), `conversion-point-guard.test.ts`, `convert.test.ts`, the fixture `fixtures/flow-rule-probes/`.
- The T-FLOW-19 handoff and reviewer entry (the two attempts at `spreadReadAt`).

## Deliverables
- **castTo probe** in `flow-conversions.test.ts` (+ fixture additions): real TypeScript whose extracted TSIR has a `castTo` flow site that `emitExpr` must convert (find the real form: an `as` assertion between related record types, a `satisfies`-like or a cast that narrows an option to a record); assert the emitted Lean text at the site and `#guard` the value against Node, as the T-FLOW-19 probes do.
- **spreadReadAt probe:** search for a real-TS form that reaches the identity branch and the non-identity branch of `spreadReadAt` (a multi-source spread merge `{ ...a, ...b }` into a declared record with an optional slot; also with a source field of a different optional-ness). If reachable: an end-to-end probe asserting the emitted read and a Lean `#guard`. If **unreachable** (every form refused or routed through the record rebuild): document the unreachability in a comment at the probe site with the forms tried and their refusal codes, and pin the function with a `convert.test.ts` unit test that fails on the `return read` mutation (the existing 4 tests are not enough: add the case that does).
- **thrown tripwire:** a test that extracts a real function throwing a `Rule` and a `NotedRule` (distinct record types) and asserts TSL-E240; its failure message says: "two thrown types are now accepted: replace the TSIR-retarget thrown probe in this file with a real-TypeScript probe (T-FLOW-20)". The retarget probe stays until then.
- **Observation (not a task):** the probes of `flow-conversions.test.ts` share one Lean module per `describe`, so one rule-skip also fails neighbouring probes. Where cheap, give the new probes their own module so a skip fails only its probe; each probe asserts its own emitted text before the Lean step.

## Interface
Tests and fixtures only; no source change (the mutations below are temporary, in a scratch copy).

## Instructions
1. Reproduce the three surviving mutations first (castTo skip in `emitExpr` after the site lookup; `return read` in `spreadReadAt`) and record that they pass `flow-conversions`+`conversion-point-guard` today.
2. Write the probes/tests; run them green.
3. Re-run each mutation: castTo and spreadReadAt must fail a named test; record killed/survivors for every rule-skip again (result, thrown, slot, element, place, declared, self, parameter, castTo) so the table is complete.

## Tests replaced (deleted / moved)
- **New at the interface:** the castTo probe, the spreadReadAt probe (or its unit pin), the E240 tripwire.
- **Deleted:** none. **Kept unchanged:** every existing probe and guard.

## Acceptance criteria
- [ ] `pnpm vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/conversion-point-guard.test.ts packages/translate/test/convert.test.ts` passes.
- [ ] The castTo rule-skip and the `spreadReadAt` identity-skip mutations each fail a named new test (handoff table).
- [ ] The E240 tripwire passes today and names the replacement obligation.
- [ ] Cheap gate: `typecheck:packages`, `check-front-hygiene`, `node scripts/check-plan.mjs` exit 0; new tests that reach `support/lean-probe.ts` are in `SPAWNING_TESTS` (rule (d)) if they are in a new file.

## Pitfalls
- No generator input changes; do not touch `src/**`.
- A probe that only passes because the shared Lean module compiles is not a probe: assert the emitted text first.

## Out of scope
- The real-TS `thrown` probe itself: owed when a task lifts TSL-E240 (throw sums; none planned, T-P2-06 is done without them). File it then, depending on that task, and delete the retarget probe.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
