---
id: T-P6-131
title: "An external call whose type holds `T | null | undefined` (`m.get(k)` on a `Map<string, number | null>`, `xs.at(0)` on a `(number | null)[]`) is declared with `Option` and emits ill-typed Lean"
phase: P6
lane: translate
status: done
owner: wf142-impl-T-P6-131
claimed_at: 2026-12-24T14:13Z
size: S
priority: normal
depends_on: [T-P6-105]
human_gate: null
touches:
  - "packages/translate/src/externals.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/fixtures/nilable-externals/**"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-131 — an external's signature with both nils

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf141-rev-T-P6-105`, which met it in a review probe. No optional chain is needed to reproduce it, and it fails the same way without T-P6-105.

## Goal
An external call whose receiver, argument or result type holds `T | null | undefined` emits Lean that compiles, with the external declared on `TsLean.Nilable`, or is refused.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("has type `Option JsNum` but is expected to have type `Nilable JsNum`"; for `mget`, "`m` has type `JsMap (Nilable JsDate.Cell)` but is expected to have type `JsMap (Option ?m)`"):

```ts
export function plainAt(x: (number | null)[]): number | null | undefined { return x.at(0) }
export function plainGet(x: Map<string, number | null>): number | null | undefined { return x.get("a") }
export function mget(m: Map<string, Date | null | undefined>, k: string): number | undefined { return m.get(k)?.getTime() }
```

`generalisedType` of `packages/translate/src/externals.ts` spells every option `Option`, whatever its `none`; the values are `TsLean.Nilable` since T-P6-56. The failure is loud, never a wrong value.

## Read first
- `generalisedType` and `externalSignature` in `packages/translate/src/externals.ts`, T-P6-56, T-P6-105, T-BLT-12

## Instructions
1. Record the failures red through the real compiler, for a both-nils result, receiver element and argument.
2. Declare `none: "both"` as `TsLean.Nilable`. A chain whose own value holds both nils stays refused (T-P6-105).
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/nilable-externals.test.ts` → exit 0: the three probes, compiled by Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A facade row for `at` or `get` over `T | null` elements: they stay externals.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T14:24Z · wf142-impl-T-P6-131 · in-progress → review
- Did: `generalisedType` of `packages/translate/src/externals.ts` spells an option that holds both nils `TsLean.Nilable`; one nil stays `Option`. The emitter and `External.lean` share the function, so the name a module calls and the declaration change together. New test, its fixture, a provenance row and a `SPAWNING_TESTS` row. The wrong comment of `nilable-chain-calls.test.ts` ("no front end records one today") is corrected.
- Red first, through the real compiler, before the fix: `plainAt`, `plainGet`, `mget`, and in the same probe an element (`atBoth`, `toReversed`), an argument (`includes`, `indexOf`, `with`) and a callback parameter (`forEach`). The old rule restored (M1) fails all 4 tests of the new file.
- Acceptance:
  - `npx vitest run packages/translate/test/nilable-externals.test.ts` → exit 0, 4 passed: the module compiled by Lean against the `opaque` declarations as they are written; every fixture function run in Node and `#guard`ed on the emitted Lean, each external implemented at its declared type; a control guard that must fail; the signature's text at every place
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: 6 of 6 killed (below)
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 229 files, 3511 passed, record a41269843b59aabc
  - `pnpm check` exits 0 → deferred to §9 step 5 (`TSL_CHECK_PROFILE=ci pnpm check`)
- Gates, each → exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-131` (8 paths); `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`; `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/nilable-externals.test.ts packages/translate/test/nilable-chain-calls.test.ts` (16 passed).
- Tree: e60063bbf8867cc20aa16b03717f49034a20974b (before this entry); base 7ab89ff6b
- Baseline-only: not measured, no full check was run.
- Implementer mutations → killing test, all in `nilable-externals.test.ts`:
  - M1 always `Option` (the old rule), M2 always `Nilable`, M3 the test inverted, M4 `null` alone also `Nilable` → all four tests; M5 `undefined` alone also `Nilable` → declared, rows, signature text
  - M6 a chain receiver with both nils not read as its payload (code not changed here, now pinned) → signature text only
- Regenerated artifacts: unchanged. Flakes: none.
- hub: none held.
- Deviations: 1. `packages/translate/test/nilable-chain-calls.test.ts` (the comment) and `fixtures/README.md` (append-only row) added to `touches` in the claim commit.
- Open: T-P6-132 filed. An assertion that removes both nils (`m.get(k)!`) is still ill-typed Lean, loudly. It is not about externals: `x!` on a parameter `number | null | undefined` fails the same way, in `convert.ts`. So one consumer of these externals' results does not compile yet. Nothing in the fixture uses it.
- Next: `x?.at(0)` over `(number | null)[]` stays refused (TSL-E500, T-P6-105); checked in a probe.

### 2026-12-24T14:28Z · wf142-rev-T-P6-131 · review → in-progress (changes requested)
- Findings:
  - [x] **F1 (blocking, silent wrong model).** Two calls that pass different nils to one external now share one declaration AND one argument value, so Lean proves equal what Node tells apart. `null`, `undefined` (both `Unit`, value `()`) and `T | null`, `T | undefined` (both `Option T`, value `none`) are generalised to the same text, hence the same hash and the same name. Both calls below are well typed because the list may hold both nils:
    ```ts
    export function litNull(x: N[]): boolean { return x.includes(null) }       // N = number | null | undefined
    export function litUndef(x: N[]): boolean { return x.includes(undefined) }
    export function argNull(x: N[], y: number | null): boolean { return x.includes(y) }
    export function argUndef(x: N[], y: number | undefined): boolean { return x.includes(y) }
    ```
    On this branch both of the first pair emit `ext_es_Array_prototype_includes_31a44e5e x ()`, both of the second `ext_es_Array_prototype_includes_42fd88fb x y`. Lean accepts `theorem same (x) : litNull x = litUndef x := rfl` and `theorem same (x) : argNull x none = argUndef x none := rfl`, with no axiom. Node on `[null]`: `true`/`false`, and `true`/`false`. With `externals.ts` of `main` both pairs are rejected by Lean (`List (Nilable JsNum)` against `List (Option JsNum)`): this change turns a loud failure into a silent wrong value, against the Goal ("compiles … or is refused") and the T-P6-56 pitfall "never collapse the two nils into one `none`". The fixture's own stand-in shows it: `sought` reads every `Option` argument as `ofUndefOption`, which is right for `includesOptional` and wrong for a `number | null` argument of the same declaration.
    Fix, one of: (a) make the name depend on which nil each `Unit`/`Option` position holds, at least when the signature also holds a `none: "both"` option (only then, so that the corpus names stay as they are; the emitter and `External.lean` must keep sharing the function); or (b) refuse such a call.
  - [x] **F2 (with F1).** Rows and a pin for it: `includes(null)`, `includes(undefined)`, `includes(y: number | null)` beside the present `includesOptional`, each run in Node, with the stand-in choosing the nil of the declaration it implements; and an assertion that the two declarations of each pair have different names. A mutant that drops the distinction must die. Check a callback result (`fn` whose result holds one nil) by the same rule.
  - [x] **F3 (minor, test gap).** Survivor: the payload of an option generalised with a fresh `new Map()` in place of `vars` passes all 4 tests (Lean auto-binds the unbound `α0`). Pin the text of one signature with two different record types, one of them under a both-nils option.
- Did (steps 1 to 4): diff read against the task; deviations judged. Accepted: the two added `touches` (claim commit), the `SPAWNING_TESTS` row (§8), T-P6-132 filed for `x!` (loud, in `convert.ts`, no external needed). No tracker edit on the branch.
- Acceptance re-run, each exit 0: `npx vitest run packages/translate/test/nilable-externals.test.ts packages/translate/test/nilable-chain-calls.test.ts tests/vitest-projects.test.ts` (16 passed); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (158 byte-identical); `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → `heavy: REUSED … 3511 passed (3511), files 229 passed (229); record a41269843b59aabc`.
- Gates, each exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-131` (8 paths), `gen-tsir-goldens --check`, `gen-loop-examples --check`, step 74-corpus-lean.
- Probes: 4 mutants with the Lean probe cache off: always-`Option`-for-both, the two names swapped, and a stand-in that reads a stored `null` as `undefined` killed; F3 survives. Throwaway probes (removed): 11 more functions seen emitted compile against the declared externals (string and boolean elements, `findLastIndex`, `lastIndexOf`, a tuple payload, a record field, `unknown`, two calls in a chain, among others); `x?.at(0)` over `(number | null)[] | undefined` is extracted as an external call and refused with TSL-E500, as the corrected comment of `nilable-chain-calls.test.ts` and the implementer's *Next* line say.
- Baseline-only: not measured; no full check was run (not approving). Not rebased, no train.

### 2026-12-24T14:40Z · wf142-impl-T-P6-131 · in-progress → review (F1, F2, F3 fixed)
- **F1 fixed, by (a).** `generalisedType` writes a `null` as `Unit /- null -/` or `Option /- null -/ T`. The mark is a Lean comment, so the type is unchanged, but it is in the signature text and therefore in the hash. `undefined`, `void` and `Nilable` are unmarked. The emitter and `External.lean` still share the function. Lean now rejects both `rfl` proofs of the finding (`includesNull x = includesUndefined x`, `includesNullable x none = includesOptional x none`: "Type mismatch"); the control `includesNull x = includesNull x := rfl` is accepted.
- **Wider than the finding asked, on purpose:** the mark applies to every signature, not only to one that also holds a both-nils option. The same silent wrong value is on `main` without any `Nilable`: `x.toSorted()` over `(string | null)[]` and over `(string | undefined)[]` both called `ext_es_Array_prototype_toSorted_a18c293f`, and Node gives `["a", null, "z"]` and `["a", "z", undefined]`. One unconditional rule closes both. The corpus names do not change (`gen-corpus-lean --check`, below).
- **F2 fixed.** Rows for `includesNull`, `includesUndefined`, `includesNullable` (`y: number | null`), a callback whose result holds one nil (`undefinedToNull`, `nullToUndefined`, through `flatMap`) and `toSorted` over each one-nil list, each run in Node and `#guard`ed. The stand-in reads the nil from the declaration it implements. A new test asserts that the two calls of each of the 4 pairs name two externals.
- **F3 fixed.** A new test pins the text of a signature with two record types, the second one under a both-nils option.
- Implementer mutations → killing test, all in `nilable-externals.test.ts`:
  - both marks dropped, or the `Option` mark dropped → rows, control, pairs, signature text
  - the `Unit` mark dropped, or `undefined` marked too → rows, pairs, signature text
  - the `Option` mark inverted → rows, control, signature text
  - the marks left out of the hash only → rows, pairs
  - `void` marked → signature text
  - the payload generalised with a fresh `Map` (F3) → the two-record test
  - both nils on `Option` (the old rule) → 5 of the 6 tests
- Acceptance:
  - `npx vitest run packages/translate/test/nilable-externals.test.ts` → exit 0, 6 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 229 files, 3513 passed, record 2ffe2a4232dbbab5
  - `pnpm check` exits 0 → deferred to §9 step 5 (`TSL_CHECK_PROFILE=ci pnpm check`)
- Gates, each → exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-131` (9 paths); `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`; `node scripts/drt-mutation.mjs --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 53-loop-examples, 74-corpus-lean, 75-lake-corpus, 79-source-maps, 84-translate-imports, 88-census-generality-fresh; `npx vitest run tests/vitest-projects.test.ts` with `nilable-externals`, `nilable-chain-calls` and `mutation-emit-shapes` (71 passed).
- Commit 44a24a8231eed7b9d8e4a741608e4fe41a2c95e2, tree a63bc548093865bf289bf24a7d4d389d5f0b6af8 (before this entry); base 7ab89ff6b, not rebased.
- Baseline-only: not measured, no full check was run. Regenerated artifacts: unchanged. Flakes: none. hub: none held.
- Deviations: `touches` +`packages/translate/test/mutation-emit-shapes.test.ts`, amended on `main` before the edit (1148213fe): its pin spelled a `null` parameter as a plain `Unit`.
- Next: T-P6-132 is still open, as before.

### 2026-12-24T14:53Z · wf142-rev-T-P6-131 · review, approved (train)
- Did (steps 1 to 4 on the new diff, then step 5): F1, F2 and F3 are fixed. Rebased onto `main` (e174f98bc) with no conflict (the gate ran one plan-only commit earlier, on 6ff090e36); tree before this entry f2bed68f657218e88f424ad3018073f33b264b37. No tracker edit on the branch; every path is inside `touches` on `main`.
- F1 re-checked in a throwaway probe: the two `includes` calls of each pair name different externals (`14227f40`/`31a44e5e`, `578fb3a6`/`42fd88fb`); Lean rejects both `rfl` proofs and accepts the control `litNull x = litNull x := rfl`. With `externals.ts` of `main` the four calls do not compile.
- Deviation 1 (the mark on every signature) accepted: `toSorted()` and `join` over `(string | null)[]` and `(string | undefined)[]`, also through type aliases and in a tuple element, now name two externals; on `main` the two `toSorted` calls shared one. No corpus file changes. Deviation 2 (`mutation-emit-shapes.test.ts`) accepted: amended on `main` before the edit.
- Limit, not a finding: a record or a union is still one type variable, so `Box<string | null>` and `Box<string | undefined>` share an external (as on `main`). I found no call that reaches a wrong value through it: `JSON.stringify`, `Object.keys`, `Object.values`, `Object.entries` and a package function over such a record are refused, and `toReversed`, `toString` and `toLocaleString` do not tell the nils apart.
- Filed T-P6-133 (T-P6-EXIT waits on it): a local narrowed to its nil (`if (y !== null) return false; return x.includes(y)`) is ill-typed Lean. It is loud, was there before, and needs neither an external nor both nils (`return y` at `null` for `y: number | null`).
- Reviewer mutations, 10 of 10 killed by `nilable-externals.test.ts`: the mark empty; the result, a callback's result, a callback's parameter or a list element unmarked; the mark left out of the hash; `Nilable` only after a type variable; and in the test's stand-in, `null` read as `undefined` at `Unit`, at `Option`, and in `toSorted`.
- Acceptance, each → exit 0:
  - `TSL_LEAN_PROBE_CACHE=off npx vitest run` on `nilable-externals`, `nilable-chain-calls` and `mutation-emit-shapes` (`packages/translate/test/`) → 64 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 158 files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → `heavy: REUSED … 3513 passed (3513), files 229 passed (229); record 2ffe2a4232dbbab5, tree f24e0600fdecdbe5`
  - `pnpm check` exits 0 → left to the train (§9.1)
- Pre-merge gate on the rebased tree, each → exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-131` (9 paths); `gen-tsir-goldens --check` (53); `gen-loop-examples --check`; `drt-mutation --check-fresh`; steps 53, 74, 75, 79, 84, 88; the train-bounce guards (8 files, 312 passed); `node scripts/heavy.mjs --kind suite -- npx vitest run packages/tsir` → 2134 passed, record b13816b6a680b0db.
- R4: no regenerated artifact listed or changed. hub: none held. Flakes: none. Baseline-only: not measured, no full check was run (train).

train: ready

### 2026-12-24T15:24Z · wf142-train-1 · review → done (merge train)
- full gate: train wf142-train-1, `TSL_CHECK_PROFILE=ci pnpm check` (through `heavy.mjs --kind full --train`) → exit 0, "run-check: all steps passed"; vitest 676 of 677 files, 18643 passed, 3 failed: the 3 known `evaluate-decision.differential` tests (KNOWN-FAILURE; baseline-only: yes). No load flake. It skips check-step 68 and 7 test files (§14, D-21).
- Stack: T-P6-107, T-P6-131; the gated top was 64dbb4371 on main e174f98bc. The branch was cherry-picked onto T-P6-107 without a conflict.
- R4: no carried task lists a regenerated artifact; nothing regenerated.
- main moved during the gate: dacccd2db (plan files only: T-P6-134 and T-P6-135 filed). Rebased onto it; the rebased tree differs from the gated one only under `.plan/`. Re-run on the rebased top before the merge, each → exit 0: `node scripts/check-plan.mjs`, `npx vitest run tests/check-plan.test.ts`, `pnpm typecheck:packages`, `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`.
