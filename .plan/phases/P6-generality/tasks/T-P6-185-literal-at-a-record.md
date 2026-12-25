---
id: T-P6-185
title: "An object literal at a `Record<string, V>` is refused (TSL-E512)"
phase: P6
lane: front
status: done
owner: wf167-impl-T-P6-185
claimed_at: 2026-12-25T06:10Z
size: M
priority: normal
depends_on: [T-P6-176]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/literal-at-a-record.test.ts"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-record/**"
  - "fixtures/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-391
---

# T-P6-185 — an object literal at a string-keyed plain object

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf161-impl-T-P6-176`, which met it with a literal of one variant; it does not depend on the variant.

## Goal
An object literal whose declared type is `Record<string, V>` (or an index signature) is a map of its entries, or a located refusal of the front end.

## Why
Type-valid and extracted, then refused by the translator. Loud, never a wrong value:

```ts
export const lit = (n: number): Record<string, number> => ({ k: n })
```

`TSL-E512`, "result at body[0].value: RecordK → Map<str, num> has no conversion": the literal is lowered as a record of its own keys. So is a module constant (`const T: Readonly<Record<string, U>> = { k: … }`). `{}` and `{ [k]: v }` at the same type are refused `TSL-E214` by the front end. `Object.fromEntries([["k", n]])` at the type is emitted.

## Read first
- `lowerObjectLiteral` in `packages/front/src/lower/expr.ts`; `mapIntoMap` in `packages/translate/src/convert.ts` (T-P6-176)
- `JsMap.fromEntries` in `lean/TsLean/Map.lean`: the ECMA-262 own-key order (integer keys first), which the entries of the map must have; T-P6-46, T-P2-158

## Instructions
1. Record the failure red through the real compiler. The `touches` list is a first guess: decide where the literal becomes a map (the lowering, or a conversion of a record value) and list the exact files in the claim commit.
2. Keep the evaluation order of the fields, the last value of a repeated key, and the own-key order of the result. A literal key named like a member of `Object.prototype` (`__proto__` first of all) must not become a wrong value.
3. If a record VALUE that is not a literal is converted too, its excess own keys are entries of the map in JavaScript: refuse it unless it is exact.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/literal-at-a-record.test.ts` → exit 0, red before the fix: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A computed key and a spread in such a literal.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T07:50Z · wf167-impl-T-P6-185 · in-progress → review
- Did: the literal becomes the map in the lowering, not in a conversion: a record type does not hold the order of its literal's keys, nor its excess keys.
  - `lower/expr.ts#stringKeyedLiteral`: a literal whose position demands a string-keyed plain object is the existing `Object.fromEntries:record` form over its `[key, value]` pairs in source order. No new TSIR form, no change in the translator or in Lean.
  - `demandingSite`: a literal below a `satisfies` or an `as const` keeps its own type and stays a record.
  - `landed*`: the literal, list, tuple, conditional, function or record spread that holds such a literal takes the type its position demands.
  - Spec 008 (`TSL-E512`, `TSL-E214`), CCR-EL-391; fixture, a front test and a translate test.
- Acceptance:
  - `npx vitest run packages/translate/test/literal-at-a-record.test.ts` → exit 0, 3 passed. Red before the fix, by a probe through extract and translate on an earlier form of the fixture: of the functions that build a literal, only the seven whose literal stays a record were emitted
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (step 74), byte-identical; goldens and loop examples too (steps 72, 53)
  - `pnpm check`: deferred to the sentinel (§9.2)
  - 32 test files on the final tree, `--maxWorkers=4` → exit 0, 938 passed: this task's, `lower-expr`, `untagged-record-union` (both packages), and the translate and drt files whose sources name a string-keyed object
  - 206 of the front test files, before the rebase onto T-P6-160 → exit 1, 9379 passed, 2 failed, both fixed since and green in the run above: `lower-expr` pinned `constKeyed` as a record (now the map), and `record-class-literal-extra-members` showed that mapping every demanded type names its declarations too early (the checker is now asked first)
  - `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-185`, `check-registries`, `check-links`, `check-ccr`, `drt-mutation --check-fresh` → exit 0 each
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 10 11 12 13 53 60 70 71 (both) 72 73 74 82 83 84 85 86 88 89 (full names) → exit 0, all ok
- Tree: `9d8c2c5faf60d37f7bb0f2c07dd82624fa54746d` (commit `718c38d923c0aa5df45e4e3a3089fa3a8c43926c`, before this entry); base `519fc67853a9b63ae12d5ba9ba6250c4e919ffcf`
- Baseline-only: yes for what ran; no full check (§9.2)
- Probes: 43 hand-applied mutants, 38 killed at the first run. Of the 5 survivors, four (a list, a conditional, a function, a spread not noted as landed) are killed by the new rows `listInRecord`, `branchInRecord`, `functionInRecord`, `spreadInList`; the fifth, the `SpreadElement` case of `isPartOfValue`, had no effect and is removed. The 11 on the functions the rebase onto T-P6-160 touched were run again on the final tree: 11 killed. Killing tests: `packages/front/test/literal-at-a-record.test.ts` (the holder's type, the kept records, the order of the pairs), else the Node and Lean rows of the translate test; `record-class-literal-extra-members` for the checker asked first. Not mutated, no reachable input tells them apart: the two fallbacks of `stringKeyedLiteral` when no form is selected or the call is refused, `held.plain !== true`, `info.key === "string"`, the length test of a tuple.
- Hub `packages/front/src/lower/expr.ts`: no co-holder now. T-P6-160 merged first; hub conflict resolved: `plainObject`, `lowerArrayLiteral` (textual), `lowerConditional` (merged by git).
- Regenerated artifacts: the generality census (`tsl-census --corpus generality`) and `qadi.json` (`tsl-census`). No declaration is newly extracted, and TSL-C3 does not move (120/525). Three refusals of an object literal at an index signature, `TSL-E214`, move to their next cause: tempo `common.ts#zeros` (`TSL-E244`), qadi `FieldPath.ts#project` (`TSL-E217`) and `Obligation.ts#obligation` (`TSL-E101`).
- Flakes: none.
- Evidence: this branch.
- Deviations: 1. `convert.ts` left the touches at the claim. 2. Added by §6.3 amendments: `packages/front/test/lower-expr.test.ts`, the generality census, `qadi.json` (after T-P6-160, which held it, was done). 3. `vitest.config.ts`: one `SPAWNING_TESTS` entry. 4. Instruction 2 asks for the last value of a repeated key: TypeScript refuses a repeated key (TS1117), so no row can hold one; `Object.fromEntries` keeps the last value at the first place.
- Open, each refused loudly: a call the checker types by the literal (`ns.map((x) => ({ k: x }))` at `Record<string, number>[]`, `new Map([["k", { a: n }]])` at a map of records), `{ k: n } as const`, and a spread of a literal in such a literal, `TSL-E512`. Not filed.
- Next: the reviewer runs the `packages/front` and `packages/translate` suites once.

### 2026-12-25T08:26Z · wf167-rev-T-P6-185 · review → in-progress (changes requested)
- Findings:
  - [ ] **1 (blocking).** `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts` → exit 1 on the rebased tree: `packages/tsir/test/walk-guard.test.ts` rejects `"k" in body` in `landedFunctionType` (`packages/front/src/lower/expr.ts:3613`), a banned structural discriminator (T-P0-38). It passes alone with `main`'s `expr.ts`. Tell the two bodies apart by `Array.isArray(body)`; do not add an exemption to the guard. Run the whole guard line above before review.
  - [ ] **2.** A function with literals of different keys stays refused, `TSL-E103`, though the position demands the map: `const f: (x: number) => Record<string, number> = (x) => (x > 0 ? { k: x } : { l: x })`, also with `{}`, and with a block of two `return`s. The checker's own type of the lambda is then a union with no TSIR type, and `landedFunctionType` needs `own.k === "fn"`. Spec 008 and CCR-EL-391 say that a function that holds such a literal takes the type its position demands. Either type the lambda by its parameters and the demanded result there (with rows in `input.ts`, Node against Lean), or state the limit in both spec entries and pin it with a row in `refused.ts`.
- Approved otherwise. Read against Instructions 1 to 3; deviations 1 to 4 accepted: TS1117 also refuses a repeated key written `[K]` with a constant `K`, reproduced.
- Added by the reviewer: `asConstAngle` in `refused.ts` (`<const>{ k: n }`), which kills the mutant that ignores a `<const>` assertion.
- Probes: about 140 throwaway functions, extracted and translated here and with `main`'s `expr.ts`: none emitted on `main` is refused here. The 18 of the first set and the 27 of the second that emit and compare were run in Node and in Lean, no difference (number-literal keys `0x10` and `1e21`, the array-index bound 4294967294, unicode keys, a literal at `??`, union variants, nils, spreads, generic calls); a few emitted ones (`Box<R>`, an enum value, a promise, an opaque `Object.entries`) and the third set were compared by outcome only. A value that may hold an unseen key stays `TSL-E305` in every holder.
- Mutations: 30 of the reviewer's own, 25 killed at once, 1 by the added row. 4 survivors, none with a reachable input found: a doubly nested option, a demanded type with an embedded diagnostic, any index signature instead of a string one, a refused `Object.fromEntries` call.
- Pre-merge gate on the tree rebased onto `979787435` (code tree of commit `f33572e60`): `packages/front` → exit 0, 10210 passed (record 184e73d873f916c0); `packages/translate` → exit 0, 4050 passed (record 4634a5aecf2d19c1); the static steps of §9.2 → exit 0; steps 53, 71 (both), 72, 73, 74, 86, 88, 89 → exit 0; typecheck, hygiene, check-plan, touches-diff, registries, links, ccr, drt `--check-fresh` → exit 0; the 8 extra test files → exit 0, 312 passed; the guards → exit 1 (finding 1). R4: both censuses are fresh, nothing to regenerate.
- Next: the implementer fixes 1 and 2; the next review runs the guards, the task's tests, the mutants of `landedFunctionType` and the two suites again.

### 2026-12-25T09:00Z · wf167-impl-T-P6-185 · in-progress → review
- Did, by finding:
  - [x] **1.** `landedFunctionType` tells the two bodies apart by `Array.isArray(body)`; no exemption. `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts` → exit 0, 259 passed.
  - [x] **2.** Fixed, not listed as a limit. The function's type is made of its lowered parameters (those of its signature, the `rest` flag kept) and the result its position demands; the checker's own type of the function is no longer asked. 13 new functions in `input.ts` were tried before the fix: 12 were `TSL-E103`, `lambdaBeside` was already emitted. All 13 now agree in Node and in Lean: different keys, `{}`, three `return`s, a function expression, a nil result, a value beside the literals, a default, a rest and an omitted parameter, a holder, an argument, a record field, a function that returns one. In `refused.ts`: `functionExcess` (`TSL-E305`), `functionValue` (`TSL-E512`).
  - Found on the way: a function with a written result annotation took the wider result of its position. It now keeps its own (row `lambdaAnnotated`, and its type in the front test).
  - Spec 008 and CCR-EL-391 name the case. After the rebase `spec/README.md` is revision 1.398 (T-P6-194 took 1.397).
- Acceptance, on commit `a6a653e19ad7613e111bacfa6baad57b3906365d`, tree `d2f6a7b5cd78ae010794baa524ba2b6d4dca456e`, base `71b1107a616a915a7bff1c7af3f4a0593863680b`:
  - `npx vitest run` on the two `literal-at-a-record` files, `omitted-undefined-argument` and `tests/vitest-projects` → exit 0, 18 passed; the guards as above
  - `typecheck:packages`, `check-front-hygiene`, `check-ccr`, `gen-corpus-lean --check` → exit 0 each
  - `pnpm check`: deferred to the sentinel (§9.2)
- Before the last rebase (it brought T-P6-199, in `packages/translate` only), same task sources:
  - 26 test files, front and translate (lambdas, captures, defaults, rest, destructuring, callbacks, `lower-expr`, untagged records) with `--maxWorkers=4` → exit 0, 363 passed
  - `check-plan`, `--touches-diff T-P6-185`, `check-registries`, `check-links`, `drt-mutation --check-fresh` → exit 0 each
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`, one at a time: 10 11 12 13 53 60 70 71 (both) 72 73 74 82 83 84 85 86 88 89 → exit 0 each. Both censuses are fresh, nothing regenerated.
- Mutations of `landedFunctionType` and its use, 11, 10 killed by the two `literal-at-a-record` tests: annotation guard removed; body test inverted; expression body not held; demanded result dropped; demanded parameters instead of the function's own; `rest` dropped; `rest` always; landed type ignored; function not noted as landed; `return`s below a statement not read. Survivor: the `present.k !== "fn"` test removed. It narrows the type for the compiler; no reachable input found: a function's position that maps to no function type is a union, refused `TSL-E103` before, or `unknown`, which gives the literal no map to land at.
- Hub `packages/front/src/lower/expr.ts`: **conflict with T-P6-178** (`git merge-tree` against `tsl/T-P6-178-in-operator`, in progress). Whichever merges second resolves it.
- Baseline-only: yes for what ran; no full check (§9.2). Flakes: none.
- Deviations: none new. Still refused loudly, as in the first entry: a call the checker types by the literal (`ns.map((x) => …)` without a type argument).
- Next: the reviewer runs the `packages/front` and `packages/translate` suites once.

### 2026-12-25T09:52Z · wf167-rev-T-P6-185 · review → done (approved)
- Verdict: **approved**, merged under PROTOCOL §9.2. Findings 1 and 2 of the last review are fixed: `Array.isArray(body)` with no exemption, and a function with literals of different keys is emitted.
- Rebase: the branch was based on `e1ce4a9be`, not on `71b1107a6` as the entry above says, so T-P6-195 was new to it. One conflict, the append-only history cell of `spec/README.md`: both entries kept, this one is now revision 1.399. No conflict in `expr.ts`.
- Added by the reviewer: `lambdaNilFirst` in `input.ts` (the first `return` holds no literal). It kills the mutant that reads only the first `return`, which survived.
- Probes: 59 throwaway functions around `landedFunctionType` (patterns, wider parameters, loops, `switch`, `try`, nested functions, lists, tuples, `map<R>`, `reduce<R>`, nil results, rest, `this`). 33 of the first 44 and 2 of the other 15 are emitted; Node and Lean agree on 2, 0 and -1 for each except `u8`, not run. At `71b1107a6` 43 of the 44 are refused, and the other one stays emitted. A value or a parameter that may hold an unseen key stays `TSL-E305` (13 rows). `u8` (a wider record returned beside the literal) was compared by outcome only. Loud limits seen: a function or a returned conditional under `satisfies` whose literals have different keys (`TSL-E103`), and `flatMap<R>` (`TSL-E214`).
- Mutations: 14 of the reviewer's own (annotation guard, body test, which `return`s are read, the result's nil side, parameters, rest, the checker's type first, `LANDED` on a lambda and a conditional, `every` for `some`, the annotated function in `demandingSite`): 13 killed at once, 1 by the added row. No survivor.
- Pre-merge gate on the tree rebased onto `b8c81461f`, which has T-P6-195:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 10218 passed (record f6867af7f047ba8f)
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4059 passed (record 2021cbdb716fdfcc)
  - the task's two tests and `lower-expr` → exit 0, 86 passed; guards → exit 0, 259 passed; the 8 extra files → exit 0, 312 passed
  - typecheck, hygiene, check-plan, touches-diff, registries, links, ccr, drt `--check-fresh`, `gen-corpus-lean --check` → exit 0 each; the static steps of §9.2 → exit 3 (their pass); steps 53, 71 (both), 72, 73, 74, 86, 88, 89 → exit 0 each
- `main` then moved to `9c4b1e26f` (T-P6-193, T-P6-198: `packages/translate/src`, tests). Rebased without conflict and run again on commit `3d200f085`, tree `6044a52d73cfda940ce9a819cc7be423a9057db0`: 107 test files (this task's, `lower-expr`, `scale-sweep`, and the translate files on unknown values, records, maps, lists, nils, narrowing and lambdas) → exit 0, 604 passed; guards and `vitest-projects` → exit 0, 266 passed; typecheck, check-plan, touches-diff, registries, links, ccr → exit 0; the static steps → exit 3; steps 53, 71-census-freshness, 74, 86, 88, 89 → exit 0. The two whole suites were not run again.
- R4: both census freshness steps are green on the final tree, nothing to regenerate. No corpus, golden or digest change.
- `pnpm check`: deferred to the sentinel (§9.2). Baseline-only: yes for what ran. Flakes: none.
- Hub `packages/front/src/lower/expr.ts`: conflict with T-P6-178 (in progress), also in the generality census, `spec/README.md` and spec 008. T-P6-178 merges second and resolves it.
