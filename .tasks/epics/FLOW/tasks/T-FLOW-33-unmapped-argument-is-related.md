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

### 2026-12-01T00:16Z · wf16-rev-T-FLOW-33 · review → in-progress (changes requested)
- Reviewed: branch HEAD 64cb1f7a (base 8b50899d; not rebased, since the outcome is a bounce). Diff read against Deliverables / Out of scope / §7; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; files changed are inside the amended touches; plan commit 8b50899d on main touches only T-TRK-29's task file and the tracker.
- Acceptance re-run: `npx vitest run packages/front/test/call-flows.test.ts packages/front/test/gen-type-arguments.test.ts packages/front/test/lower-panic.test.ts` → exit 0, 627 passed. Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 0; `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical. Full check: not run (bounce, §9 step 5).
- Deviations: (1) the touches amendments are accepted (§6.3, V8 edge on main). (2) The inline `function*` skip is accepted: an end-to-end probe (a package `runGen(g: () => Generator<number, Len, unknown>)`, not a block owner) gives `refused:TSL-E251` for `runGen(function* () { return [1, 2] })`, so the skipped argument is never accepted. (3) Reusing the rule names is accepted.
- Mutations (reviewer's own, each against call-flows.test.ts, 316 tests): RH flow message uses a constant instead of the checker type text → killed (13 failed). SURVIVED: RA union parameter drops the `assignable.length > 0` guard on R2; RB `sameReference` ignores the symbol identity (any two references with the same type-argument count); RC union parameter `residualFirst` off; RD the substitute branch drops `through`; RE the keyed rule ignores the Map/object kind match; RF the `MAX_DEPTH` guard of `relateUnmapped` removed; RG the tuple rule ignores the slot kinds.
- Findings (fix all, then re-request review):
  - [ ] F1 (soundness; this task's new code): the keyed rule silently accepts an argument whose only member is one string index signature when the PARAMETER has a property beside its index signature, or a second (number) index signature. `keyedArgument` requires the argument to be sole-index, but `keyedSides(walk, param)` reads only the parameter's string index value, so the parameter's other members are never related. Reproduced in the call-flows fixture: `declare function takesOptLenIdx(x: { readonly a?: Len; readonly [k: string]: unknown }): void; (r: Readonly<Record<string, ReadonlyArray<number>>>) => takesOptLenIdx(r)` → `relateArgument` gives `{ k: "related", rule: "R1" }` and `libraryCallFlowRefusal` gives undefined; `declare function takesNumIdx(x: { readonly [k: string]: unknown; readonly [i: number]: Len }): void` with the same argument → also related R1. `tsc --strict` accepts both calls, and Node loses `length` (`({ ...x.a }).length` and `({ ...x[0] }).length` → undefined). The mapped analog `{ readonly [k: string]: ReadonlyArray<number> }` into `takesOptLenIdx` is refused (residual), so this is the new path's own gap. Fix: take the keyed comparison only when the parameter is also sole (a Map, or no properties and exactly one index signature), else relate the argument's index values against every property and every index signature of the parameter, or fall through to the residual. Add both rows, refused, with Node witnesses.
  - [ ] F2 (test coverage): add rows that kill RA (an argument assignable to no member of a union parameter, where one member would relate it: must not be R2-related), RB (two references to different generic declarations with the same type-argument count, where pairing the type arguments would accept a flow), RG (a tuple with an optional or rest slot against a tuple of the same length with required slots), and RF (a recursive unmapped argument type, which must terminate as a residual). RC, RD and RE change only which verdict or message is reported; add rows if you can, or explain why the guard cannot be observed.
  - [ ] F3 (pre-existing, not this task's code: file it under §6 step 5 or say why not): R7 (`indexRule`) relates a MAPPED record argument only against the parameter's index signatures and ignores the parameter's own properties: `takesOptLenIdx({ a: [1, 2] })` and `(o: { readonly a: ReadonlyArray<number> }) => takesOptLenIdx(o)` are `related R7`, and an end-to-end package probe extracts `p.takesOptLenIdx({ a: [1, 2] } satisfies Readonly<Record<string, ReadonlyArray<number>>>)`. Node loses `length` at `x.a`.
- Load: 15 to 42 during the runs; no flakes.
- Baseline-only: n/a (no full check: changes requested).

### 2026-12-01T01:55Z · wf16-impl-T-FLOW-33 · in-progress → review
- Did (review round 1 findings):
  - [x] F1: `relateUnmapped`'s keyed branch relates an index-signature argument's values against EVERY index signature (`(value)`) and every property (at its name) of the parameter, not only its string index; a Map keeps the key/value comparison. Rows: `optLenIdxArrays` (`takesOptLenIdx(x: { readonly a?: Len; readonly [k: string]: unknown })`, refused at `a`) and `numIdxArrays` (`takesNumIdx(x: { readonly [k: string]: unknown; readonly [i: number]: Len })`, refused at `(value)`), controls `optLenIdxLens` / `numIdxLens` accepted, Node witness (`({ ...x.a }).length`, `({ ...x[0] }).length` undefined for arrays, kept for `Len`s). End to end: package rows `visitsArrayRecordAtProperty` (refused TSL-E305) and its control `visitsLenRecordAtProperty` (relation accepts; the callback's own index-beside-property parameter is then refused TSL-E104 by the mapper); the package row also makes lower-panic's reach scan reach the new `typeOfSymbol` `certain` line.
  - [x] F2: describe "review round 1 of T-FLOW-33" in `call-flows.test.ts`, one row per survivor: RA `phantomRecord` (an unread type argument `Phantom<Len | number>`: the record is assignable to no member, residual at `Len`; the mutant reports the reverse direction's mapped-type residual); RB `boxAIntoB` (two declarations of one arity, `item` an array at `Len`: residual, the mutant accepts; control `boxBIntoB` R1; Node witness); RG `requiredIntoOptPair`, `pairIntoRestPair` (slot kinds differ: residual, the mutant accepts R5; conservative); RF `faIntoFb` (`Fa`/`Fb` call themselves: residual "type nested deeper than 8 levels", the mutant overflows the stack); RC `recordOrWeakArrays` (union parameter, one assignable member a flow, one a residual: the residual is reported); RD `recordListArrays` (`ReadonlyArray<T>`, `T extends Readonly<Record<string, Len>>`: the flow names "the constraint of its type parameter `T`"; control `recordListLens`); RE `phantomKeyMap` (a record-keyed Map against an index-signature object below an unread type argument: residual, the mutant reports the Map's value flow). RE is observable only there: at the top the checker refuses a Map for an index-signature object (TS2345 "Index signature for type 'string' is missing in type 'ReadonlyMap<…>'", checked with a probe) and an index object lacks a Map's members.
  - [x] F3: filed as T-FLOW-36 (finding C01.30), plan commit f28b538a on main under the lock (`check-plan --check-trackers` → exit 0; lock released by trap); ordered after T-FLOW-33 and T-FLOW-34 (V8, `call-flows.ts`). Not fixed here: `indexRule` (R7, mapped arguments) is T-FLOW-11's code, outside this task's Deliverables.
- Mutations (`call-flows.ts`, each against the whole `call-flows.test.ts`, 328 tests; script re-applies and restores): RA, RB, RG, RC, RE, RD, RF (the reviewer's seven survivors) → each killed (1 failed); F1a (map comparison for an index object again) → killed (2); F1b (no property loop) → killed (1; also killed by the end-to-end package test alone); F1c (first index signature only) → killed (1).
- Acceptance / affected tests:
  - `npx vitest run packages/front/test/lower-panic.test.ts packages/front/test/call-flows.test.ts packages/front/test/gen-type-arguments.test.ts` → exit 0, 639 passed
  - `npx vitest run packages/front` → exit 0, 95 files, 7116 passed
  - every earlier T-FLOW-11/22/29/33 row unchanged (no expectation edited; the end-to-end test only gained rows)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (550 tasks valid on the branch, 2 stale-tracker warnings by design; main has 551 with T-FLOW-36); `gen-tsir-goldens.mjs --check` → 51 byte-identical; `gen-corpus-lean.mjs --check` → 138 byte-identical; `node scripts/check-steps/71-census-freshness.mjs` → fresh (47/986, qadi a3ac039a).
- Full check: not re-run by the implementer (§7: the diff touches no script, config, lockfile or schema; the user's policy caps the implementer at 2); the earlier full run (84e630b7, baseline-only) predates these changes, so the reviewer's §9 run is the one that counts.
- Touches: unchanged (all edits in `call-flows.ts`, `call-flows.test.ts`, `fixtures/call-flows/**`, `fixtures/generic-constraint/package/**`).
- Flakes: none. Load 4 to 20 during the runs.
- Next: reviewer: rebase onto main (f28b538a or later), re-run check-step 71, sample the RA to RG and F1 mutants above.
