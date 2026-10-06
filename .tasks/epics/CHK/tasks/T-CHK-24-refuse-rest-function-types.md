---
id: T-CHK-24
title: "A function type with a rest parameter is refused by kind in the type mapper, not mapped to a one-list function type"
phase: CHK
lane: front
status: done
owner: impl-T-CHK-24
claimed_at: 2026-10-06T02:23Z
size: S
priority: critical-path
depends_on: [T-CHK-21, T-CHK-06, T-CHK-11]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/rest-function-types.test.ts"
  - "packages/front/test/fixtures/rest-function-types/**"
  - "packages/front/test/rest-params.test.ts"
  - "packages/front/test/tuple-types.test.ts"
  - "packages/front/test/fixtures/tuple-types/**"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/call-flows.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.25]
fulfils: []
relates: [T-CHK-21, T-CHK-25, T-CHK-06]
---

# T-CHK-24 — Refuse function types with a rest parameter by kind

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[filer-rest]`), from the T-CHK-21 round-2 reviewer (gap G3). Pre-existing on `main`. T-CHK-25 (real rest support) may later lift this refusal; this task removes the type-level mismatch now.

## Goal
`mapSignature` (`packages/front/src/types.ts`) refuses every function type whose last parameter is a rest parameter, array-typed or otherwise, with `TSL-E230`, exactly as T-CHK-06 did for tuple-typed rest. No rest-signature type reaches TSIR as a one-list `fn` type.

## Why
After T-CHK-21 every rest function, lambda and call of a rest signature is refused. A function TYPE with a rest parameter that is only used as a parameter or field type and never called still extracts: `takeRestTyped((a) => a)` extracts, and so does `xs.map(f)` with a rest-typed `f` (`f: (...xs: number[]) => number`). The rest signature maps to the one-list function type `fn([array<num>]) -> num`, while the caller supplies a fixed-arity function: the IR type and the supplied function disagree. No rest function can reach it, so no silent wrong value was found, but the mismatch is a soundness hazard (critical-path) that a refusal by kind removes at once.

## Findings addressed
- C09.25: closed (the mismatch is refused; T-CHK-25 may re-admit it with a rest flag).

## Decision
- D-09 (the type mapper reads signatures through the adapter; a shape it cannot model is refused by kind). Precedent: the tuple-rest branch of `mapSignature` (T-CHK-06, `TSL-E230`). Reuse `TSL-E230`; no new code, no CCR.

## Read first
- `packages/front/src/types.ts` `mapSignature` (the `shape.rest` read and the tuple-rest refusal at its end), the T-CHK-06 handoff for the shape of that refusal, T-CHK-21 handoff (rows `takeRestTyped`, `fnParam`).
- `packages/front/test/rest-params.test.ts` (T-CHK-21 pins) and `packages/front/test/tuple-types.test.ts`.

## Deliverables
- `types.ts#mapSignature`: when `shape.rest` (read through `certain`) is true and the signature has a last parameter, return `typeDiagnostic(ctx, "TSL-E230", at, …)` for any mapped type (array, readonly array, generic `T[]`), keeping the existing tuple message for the tuple case. Check every caller of `mapSignature` (function types, call-signature objects, method types) and that the refusal is located.
- `packages/front/test/rest-function-types.test.ts` + fixture `rest-function-types/input.ts`: a parameter typed `(...xs: number[]) => number` (`takeRestTyped`), a record/interface field of that type, a type alias of it, a `readonly number[]` rest, a leading-plus-rest signature, `xs.map(f)` with such an `f`, `Array<number>` rest, and a non-rest control (`(a: number[]) => number`, `(a: number, b?: number) => number`) that still extracts. Each refused case asserts `TSL-E230` and its location; siblings still extract.
- Library signatures: confirm no library or package signature the corpus reaches has a rest parameter that now flips from extracted to refused (`...args` in `Math.max`, `Array.prototype.push`, `String.fromCharCode` are call signatures read by `lowerOpaqueCall`/externals, not mapped through `mapSignature`; verify with the census). If something flips, report it as an acceptance change in the handoff.

## Interface
```ts
// mapSignature: no new export. Behaviour: shape.rest === true  ->  Diagnostic TSL-E230
// "a function type with a rest parameter `...xs`: …"; the tuple-rest message is preserved.
```

## Instructions
1. Write the fixture and tests first; confirm `takeRestTyped((a) => a)` and the `xs.map(f)` case extract on `main` (record it).
2. Generalise the tuple-rest branch of `mapSignature` to every rest parameter.
3. Run the front and drt suites, `lower-panic` and sweep tests, the census `cmp` of qadi.json against a clean main worktree, and the five generators in check form.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/front/test/rest-function-types.test.ts`.
- **Deleted:** none. **Kept unchanged:** `rest-params.test.ts`, `tuple-types.test.ts`, goldens, corpus, census.

## Acceptance criteria
- [ ] The listed shapes are refused `TSL-E230` and located; non-rest controls extract — `npx vitest run packages/front/test/rest-function-types.test.ts` exit 0.
- [ ] Mutation: restrict the refusal to tuple-typed rest (or drop it) and the new tests fail by name; `rest` read through `certain` (the lower-panic scan lists it) — report killed/survivors.
- [ ] Corpus, goldens and census unchanged, or each change justified (R3) — generators `--check` exit 0; census `cmp` exit 0 (report what the census wrote under ../qadi, T-TRK-16).
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- Do not touch declaration or lambda lowering (T-CHK-21 owns it) or `drt`.
- A user-declared type alias used only in a refused declaration must not turn an unrelated sibling into a refusal: pin the sibling.
- Do not add a new diagnostic code (spec 008 row + CCR).

## Out of scope
- Real rest support (TSIR rest flag, packing, spreading): T-CHK-25.
- External rest parameters: T-CHK-08, T-CHK-18, T-CHK-19.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-06T03:35Z · impl-T-CHK-24 · claimed → review
- Did: `packages/front/src/types.ts#mapSignature` (the only caller is `mapType`'s call-signature branch, so every function type, alias, interface field and call-signature object goes through it): the last parameter of a signature with `shape.rest` (read through `certain`, as before) is refused `TSL-E230` located at the mapped node for ANY mapped type; the tuple message is kept verbatim for a tuple, every other type gets `a function type with a rest parameter \`...xs\`: a call passes its arguments separately, but TSIR has no rest flag to type them as one list`. A diagnostic from mapping the rest parameter's own type (e.g. a tuple with an optional member, TSL-E115) still wins, as before. No new code, no CCR. New: `packages/front/test/rest-function-types.test.ts` (24 cases) + fixture `rest-function-types/{input.ts,tsconfig.json}`: `takeRestTyped`, `takeAlias` (alias), `takeHolder`/`mixedUser` (interface field, alias used beside a sibling type), `takeReadonlyRest`, `takeLeadingRest`, `takeArrayGeneric` (`Array<number>`), `mapWith` (`xs.map(f)`), `returnsRest`, `callTake` (`takeRestTyped((a) => a)`, now TSL-E217 as a dependent of the refused callee), `takeGenericRest` (TSL-E122, generic, refused before and after); controls `takeArrayParam`, `takeOptional`, `takeFixed`, `pointSibling` still extract; plus the call-flows fixture programs (`replaceRest`, `okReplaceRest`, `restOfStrings`, `okRestOfStrings`, `restBeyond`, `restBeyondLate`, `okRestBeyond`, `restFunctionType`) pinned refused TSL-E230 end to end.
- Baseline on main (before the change): `takeRestTyped`, `takeAlias`, `takeHolder`, `takeReadonlyRest`, `takeLeadingRest`, `takeArrayGeneric`, `mapWith`, `callTake`, `mixedUser` all EXTRACTED (11 of 16 new cases failed with `expected 'extracted' to be 'refused'`); `returnsRest` was already refused (rest lambda, T-CHK-21), `takeGenericRest` TSL-E122.
- Tests whose expectation changed (each is a refusal of a type nobody calls, or the relation reading a rest argument the mapper no longer produces): (1) `rest-params.test.ts` `fnParam` (`f: (...xs: number[]) => number` then `f(1, 2)`): was refused at the CALL (`whose signature has a rest parameter`, line 37), is now refused where the parameter type is mapped (`a function type with a rest parameter \`...xs\``, line 36); still TSL-E230. (2) `tuple-types.test.ts` control `passArrayRestCb`: was mapped to `fn([array<num>]) -> num`, now TSL-E230 (the one-list function type this task removes); the tuple-parameter control `passTupleParamCb` is unchanged. Fixture comment updated. (3) `block-lambda.test.ts` `mapRest` (`xs.map(restArgs)`, `restArgs` declared with a rest parameter): TSL-E217 became TSL-E230 (the function value's type is refused where mapped, earlier than the refused-callee dependency); still refused. (4) `call-flows.test.ts` F1/F2/F9 (`okReplaceRest`, `replaceRest`, `restOfStrings`/`okRestOfStrings`, `restBeyond*`, `restFunctionType`): they asked the relation about an ARGUMENT whose mapped type is a rest function type; the mapper refuses it now, so those pins hand the old one-list function type in (`restArgument(...)`, documented as the pre-T-CHK-24 mapping a future rest-capable mapper, T-CHK-25, would give) and keep exercising the relation's own reading; `libraryCallFlowRefusal` over such a call is now `undefined` (the argument does not map, the opaque-call loop `continue`s) and the programs are refused TSL-E230 instead (pinned end to end in the new test). Two relation results moved with it, both refusals or relations still sound: the flow of `restOfStrings` is reported at `(param 2)` instead of `(param 2).[]`, and `okRestOfStrings` is related by R6 instead of R1 (the callee's own rest function type no longer maps, so the signature rule decides one level up). No other test changed; searched `packages/*/test`, `tests`, `fixtures`, `spec`, `docs`, `examples` for a declared rest-typed function type: the only program shapes are the fixtures above; `tests/` and `fixtures/` have none (rest uses there are `(...xs: unknown[]) => unknown` casts inside test code that is not extracted).
- Acceptance: `npx vitest run packages/front/test/rest-function-types.test.ts` exit 0 (24 passed) [x]; mutations below [x]; generators `--check` (gen-corpus-lean, gen-tsir-goldens, gen-loop-examples, gen-lean-grids, gen-lean-tokens) exit 0 each, corpus (129 files) and goldens (48) byte-identical [x]; census: `node scripts/tsl-census.mjs` on a clean worktree at the claim commit 50493585 and on this branch, `cmp` of the two `qadi.json` exit 0 (no library or package rest signature flipped) [x]; `node scripts/check-plan.mjs` exit 0 [x]; also `pnpm typecheck:packages` 0, `node scripts/check-front-hygiene.mjs` 0, `npx vitest run packages/front` before the rebase: 5 failed then fixed (the five tests above), 66 files passed; full `pnpm check` on the final rebased tree exit 0 with exactly the 3 evaluate-decision KNOWN-FAILURE lines (250 files, 8271 passed, 3 failed known); the first full check, before the rebase onto 34865237, was also exit 0 (8253 passed).
- Tree: see the commit; base main 34865237 (T-CHK-24 touches amendment + T-FLOW-22 depends_on).
- Baseline-only: no.
- Probes: (M1) refusal restricted to tuple-typed rest: 13 of 67 tests in the three rest/tuple files fail, killed. (M2) refusal dropped (`if (false)`): 14 fail, killed. (M3) wrong index (`length - 2`): 12 fail, killed. (M4) array only (`mapped.k === "array"`): 1 fails (the tuple message pin), killed; readonly array, `Array<T>` and leading+rest all map to `array`. (M5) `rest || index === 0`: 8 fail (over-refusal; the siblings and controls), killed. No survivors. `rest` stays read through `certain` (unchanged line); front hygiene and the lower-panic scan pass.
- Regenerated artifacts: unchanged (corpus, goldens, loop examples, grids, tokens all `--check` byte-identical; DRT reports cannot move, TSIR unchanged, so the DRT pr/nightly runs were not repeated).
- Flakes: none (load 44 to 9 across the runs; the machine hit load 300 from other agents' runs while waiting, no test ran then).
- Evidence: branch tsl/T-CHK-24-refuse-rest-function-types.
- Deviations: (1) `touches` amended on main (PROTOCOL 6.3, plan commit 34865237, mirrored here) with `rest-params.test.ts`, `tuple-types.test.ts`, `fixtures/tuple-types/**`, `block-lambda.test.ts`, `call-flows.test.ts`; V8: `call-flows.test.ts` overlaps T-FLOW-22, so T-FLOW-22 now depends on T-CHK-24 (T-CHK-25 already depends on both; T-FLOW-EXIT only lists it in relates/none). (2) `tuple-types` control `passArrayRestCb` and `fnParam`'s location moved, see above. (3) Census note: `.reports/tsl/census/qadi.json` as committed is stale against a fresh census on main (2495 insertions / 1032 deletions when regenerated on the unchanged claim commit); the cmp is base-vs-branch as the task asks, the tracked file was restored and not committed (T-TRK-16 owns the refresh).
- Open: (a) `lower/call-flows.ts` still reads a rest parameter of an ARGUMENT function type; that code is unreachable from extraction until T-CHK-25 admits rest again (left in place, out of this task's `touches`; T-CHK-25 owns it). (b) Qadi writes of the census: 52 files under `../qadi/node_modules/.cache/tsl-census/*.json` (the known T-TRK-16 cache), nothing else in `../qadi`.
- Next: T-CHK-25 re-admits rest with a flag: restore `takeRestTyped`, `takeAlias`, ... to extracted there, and re-point the `restArgument(...)` pins of call-flows.test.ts at the real mapping.

### 2026-10-06T06:10Z · reviewer-T-CHK-24 · review → done
- Verdict: APPROVED and merged (ff-only). Branch HEAD before merge abe2e6b6 (code 2b43c6df, rebased on main dfd49b84; main had moved only by plan amendments, no conflicts).
- Read: `mapSignature` is the only caller of the rest refusal and `mapType`'s call-signature branch (`callSignatures[0]`) its only caller; `rest` still read through `certain` (mutation: bare read killed by lower-panic.test.ts and the scan); a diagnostic from mapping the rest parameter's own type still wins (real-compiler probe `(...r: [number, string?]) => number` gives TSL-E115).
- Real-compiler probes, base vs branch (same probe files, 45 shapes): newly refused TSL-E230 only the rest-typed ones (alias, optional fn, interface method with rest, generic alias instance, `this`+rest, record/optional field holding a rest fn, anonymous call-signature object `{ (...xs): number }`). Unchanged: non-rest controls, `xs.map/reduce/sort/concat/slice`, `Math.max(a, b)`, `Array.of`, `String.fromCharCode` (extracted both), `Math.max(...xs)` (TSL-E214 both), tuple-rest (E230 both), constructor type (E107 both), union of fn types (E103 both), generic alias (E122 both). Effect imports (`pipe`, `Array.make`) are refused TSL-E401 before and after (no flip).
- Tests whose expectation changed judged sound: rest-params `fnParam` (E230 at the type, line 36), tuple-types `passArrayRestCb` (E230), block-lambda `mapRest` (E217 to E230, still refused); call-flows F1/F2/F9: the relation still receives the one-list rest function type through `restArgument(...)` so its rest model (rest receives every remaining argument, element type; R6/flow paths) stays pinned, not weakened; `restOfStrings` at `(param 2)` and `okRestOfStrings` R6 are the relation's results for the callee's own now-unmappable rest type (reports at the list instead of its element, still a flow / still related), both sound; the programs are pinned refused end to end.
- `lower/call-flows.ts` still reads a last array parameter as a rest candidate (by type, not by the `rest` flag): the rest-bearing function type cannot reach it from extraction now; non-rest array-last callbacks still do (conservative, unchanged). Left for T-CHK-25.
- Reviewer addition (commit abe2e6b6, within touches): fixture `takeOptionalTupleRest` + test pinning that the rest parameter's own diagnostic (TSL-E115) wins over the rest refusal; it killed the survivor of the reviewer's mutation C.
- Mutations (reviewer, 5 independent (A-E), five test files + lower-panic): A exclude readonly array: 4 failed, killed. B code TSL-E231: 25 failed, killed. C check before the mapped-diagnostic return: survived the original suite, killed after abe2e6b6 (1 failed). D skip index 0 (`index > 0`): 13 failed, killed. E bare `shape.rest`: lower-panic scan failed, killed. Survivors: none after the added test.
- Commands: census `node scripts/tsl-census.mjs` on a fresh clean main worktree and on the branch (both exit 0), `cmp` of the two qadi.json exit 0; five `gen-*.mjs --check` exit 0 each; `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0; full `pnpm check` on the final rebased tree: exit 0, run-check all steps passed, exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), 250 files, 8272 passed, 3 failed (known). Load at start (5:49) 9.67/24.53/29.80, at end (6:03) 12.17/32.61/36.90. No flake.
- Baseline-only: no. Regenerated artifacts: unchanged. Qadi writes: only `../qadi/node_modules/.cache/tsl-census/*.json` (the known T-TRK-16 cache, 56 files rewritten); the tracked `.reports/tsl/census/qadi.json` of both worktrees restored, not committed.
- Gaps (not filed): (1) a NAMED interface with a call signature (rest or not) maps as `ref` to an empty record decl, dropping the signature (`interface CallSig { (...xs: number[]): number }` as a parameter extracts; calling it is refused TSL-E230); (2) `mapType` maps only `callSignatures[0]`, so an overload set whose first signature is non-rest silently drops a later rest overload (calls resolving to it are refused at the call); (3) a type alias or exported record containing a rest function type is now refused as a declaration even when unused (previously type-only), the intended narrowing.
