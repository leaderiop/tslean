---
id: T-FLOW-34
title: "A recursive constraint whose base constraint mentions the type parameter (`T extends Sized<T>`) is taken apart by the opaque-site relation"
phase: FLOW
lane: front
status: done
owner: wf17-impl-T-FLOW-34
claimed_at: 2026-12-01T01:33:31Z
size: M
priority: critical-path
depends_on: [T-FLOW-29, T-FLOW-33]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-09]
findings: [C01.28]
fulfils: []
relates: [T-FLOW-22, T-FLOW-29]
---

# T-FLOW-34 — take a recursive constraint apart

> **Filed 2026-11-30 under PROTOCOL §6 step 5** (`[wf10-impl-T-FLOW-29]`) from the T-FLOW-29 review (finding F4, survivor R3). Pre-existing at the top (T-FLOW-22). **Checked first:** `rg -n "recursive constraint|Sized<T>|Box<T>>" .tasks/epics .plan/phases` finds only the T-FLOW-22/29 rows that pin records.

## Goal
`takesChainTop<T extends Sized<T>>(x: T)` (`interface Sized<T> { readonly length: number; readonly next?: T }`) called with `ReadonlyArray<number>`, and the nested `takesNestedChain<T extends Sized<T>>(xs: ReadonlyArray<T>)` called with `ReadonlyArray<ReadonlyArray<number>>`, are refused TSL-E305 at the argument: the callee knows the value only as a `Sized`, a record, and a spread loses `length`.

## Why
The base constraint `Sized<T>` mentions `T`: the type mapper refuses a type that mentions an unbound type parameter, so no rule takes `Sized<T>` apart and the relation finds no flow; the instantiated reading then accepts (rows `chainTopArray`, `nestedChain` pinned accepted on the T-FLOW-29 branch, "a pinned gap or its control, filed"). Relating the constraint WITH the substitution below it (T-FLOW-29 survivor R3) takes it apart no further: the declared object type is still not mapped. Node: `({ ...[1, 2] }).length === undefined`.

## Findings addressed
- C01.28: closed.

## Decision
- D-02, D-09.

## Read first
- `relate` (the substitute branch), `fieldRule`, `mappedRule` and `parameterThrough` / `substitutedThrough` in `call-flows.ts`; the T-FLOW-22 `boxedRecord` / `linkedRecord` rows (records stay accepted).

## Deliverables
- `call-flows.ts`: a constraint that mentions its own type parameter is related so that a non-record value where it declares a record is a flow (for example: a declared object type with properties is a record shape whatever its type arguments, so a non-record argument there is a flow; its properties are related with the substitution applied below).
- Rows: `chainTopArray`, `nestedChain` flipped to refusals; `boxedRecord`, `linkedRecord` and a `Sized` record control stay accepted.

## Acceptance criteria
- [x] `chainTopArray` and `nestedChain` are refused TSL-E305 at the argument, with a Node witness
- [x] The T-FLOW-22 recursive-constraint record rows stay accepted; every other T-FLOW-11/22/29 row unchanged
- [x] `node scripts/check-plan.mjs` exits 0 (implementer: exit 0); the full `pnpm check` exits 0 with the known baseline failures only (deferred to §9 step 5: the reviewer's; ticked by wf17-rev-T-FLOW-34 from its single run)

## Out of scope
- Constraints that are mapped or conditional types (residual by design).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T02:34Z · wf17-impl-T-FLOW-34 · in-progress → review
- Did: `packages/front/src/lower/call-flows.ts`: (1) `relate`'s substitute branch keeps the substitution below a constraint that itself mentions a substituted type parameter (`recursive`); (2) at the top, `recursionOf` gives a base constraint that mentions an own constrained type parameter (`T extends Sized<T>`) the substitution `substitutionOf` builds (extracted from `substitutedThrough`, unchanged there), passed to `relateArgument` for `through.k === "constraint"`; (3) `fieldRule`: a non-record argument where the parameter is a `recordShape` (object type, not mapped, with ≥1 property, any type arguments) is a flow (`shapeFlow`, `to` named by the checker text `Sized<T>`, read through `residualOf`'s contained read so no new `certain` wrap is unreached by the panic census); a library or opaque argument is NOT (see Deviations 1). Rows: `chainTopArray`, `chainTopString`, `sliceableTop` (top) and `nestedChain`, `indexedChain` (below) refused TSL-E305 with Node witnesses; controls `chainTopRecord`, `chainTopNever`, `nestedChainRecords`, `sliceableFixed` (the non-generic `Sliceable<number[]>` is refused by R1 today: the generic form now agrees), `thenableTop`, `readonlyChainTop` (mapped), `conditionalChain` (conditional): the last three accepted as instantiated (out of scope / unmapped argument). The pinned-gap `it.each` is removed (its two rows now refuse).
- Acceptance:
  - AC1: `npx vitest run packages/front/test/call-flows.test.ts` exit 0, 338 passed; rows `chainTopArray` (message `(number[]) into its parameter type Sized<T> (the constraint of its type parameter \`T\`): the value there is an array`, located at `xs`, Node `({...[1,2]}).length === undefined`) and `nestedChain` (`(number[][]) into its parameter type Sized<T> (the constraint of its type parameter \`T\`) at \`[]\``, at `xss`, Node loses length).
  - AC2: same run: `linkedRecord`, `boxedRecord` accepted; every other T-FLOW-11/22/29/33 row unchanged (only additions to the tables; red run on the test commit failed exactly chainTopArray, chainTopString, nestedChain).
  - AC3: `node scripts/check-plan.mjs` exit 0 (551 tasks valid, 2 warnings: stale trackers on a branch, by design); full `pnpm check`: deferred to §9 step 5 (reviewer).
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (ok); fixture `npx tsc --noEmit -p packages/front/test/fixtures/call-flows/tsconfig.json`: 4 errors, the same 4 as on main (no new one).
  - Pre-review gate (§7): `npx vitest run packages/front` exit 0, 7128 passed (95 files); check-steps one at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0 (no regenerated artifact changes).
- Tree: code tree 6176d8928c33ef10db628e9dbc15e0b456b2f1ff before this handoff commit; base 8b463913 (main at claim time).
- Baseline-only: n/a (no full run by the implementer; §7 amended 2026-12-01).
- Probes (implementer mutations, test files call-flows + opaque-call-guard + adapter-effect + effect-adapter-golden):
  - M1 `recursive = false` (relate drops the substitution under a recursive constraint) → nestedChain fails. Killed.
  - M2 non-record at a record shape not a flow → chainTopArray, chainTopString, sliceableTop, nestedChain. Killed.
  - M3 `recordShape` always true → readonlyChainTop. Killed.
  - M4 no `object` fact guard → conditionalChain. Killed.
  - M5 no `mapped` guard → readonlyChainTop. Killed.
  - M13 `recursionOf` returns undefined → chainTopArray, chainTopString, sliceableTop. Killed.
  - M14 `libraryCallFlowRefusal` ignores `recursionOf` → same three. Killed.
  - M15 library/opaque argument not excluded → opaque-call-guard "the block owner (Effect.gen) …", effect-adapter-golden (2), adapter-effect (3): Effect.catchTag's `() => Effect` result at `Effect.Effect<A1, E1, R1>`. Killed.
  - M10 no `properties.length > 0` guard: SURVIVES, justified equivalent on reachable inputs: an object type with no property that mentions a substituted type parameter is an index-signature or call-signature type, which the index rule / keyedRule / signatureRule (R6) decide before `fieldRule` is asked (`indexedChain` shows the index case refused at `[]`, the same with and without the guard).
  - M12 `found === undefined` → flow: SURVIVES, justified equivalent: `recordsOf` is empty and `nonRecordKind` names every TSIR kind except `option` and a non-enum `ref`; a `ref` there is a record/union (then `recordsOf` is non-empty) and an option cannot reach a non-union shape under strict null checks (R2 takes `Shape | undefined` apart first); the branch exists for the type of `found`.
  - Removed during work: an option peel in `shapeFlow` (its mutation survived; unreachable by the same argument).
- Regenerated artifacts: unchanged (72-tsir-goldens, 74-corpus-lean pass on the branch).
- Flakes: none (load average 11.8-13.9 during the gate).
- Evidence: commits on tsl/T-FLOW-34-recursive-constraint (test-first red commit, then the implementation commits).
- Deviations:
  1. A library or opaque argument at a record shape is NOT a flow (the instantiated reading decides, as before): `Effect.Effect<A1, E1, R1>` is an object type with properties, so a record shape by the Deliverables' wording, and an `Effect` value there would be refused (it broke `Effect.catchTag` in the effect-adapter fixture). The relation cannot tell a library type's own declaration from a user record shape here. Keeps the Goal (arrays and strings are refused) and D-02; it only leaves a library value into a recursive user shape as accepted, as on main. Accepted/rejected: reviewer.
  2. A shape with a method (`Sliceable<T>`) counts as a record shape, consistent with the mapper (which makes a record of `Sliceable<number[]>`: `sliceableFixed` is refused by R1 on main).
  3. The panic census (lower-panic.test.ts, outside touches) pins the line `if (constraint !== undefined) return { k: "constraint", … }` by text: kept byte-identical; the recursive substitution is computed at the call (`recursionOf`) instead of inside `parameterThrough`.
- Open: none filed. Risk: a `relateUnmapped` substitute branch still drops the substitution below a recursive constraint (an argument the mapper does not map yields residuals there, which fall back to the instantiated reading: no lost refusal, no new flow).
- Next: reviewer runs the single full `pnpm check` (§9 step 5) and samples the Node witnesses; probe the record-shape guard against library interfaces with data properties.


### 2026-12-01T03:55Z · wf17-rev-T-FLOW-34 · review → in-progress (changes requested)
- Reviewed: branch tsl/T-FLOW-34-recursive-constraint at 3e8fb3d0 (base 8b463913), from its worktree; §9 steps 1 to 4. Not rebased, no full run (the outcome is not approve).
- Step 1: diff stays inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. Deviations: 1 accepted (main parity: a library value at a recursive user shape is accepted on main too; reviewer mutation R3, below, reproduces the Effect breakage without the exclusion); 2 accepted (`sliceableFixed` refused by R1, pinned); 3 accepted; 4 accepted (residual falls back to the instantiated reading).
- Step 2: `npx vitest run packages/front/test/call-flows.test.ts` → exit 0, 338 passed (rows chainTopArray, chainTopString, sliceableTop, nestedChain, indexedChain refused with the Node `lost` witness; linkedRecord, boxedRecord and the new controls accepted).
- Step 3, reviewer mutations (call-flows + opaque-call-guard + adapter-effect + effect-adapter-golden, 433 tests):
  - R1 keep the substitution under an `instantiation` substitute too → survives (equivalent: an instantiation is the caller's type, which mentions no own type parameter).
  - R2 drop only the `opaque` exclusion in `shapeFlow` → SURVIVES. Not reachable as far as the reviewer can see: `site.mapped` comes only from `scratch.map`, and the type mapper (`types.ts`) never yields `{ k: "opaque" }`.
  - R3 drop only the `lib` exclusion → killed (6 tests: adapter-effect, effect-adapter-golden, opaque-call-guard Effect.gen).
  - R12' `found === undefined` → a flow → survives (agrees with the implementer's M12 argument).
  - M10 again (`properties(param).length > 0` → `>= 0`) → SURVIVES, and the handoff's equivalence argument is REFUTED by a reachable input: `export interface Empty<T> {}` (a phantom type parameter, no property, no index or call signature), `declare function takesEmpty<T extends Empty<T>>(x: T): void; takesEmpty(xs)` with `xs: ReadonlyArray<number>`, and `declare function takesEmptyBox<T extends Len>(x: Empty<T>): void; takesEmptyBox<Len>(xs)`. Branch: both accepted (agrees with the non-generic `takesEmptyFixed(x: Empty<number>)`, accepted). Under M10: both refused TSL-E305 ("into its parameter type Empty<T> …: the value there is an array"). The guard decides these calls and no test pins it.
  - Test/fixture mutations: `takesReadonlyChain` constraint → `Sized<T>` killed (readonlyChainTop); `chainTopRecord` argument → `ReadonlyArray<number>` killed; `nestedChainRecords` argument → `Xss` killed; `conditionalChain` → `ReadonlyArray<T>` killed.
  - Throwaway probes (reverted), branch vs main source: tuple, Map, Set and a `SizedLink | ReadonlyArray<number>` union at `Sized<T>`/`Sizey<T>` newly refused (true flows); a class instance with an own `length`, `any`, `Uint8Array`, `Date` accepted on both (Uint8Array and Date are unmapped, their non-generic forms refuse as residuals); an enclosing type parameter `U extends SizedLink` refused as a residual on both (unchanged).
- Step 4: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (ok); `node scripts/check-plan.mjs` exit 0 (551 valid, 2 stale-tracker warnings, by design on a branch).
- Findings (to fix before the next review):
  - [ ] F1 (§7 implementer mutations: a survivor needs a test or a valid equivalence argument). Add rows that pin the `properties.length > 0` guard of `recordShape`: a property-less generic interface (`interface Empty<T> {}`) at the top (`takesEmpty<T extends Empty<T>>(x: T)` with an array) and below it in the declared reading (`takesEmptyBox<T extends Len>(x: Empty<T>)` with an array), both accepted with the Node witness keeping `length`; show M10 is then killed, and correct the M10 line of the handoff (the "index-signature or call-signature type" argument is false for a phantom type parameter).
  - [ ] F2 (handoff only): record the reviewer's R2 survivor with its equivalence argument (the mapper never yields `opaque` for an argument), or drop the `opaque` half of the exclusion if it is dead.
- Baseline-only: n/a (no full run: changes requested).

### 2026-12-01T02:55Z · wf17-impl-T-FLOW-34 · in-progress → review
- Did (review findings of wf17-rev-T-FLOW-34):
  - [x] F1: rows `emptyTop` (`takesEmpty<T extends Empty<T>>(x: T)` with `ReadonlyArray<number>`, the T-FLOW-22 table), `emptyBox` (`takesEmptyBox<T extends Len>(x: Empty<T>)` called `takesEmptyBox<Len>(xs)`, the T-FLOW-29 table) and the control `emptyFixed` (`takesEmptyFixed(x: Empty<number>)`), all accepted with the Node witness keeping `length` (the callee reads nothing from a property-less `Empty`: `[]`), with `export interface Empty<T> {}` and the three declarations in `packages/front/test/fixtures/call-flows/input.ts`. M10 is now killed (below).
  - [x] F2: the `opaque` half of `shapeFlow`'s exclusion is removed as dead (now `if (value.k === "lib") return NOT_APPLICABLE`; doc comment says the mapper never yields `opaque`). Reachability: `site.mapped` is `scratch.map(...)` or a component of it (element, field value via `fieldValueType` of a mapper-made record, Map key/value, fn result), and no mapper code yields `{ k: "opaque" }`: `rg -n '"opaque"' packages/front/src` finds it only in `lower/module.ts` (expression lowering), `throws.ts` (thrown types), `value-sources.ts` (another type), `mono.ts`/`exact.ts`/`registry` (consumers or a status string), none in `types.ts`. Were it ever reached, `nonRecordFlow` names it "an opaque value" and refuses (the sound direction).
- Correction of the 02:34Z entry's M10 line: its equivalence argument ("an object type with no property that mentions a substituted type parameter is an index-signature or call-signature type") is FALSE: a phantom type parameter (`interface Empty<T> {}`) has neither. M10 is not equivalent; it is killed by `emptyTop` and `emptyBox`.
- Mutations (call-flows + opaque-call-guard + adapter-effect + effect-adapter-golden, 436 tests):
  - M10 `properties(param).length > 0` → `>= 0` → emptyTop, emptyBox fail (2 failed, 434 passed). Killed.
  - M15 (re-run after F2) `lib` exclusion removed (`if (false)`) → 6 failed (adapter-effect, effect-adapter-golden, opaque-call-guard Effect.gen). Killed.
  - R2 (reviewer's): no longer applicable, the `opaque` half is removed.
- Acceptance / gates:
  - `npx vitest run packages/front/test/call-flows.test.ts -t empty` → exit 0, 3 passed; the four files above → 436 passed.
  - Fixture `npx tsc --noEmit -p packages/front/test/fixtures/call-flows/tsconfig.json` → 4 errors, the same 4 as on main (no new one).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0 (551 tasks valid, 2 stale-tracker warnings, by design on a branch).
  - Pre-review gate: `npx vitest run packages/front` → exit 0, 95 files, 7131 passed; check-steps one at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0 (no regenerated artifact changes; `git status` shows only the three touched files).
  - Full `pnpm check`: deferred to §9 step 5 (reviewer).
- Baseline-only: n/a (no full run by the implementer, §7 amended 2026-12-01).
- Flakes: none (load average 11.2-15.5).
- Tree: base 8b463913 (not rebased; main is now 7e727997).
- Open: none. Next: reviewer re-runs F1/F2 checks and the single full run (§9 step 5).

### 2026-12-01T03:20Z · wf17-rev-T-FLOW-34 · review → done (approved)
- Reviewed: tsl/T-FLOW-34-recursive-constraint at b41fbd7e (base 8b463913), from its worktree; §9 steps 1 to 5. Rebased onto main 7e727997 for step 5 (no conflict; main's 32 commits touch none of the four task files).
- Step 1: `git diff --stat main...HEAD` → 4 files, all in `touches` (call-flows.ts, call-flows.test.ts, fixtures/call-flows/input.ts, the task file); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. F1 done: rows `emptyTop`, `emptyFixed` (T-FLOW-22 table), `emptyBox` (T-FLOW-29 table), accepted with the Node `lost` witness false. F2 done: `shapeFlow` keeps only the `lib` exclusion; reachability argument checked (`rg '"opaque"'`: no producer in the type mapper). The M10 correction in a new entry instead of editing the old line: accepted (the log is append-only). Earlier deviations 1 to 4: accepted as in the previous review. Nit (not blocking): the previous review entry's timestamp reads 03:55Z, the commit was made at 02:41Z.
- Step 2: `npx vitest run packages/front/test/call-flows.test.ts packages/front/test/opaque-call-guard.test.ts` → exit 0, 372 passed (AC1: chainTopArray, nestedChain refused TSL-E305 at the argument with the Node witness; AC2: linkedRecord, boxedRecord and every other T-FLOW-11/22/29/33 row unchanged and green).
- Step 3, reviewer mutations (call-flows + opaque-call-guard + adapter-effect + effect-adapter-golden, 436 tests; independent of the implementer's list):
  - V1 `recursive` = any constraint (drop `mentionsSubstituted`) → survives; equivalent: a constraint that mentions no substituted type parameter contains no type the substitution can match, so keeping it below is unobservable.
  - V2 `recordShape` without the `object` fact → killed (conditionalChain).
  - V3 `shapeFlow` names the probe instead of the checker's text → killed (chainTopArray, chainTopString, sliceableTop, nestedChain, indexedChain).
  - V6 `lib` check on `site.mapped` without `unaliased` → survives; equivalent as far as visible: the front type mapper produces no `alias` declaration (`rg 'k: "alias"' packages/front/src` finds only consumers), and a wrong miss would over-refuse (safe direction).
  - V7 `found === undefined` → flow for any non-ref → survives (the implementer's M12 argument, agreed).
  - T1 (test) `interface Empty<T> { readonly tag?: T }` → killed (emptyTop, emptyFixed, emptyBox).
  - Throwaway probes (reverted): a function `(a: number) => number` at `takesChainTop` refused TSL-E305 at the argument (a true flow: a spread drops `length`); the same at `takesEmpty` accepted.
- Step 4: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (ok); `node scripts/check-plan.mjs` exit 0 (551 valid, 2 stale-tracker warnings, by design on a branch); fixture `tsc --noEmit` → the same 4 pre-existing errors (lines 272, 273, 322, 469).
- Step 5: R4: the task lists no regenerated artifact; none changed (`git status` clean after the run). Full `pnpm check` once on the rebased tree (code tree = b41fbd7e's on main 7e727997) → exit 0, `run-check: all steps passed`; vitest 3 failed | 12322 passed: only the 3 known `evaluate-decision.differential` tests. Load 10.6-11.5.
- Baseline-only: yes.
- Outcome: approved; status done; merged by the reviewer under the §9 merge snippet.
- Main moved after the full run (7e727997 → 6ef654a3: T-CHK-EXIT and a P6 plan commit; only .plan/, .tasks/, spec/README.md and spec/components/016 changed, no package code): rebased again (no conflict); re-ran what those commits can affect: `node scripts/check-plan.mjs` exit 0 (2 stale-tracker warnings, by design), `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0, `pnpm typecheck:packages` exit 0. No full re-run (the new commits touch no package of this task, §9).
