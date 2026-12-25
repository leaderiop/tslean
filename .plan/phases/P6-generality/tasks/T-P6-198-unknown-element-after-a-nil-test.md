---
id: T-P6-198
title: "An element of `unknown[]` or a tuple member of type `unknown`, passed whole, bound to a name or given to `Array.isArray` after a nil test of it, is refused TSL-E500"
phase: P6
lane: translate
status: done
owner: wf169-impl-T-P6-198
claimed_at: 2026-12-25T08:41Z
size: S
priority: normal
depends_on: [T-P6-175]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/fixtures/unknown-element-names/unchecked/input.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/**"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-nil-test/refused.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/input.ts"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-198 — After a nil test, only the next nil test and `typeof` read the carrier of an `unknown` element

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf167-impl-T-P6-175`: these uses are out of scope there.

## Goal
An element of `unknown[]`, and a tuple member of type `unknown`, read at `{}`, `{} | null` or `{} | undefined` after a nil test, is the carrier where it lands at an `unknown` place or is given to `Array.isArray`, as a local and a record field are.

## Why
Measured on the branch of T-P6-175; each function is refused `TSL-E500` (`an unknown element read at … has no narrowing of the carrier`), and each has a value over a parameter typed `unknown`:

```ts
function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : "other" }
export function passed(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? show(xs[0]) : "no" }
export function bound(xs: unknown[]): string { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; return typeof x === "string" ? x : "other" } return "nil" }
export function list(xs: unknown[]): string { return xs[0] !== undefined && Array.isArray(xs[0]) ? "list" : "no" }
```

The refusal is loud.

## Read first
- `testedCarrier`, `carrierAt`, `emitExpr` and the case `typeTest` in `packages/translate/src/expr.ts`; T-P6-100, T-P6-149, T-P6-175

## Instructions
1. Record the three functions red.
2. `Array.isArray` of such a read asks the carrier (`testedCarrier`). A read whose flow site is an `unknown` place, and the initialiser of a `const` that is then only tested, are the carrier. A name recorded at `{}` and used in any other way stays refused.
3. Move the functions of `unknown-element-nil-test/refused.ts` that get a value to rows.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/unknown-element-after-nil-test.test.ts packages/translate/test/unknown-element-nil-test.test.ts packages/translate/test/unknown-element-names.test.ts` → exit 0, Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A read whose record type the front end refuses (`return xs[0]` at `unknown` after a nil test, `TSL-E305`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T09:06Z · wf169-impl-T-P6-198 · in-progress → review
- Did: `packages/translate/src/expr.ts`: `testedCarrier` also serves `Array.isArray`, a read that lands at an `unknown` place (`emitExpr`, only where the consumer names no type of its own: `a ?? b`), and a name that holds the carrier. New `namesCarrier`: a `const` whose initialiser reads an `unknown` element, member or property at a type that is no kind of the carrier is declared at the carrier (`stmt.ts`, and `model-run.ts` so that a false claim in a constant is still `TSL-E502`). A read of the name at a kind is extracted as from a local declared `unknown`; a read at any other type is refused by `narrow`. A call of such a name (`isCall(xs[0])`, then `x()`) is refused: without it the emission was `x ()` on the carrier, ill-typed Lean. New test and fixture `unknown-element-after-nil-test`.
- Red first: `passed`, `bound` and `list` were refused `TSL-E500` before the change, as were `passedNil` and `listMember`; the mutants `landing never`, `names never` and `isArray excluded` below are that state.
- Moved: the five functions of `unknown-element-nil-test/refused.ts` that get a value are functions of the new fixture, with constants. `refusedName` of `unknown-element-names` is the row `nameOfKinds` (its new `refusedName` uses the name at `string | null`), and `refusedKind` of `unchecked/` is the row `narrowedArgument`.
- Acceptance:
  - `npx vitest run packages/translate/test/unknown-element-after-nil-test.test.ts packages/translate/test/unknown-element-nil-test.test.ts packages/translate/test/unknown-element-names.test.ts` → exit 0, 16 passed (55 constants and 15 property calls of the new fixture `#guard`ed against Node's value)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `npx vitest run packages/translate` → not run: the reviewer's suite (§9.2)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Affected tests: 46 files, `--maxWorkers=4`: `packages/translate/test/` files named `unknown*`, `array-of-nils-into-unknown*`, `shadowed-unknown*`, `tuples*`, `tested-claimed*`, `typeof-*`, `present-index*`, `constant-initialiser*`, `claimed*`, `type-predicate*`, `nullish*`, `mutation-(expr|stmt|model)*`, and `tests/vitest-projects.test.ts` → exit 0, 1149 passed. The source guards of `packages/translate` and four of `tests/` → exit 0.
- Gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan` → 0; `check-plan --touches-diff T-P6-198` → 0; `gen-loop-examples --check` → 0; `tsl-census --corpus generality --check` → 0; `run-check --step 12-fixture-types 13-idiom-freeze 74-corpus-lean 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers` → 0. `71-census-freshness` and `75-lake-corpus` → ok on the first commit; not repeated after the second, which drops one alias look-up in `expr.ts` and adds rows (the corpus is byte-identical).
- Tree: `ef421c0bdec15c0b580fe2d08f43229851edd1c8` before this entry; base `b8c81461f`
- Baseline-only: not measured (no full check, §9.2)
- Mutations (hand-applied, 18): 17 killed.
  - "has an emission everywhere, and the name holds the carrier" or the Lean test kills: landing never; `isArray` excluded; names never; a named read never tested; a named read taken at a kind too; any variable is the carrier; no element; no member; the `let` initialiser as recorded; the local as declared; the model run's name as declared.
  - "a use at the narrowed type keeps its refusal" kills: landing at any type; `instanceof` included; a mutable `let` too; the call not refused.
  - "has an emission everywhere, and the read binds nothing" (`unknown-element-nil-test`) kills: an element at a kind too.
  - "the left operand of `??` …" kills: landing with an override too.
  - Three of these survived the first run and got rows (the override, the named read at a kind, any variable). The 18th, a landing type that is an alias of `unknown` not followed, survived: the front end records the resolved type, so the look-up was removed.
- Regenerated artifacts: unchanged
- Hub: `packages/translate/src/expr.ts` shared 1/2, no co-holder on `main`
- Flakes: none
- Evidence: the commits of this branch
- Deviations: 1. touches amended on `main` with `stmt.ts`, `model-run.ts` (the declaration of the name) and `unknown-element-names/unchecked/input.ts` (a pin of the old refusal). 2. `packages/translate` suite not run and unticked (§9.2).
- Open: T-P6-202 filed: `const x = xs[0]; if (Array.isArray(x)) return x.length` stays refused, because the front end records the last read at `{}`; `listed` of the new `refused.ts` pins it.
- Next: the reviewer runs the `packages/translate` suite and the static steps of §9.2 rule 3.

### 2026-12-25T09:40Z · wf169-rev-T-P6-198 · review → done
- Verdict: **approved**, merged under §9.2.
- Diff: inside `touches` on `main` (`check-plan --touches-diff T-P6-198` → 0); no tracker edit. The three deviations are accepted: `stmt.ts` and `model-run.ts` hold the declaration of the name, and the mutants below show both are needed.
- Acceptance, re-run:
  - the three named test files → exit 0, 16 passed
  - `gen-corpus-lean --check` → exit 0, 158 files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 283 files, 4060 passed (record 5d997111fcd33240), on base `b8c81461f`
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Mutations (own, 18): 18 killed. Model run at the recorded type; initialiser as recorded; local as declared; mutable `let` too; a name taken at a kind too; names dropped; an undeclared name is the carrier; override dropped; landing at any type; no landing; call guard off; `instanceof` included; `isArray` excluded; left and right operand of a nil test as recorded; no tuple member; and the site look-up of a taken element (two mutants, killed by `taken-nilable-elements`).
- Probes (throwaway fixture, about 70 functions: names in closures, loops, `switch (typeof)`, `try`, shadowing, generic, rest and optional parameters, aliases of `unknown`, false type predicates over `T | null` and `T | undefined`): 64 constants `#guard`ed in real Lean against Node, no difference; a false claim is `TSL-E502`, every other shape is a loud refusal, and no accepted function was ill-typed.
- Still refused, loud, not a finding: a read that lands inside an object literal, a tuple literal or a ternary (`box({ v: xs[0] })`, `pair([xs[0], x])`, `show(b ? xs[0] : x)`), `TSL-E500`: the place has the literal's recorded type, not `unknown`. The object literal over a parameter typed `unknown` is refused too (`TSL-E305`).
- Gate: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-loop-examples --check`, `tsl-census --corpus generality --check` → 0; steps `71-census-freshness`, `74-corpus-lean`, `75-lake-corpus` → 0; the static steps of §9.2 rule 3 → 3 (their pass); source guards → 0, 259 passed; the eight named cross-package files → 0, 312 passed.
- Rebase: `main` moved during the suite (T-P6-193: four test files, none in `packages/translate`). After it: typecheck, hygiene, corpus `--check`, census, static steps, the task's tests, `vitest-projects` and `heavy-queue` → 0. R4: no regenerated artifact listed or changed.
- Hub: `packages/translate/src/expr.ts`: no conflict on the rebase
- Baseline-only: not measured (no full check, §9.2). Flakes: none.
