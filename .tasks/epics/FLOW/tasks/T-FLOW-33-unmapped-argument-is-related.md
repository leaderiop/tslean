---
id: T-FLOW-33
title: "An opaque-site argument the type mapper does not map is related by its checker type, not skipped (`Readonly<Record<string, ReadonlyArray<number>>>` into `Readonly<Record<string, Len>>`)"
phase: FLOW
lane: front
status: review
owner: wf16-impl-T-FLOW-33
claimed_at: 2026-11-30T22:09:21Z
size: M
priority: critical-path
depends_on: [T-FLOW-29]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/fixtures/generic-constraint/package/**"
  - ".reports/tsl/census/qadi.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-09]
findings: [C01.27]
fulfils: []
relates: [T-FLOW-11, T-FLOW-22, T-FLOW-29]
---

# T-FLOW-33 — relate an argument the mapper does not map

> **Filed 2026-11-30 under PROTOCOL §6 step 5** (`[wf10-impl-T-FLOW-29]`) from the T-FLOW-29 review (finding F3). Pre-existing on main; not T-FLOW-29's reading. **Checked first:** `rg -n "Record<string, Len>|does not map|argMapped === undefined" .tasks/epics .plan/phases` finds nothing open.

## Goal
A library or package call whose argument the detached mapper does not map is related (or refused TSL-E305), never silently accepted: `takesLenRecord(r)` with `takesLenRecord(r: Readonly<Record<string, Len>>)` and `r: Readonly<Record<string, ReadonlyArray<number>>>` is refused, as `takesLenIndex(x)` with `{ readonly [k: string]: ReadonlyArray<number> }` is.

## Why
`libraryCallFlowRefusal` (`packages/front/src/lower/call-flows.ts`) maps each argument with `scratch.map(argType, at)` and `continue`s when that is `undefined`: the argument is never related. The pinned rows (T-FLOW-29 branch, `call-flows.test.ts`, "a pinned gap or its control, filed"): `lenRecordArrays` (non-generic `Readonly<Record<string, Len>>`) and `nestedRecord` (`Readonly<Record<string, T>>`, `T extends Len`) are ACCEPTED, while a callee that spreads a value as a `Len` reads `({ ...[1, 2] }).length === undefined` in Node. A `relationOf("lenRecordArrays")` probe throws "argument 1 does not map". The same skip accepts `ReadonlyMap<ReadonlyArray<number>, string>` into `ReadonlyMap<Len, string>` (record keys: the mapper refuses the argument), while `ReadonlyMap<string, string>` there is refused (R9b).

## Findings addressed
- C01.27: closed (no argument is skipped unrelated).

## Decision
- D-02 (one relation, total) and D-09 (checker reads through the adapter, `certain`-wrapped).

## Read first
- `libraryCallFlowRefusal`, `relateArgument`, R9a/R9b and `holdsNoRecord` in `call-flows.ts`; why the mapper refuses `Readonly<Record<string, X>>` (a mapped type) as an argument but maps `{ readonly [k: string]: X }`.

## Deliverables
- `call-flows.ts`: an argument the mapper does not map is related by its checker type (R9a when no value in it can be a non-record, else a located residual or flow), with no change to any mapped argument's row.
- Rows (refused, with an accepted control and a Node witness): `lenRecordArrays`, `nestedRecord` (flip both pinned rows), a Map with record keys.

## Acceptance criteria
- [x] `lenRecordArrays` and `nestedRecord` are refused TSL-E305 at the argument; controls with `Len` values stay accepted
- [x] Every T-FLOW-11, T-FLOW-22 and T-FLOW-29 row is unchanged otherwise
- [x] `node scripts/check-plan.mjs` exits 0; the full `pnpm check` exits 0 with the known baseline failures only

## Out of scope
- Mapping `Record`-shaped mapped types in the type mapper itself (a mapper change belongs to the CHK epic).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T00:05Z · wf16-impl-T-FLOW-33 · in-progress → review
- Did: `packages/front/src/lower/call-flows.ts`: `libraryCallFlowRefusal` no longer `continue`s on an argument the detached mapper does not map; `relateArgument` takes `argMapped: TsirType | undefined` and relates an unmapped argument by its checker type (`relateUnmapped`). In order: a member/key/value the mapper maps goes through the rule table plus R9a (`relateSite`, the R9a probe factored into `holdsOnlyRecords`); the parameter's own type (instantiated reading) R1; a union argument by each member (any flow, else any residual); a union parameter by the assignable members (as `relateToUnion`); a Map, or an object whose only member is one index signature (`Readonly<Record<string, X>>`), against a parameter of the same kind, keys and values (R1, `(key)`/`(value)`; the declared reading reads `Readonly<Record<string, T>>` through `T`'s constraint); tuple slots (R5); a callback's signature (R6: passed parameters in the instantiated reading only, then the result); two references to one generic declaration, type argument by type argument in both directions (instantiated reading); a catalogue container's elements (R4); R8; else a residual (R9b, kind "type an argument the mapper does not map cannot be related to"). A flow message names an unmapped argument by its checker type text. An inline `function*` argument is not related at the call (deviation 2). Tests: the T-FLOW-29 pinned gaps `nestedRecord`, `lenRecordArrays`, `unionMapArrays`, `unionLenMapArrays` flipped to refused (only `nestedChain`/`chainTopArray`, T-FLOW-34, stay pinned); a new describe "an argument the mapper does not map is related by its checker type" (18 Node-witness rows: 11 refused with located flows, 7 accepted controls, plus a residual row and a `relateArgument` row); `relationOf` passes an unmapped argument through; the end-to-end package test lists 4 new refused callback rows and their 4 controls (`refused:TSL-E106`, see Open).
- Acceptance:
  - [x] `lenRecordArrays` / `nestedRecord` refused TSL-E305 at the argument, controls accepted: `npx vitest run packages/front/test/call-flows.test.ts` → exit 0, 316 passed (`lenRecordArrays` "… (Readonly<Record<string, readonly number[]>>) into its parameter type Len at `(value)`"; `nestedRecord` the same "(the constraint of its type parameter `T`)"; `lenRecordLens`, `nestedRecordLens` accepted; record-keyed Map `lenKeyMapArrays` refused at `(key)`, `lenKeyMapLens` accepted; each with a Node witness)
  - [x] Every T-FLOW-11/22/29 row unchanged otherwise: the only row expectations edited are the four pinned gaps this task was filed to flip (`nestedRecordLens` keeps its outcome, moved to the T-FLOW-33 rows as a control); same command, 316 passed
  - [x] `node scripts/check-plan.mjs` → exit 0 (550 tasks valid; 2 stale-tracker warnings, by design on a branch); full `pnpm check` (detached, HEAD 84e630b7) → exit 0, "run-check: all steps passed", vitest 3 failed / 12260 passed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests only
- Cheap gates (on 84e630b7): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 corpus files byte-identical; `npx vitest run packages/front` → 95 files, 7096 passed (before the last rows; call-flows rerun after); `npx vitest run packages/front/test/lower-panic.test.ts packages/front/test/call-flows.test.ts` → 585 passed; `node scripts/check-steps/71-census-freshness.mjs` → fresh (47/986, qadi a3ac039a).
- Tree: `f2ca0a3d59a7e5e3652c59f9157aebf130156e37` (84e630b7); base main 8b50899d (main has since moved to 64293282).
- Baseline-only: yes
- Probes: 14 mutations of `call-flows.ts` (script run against call-flows.test.ts, plus gen-type-arguments / adapter-effect where named), all killed: M1 skip unmapped again (12 failed); M2 no reverse type-argument direction (1); M3 no inline-generator skip (14 in gen-type-arguments); M4 no identity (1, after adding `sameTagged`); M5 no container rule (1, `okFromMapCallback`); M6 no tuple rule (3); M7 any index object keyed (3); M8 no passed parameters in R6 (5); M9 union parameter → residual (3); M10 no keyed rule (9); M11 no key side (2); M12 no R8 (1, after adding `logsRecord`); M13 no R6 result (1, after adding `makesArrayRecord`); M14 union argument reads one member only (1, after adding `mapMemberFlows`/`recordMemberFlows`). M4, M12, M13, M14 survived the first round; the four rows were added and all four were re-run killed.
- Regenerated artifacts: TSIR goldens and Lean corpus unchanged (byte-identical); the digest is not in touches (verify.test.ts green in the full check). `.reports/tsl/census/qadi.json` (not a D-11 artifact, check-step 71) regenerated: counts unchanged (47/986 extracted, 691 refused); seven rows change their code TSL-E107 → TSL-E305 (refused at the call relation before the E107 mapper refusal): Policy.ts `RoleName`, `ActionName`, `EventName`, `RelationName`, `LabelName` (`segmentSchema.pipe(Schema.brand("…"))`: the generic function argument's own type parameter `S` receives the schema, a residual) and SinkCodec.ts `DECISION_KEYS`, `OBLIGATIONS_KEYS` (`Object.keys(decisionV2Fields)`: an unmapped Schema-fields object at `{}`, a residual); the ranking moves accordingly (E107 11 → 4, E305 +7).
- Flakes: none (load average 17 to 80 during the runs; no re-run needed).
- Evidence: branch commits da634602..84e630b7 (rebased: 8ca31787, 7d7cce8c, 56874d15, 84e630b7 …); plan commit on main 8b50899d (T-TRK-29 depends on T-FLOW-33, V8 on qadi.json).
- Deviations:
  1. Touches amended twice (PROTOCOL §6.3), both on this branch: `packages/front/test/fixtures/generic-constraint/package/**` (lower-panic's reach scan requires every new `certain` line to be reached by a sweep fixture; the package fixture is one, and the end-to-end test in `call-flows.test.ts` lists its outcomes), and `.reports/tsl/census/qadi.json` (check-step 71 failed in the first full check; T-CHK-46's precedent: a `plan(order)` commit 8b50899d made T-TRK-29, which lists the same file, depend on T-FLOW-33). No other open task touches either path.
  2. An inline `function*` argument is not related at the call (`isGeneratorFunction`): it lowers only as a registered block owner's body (`lowerGeneratorFunction`; TSL-E251 refuses it anywhere else), whose returns are T-FLOW-18's flow sites at the success channel and whose yields are checked against the requirement channel (TSL-E405). Relating it here refused Effect.gen blocks at the call ahead of those specific diagnostics (14 gen-type-arguments failures, M3). Before this task it was skipped as unmapped, so the outcome is unchanged; reviewer: judge whether this keeps the Goal ("never silently accepted").
  3. The unmapped walk reuses the rule names R1, R2, R4, R5, R6, R8 (and R9b's residual) for its checker-type readings; spec 007 §6 is not edited (outside touches). R9a never relates an unmapped argument's residual: a checker type does not show that no value in it is a non-record.
- Open: (a) the residual is conservative: `x.pipe(f)` with a GENERIC function argument (its own type parameter receives the value) and `Object.keys(o)` of an unmapped plain object at `{}` are refused; in qadi only declarations already refused (E107) are affected. Relating a generic callback's own type parameter through its constraint, and an object argument field by field at an empty record, would lift both; not filed. (b) End to end, an unmapped argument reaches the relation mainly through a callback (a declaration's own `Readonly<Record<…>>` parameter is refused TSL-E106 first), and the four `Len` callback controls are refused TSL-E106 by the external's signature mapping after the relation accepts them, so no accepted end-to-end control of these shapes exists (the unit rows show the relation accepts them).
- Next: reviewer: rebase onto main (64293282 or later) and re-run check-step 71 (re-generate qadi.json if another merge moved it); sample `call-flows.test.ts` and `gen-type-arguments.test.ts`; the mutation script used is reproducible by re-applying M1 to M14 above.
