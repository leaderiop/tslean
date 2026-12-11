---
id: T-P6-24
title: "`Object.keys`/`values`/`entries` on a `const` object literal that no code writes is exact by construction (TSL-E305 \"runtime key set is not provably the static type\" today)"
phase: P6
lane: front
status: review
owner: wf43-impl-T-P6-24
claimed_at: 2026-12-11T06:52:24Z
size: S
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/reflection-on-const-object-literals.test.ts"
  - "packages/front/test/fixtures/reflection-on-const-object-literals/**"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/translate/test/reflection-on-const-object-literals.test.ts"
  - "packages/translate/test/fixtures/reflection-on-const-object-literals/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-012]
evidence: []
ccr: CCR-EL-290
---

# T-P6-24 — `Object.keys`/`values`/`entries` on a `const` object literal that no code writes is exact by construction

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from the end-to-end measurement of generality library A: `TSL-E305` *reflective operation on <decl>, whose runtime key set is not provably the static type* (census rank 49: 1 declaration, compare-versions 1).
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md) (and `assertValidOperator`/`compare`, library A's operator API; not on the minimal path T-P6-03a depends on)

## Goal

A reflective read (`Object.keys`, `Object.values`, `Object.entries`) whose operand is a `const` binding initialised by an object literal with static keys, which the module-state analysis shows no code writes, is admitted as exact (spec 007 R-Exact): its runtime key set is the literal's keys, in the literal's order (ECMA-262 OrdinaryOwnPropertyKeys: integer-like keys first, ascending; then strings in insertion order).

## Why

R-Exact (spec 007 §6, enforced since T-P3-11 under H-12's sixth realm assumption) refuses reflection on a value whose runtime keys are not provably its static type. A `const` object literal that nothing writes is the one case where the keys are known from the source.

Evidence (`ts-lean extract --project … --json`; probe in a scratch copy under `.tmp/`):

- `compare-versions@497a7e0` `v:src/compare.ts#allowedOperators` (L41): `Object.keys(operatorResMap)` → `TSL-E305` reflective operation on `v:src/compare.ts#operatorResMap`, whose runtime key set is not provably the static type.
- Probe: `const opMap2 = { '>': [1], '>=': [0, 1], '=': [0] }` (extracted) and `export const keys2 = Object.keys(opMap2)` → `TSL-E305` on `keys2`. The refusal is therefore not a consequence of `operatorResMap`'s own `TSL-E244`.

## Read first

- `packages/front/src/ownership/exact.ts` (the exactness findings and the `TSL-E305` site), `packages/front/src/lower/call-flows.ts`
- spec 007 §6 (R-Exact) and §10 (the realm assumptions, the sixth one from H-12)
- [DECISIONS-NEEDED H-12](../../../DECISIONS-NEEDED.md) (resolved: option b)

## Deliverables

- the exactness rule for an unwritten `const` object literal, tests (Node agreement on key order, including integer-like keys), the narrowed `TSL-E305` detail, the regenerated census

## Instructions

1. In the exactness analysis, mark exact a `const` binding whose initializer is an object literal with static keys and no spread, and which no code writes (reuse the module-state write analysis of `TSL-E244`).
2. Emit the key list in OrdinaryOwnPropertyKeys order, computed at extraction from the literal.
3. Everything else keeps `TSL-E305`.

## Acceptance criteria

- [x] `Object.keys` of an unwritten `const` literal extracts and agrees with Node (including `{ b: 1, 2: 0, a: 1, 1: 0 }`); a written or spread-built object stays `TSL-E305` — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] `v:src/compare.ts#allowedOperators` (compare-versions) no longer carries `TSL-E305` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t24` (codes listed in the handoff)
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the declarations that moved per library
- [x] spec checks for the 007/008 change: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Integer-like keys (`"1"`, `"2"`) come first in ascending numeric order regardless of where they are written.
- A literal with a `__proto__: x` entry sets the prototype instead of adding a key: refuse it.

## Out of scope

- Reflection on parameters, class instances or spread-built objects (R-Exact stays)
- Element access on the table (T-P6-23)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/reflection-on-const-object-literals.test.ts`, `packages/front/test/fixtures/reflection-on-const-object-literals/**`, `packages/front/test/ownership-exact.test.ts`, `packages/front/test/call-flows.test.ts`; `packages/translate/test/**` → `packages/translate/test/reflection-on-const-object-literals.test.ts`, `packages/translate/test/fixtures/reflection-on-const-object-literals/**`

### 2026-12-11T08:55Z · wf43-impl-T-P6-24 · in-progress → review
- Did:
  - `packages/front/src/ownership/exact.ts`: `exactConstants` (per reading, shallow/deep): a module constant whose TSIR value is an `object` literal at the constant's own type, with no `__proto__` member, nested values deeply exact for the deep reading, and which no object-writing body mentions (functions with `writesObjects`, constant initializers with a non-fresh write call or a call of a parameter-mutating function; reach followed transitively through every mentioned declaration) is an exact origin. `flowExact`'s `var` case reads it for `v:` refs; `Exactness` carries `consts`, threaded through `exactLocalsOf` / `exactResultFunctions` (so a helper returning such a constant has an exact result, a local alias of one is exact). New `listExactConstantReflection(program)`: on the FINAL program, `Object.keys`/`values`/`entries` (catalogue rows, by resolved origin: owner `Object`, static) of an exact constant become an `array` of the key `lit`s / field reads `c.k` / pairs `[k, c.k]`, in `ownKeysInOrder` (ECMA-262 OrdinaryOwnPropertyKeys: `isArrayIndexKey` keys ascending, then creation order, first position kept); a `values`/`entries` element whose type is not the field's keeps the opaque external; externals no call uses any more are dropped from the module.
  - `packages/front/src/extract.ts`: one call of `listExactConstantReflection` after the ownership/module-state fixpoint (not under the test-only `reportOwnershipOnly`).
  - Tests: `packages/front/test/reflection-on-const-object-literals.test.ts` + fixture (lists vs a fresh Node import; imported constant; shorthand + `satisfies`; computed constant key; refused side; written constant E305 under the test-only writer-keeping option; ownership-only run keeps the opaque reads; `ownKeysInOrder`/`isArrayIndexKey` vs Node on edge keys); `packages/translate/test/reflection-on-const-object-literals.test.ts` + fixture (real Lean `#guard`s vs fresh Node on compare-versions' `operatorResMap` keys/values/entries, `allowedOperators`, `{ b: 1, 2: 0, a: 1, 1: 0 }`, `0x10`/`1_0`/`"007"`/2^32-1; control rows in checker order rejected); `packages/front/test/ownership-exact.test.ts`: 8 synthetic tests for `exactConstants` and `listExactConstantReflection`, and 4 existing expectations updated (see Deviations 3). `vitest.config.ts`: SPAWNING_TESTS membership only (the translate test reaches the Lean probe; §8 rule, inside touches).
  - Spec (CCR-EL-290): `spec/README.md` 1.290; EL-COMP-007 1.19 §6 *Exact module constants* and *Listed reflection*, the exact-origins sentence; EL-COMP-008 1.69 `TSL-E305` row and change history.
  - Census regenerated (`.reports/tsl/census/generality/`).
- Acceptance:
  - `npx vitest run packages/front/test/reflection-on-const-object-literals.test.ts` → exit 0, 21 passed (the task's `pnpm vitest run` form; includes `{ b: 1, 2: 0, a: 1, 1: 0 }` → `["1","2","b","a"]` = Node; spread-built `keysOfSpreadBuilt` TSL-E305; written: `keysOfWritten` TSL-E217 with `written` TSL-E244 / `addKey` TSL-E313, and TSL-E305 when the writer is kept)
  - `npx vitest run packages/translate/test/reflection-on-const-object-literals.test.ts` → exit 0, 3 passed (Lean agrees with Node)
  - `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t24` → exit 1 (refusals exist, as on main); `src/compare.ts` codes: `compare` TSL-E217, `operatorResMap` TSL-E244, `allowedOperators` TSL-E244 (was TSL-E305), `assertValidOperator` TSL-E205. No TSL-E305 left in the file.
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. Declarations that moved per library: std-semver@f834d02 `v:semver/_constants.ts#ALL` TSL-E305 → TSL-E244 (its spread of `ANY` is exact now; `ANY`/`ALL` reachable by the refused `isComparator`); tempo, zod: none. Controls (not scored, D-13): compare-versions `v:src/compare.ts#allowedOperators` TSL-E305 → TSL-E244; luxon none. TSL-C3 unchanged at 9.73 % (51/524): nothing newly extracted in the scored corpus.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries, 261 links, 286 registered/286 cited); CCR-EL-290 reserved at claim.
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (645 valid; 1 warning: stale tracker, expected on a branch); `npx vitest run tests/vitest-projects.test.ts` → exit 0.
- Pre-review gate: `npx vitest run packages/front` → 122/123 files, 7780/7781 tests: the 1 failure was `receiver-mutation.test.ts` "is set by no production source" (my exact.ts comment named the test-only option's identifier); fixed (comment only, 53b9… see log) and the file re-run → 52 passed. `npx vitest run packages/translate` → exit 0, 161 files, 3110 tests. Check-steps, one module each with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step`: `71-census-freshness` ok (qadi fresh), `71-tsir-determinism` ok, `72-tsir-goldens` ok (51 goldens byte-identical), `73-assumptions` ok (0 undeclared), `74-corpus-lean` ok, `88-census-generality-fresh` ok. `75-lake-corpus`/`76-lake-proofs` not run: no translator or Lean change, and the corpus TSIR goldens and Lean corpus are byte-identical (72, 74). Also `npx vitest run packages/cli/test/drt-literal-tag-unions.test.ts` → 2 passed.
- Tree: see `git rev-parse HEAD^{tree}` at the handoff commit; base main 8fb9d7fb (claim).
- Baseline-only: n/a (no full run by the implementer, §7).
- Probes (implementer mutations, script in the private scratch dir; each applied alone, front test files run): M1 object-literal guard → killed (`extracts every listed read…`); M2 writer-reach guard → killed (`a constant a writer mentions is not…`, keep-writer E305); M3 own-type guard → killed (`a __proto__ member, or a constant declared at another type…`); M4 `__proto__` guard → killed (same); M5 deep nested guard → killed (`the deep reading (JSON.stringify)…`); M6 constant write-call writer → killed (`a constant initializer that writes it…`); M7 fresh-target exemption → survived first, test strengthened (`Object.assign({…}, M)` keeps M exact) → killed; M8 constant mutator-call writer → killed; M9 transitive mentions → killed; M9b function writers → killed; M10 `v:` exact in `flowExact` → killed; M14 values element-type guard → killed; M15 entries element-type guard → killed; M16a index sort / M16b bound `<` 2^32-1 / M16c canonical form / M16d dedupe / M16e indices first → all killed (Node order table, front lists); M17 `reportOwnershipOnly` guard → killed (`an ownership-only extraction … keeps the opaque reads`); M17b pass unwired → killed; M18 externals pruning → killed; M21 keys element `str` guard → survived first, synthetic `keys` typed `number[]` added → killed; M22 `default` of the member switch → killed. Survivor justified equivalent: M11 (removing `owner !== "Object"`): no other catalogue owner has a STATIC `keys`/`values`/`entries` taking a record as `args[0]` (ECMA-262: only `Object`'s), and the placement guard keeps every prototype `keys`/`values`/`entries` out.
- Regenerated artifacts: `.reports/tsl/census/generality/**` changed (above). TSIR goldens, Lean corpus, digest unchanged (72/74 byte-identical; no input of the corpus verify report changes).
- Flakes: none.
- Evidence: the census diff; `packages/translate/test/reflection-on-const-object-literals.test.ts` (Node vs Lean).
- Deviations:
  1. Instruction 2 ("emit the key list … computed at extraction") is done as a post-pass on the FINAL program (`listExactConstantReflection`, wired in `extract.ts`), not in the lowering (`lower/call-flows.ts`'s `lowerOpaqueCall`). I implemented it in `lowerOpaqueCall` first and found by probe that a lowering-time `keys` list drops the TSIR reference to the constant: `export const keysLate = () => Object.keys(late); const late = { a: f(), b: 1 }` with `f` refused extracted `keysLate` while `late` was refused TSL-E217 (the `TSL-E217` closure is over TSIR references). After the fixpoint, the constant is still extracted and the list is decided by the SAME exactness judgement (one source, exact.ts), which also gives the analysis-level TSL-E305 for a written constant. Scope amendment §6.3: `packages/front/src/extract.ts` added to touches (one call; no active task lists it). `lower/call-flows.ts` and `call-flows.test.ts` stay unchanged.
  2. `as const` initializers are NOT admitted (TSIR `assumeCast`; R-Exact stops at a retyped value), so they keep TSL-E305 (`keysOfAsConst`). A computed name the lowering resolves to a constant key IS a static key (`keysOfComputed` extracts, list = Node).
  3. Instruction 1 makes a module constant an exact origin for EVERY reflective consumer, not only keys/values/entries: `{ ...SHARED }`, `Object.hasOwn(M, k)`, `JSON.stringify(M)` (deep) are admitted, a helper returning one is an exact result, and a first-position spread of one needs no realm assumption 6. Four expectations in `ownership-exact.test.ts` (fixture `ownership-exact/input.ts`, unchanged) are updated for it: `spreadOfModuleConst` and `A6_CONSTANT` now carry no `a:realm.6` reliance (fewer ASSUMED claims), `keysOfUnknownCall` is accepted (`pickShared` returns the exact `SHARED`), `pickShared` is an exact result. `keysOfConstField` (a field read of a constant) stays TSL-E305.
  4. "a written … object stays TSL-E305": in production a written constant is refused before R-Exact (the writer `TSL-E313`, the constant `TSL-E244`, the reader `TSL-E217`); the TSL-E305 is what the analysis gives when the writer is kept (test-only option, and synthetic programs). Both are tested.
- Open: none filed. The tsapi.ts query inventory comment is untouched (no new adapter query is used).
- Next: reviewer runs the full gate (§9 step 5 / train). The census move is a consequence code change only (no TSL-C3 change).

