---
id: T-CHK-19
title: "Record external rest parameters exactly or refuse by kind: tuple-intersection, readonly and branded rests; a discriminating union-of-tuples case; one answer for an id listed with different params"
phase: CHK
lane: front
status: claimed
owner: impl-T-CHK-19
claimed_at: 2026-10-05T12:17Z
size: M
priority: critical-path
depends_on: [T-CHK-18, T-P0-67, T-CHK-06]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/fixtures/externals-params/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.16, C09.17]
fulfils: []
relates: [T-CHK-18, T-CHK-17, T-CHK-08, T-CHK-13]
---

# T-CHK-19 — Record external rest parameters exactly or refuse by kind

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CHK-18 handoff and review gaps (1), (2), (3).

## Goal
`externalParameters` (`packages/front/src/lower/module.ts`) never records a parameter list narrower than the real call: every rest shape is either recorded exactly or refused by kind with a located diagnostic. The union-of-tuples branch is observable by a test, and the one-id-many-param-lists case has a decided, tested behaviour.

## Why
- **Soundness (C09.16).** A rest typed as a tuple intersected with an object, `...a: [number, string] & {tag: 1}`, is not a tuple type to the adapter (`tupleElements` is `undefined`, `typeFacts` has `intersection`), so it falls to the array fallback and records `[array<num>]`: the second element (a string) is not modelled, so a recorded external is narrower than the call. Probe the neighbours too: `readonly [number, string]` rest, `[number, string] & {}`, a branded tuple (`[number, string] & Brand`), an intersection of two tuples, an alias of each, an array intersected with an object, and a generic `T extends [number, string]` rest instantiated at a call.
- **Test evidence (C09.17a).** In T-CHK-18 the mutations `every` -> `some`, `parts.length > 1` -> `> 0` and "branch removed" on the union-of-tuples rest all survive because the array fallback yields the same `array<opaque>` on the fixture. A fixture where the fallback differs is needed (for example a union whose members are both tuples but where the fallback would record the first member's element type, or one member is an array and the other a tuple).
- **Duplicates (C09.17b).** `seen` in `lowerTopLevel`'s walk is per declaration, so a module's `externals` can list one id several times with different `params` (a generic rest at different instantiations: `genericRest(1, "x")` in one function, `genericRest(true)` in another). A consumer keyed by id (`translation.ts`, `externals.ts`) gets last-wins.

## Findings addressed
- C09.16: the intersection rest and its neighbours recorded exactly or refused by kind.
- C09.17: the union-of-tuples case pinned; the duplicate-id case determined and fixed or documented and tested.

## Decision
- D-09: the adapter returns decoded values; a shape the adapter cannot decode is refused or recorded exactly, never approximated narrower.

## Read first
- `packages/front/src/lower/module.ts#externalParameters` and the walk that calls it (`seen`, `emitted`, `externals.push`).
- T-CHK-18's handoff (probes, the documented union over-approximation) and `packages/front/test/externals-params.test.ts`.
- Consumers of `TsirModule.externals`: `packages/translate/src/translation.ts:266`, `packages/translate/src/externals.ts`; check whether any reads `params` by id (D-05 id grammar).

## Deliverables
- `module.ts`: for each probed shape above, the recorded list is exact (a tuple intersection is decoded through its tuple member when sound) or the declaration is refused with a located code from the existing set (choose from `spec/components/008-tsl-diagnostics.md`; adding a code is a CCR and is avoided if one fits). The decision per shape is a table in the handoff and in the doc comment of `externalParameters`.
- A fixture where the union-of-tuples branch and its array fallback record different lists; tests assert the exact list.
- Duplicate ids: determine by reading the consumers whether last-wins can change any emitted Lean or report. Either (a) fix: one entry per id (merge by widening params to the shared shape, or keep the first and record that later instantiations are covered because the consumers read only `id`/`origin`), with a test; or (b) document the invariant "consumers read only `id`" in the doc comment and pin it with a test that two instantiations produce byte-identical translation. The choice and the evidence are recorded in the handoff.
- Every new read is `certain`-wrapped and made for any rest type, so the lower-panic sweep reaches it (extend `BARE`/`UNREACHED` only with a stated reason).

## Tests replaced (deleted / moved)
- **New at the interface:** `externals-params.test.ts` cases for each probed shape and the duplicate-id decision.
- **Deleted:** none.
- **Kept unchanged:** T-CHK-17 and T-CHK-18 cases.

## Acceptance criteria
- [ ] Every probed intersection, readonly and branded rest is recorded exactly or refused by kind — `pnpm vitest run packages/front/test/externals-params.test.ts` passes
- [ ] Mutations `every` -> `some`, `parts.length > 1` -> `> 0` and removing the union branch each fail a test; killed or justified in the handoff
- [ ] The duplicate-id behaviour is pinned by a test
- [ ] Cheap gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, generators `--check`, affected vitest, census `cmp` vs a clean main worktree
- [ ] If goldens, corpus or digest change, they are regenerated by their generators in D-11 order and justified

## Pitfalls
- The union-of-tuples over-approximation was chosen in T-CHK-18 as documented; a new fixture that exposes a difference may need that decision revisited, not silently kept.
- The `variadic` element branch stays untestable until spread of tuples lowers (T-CHK-18 gap 4); do not scope it here.

## Out of scope
- `declIdFor` absolute-path fallback (T-CHK-11).
- Lowering spread of tuples.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
