---
id: T-P6-22
title: "A union of `string` and string arrays (`string | string[] | RegExpMatchArray`) maps to a sum, and the members its kinds share (`length`, `[i]`) lower to a match over it"
phase: P6
lane: front
status: done
owner: wf116-impl-T-P6-22
claimed_at: 2026-12-19T01:37Z
size: M
priority: normal
depends_on: [T-P6-02, T-P6-07, T-P6-08, T-P6-56]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/front/test/string-or-array-unions.test.ts"
  - "packages/front/test/fixtures/string-or-array-unions/**"
  - "packages/translate/test/string-or-array-unions.test.ts"
  - "packages/translate/test/fixtures/string-or-array-unions/**"
  - "packages/tsir/test/string-or-array-unions.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/null-and-undefined-option.test.ts"
  - "packages/drt/test/string-or-array-unions.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "fixtures/golden/tsir/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
hub_exclusive: []
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-009]
evidence: []
ccr: CCR-EL-347
---

# T-P6-22 — A union of `string` and string arrays maps to a sum, and the members its kinds share lower to a match over it

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-07](T-P6-07-regex-literal.md) (the `RegExpMatchArray` value), [T-P6-08](T-P6-08-primitive-unions.md) (the primitive sum and its `typeof` match)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from the end-to-end measurement of generality library A: `TSL-E103` *union of array, object, primitive members* (census rank 31: 1 declaration, compare-versions 1), not covered by T-P6-08 (primitive members only).
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A union whose members are `string` and array types of `string` (including `RegExpMatchArray`, an array of strings with extra fields, once T-P6-07 models it) maps to a sum discriminated at run time by `typeof`/`Array.isArray`, and a read the members share — `.length` and an index read `x[i]` — lowers to a match over the sum that applies each member's own read (`JsString` code-unit index, array element), with the result type the checker gives.

## Why

T-P6-08 covers unions of distinct primitive kinds. A parameter that accepts "a string or its already-split segments" is common, and the code reads it through the members both kinds have without narrowing first.

Evidence (`ts-lean extract --project … --json`; probes in a scratch copy under `.tmp/`):

- `compare-versions@497a7e0` `v:src/utils.ts#compareSegments` (L42): `TSL-E103` The union is not discriminated: `string | string[] | RegExpMatchArray`. Its body reads `a.length` and `a[i] || '0'` on the union. `compareVersions` calls it with the `RegExpMatchArray` of `validateAndParse` and with `p1.split('.')`; `satisfies` with `string[]` slices.
- Probe `segUnion(a: string | string[]) => a.length` → `TSL-E103` The union is not discriminated: `string | string[]`.
- Probe `segP(a: string[], b: string[])`, the same loop over `string[]` only, extracts once its callee does (T-P6-21): the loop, `Math.max`, `a[i] || '0'` and the early `return` inside the `for` are already admitted.

## Read first

- `packages/front/src/types.ts` (union mapping, `TSL-E103` sites), [T-P6-08](T-P6-08-primitive-unions.md) (its sum form, which this task extends with array members)
- `packages/front/src/lower/expr.ts` (property and element reads; `length` of a string and of an array)
- `lean/TsLean/String.lean`, `lean/TsLean/Array.lean`
- [ADR-EL-009](../../../../spec/decisions/009-jsstring-utf16-code-units.md) (a string index read is a code unit)

## Deliverables

- the union mapping for `string` + string-array members, the shared-member lowering, and the narrowing by `typeof x === "string"` / `Array.isArray(x)`
- tests (extraction, Node agreement), the narrowed `TSL-E103` detail, the regenerated census

## Instructions

1. Extend T-P6-08's sum with an array constructor per distinct array member type; `RegExpMatchArray` maps to the array it is (its extra `index`/`input`/`groups` fields are read only through narrowing to it, refused otherwise) — decide with T-P6-07's model whether it is a separate constructor or the same `string[]` constructor, and record it.
2. A member read on the union is admitted when every member has it with a compatible type (`length: number`; `[i]: string`, an `undefined` past the end handled as for each member today); lower it to a match. Any other read keeps `TSL-E103`/its existing code.
3. Conversions at a call site from a member type to the union go through the conversion catalogue (TSL-E512 rules), as in T-P6-08.

## Acceptance criteria

- [x] `compareSegments`-shaped fixtures (written in the test) extract and agree with Node for string, array and mixed arguments — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] `v:src/utils.ts#compareSegments` (compare-versions) no longer carries `TSL-E103` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t22` (codes listed in the handoff)
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the declarations that moved per library
- [x] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- `"ab"[5]` is `undefined` and `["a"][5]` is `undefined`: the existing rule for each member's out-of-range read decides the shared read; do not invent a third.
- A string's `length` counts UTF-16 code units (ADR-EL-009).

## Out of scope

- Unions of object types (T-P6-14) and of other array element types unless free
- Members not shared by every member type

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/string-or-array-unions.test.ts`, `packages/front/test/fixtures/string-or-array-unions/**`, `packages/front/test/types.test.ts`, `packages/front/test/lower-expr.test.ts`, `packages/front/test/union-capability.test.ts`; `packages/translate/test/**` → `packages/translate/test/string-or-array-unions.test.ts`, `packages/translate/test/fixtures/string-or-array-unions/**`

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; `depends_on` += T-P6-56 (§8.1 rule 3: same-function overlap, ordered, not shared); now touches `packages/tsir/src/schema.ts`: a TSIR form change, §7 exception (a), solo review. Reason (judge): The current list is incomplete. `typeofTagOfMember` is in tsir `schema.ts` and is consumed by `typeof-unions.ts`, `drt/arbitrary.ts` and `tsir/value.ts`. An array member is therefore a TSIR form change, which brings in `schema.ts` and `version.ts`, a spec 005 bump, and §7 exception (a) solo review. T-P6-08's precedent also changed `codec.ts`, `oracle.ts` and `type-decls.ts`. The globs `translate/src/**` and `lean/TsLean/**` are dropped, and so are the shared `types.test.ts`, `lower-expr.test.ts` and `union-capability.test.ts`. Add `depends_on` T-P6-56: both change the typeof and option sum and bump the TSIR minor, and D-17's tempo path goes first.

### 2026-12-19T01:37Z · wf116-impl-T-P6-22 · todo → claimed
- Claimed (PROTOCOL §5); touches narrowed (§5.1, D-19): `packages/front/src/types.ts` (a 13-line re-export entry since T-TRK-43) → `packages/front/src/types/map-type.ts` (`mapTypeofUnion`); added the TSIR-version fan-out of the T-P6-56 precedent (`packages/tsir/test/version.test.ts`, `packages/tsir/test/sample.tsir.json`, `packages/cli/test/golden/corpus.report.digest.json`), `spec/components/009-drt-encoding.md` (the value encoding of the array member), and task-prefixed tsir/drt tests. hub packages/front/src/lower/expr.ts shared 1/2; hub packages/translate/src/expr.ts shared 1/2. CCR-EL-347 reserved.

### 2026-12-19T02:15Z · wf116-impl-T-P6-22 · in-progress (plan amendment, PROTOCOL §6.3)
- touches += `packages/tsir/test/null-and-undefined-option.test.ts`: its test "a tsir/0.15 document carries it" asserts `SCHEMA_VERSION` is `tsir/0.15`, which the `tsir/0.16` bump of this task falsifies; the assertion becomes `versionAtLeast(SCHEMA_VERSION, TSIR_0_15)` (the option of both nils is still carried). Free: no active task lists it.

### 2026-12-19T02:56Z · wf116-impl-T-P6-22 · in-progress → review
- Did:
  - TSIR `tsir/0.16` (CCR-EL-347), in `packages/tsir/src/{schema,version,value}.ts`. A `typeofUnion` may hold one array member, of typeof tag `object` (`TYPEOF_TAGS` += `object`, last). The member is an array whose element is of tag `string` (`str`, a string literal, a string enum) or the `undefined` option of one: `isArrayMember`, the one reading of the rule. The decoder refuses such a member under `tsir/0.15` or older. The value codec picks the member by kind: an array (JS) / `{arr}` (tsl-value) is the `object` member.
  - Front, `types/map-type.ts` `mapTypeofUnion`: an array part, or a part named `RegExpMatchArray`/`RegExpExecArray`, is mapped. The mapping is kept only if it is an array member; otherwise it is rolled back (`checkpointTypeMap`) and the union keeps its existing rule (TSL-E103). The parts the checker keeps apart (`string[] | RegExpMatchArray`) join into ONE member (Instruction 1 decision, below). Arrays that differ otherwise are refused TSL-E103, by name. The synthesized name is `StringOrArray`.
  - Front, `lower/expr.ts` (hub, local edits only): `x.length` and `x[i]` on such a union lower to `cond(typeTest typeof x "string", read(x@string member), read(x@array member))`. The key is lowered once, and the read's type follows T-P6-27's rule for each member (no third rule). Refused TSL-E214: a receiver that is not a variable; any other property (`.constructor`); `?.` on an OPTIONAL union. `?.` on the union itself is the plain read. `primitiveDeclaration` no longer counts a union with an array member as primitive, so `===` is TSL-E303.
  - Translate: `typeof-unions.ts` (the `.object` constructor carries the Lean list; docs). `expr.ts` (hub, local edits only): `Array.isArray` of the union, or of its option, is the test of `.object` (`unionIsArrayTerm`); for the option of both nils it is not emitted (TSL-E500); `===` of two array members is refused TSL-E500 (object identity). `codec.ts`: the decoder dispatches `{arr}` to `.object`. No change was needed in `convert.ts`, `oracle.ts` or `type-decls.ts`: the conversions `string[]` → union and `string[]` → match-array member go through the existing catalogue, exercised by `splitAgainst` / `splitIntoMatched` / `matchAgainst`.
  - `drt/src/arbitrary.ts`: comments only (`typeof [] === "object"` already selects the member).
  - Tests: `packages/{front,translate,tsir,drt}/test/string-or-array-unions.test.ts`, fixtures `packages/front/test/fixtures/string-or-array-unions/{input.ts,edge.ts,tsconfig.json,flag-off/}`. The translate test is added to `SPAWNING_TESTS` (membership only, §8).
  - `tsir/test/{version.test.ts,sample.tsir.json}`: the version bump and the sample `contentHash`. `tsir/test/null-and-undefined-option.test.ts`: its `SCHEMA_VERSION === tsir/0.15` assertion becomes `versionAtLeast(…, TSIR_0_15)` (§6.3 amendment on main, 2397e991b).
  - Spec: 005 rev 1.35 (§3 row, §8.1 table, §8.2 range and a lossless bullet), 009 rev 1.26 (§3 decoder), README rev 1.352 (CCR-EL-347). Spec 008 is unchanged: no new code.
- Acceptance:
  - `npx vitest run packages/front/test/string-or-array-unions.test.ts packages/translate/test/string-or-array-unions.test.ts packages/tsir/test/string-or-array-unions.test.ts` → exit 0, 10 + 6 + 12 tests (re-run on the final tree). The translate test has three Lean-backed checks: Node agreement for the `compareSegments`/`compareMatched` grids over string, array and mixed arguments (7×7 and 9×9 pairs), plus `segAt`/`matchedAt` out of range, `isList`/`optionalIsList`, `kindOf`, the call-site conversions and `numberOrList`; the Lean codec round trip; and a control guard that is rejected.
  - `npx vitest run packages/drt/test/string-or-array-unions.test.ts` → exit 0 (4 tests).
  - `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t22` → `v:src/utils.ts#compareSegments` refused `TSL-E246` only (no TSL-E103). With `noUncheckedIndexedAccess` off, `a[i] || '0'` needs the element (T-P6-27 clause (e)); the fixture `flag-off/` pins this: `??` extracts, `||` is TSL-E246. The other refusals in the library are unchanged: compare E217, operatorResMap/allowedOperators/semver E244, assertValidOperator E240, compareVersions/validateAndParse E313, satisfies/compareStrings E246, forceType E219, validate E217.
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, then `--check` → exit 0. Declarations that moved per library: none changed status. compare-versions@497a7e0 `compareSegments` changed code, TSL-E103 → TSL-E246: `clauseE.noUncheckedIndexedAccess` goes 2 → 3 (census.json, report.md). Other libraries: unchanged.
  - Spec 008 is unchanged. Spec 005/009/README changed: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries, 288 links, 342 registered = 342 cited).
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer). The implementer's §7 exception (a) run (`schema.ts`) is below.
- Cheap gates and pre-review gate:
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0 (759 valid; warnings only, including the stale tracker expected on a branch).
  - `node scripts/check-plan.mjs --touches-diff T-P6-22` → exit 0 (30 paths, all inside touches on main).
  - Whole suites, `npx vitest run packages/<pkg>`: tsir exit 0 (36 files, 2109 tests, after the final edits); drt exit 0 (27, 503); cli exit 0 (41, 927); front (183 files) and translate (208 files): only the task's own test failed, mid-edit, and these suites ran again whole inside the full check below.
  - Generators: `gen-tsir-goldens.mjs` changes only `fixtures/golden/tsir/manifest.json` (`schemaVersion`); `gen-corpus-lean.mjs --check` → exit 0 (158 files identical).
- Full check (§7 exception (a), once): `pnpm check` on tree bb90b9ffdd26618e3eecc87dbad5b392fa95ccc0 (branch base 2397e991b) → exit 0, "run-check: all steps passed". Test Files 1 failed | 602 passed; Tests 3 failed | 17533 passed. The 3 failures are the KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` baseline. Steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs and 88-census-generality-fresh are all ok. Load 7.7 to 11.6.
- Tree: bb90b9ffdd26618e3eecc87dbad5b392fa95ccc0; base 2397e991b. Since then `main` gained T-P4-28 and T-RUN-07's claim; `git merge-tree --write-tree main HEAD` → clean.
- Baseline-only: yes.
- Probes (implementer mutations, each `mutation → killing test`; 0 survivors after the fixes):
  - tsir:
    - array member → no tag → tsir test "an array of `str`…"
    - option unwrap dropped → same test plus "the match array's member keeps an absent capture"
    - option `undef` widened to any non-null → "no other array…"
    - tsir/0.16 version gate removed → "a tsir/0.15 module … refused"
    - `jsTag` array → none → "encodes a string and an array…"
    - `valueTag` `{arr}` → none → same test plus "a list inhabits only through the array member"
  - front:
    - no array candidate (F1) → mapping tests
    - arrays not candidates (F2) → mapping tests
    - match-array names not candidates (F3) → "ONE array member"
    - no rollback on a non-member (F4) → "what is no array of strings keeps TSL-E103". It survived first, then was killed by the new `records`/`symbols` edges, which leave no record and no element refusal behind.
    - differing arrays admitted (F5) and readonly difference admitted (F5b) → same test
    - join keeps first (F6) → "ONE array member"
    - name `Object` (F7) → mapping test
    - identity admits array unions (F8) → refused-codes test
    - optional-chain refusals removed (F9, F10) → refused-codes test
    - shared property read off (F11) → cond-shape test
    - non-`length` refusal off (F12) → `constructorOf` code
    - shared element read off (F13) → `x[i]` test
    - non-variable receiver admitted (F14) → `picked` code
    - arms swapped (F15) → cond-shape tests
    - element read-type rule bypassed (F16) → flag-off test
    - test value `object` (F17) → cond-shape test
    - `optionalTypeofUnion` true for any option (F18) → `optionalStringLength` extracted. It survived first, then the fixture was added.
  - translate:
    - `Array.isArray` on the union not emitted (R1) → Node agreement
    - option branch dropped (R2), absent read as an array (R3), testing the string member (R4) → Node agreement
    - both-nils guard removed (R5) → `nilIsList` refused TSL-E500
    - array identity refusal removed (R6) → the direct translator test (the front refuses it first, TSL-E303)
    - codec `{arr}` pattern → `str` (R7) → codec test
  - One guard is kept without a killing test: `lowerSharedMemberRead`'s check for a string member and an array member, and exactly 2 members. It is equivalent on every reachable input, because the checker types `.length`/`[i]` of a union only when every member has them (`string | number` has no `.length`; `number | string[]` has no `[i]` under strict).
- Regenerated artifacts:
  - `fixtures/golden/tsir/manifest.json`: `schemaVersion` only.
  - Lean corpus: unchanged.
  - `packages/cli/test/golden/corpus.report.digest.json`: only `report.sha256` changes. The claims part (`jq -S '{verdict, steps, summary, register, theorems}'`) is identical to main's (sha256 c4a1e473…); the report's `tsir/0.16` version explains the change.
  - `.reports/tsl/verify/report.json`, which the generator rewrites, is not in touches and is already stale on main (`tsir/0.14`), so it was restored, not committed.
  - Census: as above.
- Hubs: `hub packages/front/src/lower/expr.ts: clean`; `hub packages/translate/src/expr.ts: clean`. No other claimed, in-progress or review task lists either hub, so there is no co-holder branch to merge-tree against.
- Flakes: none.
- Evidence: `.reports/tsl/census/generality/{census.json,report.md}`; this branch.
- Deviations:
  1. Instruction 1 decision: `RegExpMatchArray` is the SAME constructor as `string[]` (`.object`). `Array.isArray` cannot tell them apart, so the union has one array member. When a match array is among the parts, it is the match array's `(string | undefined)[]` (T-P6-44's carrier keeps absent captures), and a `string[]` converts into it through the existing catalogue. Its own fields (`index`/`input`/`groups`) stay refused as before (TSL-E214). Accepted.
  2. Instruction 2: "any other read keeps TSL-E103/its existing code". The lowering cannot emit the type-mapper code TSL-E103 (E1xx is the mapper's lane), so an unshared read on an admitted union is TSL-E214. A union with no array-of-strings member keeps TSL-E103. Accepted.
  3. `compareSegments` still does not extract. Its remaining code is TSL-E246 (compare-versions has `noUncheckedIndexedAccess` off; `a[i] || '0'` needs the element). The acceptance asks only for no TSL-E103. The fixture's `compareSegments` shape uses `noUncheckedIndexedAccess` on, and `flag-off/` pins the flag-off rule. Accepted.
  4. Free generality: `number | string[]`, `readonly string[]` and arrays of a string enum are admitted as the array member (the schema rule is "array of a string-kind element"). Accepted.
  5. `packages/drt/src/arbitrary.ts` changed comments only. `convert.ts`, `oracle.ts` and `type-decls.ts` are listed in touches but unchanged.
- Open: none. DRT harness mutation (`scripts/drt-mutation.mjs`) was not run. `packages/drt/src` changed comments only, and D-21 defers mutation runs.
- Next: §7 exception (a) (`schema.ts`): solo review, with the full gate run once by the reviewer.

### 2026-12-19T03:05Z · wf116-rev-T-P6-22 · review → in-progress (changes requested)
- Reviewed branch head a79a93bd1 (base 2397e991b) per §9 steps 1–4; step 5 (rebase, R4, full gate) not run because the outcome is a change request.
- Step 1: diff matches Deliverables / Out of scope / Pitfalls; Instruction 1 decision (one `.object` member, the match array's `(string | undefined)[]`) and deviations 2–4 accepted on reproduced evidence. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P6-22` → exit 0 (30 paths). No hub co-holder.
- Step 2 (re-run, reviewer's own runs):
  - `npx vitest run packages/{front,translate,tsir,drt}/test/string-or-array-unions.test.ts` → exit 0, 32 tests.
  - `extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t22` → `compareSegments` refused `TSL-E246` only (no TSL-E103); other declarations as the implementer listed.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; census diff vs main is compare-versions `noUncheckedIndexedAccess` 2 → 3 only.
  - `check-registries && check-links && check-ccr` → exit 0 (5 registries, 288 links, 342/342).
- Step 3 (independent probes):
  - Public-interface probes (scratch fixture, Lean `#eval`): `typeof x === "object"` and `Array.isArray(x)` on `string | number` → false (correct); `(string | string[])[]` summed through the shared `.length` → 3 (Node 3); mutation of a narrowed array member (`push`, `sort`, `a[0] =`, `a.length =`) and aliasing through a union local or an identity call → refused `TSL-E313`/`TSL-E314` (sound); `.index` after narrowing `string | RegExpMatchArray` → `TSL-E214`; `r.v.length` on a record field → `TSL-E214`; `for…of` over the union → front admits, translator refuses `TSL-E500` (sound).
  - Mutations (reviewer's own, not the implementer's list): M1 `unionIsArrayTerm` absent → `true`: killed (translate "every row agrees with Node"). M2 `mapArrayMember` returns `first` instead of the optional array: killed (5 tests). M24b match-array name clause → `false`: killed (8 tests). M26 non-variable receiver admitted: killed (9 tests). M20 drop `if (type !== checked && "code" in type) return type` in `lowerSharedElementRead`: survived, equivalent (the `TSL-E246` diagnostic is already recorded by `refuseExpr`, the declaration is refused either way; same pattern as `lowerElementAccess`). M25 `jsTag` `Array.isArray(x)` → `typeof x === "object"`: survived, equivalent (null and non-array objects still fail at the array form, tsir test L108). **M24 `MATCH_ARRAY_NAMES` drops `RegExpExecArray`: SURVIVED.** **M23 `if (isDiagnostic(member)) return member` → `return undefined` in `mapTypeofUnion`: SURVIVED.**
- Step 4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (759 valid, warnings only).
- Findings (to fix; then re-request review):
  - [ ] F-1 (DoD "new user-visible behaviour has a test"): `string | RegExpExecArray` is newly admitted (`execLen(a: string | RegExpExecArray) { return a.length }` extracts on this branch) but no test pins it: removing `"RegExpExecArray"` from `MATCH_ARRAY_NAMES` (`packages/front/src/types/map-type.ts`) turns it back into `TSL-E103` with every test green. Add a fixture function with a `RegExpExecArray` member (e.g. in `edge.ts` or `input.ts`, ideally with a `re.exec(s)` call site) and assert it extracts with the match-array member.
  - [ ] F-2 (test does not check what its title claims): the front test "… two arrays that differ are refused by name" asserts only the code `TSL-E103`; replacing `return member` by `return undefined` for the `mapArrayMember` diagnostic falls back to the generic "The union is not discriminated" refusal and stays green. Assert the detail of `twoArrays` (it contains "the array members of a union of a string and arrays differ (string[], readonly string[])").
  - [ ] nit (optional): `packages/translate/test/string-or-array-unions.test.ts` says the SA grid has "a lone surrogate half", but `"😀"` is a full surrogate pair; either add a lone half (e.g. `"\uD83D"`) or fix the comment.
- After the fix: re-run the four task tests, `--touches-diff`, the cheap gates, and record M24/M23 as killed. The reviewer then runs §9 step 5 solo (§7 exception (a), `schema.ts`).
- Baseline-only: n/a (no full run in this review).

### 2026-12-19T04:20Z · wf116-impl-T-P6-22 · in-progress → review (review findings fixed)
- F-1 fixed: `packages/front/test/fixtures/string-or-array-unions/edge.ts` gains `execLen(a: string | RegExpExecArray)` (`a.length`) and `execAgainst(v)` (`/(\d+)\.(\d+)/.exec(v)`, `null` ruled out, passed to `execLen`). New front test "`string | RegExpExecArray` is the match-array member too, and `re.exec(s)` crosses into it" asserts the member list `[str, (string | undefined)[]]` and that both extract. The edge's `typeofUnion` list assertion now has the third (match-array) union.
- F-2 fixed: the front test helper also returns each declaration's refusal details (`program.diagnostics` inside the declaration's span); the "… two arrays that differ are refused by name" test asserts a `TSL-E103` detail of `twoArrays` containing "the array members of a union of a string and arrays differ (string[], readonly string[])".
- Nit fixed: the translate SA grid adds a lone surrogate half (`"\uD83D"`) next to the surrogate pair `"😀"`, and the comment names both. Node agreement holds on the larger grid.
- Mutations (re-run of the reviewer's survivors):
  - M24 (`MATCH_ARRAY_NAMES` drops `"RegExpExecArray"`) → killed by 2 front tests (the new `RegExpExecArray` test and the edge `typeofUnion` list).
  - M23 (`if (isDiagnostic(member)) return member` → `return undefined` in `mapTypeofUnion`, map-type.ts:441) → killed by "… two arrays that differ are refused by name".
- Commands and results:
  - `npx vitest run packages/{front,translate,tsir,drt}/test/string-or-array-unions.test.ts` → exit 0, 4 files, 33 tests.
  - `npx vitest run packages/front packages/translate` (whole suites of the touched packages) → exit 0, 392 files, 12362 tests.
  - `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok.
  - `node scripts/check-plan.mjs --touches-diff T-P6-22` → exit 0 (30 paths). `node scripts/check-plan.mjs` → exit 0 (759 valid, warnings only).
- Full `pnpm check`: deferred to §9 step 5 (§7 exception (a), `schema.ts`: the reviewer runs it).
- Flakes: none. Load at the suite run: 11.80 12.12 11.90.
- Deviations: none beyond those recorded above.

### 2026-12-19T05:40Z · wf116-rev-T-P6-22 · review → done (approved, solo)
- Re-review of the fix commit 4f1feaca9 (rebased: 7aa9af2c2). Solo: §7 exception (a) (`packages/tsir/src/schema.ts`), `train: solo`; full gate run once by the reviewer.
- Step 1: F-1, F-2 and the nit are fixed as listed; the fix commit touches only the front fixture `edge.ts`, the front test, the translate test and the task file. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P6-22` → exit 0 (30 paths, all inside touches on main). Hubs: no co-holder of `packages/front/src/lower/expr.ts` or `packages/translate/src/expr.ts` → `hub packages/front/src/lower/expr.ts: clean`, `hub packages/translate/src/expr.ts: clean`.
- Rebased onto main adcb393be (T-P4-28, T-RUN-07 claim/amend): no conflict.
- R4 (after rebase): `gen-tsir-goldens.mjs` → 53 goldens, no change; `gen-corpus-lean.mjs` → 158 files, no change; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, digest byte-identical to the branch; claims part (`jq -S '{verdict, steps, summary, register, theorems}'`) identical on main and branch (sha256 c4a1e473…). `.reports/tsl/verify/report.json` (not in touches, stale on main) restored, not committed.
- Step 2 (reviewer's own runs, rebased tree):
  - `npx vitest run packages/{front,translate,tsir,drt}/test/string-or-array-unions.test.ts` → exit 0, 4 files, 33 tests.
  - `extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t22` → `v:src/utils.ts#compareSegments` refused `TSL-E246` only (no TSL-E103).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
  - `check-registries && check-links && check-ccr` → exit 0 (5 registries, 288 links, 342/342).
- Step 3 (mutations, reviewer-applied): M24 (`MATCH_ARRAY_NAMES` drops `"RegExpExecArray"`) → killed (2 front tests: the edge list test and "`string | RegExpExecArray` is the match-array member too…"). M23 (map-type.ts:441 `return member` → `return undefined`) → killed ("… two arrays that differ are refused by name"). The same mutation at map-type.ts:449 survives, but that line predates this task (c9c45b6ae, T-P6-08 path) and is out of its scope. Earlier-review mutations M1, M2, M24b, M26 killed; M20, M25 equivalent (recorded above).
- Step 4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (759 valid, warnings only); `gen-corpus-lean.mjs --check` → 158 byte-identical.
- Step 5 full gate: `pnpm check` on 7aa9af2c2 (main adcb393be + branch) → exit 0, "run-check: all steps passed". Test Files 1 failed | 604 passed; Tests 3 failed | 17556 passed; the 3 failures are the KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` baseline. Steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 88-census-generality-fresh → ok. Load 9 to 14.
- drt-mutation: not an acceptance command of this task; `packages/drt/src` changed comments only.
- Baseline-only: yes.
- Verdict: approved (solo); status done; merged by the §9 snippet.
