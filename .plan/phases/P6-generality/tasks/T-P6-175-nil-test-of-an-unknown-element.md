---
id: T-P6-175
title: "`xs[0] !== null && xs[0] !== undefined` over `unknown[]`, and the same over a tuple member of type `unknown`, is refused TSL-E500"
phase: P6
lane: translate
status: review
owner: wf167-impl-T-P6-175
claimed_at: 2026-12-25T07:14Z
size: S
priority: normal
depends_on: [T-P6-149, T-P6-173]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-nil-test/**"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/fixtures/unknown-tuple-member-narrowing/refused.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/input.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-175 — A nil test narrows an element of `unknown` values, and the next read of it has no emission

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf153-rev-T-P6-149`, who met it in a probe for the review of T-P6-149.

## Goal
An element of `unknown[]`, and a tuple member of type `unknown`, read in place after a nil test (`!== null`, `!== undefined`), is still the carrier for the next nil test and for the next `typeof`, as a local and a record field are.

## Why
The checker types the second read `{}`, `{} | null` or `{} | undefined`, and `carrierAt` has no extraction for these. Measured on the branch of T-P6-149:

```ts
export function member(t: [unknown, string]): string { return t[0] !== null && t[0] !== undefined ? "some" : "nil" }             // refused TSL-E500
export function element(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? "some" : "nil" }                  // refused TSL-E500
export function tagged(t: [unknown, string]): string { return t[0] !== undefined && typeof t[0] === "number" ? "num" : "no" }     // refused TSL-E500
export function param(v: unknown): string { return v !== null && v !== undefined && typeof v === "number" ? "num" : "no" }        // emitted
export function field(r: { readonly u: unknown }): string { return r.u !== null && r.u !== undefined ? "some" : "nil" }           // emitted
```

The refusal is loud. Before T-P6-149 the tuple forms did worse: `member` was ill-typed Lean, and `tagged` answered the constant `"no"`, a wrong value.

## Read first
- `carrierAt`, `emitIndex`, `emitTupleRead`, `isMonadic` (case `index`) and the emission of a nil test and of `typeof` of a local and of a field declared `unknown` in `packages/translate/src/expr.ts`; T-P0-45, T-P6-100, T-P6-149

## Instructions
1. Record the functions `member`, `element` and `tagged` red.
2. A nil test and a `typeof` of such a read ask the declared type of the element or of the member, not the type of the node, and read the carrier. Such a read binds nothing.
3. Any other use of the read at `{}` keeps its refusal. Move the function `tagged` of the fixture of T-P6-149 to a row with a value.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/unknown-element-nil-test.test.ts packages/translate/test/unknown-tuple-member-narrowing.test.ts` → exit 0: both nils in both orders, then `typeof`, Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A computed tuple index; a use of the read at `{}` other than a nil test or a `typeof`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T07:29Z · wf167-impl-T-P6-175 · in-progress → review
- Did: `packages/translate/src/expr.ts`: new `testedCarrier`. The operand of a nil test (`===` / `!==` against a nil, on either side; the TSIR forms `isNull` / `isUndef`) and of a `typeof`, when it reads an `unknown` element, tuple member or property at a type that is no kind of the carrier, is typed at the carrier. It binds nothing (a property read keeps its own `getProp`). `isMonadic` agrees. A read at a kind (a nil included) is still extracted and checked, so a false claim of a nil stays a model failure (T-P6-191). New test and fixture `unknown-element-nil-test`; `tagged` left `refused.ts` of T-P6-149 and is a row there; `refusedTypeof` of T-P6-100 is now the row `undefThenTag` with Node's value.
- Red first: `member`, `element` and `tagged` were refused `TSL-E500` (`an unknown element read at option has no narrowing of the carrier`) before the change; the mutant `no carrier` below is that state.
- Acceptance:
  - `npx vitest run packages/translate/test/unknown-element-nil-test.test.ts packages/translate/test/unknown-tuple-member-narrowing.test.ts packages/translate/test/unknown-element-names.test.ts` → exit 0, 17 passed (the third file by the amended touches)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate` → not run: the reviewer's suite (§9.2)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Affected tests: `npx vitest run --maxWorkers=4` over `unknown*`, `array-of-nils-into-unknown`, `shadowed-unknown-narrowing`, `tuples`, `tested-claimed-nil`, `typeof-value-in-constants`, `typeof-of-narrowed-option`, `present-index-narrowing`, `mutation-expr-s01` to `s10` and seven files of `tests/` (33 files) → exit 1, 482 passed, 1 failed: the pin of `refusedTypeof` in `unknown-element-names`. Only that test and its fixture changed after it, and the file then passed (above).
- Gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan` → 0; `check-plan --touches-diff T-P6-175` → 0; `gen-loop-examples --check` → 0; `run-check --step 74-corpus-lean 75-lake-corpus 12-fixture-types 13-idiom-freeze 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers` → all passed; `tsl-census --corpus generality --check` → 0.
- Tree: `57d68e9db3598c31a9e44f1d0732eceb58dfabae` before this entry; base `abe8edc11`
- Baseline-only: not measured (no full check, §9.2)
- Probes: 15 mutants of the new code, 15 killed. In `unknown-element-nil-test` or `unknown-tuple-member-narrowing`: no carrier; no member; no element; left operand never / always; right operand never / always; no `typeof`; no `isNull`; no `isUndef`; every test operator (`Array.isArray` too); `isMonadic` of the member and of the element as before. Two survived the first run and got rows: the carrier also at a kind → "has an emission everywhere, and the read binds nothing" (`claimedNull`); any index read → "every constant holds Node's value" (`TYPED`).
- Regenerated artifacts: unchanged
- Hub: `packages/translate/src/expr.ts` shared 2/2 with T-P6-197: clean (`git merge-tree` exit 0)
- Flakes: none
- Evidence: the commits of this branch
- Deviations: 1. touches amended on `main` with `unknown-element-names.test.ts` and its `input.ts` (a pin of the old refusal). 2. The rule also covers a property of an `unknown` object (`v[k]`), which goes through the same function. 3. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8).
- Open: T-P6-198 filed: the read passed whole, bound to a name, or given to `Array.isArray` after a nil test is still refused `TSL-E500`.
- Next: the reviewer runs the `packages/translate` suite and the static steps of §9.2 rule 3.
