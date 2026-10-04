---
id: T-BLT-13
title: "Bracket indexing `xs[i]` / `s[i]` gets its own semantics (negative, fractional, NaN, out-of-range are `undefined`), no longer `.at()`'s"
phase: BLT
lane: translate
status: in-progress
owner: impl-T-BLT-13
claimed_at: 2026-10-04T21:03Z
size: M
priority: critical-path
depends_on: [T-BLT-10]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/fixtures/index-semantics/**"
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/String.lean"
  - "lean/TsLean/Tests.lean"
  - "lean/TsLean/Tests/IndexSemantics.lean"
  - "lean/TsLean/Tests/GridArray.lean"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - "proof/TsLeanProofs/FieldPathShape.lean"
  - "proof/TsLeanProofs/SimplifyPolicy.lean"
  - "scripts/drt-mutation.mjs"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.15]
fulfils: []
relates: [T-BLT-10, T-BLT-12, T-BLT-14, T-BLT-15, T-FLOW-05, T-PS-17]
---

# T-BLT-13 — Bracket indexing is not `.at()`

> **Filed 2026-10-04 under PROTOCOL §6.5** from the T-BLT-10 reviewer's report (a pre-existing problem, identical on `main`). Priority `critical-path` (soundness): a program that extracts without a diagnostic returns a different value from Node. Not folded into T-BLT-10 (a `.length` task) or T-BLT-12 (a call-lowering task): the fix is in `emitIndex` and the Lean index functions, and it must land before the translator column (T-FLOW-05 and later) builds on `emitIndex`.

## Goal
Every source construct has its own semantics, and the bracket construct is exact:
- `xs[i]` and `s[i]` (the `index` node): an exact integer `i` with `0 <= i < length` reads the element; a **negative** integer, a fractional number, `NaN`, `+-Infinity` and any out-of-range integer give `undefined` (`none`), never an error and never the last element. This holds equally under an optional chain (`xs?.[-1]`, `o?.a[-1]`).
- `.at(i)` keeps `Array.prototype.at` / `String.prototype.at` semantics (negative counts from the end). That is `TsLean.Array.atIndex` / `TsLean.JsString.atIdx`; the call is T-BLT-14's, and this task leaves both Lean functions and their grid rows untouched.

## Why
`emitIndex` (`packages/translate/src/expr.ts:1118`) lowers the `index` node to `TsLean.Array.atIndex` (arrays) or `TsLean.JsString.atIdx` (strings). Both are the `.at()` models: `atIndex xs (.int (-1))` is the last element. So `xs[-1]`, `xs[-k]` and `o?.a[-1]` return an element in Lean where JavaScript's bracket access with a negative number is a property lookup of the string `"-1"`, i.e. `undefined`. Verified by reading the code:
- `lean/TsLean/Array.lean:47` already defines the correct bracket function `getIndex` ("JS `a[i]` (§3): `some` element, `none` for a non-int, negative, or out-of-range index"), with grid rows (`GridArray.lean`: 18 `getIndex` rows) and the spec text of 014 §3; `lean/TsLean/String.lean:375` defines `JsString.get` for `s[i]` (spec 012 §4: "`s[1.5]`, `s[-1]`, `s[NaN]`, `s[Infinity]` are `undefined`"). **No translator code calls either.** The correct function exists and is tested; the translator picked the wrong one.
- `atIndex` also differs on `NaN` (reads element 0) and on a fractional index (fails `nonIntegral`); bracket gives `undefined` for both. The SMT encoder already treats a negative index as out of bounds (`packages/smt/src/encode.ts:1099`, `(<= 0 payload)`), so the encoder agrees with Node and the translator disagrees with both.
- The front end does not mix the constructs: `.at(i)` is a call, `xs[i]` is `lowerElementAccess` -> `{ k: "index" }` (`front/src/lower/expr.ts:342`). So no front change is needed; the wrong choice is the translator's `fn` selection alone. (`.at()` itself has no lowering row anywhere today; T-BLT-14.)

Second-order effect to audit: `getIndex`/`JsString.get` are pure (`Option`), `atIndex`/`atIdx` are `JsResult` (they can fail with `nonIntegral`). The emission uses `bindMonadic`; switching to the pure functions changes `isMonadic` for the `index` case (`expr.ts:217` lists `index` as monadic) and the bindings that `emitIndex` builds.

## Findings addressed
- **C03.15** (new, `.tasks/FINDINGS.md`): the bracket-index half, closed in full (the `.at()` half is T-BLT-14).

## Decision
- **D-03 (one row per built-in, the Lean library owns the semantics):** the choice between the two Lean functions is made by the source construct, and the Lean function names are the ones in the library tables of specs 014 §3 / 012 §4. No new semantics are invented; this task re-points an existing call. D-03 is not re-decided.

## Read first
- `packages/translate/src/expr.ts`: `emitIndex` (the `fn` selection), `isMonadic` (`case "index"`), `bindMonadic`, `NARROW_FAIL`, and the `index` case in `emitExpr` (calls `emitIndex(expr, ctx, true)`).
- `packages/translate/src/stmt.ts`: the `keepsOption` `let` (`:312`), which calls `emitIndex(..., false)`; and the `index` place handling (`:110`, `:128`; assignment to `xs[i]`, out of scope here but audited).
- `lean/TsLean/Array.lean` (`canonicalIndex?`, `getIndex`, `atIndex`), `lean/TsLean/String.lean` (`get`, `atIdx`), `lean/TsLean/Tests/GridArray.lean` (the `getIndex` and `atIndex` grids).
- `spec/components/014-jsarray-semantics.md` §3, `spec/components/012-jsstring-semantics.md` §4.
- `packages/smt/src/encode.ts:1091-1110` (the index read: the reference semantics the translator must now agree with).
- `.tasks/epics/BLT/tasks/T-BLT-10-optional-chain-length.md` and `T-BLT-12-*.md` (chain receivers whose receiver is an `index` node).

## Deliverables
1. **`packages/translate/src/expr.ts#emitIndex`:** select `TsLean.Array.getIndex` for arrays and `TsLean.JsString.get` for strings. The bindings, the `unwrap` flag, `isOptionType`/`isNilType` handling and the `NARROW_FAIL` unwrap are preserved. Because both are pure, no monadic bind is emitted for the read (the argument expressions keep their own bindings); `isMonadic`'s `index` entry is corrected to match (an `index` whose operands are pure is pure), and the one place that assumed `index` is monadic is re-checked.
2. **`packages/translate/src/stmt.ts`:** the `keepsOption` path keeps working with the pure read (same Lean type: `Option T`).
3. **Lean-side guard and lemma rows** (`lean/TsLean/Tests/IndexSemantics.lean`, imported from `lean/TsLean/Tests.lean`): `#guard` rows pin the split for arrays and strings:
   - `getIndex [10,20,30] (.int (-1)) = none`, `.int (-3)`, `.nan`, `.frac`, `.posInf`, `.negInf`, `.int 3`, `.int 0`, empty list;
   - the same rows for `JsString.get`;
   - a **differential row** that fixes the two constructs apart: for a non-empty list, `getIndex xs (.int (-1)) = none` while `atIndex xs (.int (-1)) = pure (some last)`;
   - theorems in `lean/TsLean/Array.lean` (and `String.lean`): `getIndex_neg : k < 0 -> getIndex xs (.int k) = none`, `getIndex_nonInt : i is nan, frac or an infinity -> getIndex xs i = none`, `getIndex_ge : xs.length <= k -> getIndex xs (.int k) = none`, and the agreement lemma `getIndex_eq_atIndex_nonneg : 0 <= k -> atIndex xs (.int k) = pure (getIndex xs (.int k))`, which states exactly where the two constructs coincide (non-negative integers) and so what the translator may never exploit for a negative one.
4. **`packages/translate/test/index-semantics.test.ts` and `fixtures/index-semantics/`:** the Node-vs-Lean differential test (Interface).
5. **`lean/TsLean/Tests/GridArray.lean`:** no change to any existing row. If its header count comment needs updating because rows are added there instead of in the new file, the count is updated; prefer the new file.

## Interface
```ts
// packages/translate/src/expr.ts (emitIndex signature unchanged)
// Invariants:
//  - index node on an array  -> TsLean.Array.getIndex   (pure Option)
//  - index node on a string  -> TsLean.JsString.get     (pure Option)
//  - TsLean.Array.atIndex / TsLean.JsString.atIdx are never emitted for an `index` node
//  - negative / fractional / NaN / infinite / out-of-range index => none (undefined)
```
Tests (`index-semantics.test.ts`, Lean-compiled through `lean()` from `support/lean-probe.ts`; every Node value computed fresh by importing the fixture):
- `at1(xs: number[], i: number): number | undefined` = `xs[i]` over `i` in `{0, 1, 2, 3, -1, -3, 1.5, NaN, Infinity, -Infinity}` and an empty array.
- `last(xs: number[]): number | undefined` = `xs[-1]` (a literal negative index), a non-empty array: Node `undefined`, Lean `none`. This is the headline regression: it must fail on the pre-change `expr.ts` (Lean returns the last element).
- `strAt(s: string, i: number)` = `s[i]` over the same index set.
- Narrowed forms: `xs[i] ?? 0`, `const x = xs[i]; if (x === undefined) ...` (the `keepsOption` path), and `xs[i]!` over an in-range index.
- Optional chain: `get(o: { readonly a: number[] } | undefined)` = `o?.a[-1]` and `o?.a[0]`; `xs?.[-1]` on an optional array.
- A computed negative: `xs[xs.length - 1 - k]` with `k` larger than the length.
- The Lean-side control: the probe rejects a guard that asserts the last element for `xs[-1]`.
- `lean/TsLean/Tests/IndexSemantics.lean` rows above, run by `lake build`.

## Instructions
1. Reproduce on `main`: `xs[-1]` for `xs = [1,2,3]` is `some 3` in Lean and `undefined` in Node (record the first output in the handoff). Write the fixture, the test and the Lean rows first; the `-1` rows must fail.
2. Switch the two function names; fix `isMonadic` and the bindings; make the Lean rows and theorems pass (`lake build`).
3. Audit every other consumer of `atIndex`/`atIdx`/`getIndex`/`JsString.get` (`rg -n "atIndex|atIdx|getIndex|JsString.get\b" packages lean/TsLean`), the `index` Place cases in `stmt.ts` (`xs[i] = v` out of range), `scoped-names.ts` and `packages/drt`; record the table in the handoff (site, which construct, which function, ok or follow-up filed).
4. Probe the committed corpus for `index` nodes with a possibly negative index; record the result. If the corpus or goldens move, regenerate with the D-11 generators in order (TSIR goldens, Lean corpus, digest) and justify every digest claims-part change in the handoff.
5. Run `pnpm exec vitest run packages/translate`, `lake build` for the touched Lean files, and `pnpm check`. Regenerate the trackers.

## Tests replaced (deleted / moved)
- **New at the interface:** `index-semantics.test.ts` (Node vs Lean), `Tests/IndexSemantics.lean` (library rows).
- **Deleted:** none expected. If an existing translate test or fixture pins `TsLean.Array.atIndex` / `TsLean.JsString.atIdx` as the emission for an `index` node (`rg -n "atIndex|atIdx" packages/translate/test`), it is rewritten to pin `getIndex` / `get` and listed in the handoff; no assertion is loosened.
- **Kept unchanged (regression guards):** the `atIndex`/`atIdx` grid rows and all of `GridArray.lean`, `array-index-callbacks`, `array-sort`, `loops.test.ts`, `optional-length.test.ts`, the SMT encoder tests, goldens and corpus freshness gates.

## Acceptance criteria
- [ ] `pnpm exec vitest run packages/translate/test/index-semantics.test.ts` -> passes; every row's `#guard` agrees with the Node value, including `xs[-1]` (`undefined`).
- [ ] The headline row fails on the pre-change `expr.ts` (Lean yields the last element), control recorded in the handoff.
- [ ] `rg -n "atIndex|atIdx" packages/translate/src` -> no match in `emitIndex` (a match elsewhere only for T-BLT-14's `.at()` row, listed in the handoff).
- [ ] `lake build` exits 0 with `Tests/IndexSemantics.lean` imported; the four theorems are proved, not `sorry` (`rg -n "sorry" lean/TsLean/Array.lean lean/TsLean/String.lean lean/TsLean/Tests/IndexSemantics.lean` -> no match).
- [ ] Mutation expectations, each recorded with KILLED or SURVIVED and a reason for any survivor: (M1) restore `atIndex` in `emitIndex` KILLED by the `xs[-1]` row; (M2) restore `atIdx` for strings KILLED by the string `-1` row; (M3) use `getIndex` for arrays but `atIdx` for strings KILLED by the string rows; (M4) treat `NaN` as index 0 (as `atIndex` does) KILLED by the `NaN` row and by the Lean `getIndex_nonInt` theorem; (M5) drop the `keepsOption` path's pure read (bind a monadic read) KILLED by the narrowed-form rows (Lean type error); (M6) lower the optional-chain `o?.a[-1]` through the `.at` row KILLED by the chain row; (M7) weaken `getIndex_neg` to `k < -1` (a Lean-side mutant) KILLED by the `.int (-1)` guard.
- [ ] `pnpm exec vitest run packages/translate` exits 0 and `git diff --stat` shows no change under `fixtures/golden/`, `lean/TsLeanCorpus/`, `packages/cli/test/golden/`, or every change is the output of its generator with the D-11 justification.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **Do not edit `atIndex`/`atIdx`.** They are right for `.at()`; making them bracket-correct would make `.at(-1)` wrong. The fix is to stop calling them for `index`.
- **Pure vs monadic.** `getIndex` is `Option`, not `JsResult`. Leaving `bindMonadic` in place produces a `let x <- <pure term>` that does not elaborate; leaving `isMonadic(index) = true` mis-brackets callers. Check both.
- **The frac index.** `atIndex` failed `nonIntegral` on `xs[1.5]`; the bracket answer is `undefined`. This turns a model failure into a defined value (a sound strengthening); the SMT encoder already agrees.
- **`noUncheckedIndexedAccess` typing.** The front types `xs[i]` as `T | undefined` in some contexts and `T` in others (`unwrap` branch); keep both branches, and do not special-case the negative literal at the type level.
- **Shared file.** `translate/src/expr.ts` and `stmt.ts` are ordered by `depends_on`. This task is after T-BLT-10 (merged first) and before T-FLOW-05, T-BLT-12 and T-BLT-14; keep `emitIndex` edits minimal so those rebase cleanly.

## Out of scope
- The `.at()` call (T-BLT-14), the nested-option flattening of `Option (Option W)` from an index into `(W | undefined)[]` (T-BLT-15), and the non-null assertion lowering (T-FLOW-05).
- Assignment through an index place (`xs[i] = v`, `xs[i] += v`) and `delete xs[i]`: audited and recorded, not changed here; a gap found is filed under PROTOCOL §6.5.
- Changing the Lean `atIndex`/`atIdx` semantics or the SMT encoder (already right).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
