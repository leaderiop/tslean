---
id: T-P3-15
title: "Refuse the structural flow of a non-record value (array, string, Map, function) into a declared record type"
phase: P3
lane: front
status: review
owner: claude-impl-p315
claimed_at: 2026-09-30T22:00Z
size: S
priority: normal
depends_on: [T-P3-11]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/translate/test/widening-flows.test.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/expr.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-177
---

# T-P3-15 — A non-record value flowing into a record type

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-11](T-P3-11-exactness-enforcement.md)

## Goal

TypeScript's structural typing lets a value that is not an object record flow into a declared record type whose fields it has: `const v: Len = xs` with `interface Len { readonly length: number }` and `xs: readonly number[]`; likewise a `string` (`length`), a `ReadonlyMap` (`size`, a prototype accessor) and a function (`name`, `length`). Found by the T-P3-11 review (probes `e01`–`e04`, reviewer scratch `r311-probe4.log`):

- the front-end extracts `const v: Len = xs; return { ...v }` and, since T-P3-11, records an `a:realm.6.<name>.1` reliance for the spread, although JavaScript's spread of an array/string/Map/function has none of the record's fields (`{ ...xs }.length` is `undefined`: `length` is own but NON-enumerable on arrays and strings, `size`/`name` are not copied either);
- the translator's `coerceValue` has no conversion from a non-record TSIR type to a record, so it emits `let v := xs` and `({ v with  } : Record_Len)`, which does not type-check. So today the failure is LOUD (the generated Lean does not build), not a silent wrong meaning; but the front-end reports the declaration as extracted and relying on assumption 6, which is false.

## Deliverables

1. Refuse, at every flow `wideningFlows` visits (and at a `let` / `assign` / argument / return where the source TSIR type is `array`, `str`, a `lib` collection type or `fn` and the target is a record `ref`), the flow of a non-record value into a record type, with a located diagnostic (reuse `TSL-E305` with a message naming the source kind, or a registered `TSL-E1xx` if a type refusal fits better; EL-COMP-008 row either way).
2. `realmSixGap` (spec 007 §6 condition 2) states that the value's RUNTIME kind must be an object record: with deliverable 1 a value of record type is one, so say so in §6.
3. Tests: the four probes above refused; a record-to-record flow unchanged; Node witnesses (`{ ...[1, 2] }.length === undefined`, `{ ..."ab" }.length === undefined`, `{ ...new Map([["a", 1]]) }.size === undefined`).

## Acceptance criteria

- [x] the four probes are refused with a located diagnostic; `fixtures/apps` outcomes unchanged (census recorded)
- [x] `pnpm check` exits 0; PROTOCOL §7 satisfied

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T16:00Z · omp-reviewer · (new) → todo
- Filed by the T-P3-11 review (probes e01–e04: array, string, Map, function viewed as a record, then spread).

### 2026-09-30T23:55Z · claude-impl-p315 · in-progress → review
- Did: `exact.ts` — `nonRecordFlow(from, to)` (a value whose runtime kind is not an object record — array/tuple, string, number, boolean, bigint, enum member, Map, Set, function, `lib`, `opaque` — at a type naming a declared record or union of records; recursing through record fields (union variants each), array/tuple elements, options (nil into an option is fine), Map/Set components, `lib` type args, function types (params contravariant, result covariant)) checked over `structuralFlows`: every `wideningFlows` position plus whole-local `assign`, all object-literal fields (optional ones, `spreadUpdate` fields, `spreadMerge` props incl. `when`), array items/spread items, `||`/`??` left + every right operand (`&&` left excluded: only a falsy primitive flows), calls of local function values, and library flows (array element callbacks `(elem, index, array)`, `reduce`/`reduceRight` accumulator/seed/result, `map` callback result, `concat` args, `sort` comparator, Map/Set `forEach`). Finding: TSL-E305 `structural flow of <value> into <type>[ at <path>]: the value there is <kind>, not an object record, …` (located at the declaration like every E305). Defensive: an array literal is no longer an exact origin at a non-array type. `realmSixGap` / header docs state condition 2's runtime-kind premise.
- Spec (CCR-EL-177, reserved at claim `964b1dc1`): EL-COMP-007 1.7 (§6 condition 2, new *Non-record values* paragraph, §10 boundary sentence, §11 E305 row), EL-COMP-008 1.23 (E305 row, no new code), spec/README 1.175.
- Tests: fixture `nr*` probes (e01–e04 = `nrArraySpread`/`nrStringSpread`/`nrMapSpread`/`nrFunctionSpread`, plus Set, number, string/array literal, read-only, return, argument, assign, cond, required/optional/spread field, array item, cast, option, lambda return, map callback param, reduce, local fn call, fn value, nested record field, module constant) refused E305 with no reliance; `lenOf` and `nrRecordToRecord` unchanged (extracted, `a:realm.6.nrRecordToRecord.1`); Node witnesses (`{...[1,2]}.length`, `{..."ab"}.length`, Map/Set `size`, function `name`, number `toFixed` undefined; descriptors); synthetic kinds (tuple, lib, opaque, bigint, bool, string literal), option/nil negatives, logic ops, Map/Set forEach, sort, index param. Widening guard extended (touch added: `packages/translate/test/widening-flows.test.ts`): an array probe at every placement where the record probe is converted (typed + bare, constants) must be refused; `assign.value` and `spreadMerge.props` refused too; record probes add no non-record finding.
- Red before / green after: with `exact.ts` from main, 38 failed / 156 passed (the 2 files); with it 194/194.
- Probes (scratch `T-P3-15/p1`, `p3`): before the fix all 32 non-record probes in p1 were extracted and every one emitted ill-typed Lean (lake: type mismatch per declaration, compiled with `lake env lean` — loud, none silent); after, refused. p3 (23 more: `satisfies`, enum, `for…of` over a cast, object field of fn type, same-program HOF, generic HOF, `idg<Len>(xs)` instance, returned lambda, array spread literal, Map value, cond into option, object alias, filter/find/some callbacks, `[xs].map`, `concat`, string into a record with a method field, local closure result, option param) all refused E305 or earlier (E104 `{ ...xs }`, E123 async Promise, E115 tuple).
- Census `fixtures/apps` (main src vs branch src, scratch `census.mts`): 289 outcomes + 2 reliances byte-identical (`a:realm.6.simplify.1`, `a:realm.6.withStoredReceipt.1`), no finding. TSIR goldens 48 and corpus Lean 129 byte-identical, so no verify digest regeneration.
- Commands:
  - `npx vitest run packages/translate/test/widening-flows.test.ts packages/front/test/ownership-exact.test.ts` → 194 passed
  - `pnpm vitest run packages/front` → 43 files / 3272 passed (a first run at load ≈25–100 had 1 timeout in `effects-trust.test.ts`, passing alone 91/91 and in the re-run)
  - `pnpm check` → exit 0 (158 files / 4307 tests; tsir-goldens 48, corpus Lean 129 byte-identical; lean determinism, source maps, lake green); tree clean after
  - `pnpm tsc -p packages/tsconfig.json` → 0; check-registries / check-links / check-ccr (171) / check-dod-table → OK; `node scripts/check-plan.mjs` → 269 valid (overlap warnings only on the append-only spec/README cell)
- Residual (loud, not silent): a non-record flow inside another library/external call (Effect/pkg callbacks, `Array.from`, …) is not visited; the translator never converts non-record → record, so the Lean does not type-check. Filed **T-P0-65** (this branch): a generic instantiated at a declared type gets a callee id with two `#` (`v:input.ts#idg__ref(t:input.ts#Rule)`), which the TSIR schema rejects, so `ts-lean extract --out` crashes (on main too).

### 2026-09-30T18:10Z · claude-reviewer-p315 · review → in-progress (changes requested)
- Rebased onto main `15bc5266`: spec/README Change History collided with main's 1.175 (CCR-EL-172, T-P2-12); this task's entry renumbered **1.176** (Revision 1.176), CCR-EL-177 kept. EL-COMP-008 stays 1.23 (main is at 1.22; T-P2-56 not merged yet).
- Re-verified: targeted `pnpm vitest run packages/translate/test/widening-flows.test.ts packages/front/test/ownership-exact.test.ts` → 194/194; `fixtures/apps` census (branch vs main source, `census.mts`) → 291 lines byte-identical (2 reliances `simplify`, `withStoredReceipt`), no over-refusal. T-P0-65 reproduced (`idg<Rule>(r)` → `extract --out` SchemaError, on main and on the branch); filed correctly, unique id.
- Reviewer probes (scratch `review-T-P3-15/q1`–`q5`, 60 probes: class instances with a prototype getter or own field, `Object.create`, `Object.defineProperty`, `Error`/`RegExp`/`Date`/`new String`/`Object("x")`, anonymous `{ length: number }` targets, a user type guard over `unknown`, bounded generics `<T extends Len>` instantiated at an array, a `Len | string` union, intersections, `Object.assign([…])`, `arguments`, `JSON.parse`, `Map#get`, destructuring, `Object.keys`, Effect `map`/`flatMap`/`gen`/`sync`/`fail`/`catch`/`all`, `Set`/`Map` constructors, `includes`/`indexOf`/`has`, mutators): all refused (E305 from this task, or earlier: E107/E121/E205 classes and constructors, E100/E101 any/unknown, E103, E104, E115, E208, E210, E213, E214, E230, E304, E313, E314, E400/E401), EXCEPT the flows through an EXTERNAL call below.
- Finding (blocking): [ ] a non-record value reaching a record type THROUGH AN EXTERNAL CALL (`extCall`, or a library call `libraryFlows` does not model) is extracted, the Lean COMPILES, and a spread there is credited to realm assumption 6. Probe (`review-T-P3-15/ext-probe.ts`, all 4 extracted, `lean` on Shapes/External/Input exits 0):
  - `Array.from(xss, (l: Len) => ({ ...l }))` → extracted with `a:realm.6.w05.1`; Lean `ext_es_ArrayConstructor_from_… xss (fun (l : Record_Len) => pure ({ l with } : Record_Len))` type-checks because the extern signature is generated FROM THE CALL SITE (`p1 : (α0 → JsResult ε α0)`, α0 := Record_Len). Node: `Array.from([[1, 2]], (l) => ({ ...l }).length)` → `[undefined]` (the model keeps `length`).
  - `Array.of<Len>(xs)`, `[{ length: 1 }].fill(xs)` (fresh receiver, E313 does not apply), `new Map<string, Len>().set("a", xs)`: extracted, no finding, Lean compiles (`p0 : List JsNum` → `List α0` / `JsMap α0`); the result is a `Len[]` / `Map<string, Len>` holding an array (Node: `Array.of([1, 2]).map((l) => ({ ...l }).length)` → `[undefined]`).
  The results are opaque externals, so no wrong VALUE is computable in Lean today; but the declaration is reported extracted and relying on assumption 6 for a premise the program itself falsifies (this task's Goal), and the new spec 007 §6 sentence "A flow inside any other library or external call is not visited; there the translation performs no conversion either, so a non-record value where the model expects a record does not type-check (a loud `lake build` failure, never a silent wrong value)" is FALSE: an external's Lean signature is derived from its arguments, so it never fails to type-check. The handoff's residual note repeats the claim.
  Suggested fix: the relation between an external call's arguments and its record-typed positions exists only in the checker's instantiated signature, which TSIR does not carry. Either (a) at lowering (`lower/expr.ts`, the `extCall`/`libCall` construction) take each argument's instantiated parameter type (`checker.getResolvedSignature(node)` / `getContextualType(arg)`), map it, and check it with `nonRecordFlow` (arguments into parameters; a function argument against its contextual function type, parameters contravariantly — this is exactly the `(l: Len)` over `readonly number[]` case), carrying the types in TSIR or refusing there; or (b) a conservative rule in `exact.ts` for calls `libraryFlows` does not model. Then correct the §6 residual sentence and the §10/§11 text, add the probes above as red-then-green tests, and re-run the census (the fixtures have no external call with a function argument besides the modelled array members, so (a) should not change `fixtures/apps`). Touches would grow by `packages/front/src/lower/expr.ts` (check §3 rule 4 against in-progress tasks first) and, for (a) with a TSIR field, `packages/tsir/**` + spec 005.
- Not run (changes requested, no merge): `pnpm check`, full `pnpm vitest run packages/front`.


### 2026-09-30T19:10Z · claude-impl-p315 · in-progress → review (review fix, option (a))
- Finding addressed: [x] a non-record value reaching a record type through a library / external / adapter call. New `packages/front/src/lower/call-flows.ts#libraryCallFlowRefusal`: for every call whose callee origin is `lib` or `package` (modelled facade calls and externals alike), every `new` (library constructors), and every Effect adapter call that lowers, each argument's checker type is related to its parameter type in the checker's RESOLVED signature (`getResolvedSignature` + `getParameterType(sig, i)`, which carries inferred or explicit type arguments and a rest parameter's element; `getContextualType` if no signature) with `exact.ts#nonRecordFlow` (now exported; function types with parameters contravariant). A parameter type the mapper cannot represent is taken apart: a union by the constituents the argument is assignable to (`isTypeAssignableTo`; a flow only if every candidate is one), an iterable-like library type (`ArrayLike`, `Iterable`, `ConcatArray`, …) by its element. The types are mapped in a scratch scope (new mapper cache entries and diagnostics are removed after the check), so no library-signature inline type reaches a module's declarations. A finding refuses the call at lowering with `TSL-E305` located at the argument. No TSIR schema change.
- `lower/expr.ts` hunks (all in `lowerCall`, the extCall/libCall construction): (1) the import of `libraryCallFlowRefusal` (line 24); (2) line 411: `if (adapted !== undefined) return isDiagnostic(adapted) ? adapted : (libraryCallFlowRefusal(…) ?? adapted)`; (3) lines 436–443: after the argument lowering, before the `new` branch, the guard for `NewExpression` or an origin of kind `lib`/`package`. Nothing else in the file changes. check-plan reports the expected overlap with T-P2-30 on this file (the coordinator authorized the edit).
- Spec corrected (same CCR-EL-177): EL-COMP-007 §6 *Non-record values* now lists library/external/adapter arguments and replaces the false "does not type-check" sentence with the lowering check and its one residual (a parameter type that is neither mappable, a union, nor iterable-like is not related; the argument is then opaque to the model and the call is as sound as the external's contract, §9); 1.7 Change History row amended; EL-COMP-008 1.23 row and E305 description; spec/README 1.176 entry. The previous handoff's residual note ("through another library/external call… the Lean does not type-check") was WRONG; superseded by this entry.
- Tests (red then green: with `lower/expr.ts` from `0a6c8f0e`, 11 failed / 180 passed; with the fix 191/191 in `ownership-exact.test.ts`): the four reviewer probes as fixture functions `nrExtArrayFrom` (`Array.from(xss, (l: Len) => ({ ...l }))`), `nrExtArrayOf` (`Array.of<Len>(xs)`), `nrExtFill` (`[{ length: 1 }].fill(xs)`), `nrExtMapSet` (`new Map<string, Len>().set("a", xs)`), plus `nrExtPromise` (`Promise.resolve<Len>(xs)`), `nrExtArrayFromElements` (`Array.from<Len>(xss)`), `nrExtSetConstructor` (`new Set<Len>([xs])`), `nrExtStringOf` (`Array.of<Len>(s)`): refused TSL-E305, the diagnostic at the argument's line with the flow message, no reliance. Effect: new fixture project `fixtures/ownership-exact/effect/` (a separate project so the main fixture does not load `effect`): `Effect.succeed<Len>(xs)` refused E305 at the argument; `Effect.map(…, (l: Len) => …)` and a record `Effect.succeed<Rule>` stay refused E400 (no Effect emission yet; the guard runs on every adapter call that lowers). `Object.fromEntries<Len>([["a", xs]])` → E115 (tuple), `structuredClone<Len>(xs)` → E213 (ambient callee): refused earlier, pinned. Unchanged: `extRecordsFrom` (`Array.from(rs, (r: Rule) => ({ ...r }))`, extracted with `a:realm.6.extRecordsFrom.1`), `extRecordMapSet`, `extNumberSet` (`new Set(xs)`) extracted. Declarations are not duplicated by the scratch mapping. Node witnesses: `Array.from([[1,2]], l => ({...l}).length)`, `Array.of`, `fill`, `Map#set` → `undefined`. The array-method callback probes (`nrCallback`, `nrReduce`) are now refused at the call by the lowering (message names the resolved signature); the TSIR-level `libraryFlows` of `exact.ts` stays as the check for TSIR that did not come through this lowering.
- Probes: reviewer `ext-probe.ts` shapes → all refused E305 (scratch `T-P3-15/p4`, plus `Array.from<Len>`, `new Set<Len>`, `Array.of<Len>(s)`, `Promise.resolve<Len>`); negatives `Array.from(rs, (r: Rule) => …)`, `new Map<string, Rule>().set`, `new Set(xs)` extracted. Reviewer sets `review-T-P3-15/q1`–`q5` re-run: same outcomes (q1: 1 extracted instance `idg__roarr(num)` / 40 refused; q5: the two T-P0-65 record-instance declarations).
- Census `fixtures/apps` (main src vs this branch, `census.mts`): 291 lines byte-identical (289 outcomes, reliances `a:realm.6.simplify.1`, `a:realm.6.withStoredReceipt.1`); no over-refusal.
- Commands:
  - `npx vitest run packages/front/test/ownership-exact.test.ts packages/translate/test/widening-flows.test.ts` → 207 passed
  - `pnpm vitest run packages/front` → 3285 passed
  - `pnpm check` → exit 0 (162 files / 4342 tests; gen-tsir-goldens --check 48 and gen-corpus-lean --check 129 byte-identical, lean determinism, source maps, lake green; tree clean). No golden or emitted Lean change, so no verify digest regeneration.
  - `pnpm tsc -p packages/tsconfig.json` → 0; check-registries / check-links / check-ccr (172) / check-dod-table → OK; `node scripts/check-plan.mjs` → 270 valid (overlap warnings: spec/README and 008 append-only cells; `lower/expr.ts` with T-P2-30, authorized)
- Open: T-P0-65 unchanged.
