---
id: T-P6-153
title: "A `Set` spread beside a `null` or `undefined` item emits Lean that does not build"
phase: P6
lane: translate
status: done
owner: wf153-impl-T-P6-153
claimed_at: 2026-12-25T02:46Z
size: S
priority: normal
depends_on: [T-P6-112]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "fixtures/README.md"
  - "packages/translate/test/set-spread-beside-a-nil.test.ts"
  - "packages/translate/test/fixtures/set-spread-beside-a-nil/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-153 — a `Set` spread in a list of optional values

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-rev-T-P6-112`.

## Goal
The items of a `Set` spread are converted to the element type of the literal, as the items of an array spread are, or the literal is refused.

## Why
Measured on `main` and on the branch of T-P6-112, whose diff does not touch it:

```ts
const s = new Set<number>([1])
const a = [...s, null]             // (number | null)[]
const b = [...s, null, undefined]  // (number | null | undefined)[]
```

The emission appends the `List JsNum` of the set to a `List (Option _)` (`List (Nilable _)` for both nils): "failed to synthesize instance of type class HAppend (List JsNum) (List (Option _))". The module does not build. Loud, never a wrong value. The same literal over an array (`[...xs, null]` with `xs: number[]`) builds, and so does `const l: readonly (number | null)[] = [...s]`.

## Read first
- The `array` case of `emitExpr` in `packages/translate/src/expr.ts` (a spread of kind `set` is emitted at the type of the set itself)

## Instructions
1. Record the failure red through the real compiler for `null`, `undefined` and both, with the spread first and last, at a declared slot and at an `unknown` slot.
2. Convert the listed values of the set to the element type of the literal through the one conversion point. A pair with no conversion is a located refusal.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/set-spread-beside-a-nil.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A `Map` spread.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T02:56Z · wf153-impl-T-P6-153 · in-progress → review
- Did: `setSpread` in `packages/translate/src/expr.ts` (new; called by the `array` case) converts the listed values of a set to the element type of the literal through `conversion`/`applyConversion`; a pair with no conversion is refused `TSL-E512` at the item's flow path. New test and fixture `set-spread-beside-a-nil`; provenance row in `fixtures/README.md`; one `SPAWNING_TESTS` entry in `vitest.config.ts`.
- Red first: with `expr.ts` of `main` and the final fixture, the Lean test exits 1 with 27 `HAppend` failures (`List JsNum` against `List (Option _)`, `List (Nilable _)` and the reverse orders, strings, booleans and a union of kinds): the 26 functions that append a set to wider elements, at the literal's own type, a declared and an `unknown` slot, and the constant.
- Acceptance:
  - `npx vitest run packages/translate/test/set-spread-beside-a-nil.test.ts` → exit 0, 3 passed (28 functions and 2 constants, Node against Lean)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-153` → 0; `gen-tsir-goldens --check` → 0 (before the rebase; no input of it changed); `gen-loop-examples --check` → 0; check-steps 74-corpus-lean, 82-lean-seam, 84-translate-imports → 0
- Affected tests: 46 files (every `mutation-expr-s*`, the translate tests that mention a set spread, `tests/vitest-projects.test.ts`), `--maxWorkers=4` → exit 0, 1436 passed
- Tree: code commit bcf32c314, base 12806280d
- Baseline-only: no full check run (§9.2)
- Probes (implementer mutations, 4 run, 4 killed):
  - values appended without the conversion → "each one holds Node's value in the real Lean compiler"
  - a refused conversion falls back to the unconverted values → "a pair with no conversion is a located refusal"
  - the `set` branch dropped from the `array` case → both tests
  - the path of the flow site replaced by the fallback → "a pair with no conversion is a located refusal"
  - Not run: the fallback `"items"` itself. It only names the path of a refusal of a set the flow analysis has no site for; I know of no input that reaches it.
- Regenerated artifacts: unchanged
- Hub packages/translate/src/expr.ts: clean (no co-holder at the hand-off)
- Flakes: none
- Deviations: 1. The refusal is tested on a TSIR document whose element type the test replaces (`bigint`): I did not look for a source program that reaches it.
- Open: none
- Next: a set of nils (`Set<undefined>`) stays with T-P6-168.

### 2026-12-25T03:31Z · wf153-rev-T-P6-153 · review → in-progress (changes requested)
- Findings:
  - [ ] **F1 (code).** `setSpread` is a second conversion point: it calls `conversion(`, `applyConversion(` and `siteOf(` outside `emitExpr`, against D-02 (one conversion point) and Instruction 2 of this task. `packages/translate/test/conversion-point-guard.test.ts` fails 2 of its 8 tests on the branch (R2 at `conversion(` and `applyConversion(`, R3 at `siteOf(`, each "called from expr.ts#setSpread") and passes 8 of 8 alone on `main`. Do not add `setSpread` to the guard's lists (§11 rule 4): convert in `emitExpr`. The site of the spread item already has the type of the literal as its target, and the `array` case hides it with `{ to: item.value.type }`. A way tried by the reviewer and not committed: a `ConversionOverride` field `listed` for a spread item; when it is set and the operand is a set, `emitExpr` takes `setValues(...)` as the value and `{ k: "array", elem, readonly: true }` as the source type of its one `conversion` call; `setSpread` and the override of `to` go away. With it the guard and the task's test pass (11 tests), `tsc` is clean and the 158 corpus files are byte-identical. It also removes the untested fallback label "items".
  - [ ] **F2 (gate).** Before the hand-off run `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts` on the tree rebased onto `main` (§9.2 rule 3, amended 2026-12-25). Repeat the implementer mutations on the new code, one of them the `listed` branch, or its equivalent, dropped.
- Reviewed tree: branch rebased onto 12806280d, no conflict. Diff inside touches, tracker diff empty.
- Acceptance, re-run: the task's test → exit 0, 3 passed; `gen-corpus-lean --check` → exit 0, 158 files byte-identical.
- Mutations (reviewer, 6 of the implementation, 6 killed): the conversion not applied; the refusal swallowed; the set itself in place of its values; the literal as the source type; the rule label changed; the path always the fallback. One of the test (each expected value altered): killed. A missing flow site made to throw: not reached by the task's test or by the probe below.
- Probe (throwaway, real Lean against Node): 10 functions hold Node's value, among them an alias of the slot and of the element, an optional slot, a nested literal, a field, `?:`, an array and a set in one literal, a set of literals into a wider union and into strings, a `filter` after the literal. No wrong value found.
- Gates: `pnpm typecheck:packages`, front hygiene, check-plan, `--touches-diff`, `gen-tsir-goldens --check`, `gen-loop-examples --check` ended without a finding; static steps of §9.2 → exit 3 (pass); 74-corpus-lean → exit 0; the 8 named test files → exit 0, 312 passed.
- `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → **exit 1**: 2 failed, 3951 passed; both failures are F1.
- Guards on this tree: 3 failed, 240 passed: the two of F1, and `tests/declaration-lens-guard.test.ts`, which is of the base and is fixed on `main` by c3dc10e8f.
- Deviations: 1 (the refusal is tested on an edited TSIR document) accepted: the refusal is loud and located. 2 (the fallback label) falls with F1. 3 (treated as a new claim) correct.
- Hub packages/translate/src/expr.ts: clean against T-P6-172 (`git merge-tree`)
- Baseline-only: no full check run (§9.2)
- Next: `main` moved during the review (T-P6-166 changed `convert.ts`): rebase first.

### 2026-12-25T03:40Z · wf153-impl-T-P6-153 · in-progress → review
- Findings:
  - [x] **F1.** `setSpread` and the override of `to` are deleted. `ConversionOverride` has the field `listed`, which the `array` case sets for a spread item; `emitExpr` then takes the values of a set as the emission and `{ k: "array", elem, readonly: true }` as the source type of its one `conversion` call, at the site's own target. The guard's lists are unchanged. The fallback label "items" is gone.
  - [x] **F2.** Rebased onto `main` (2d8da529d), no conflict; the guards are green on that tree and the mutations were repeated (below).
- Acceptance:
  - `npx vitest run packages/translate/test/set-spread-beside-a-nil.test.ts` → exit 0, 3 passed (30 functions and 2 constants, Node against Lean)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Guards: `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts` → in one run with the task's test, before the last rebase: exit 0, 246 passed (14 files, `conversion-point-guard` 8 of 8 among them); again in the affected run below, on the final tree.
- Affected tests: 177 files (every `mutation-expr-s*`, the translate tests that mention a spread in a literal, `JsSet` or a conversion, the guards, `tests/vitest-projects.test.ts`), `--maxWorkers=6` → exit 0, 3008 passed
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-153`, `gen-tsir-goldens --check`, `gen-loop-examples --check` → exit 0 each; the static steps of §9.2 → exit 3 (its pass); 74-corpus-lean → exit 0
- Tree: code and tests at 2c348ca61, base 2d8da529d. The mutations ran on this tree.
- Baseline-only: no full check run (§9.2)
- Probes (implementer mutations, 10 run, 10 killed by the task's test; "Lean" is "each one holds Node's value in the real Lean compiler", "refusal" is "a pair with no conversion is a located refusal"):
  - the `listed` branch of `emitExpr` dropped → all three tests
  - `listed` never set by the `array` case → all three tests
  - `listed` set for every item → all three tests (survived at first; killed by the new function `setItems`)
  - every set listed, whatever the override → all three tests
  - the test for the kind `set` dropped → Lean (survived at first; killed by the new function `besideArray`)
  - the source type stays the set → all three tests
  - the set itself in place of its values → Lean
  - the bindings of the set dropped → Lean
  - the conversion not applied to a listed set → Lean
  - the refusal swallowed for a listed set → refusal
- Regenerated artifacts: unchanged
- Hub packages/translate/src/expr.ts: clean against T-P6-172 (`git merge-tree`; its only conflict is the append-only `fixtures/README.md`)
- Flakes: none
- Deviations: the refusal is tested on an edited TSIR document (accepted by the reviewer).
- Open: none

### 2026-12-25T04:03Z · wf153-rev-T-P6-153 · review → done (approved, merged under §9.2)
- F1 and F2 closed: `emitExpr` is again the only conversion point, the lists of the guard are unchanged and it passes 8 of 8. Diff inside `touches`, tracker diff empty.
- Acceptance, re-run: the task's test → exit 0, 3 passed (also with `TSL_LEAN_PROBE_CACHE=off`); `gen-corpus-lean --check` → exit 0, 158 files byte-identical; `pnpm check` → deferred to the sentinel (§9.2).
- Mutations (reviewer, 10 of the implementation, 9 killed, 1 equivalent): `listed` inverted; set for every item; never set; the source type stays the set; its elements are the target's; the bindings dropped; the conversion skipped; the set in place of its values; the values reversed: killed. The values taken before `narrowedPayload`: survived, equivalent, since that function changes only a read whose type is a nil or an option, never a set. One of the test (each expected value altered): killed.
- Row added by the reviewer: `digits` (`Set<7>` beside a `null`), because T-P6-171 landed during the review and changed `setKey`, which `setValues` reads. With the number case of `setKey` dropped the Lean test fails.
- Probe (throwaway, real Lean against Node): 10 functions hold Node's value: a set built with `add`, a narrowed optional local and field, `??`, `?:`, a lambda's result, a nested literal, two kinds with a nil, a call spread twice, an `unknown` slot. No wrong value found.
- Pre-merge gate: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3972 passed, record af64378c2471b99a, on base 2d8da529d; the 8 named test files → exit 0, 312 passed, on the same tree.
- `main` moved (T-TRK-58, T-P6-171, T-P6-169), no conflict; run again on the later bases: after T-TRK-58, 234 files → exit 0, 3861 passed; on the final tree (f9fbc16e4, base 7cd2edc98; only plan commits followed on `main`), 40 files (this task's, those of the three tasks in translate, `mutation-expr-s*`, `mutation-*stmt*`, the guards, `vitest-projects`) → exit 0, 861 passed.
- Cheap gates on the final tree: `pnpm typecheck:packages`, front hygiene, `--touches-diff`, `gen-tsir-goldens`, `gen-corpus-lean` and `gen-loop-examples --check`, 74-corpus-lean → exit 0 each; the static steps of §9.2 → exit 3 (its pass).
- R4: no regenerated artifact listed, none changed.
- Hub packages/translate/src/expr.ts: clean against T-P6-172 (its only conflict is the append-only `fixtures/README.md`)
- Baseline-only: no full check run (§9.2)
- Flakes: none
- Deviations: the refusal is tested on an edited TSIR document: accepted.
