---
id: T-BLT-13
title: "Bracket indexing `xs[i]` / `s[i]` gets its own semantics (negative, fractional, NaN, out-of-range are `undefined`), no longer `.at()`'s"
phase: BLT
lane: translate
status: review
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

### 2026-10-04T23:40Z · impl-T-BLT-13 · claimed → review
- Did: (1) `packages/translate/src/expr.ts#emitIndex` selects `TsLean.Array.getIndex` / `TsLean.JsString.get` (pure `Option`); no bind is emitted for the read, the operands keep their bindings; the `unwrap` flag, `isOptionType`/`isNilType` and the `NARROW_FAIL` unwrap are kept (`(getIndex xs i).getDM …`). Optional chain: with a pure index it is `Option.bind recv (fun present => getIndex present i)`; with an index that has bindings the `match` form stays (index evaluated only on a present receiver, T-BLT-10). `isMonadic(index)` is now `isMonadic(arr) || isMonadic(index) || (the node is not option/nil typed, i.e. the `getDM` narrowing can fail)`. `stmt.ts`: comment only (the `keepsOption` `let x := getIndex …` now has no intermediate bind). (2) Lean: `Array.getIndex_neg`, `getIndex_nonInt`, `getIndex_ge`, `getIndex_eq_atIndex_nonneg` in `lean/TsLean/Array.lean`; `JsString.get_neg`, `get_nonInt`, `get_ge`, `get_eq_atIdx_nonneg` in `String.lean`; `atIndex`/`atIdx` and `GridArray.lean` untouched. `lean/TsLean/Tests/IndexSemantics.lean` (imported from `Tests.lean`): 36 `#guard` rows (arrays, strings, the differential rows `getIndex xs (-1) = none` vs `atIndex xs (-1) = some last`, NaN, frac, coincidence for non-negative) plus 7 `example`s instantiating the theorems. (3) `packages/translate/test/index-semantics.test.ts` + `fixtures/index-semantics/{input.ts,tsconfig.json,unchecked/}`: 3 tests. Fixture 1 (`noUncheckedIndexedAccess`): `at1`/`strAt` over 10 indexes x (2 arrays / 3 strings), `last`/`strLast` (literal `[-1]`), `orZero`, `narrowed`, `optArrAt`, `optArr`, `chainNeg`/`chainZero`/`chainStr`, `computed` (`xs[xs.length - 1 - k]`), 150+ guards from fresh Node runs. Fixture `unchecked/` (no `noUncheckedIndexedAccess`, the only config where the node type is `T` and the `unwrap`/`keepsOption` paths run): `plainAt`, `plainStr`, `plainNarrowed`, `plainStrNarrowed`, `bang`. Control test. `vitest.config.ts`: test added to SPAWNING_TESTS. (4) Consequences of the new emission, all regenerated (D-11 order): TSIR goldens unchanged (48 byte-identical); Lean corpus: `FieldPathProject`, `FieldPathShape` (+ its sourcemap), `SimplifyPolicy` (the 5 `atIndex` sites become `getIndex`, fresh-name counters shift); digest. Three proof files followed the corpus: `proof/TsLeanProofs/FieldPathProject.lean` (`atIndex_zero` -> `getIndex_zero`), `FieldPathShape.lean` (`cb`, `hat`, `atIndex_last` -> `getIndex_last`, the `shapeOf_reach` binder pattern), `SimplifyPolicy.lean` (simp set, comments). `scripts/drt-mutation.mjs`: the two `EQUIVALENT` entries for `simplify:const-1:1` and `:3` are removed (their argument was this bug: "atIndex counts a negative index from the end"; now `flattened[-1]` is `none`, the narrowing fails the model, and the harness reports them outside-only).
- Reproduction on `main` (before): `last [1,2,3]` with `xs[-1]` evaluates in Lean to `some (some 3)` (guard `v = none` fails: `error: Expression match ExceptT.run (last [JsNum.int 1, JsNum.int 2, JsNum.int 3]) … did not evaluate to true`), Node `undefined`. Pre-change `expr.ts` run of the new test: exit 1, 35 failing guards (every negative/NaN/frac row for arrays and strings, `strLast`, chain rows, `computed` with k > length).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/index-semantics.test.ts` exit 0, 3 passed
  - headline row fails on pre-change `expr.ts`: exit 1 (above); control test (a guard asserting the last element for `xs[-1]`) rejected by the probe, in the same file
  - `rg -n "atIndex|atIdx" packages/translate/src` -> only comments in `expr.ts` (emitIndex doc, isMonadic comment); no emission
  - `~/.elan/bin/lake build TsLean TsLeanCorpus TsLeanProofs` exit 0 (104 jobs); `lake build TsLean.Tests.IndexSemantics` exit 0; `rg -n "sorry" lean/TsLean/Array.lean lean/TsLean/String.lean lean/TsLean/Tests/IndexSemantics.lean` no match; `node scripts/check-lean-axioms.mjs TsLean` exit 0
  - `pnpm exec vitest run packages/translate` exit 0 except the two `sourcemap.test.ts` rows that were the stale corpus (before regeneration: 51 files passed, 448 tests, 2 failed); after regeneration they and `pnpm check` pass
  - `git diff --stat main...HEAD`: goldens unchanged; `lean/TsLeanCorpus/` and the digest changed only through their generators (below)
  - `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (280 tasks); `node .tasks/tracker.mjs` exit 1 only because TRACKER.md is regenerated on main at merge (the branch flips the task status; T-BLT-10 precedent); `gen-corpus-lean --check` 0 (129), `gen-tsir-goldens --check` 0 (48), `gen-lean-grids --check` 0, `gen-lean-tokens --check` 0
  - `pnpm check` exit 0 ("run-check: all steps passed"), exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential; a 4th matching line is the control test's title). Run required: `vitest.config.ts` and `scripts/drt-mutation.mjs` changed.
- Tree: `835a97ccc7e6a3f0cf50a46a130d1072ddc1926b` (commit 5917e3da, base 64164190; main has since moved to b6d492d3, rebase is the reviewer's step 5)
- Baseline-only: yes
- Probes (mutations of `expr.ts` / `Array.lean`, each against `index-semantics.test.ts` or `lake build`): M1 `atIndex` for arrays KILLED (exit 1, 2 tests fail, ill-typed + wrong rows); M2 `atIdx` for strings KILLED (exit 1, 2 tests); M3 (arrays `getIndex`, strings `atIdx`) is the same edit as M2 under the new emission, KILLED; M4 `NaN` as index 0 in `canonicalIndex?` KILLED (`getIndex_nonInt` fails to prove, `lake build` exit 1; the `.nan` guard would also fail); M5 keepsOption path binds a monadic read KILLED by the `unchecked/` narrowed rows (Lean type error; SURVIVED first against fixture 1 alone, because with `noUncheckedIndexedAccess` the node type is already `option` and the path never runs, which is why the `unchecked/` fixture exists); M6 chain row through the `.at` model KILLED (1 test, 27 errors); M7 `getIndex_neg` weakened to `k < -1` KILLED (`IndexSemantics.lean:74` `example … := getIndex_neg xs (by decide)` for `-1`, `decide` fails). 7/7 killed, 0 survivors. `expr.ts` and `Array.lean` restored (diff against saved copy empty).
- Audit table (`rg -n "atIndex|atIdx|getIndex|JsString.get\b" packages lean/TsLean proof scripts`):
  | site | construct | function | status |
  |---|---|---|---|
  | `translate/src/expr.ts#emitIndex` | bracket | `Array.getIndex` / `JsString.get` | fixed here |
  | `translate/src/stmt.ts:312` keepsOption | bracket | `emitIndex(...,false)` | ok (pure `let x := …`) |
  | `translate/src/stmt.ts:110,128` index Place | `xs[i] = v` | none, refused TSL-E500 | ok, out of scope, unchanged |
  | `translate/src/scoped-names.ts:182,205` | renaming only | none | ok |
  | `smt/src/encode.ts:1091` | bracket | `0 <= payload` | already agreed |
  | `packages/drt` | no index lowering | none | ok |
  | `lean/TsLeanCorpus/Apps/{SimplifyPolicy,FieldPathShape,FieldPathProject}.lean` | bracket (generated) | were `atIndex` | regenerated to `getIndex` |
  | `proof/TsLeanProofs/{FieldPathProject,FieldPathShape,SimplifyPolicy}.lean` | proofs about the corpus above | `atIndex_zero`/`atIndex_last` | rewritten to `getIndex_zero`/`getIndex_last`, still PROVEN |
  | `scripts/drt-mutation.mjs` EQUIVALENT | argued `atIndex` equivalence | | two entries removed (wrong after the fix) |
  | `scripts/grids/{array,string}.mjs`, `GridArray/GridString.lean` | grids of both functions | both | unchanged |
  | `packages/translate/test/{literal-node-text,name-capture,optional-length}.test.ts` | comment / `not.toContain` / comment | | no assertion pins `atIndex` as emission; the optional-length string-index comment updated by nothing (still true: the string row now uses `JsString.get`; the comment text is stale, harmless) |
  | `front/src/{tsapi,lower/call-flows}.ts`, `throws` fixture | `getIndexInfosOfType` / a variable named `atIndexExpr` | | unrelated |
- Corpus / qadi: census `cmp`: `node scripts/tsl-census.mjs` on this branch vs a clean main worktree (b6d492d3, `../qadi` read-only) `.reports/tsl/census/qadi.json` byte-identical (front end untouched). Both differ from the committed qadi.json by 46/53 lines (the ../qadi checkout moved since it was committed; independent of this task; I restored the committed file, not part of the diff). Corpus: no corpus index is negative, so the only semantic effect is the empty-list case `segments[segments.length - 1]` (still `none`, then the existing `getDM` narrowing). Digest claims part (`verdict`, `steps`, `summary`, `register`): unchanged; `theorems`: two keys renamed (`FieldPathProject.atIndex_zero` -> `getIndex_zero`, `FieldPathShape.atIndex_last` -> `getIndex_last`, both PROVEN, 586/586); `corpusLean.bytes/sha256` changed (1088426 -> 1088425).
- Regenerated artifacts: changed through generators in D-11 order: `gen-tsir-goldens` (unchanged), `gen-corpus-lean` (3 files + 1 sourcemap), `ts-lean verify --gate --digest` (above). DRT: the full `drt-mutation.mjs` run (290 mutants, about 6 h at the load of 28) was started and stopped by me (killed my own pid) as too long; instead `node scripts/drt-mutation.mjs --only apps/field-path-shape.ts --only apps/field-path-project.ts --only apps/simplify-policy.ts` (68 mutants) against the committed `.reports/tsl/drt/mutation.json`: 68/68 same ids, 38 killed (same), the only status changes are `simplify:const-1:1` and `:3` survived(equivalent) -> outside-only; score 100 %. `.reports/tsl/drt/mutation.json` is NOT regenerated (it was already stale against main's corpus since T-P2-55 changed the corpus after 6a0ddbfe, and no gate reads it); see Open 1.
- Flakes: none. Load average 24 to 28 during the runs.
- Evidence: this entry; commit 5917e3da.
- Deviations: (1) `touches` extended with `lean/TsLeanCorpus/**`, the digest, the three `proof/TsLeanProofs` files, `scripts/drt-mutation.mjs`, `vitest.config.ts` (all forced by the new emission; the proofs were about `atIndex` and would not build). Accepted. (2) `xs[i]!` under `noUncheckedIndexedAccess` still emits ill-typed Lean (the `assumeCast` carries the `Option`; the non-null unwrap is T-FLOW-05, listed Out of scope and in that task's goal); the `!` form is tested under the `unchecked/` config where it elaborates. (3) Full `drt-mutation.mjs` regeneration not done (above).
- Open: (1) `.reports/tsl/drt/mutation.json` and its `original`/`line` fields are stale against the corpus (pre-existing since T-P2-55, now two more modules); a task to regenerate it (about 6 h at jobs 3) and ideally a staleness gate; I could not file the task file (TRACKER is edited on main), the orchestrator should file it. (2) T-FLOW-05 must cover `xs[i]!` with `noUncheckedIndexedAccess` (the index node is typed `T | undefined`, the `assumeCast` to `T` must `getDM`); this task's fixture documents the working configuration. (3) `a[xs[0]!]` and `(W | undefined)[]` with `xs[i]?.a` from T-BLT-10's review are unchanged here (T-FLOW-05 / T-BLT-15).
- Next: T-BLT-14 (`.at()`) may use `Array.atIndex` / `JsString.atIdx` as they are; `getIndex_eq_atIndex_nonneg` states where the two agree. T-FLOW-05 rebases over `emitIndex` (now pure; the narrowing bind is `idx_some`).

### 2026-10-05T00:05Z · rev-T-BLT-13 · review → done (approved)
- Verdict: APPROVED. Reviewed commits fcf10e6f..e53d72f3 (rebased onto main b6d492d3; the only main commits since the claim were T-PIPE-08 test and plan files, no overlap).
- Semantics read against real JS: `getIndex` (`canonicalIndex?`: only `.int k` with `0 <= k < len`) and `JsString.get` (same test on UTF-16 `units`, one-unit result) match `xs[i]` / `s[i]` for negative, fractional, NaN, +-Infinity, -0 (the front/Lean numeral is `int 0`, and `xs[-0]` is `xs[0]`), 2^53, 4294967295, and non-BMP strings (code-unit indexing, `"a\u{1F600}b"` in the fixture). The model has no array holes. The four theorems per type are the exact statements asked for, non-vacuous (the `decide`/`omega` instances in IndexSemantics.lean exercise them; M7 and two further weakenings are killed).
- Proof files: old `atIndex_zero` / `atIndex_last` were equalities in `JsResult` (`= pure ...`); the new `getIndex_zero` / `getIndex_last` state the same fact for the pure `Option` function, so they are at least as strong; every other theorem statement is unchanged (diff shows only the `shapeOf_reach` binder pattern, one fewer bind, and simp sets). Digest: `pnpm ts-lean verify --gate --digest` regenerated byte-identical to the committed digest (`cmp` 0); versus main the claims part differs by exactly the two renamed theorem keys (still PROVEN), 586/586 PROVEN, verdict/steps/summary/register unchanged; only `report.bytes/sha256` moved (1088426 -> 1088425).
- `getDM` narrowing: unchanged semantics. When the node type is `T` (no `noUncheckedIndexedAccess`) and the read is `none`, the model fails `unsupported` (a sound refusal, never a value); the `keepsOption` path keeps the option. Same behaviour as before for in-range indexes. `isMonadic(index)` is only consumed by `expr.test.ts` (no `src` caller), so the flag change cannot mis-bracket a caller; mutation O3 (drop the narrowing term) is killed by `expr.test.ts`.
- Optional chains: pure index -> `Option.bind recv (fun present => getIndex present i)`; index with bindings -> the `match` form, the index bindings only in the `some` arm (index evaluated only on a present receiver). Probed for `xs?.[i + 1]`, `xs?.[idx(i)]`, `s?.[i]`, `xss[i]?.[j]`.
- Acceptance re-run on the branch (real exit codes): `lake build TsLean TsLeanCorpus TsLeanProofs` 0 (104 jobs); `lake build TsLean.Tests.IndexSemantics` 0; `check-lean-axioms.mjs TsLean|TsLeanCorpus|TsLeanProofs` 0 each; `rg sorry` on the touched Lean files: no match (4 hits in untouched proof stubs are comments); `gen-corpus-lean|gen-tsir-goldens|gen-lean-grids|gen-lean-tokens|gen-loop-examples --check` 0 each; `ts-lean verify --gate --digest` 0 (586/586); `vitest index-semantics.test.ts` 0 (3 passed); `typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (280 tasks); `.tasks/tracker.mjs` 1 only for the stale TRACKER.md (regenerated on main at merge).
- Original bug reproduced: the new test against main's `expr.ts`/`stmt.ts`: exit 1, 2 of 3 tests fail, `last [1,2,3]` (`xs[-1]`) does not evaluate to `none` (Lean returns the last element); restored.
- Mutations (all against `index-semantics.test.ts` or `lake build TsLean.Tests.IndexSemantics`): M1 KILLED; M2 (=M3) KILLED; M4 KILLED (`getIndex_nonInt` unsolved); M5 KILLED (only by the `unchecked/` fixture); M6 KILLED; M7 KILLED (`decide` at IndexSemantics.lean:74). Own: O1 drop `idx.bindings` in the unchained read KILLED; O2 drop `idx.bindings` in the chained `match` arm KILLED; O3 `isMonadic` without the narrowing term KILLED (expr.test.ts); O5 `0 <= k` -> `0 < k` KILLED; O6 `k < len` -> `k <= len` KILLED (by theorems; behaviourally equivalent because `xs[k]?` is `none`); O7 `JsString.get` `n < size` -> `n <= size` KILLED; O8 `JsString.get .frac` reads unit 0 KILLED; O9 `get_neg` weakened KILLED; O10 `getIndex` reads from the end KILLED. **Survivor O4**: swap the evaluation order of `arr.bindings` and `idx.bindings` in the unchained read SURVIVES the whole `packages/translate` suite (52 files, 450 tests). Not introduced here: main emitted the same order and no test pinned it either. Non-blocking; a follow-up pin (two failing operands) belongs with T-FLOW-05 or a test-hardening task.
- Extra Node-vs-Lean probes (throwaway fixture, removed): nested `xss[i]?.[j]`, `mk(xs)[i]`, `xs[idx(i)]`, `xs[i + 1]`, chained forms, `s[i + 1]`, `s?.[i]`, `xs[xs.length - 1]` on empty, `viaConst`, `xs[i] !== undefined`, `o.a[i]`, over 16 indexes (incl. -0, 2^53, 4294967295, 0.5): no wrong value. The only non-`ok` rows are arithmetic model failures on the index operand (`i + 1` with a fractional or 2^53 `i`), not index defects. Pre-existing and out of scope: `xs[i] ?? xs[j]` elaborates ill-typed (compile error, not a silent value) on both main and this branch (nested option, T-BLT-15 class).
- Census: `node scripts/tsl-census.mjs` on a clean main worktree (b6d492d3) and on this branch: `.reports/tsl/census/qadi.json` byte-identical (`cmp` 0; `../qadi` read-only). DRT: `ts-lean drt --profile pr` exit 0, `pr.json` identical to the committed one; `--profile nightly` exit 0 (1000070 cases), `nightly.json` and `divergences.json` identical (`cmp` 0).
- Ruling, `scripts/drt-mutation.mjs`: removing the two `EQUIVALENT` entries is correct (their argument was this bug; keeping them would be a false equivalence claim). Verified: `drt-mutation.mjs --only simplify:const-1` exit 0; `:1` and `:3` are now `outside-only` (the mutated `flattened[-1]` fails the model while the original returns a value), score 100 %, not a survivor. Ruling, `.reports/tsl/drt/mutation.json` not regenerated: acceptable here (nothing gates it; it was already stale since T-OUT-01 / T-P2-55). T-RUN-07 (filed on branch tsl/T-RUN-01, not yet on main) says "stale since T-OUT-01" and depends only on T-RUN-01. Its description needs updating: add `T-BLT-13` to `depends_on` (or at least `relates`) so the regeneration runs after this merge, and in "Why" note that this task also moves the corpus text/hash of FieldPathProject, FieldPathShape and SimplifyPolicy and turns `simplify:const-1:1` / `:3` from `survived (equivalent)` into `outside-only` (equivalent 8 -> 6, outside-only +2, score still 100 %).
- Full gate on the rebased tree: `pnpm check` exit 1, all 86 non-vitest steps ok; vitest: 6888 tests, exactly 3 KNOWN-FAILURE (evaluate-decision differential) plus 2 timeouts at the 5000 ms default in `features/idempotent_payment.steps.test.ts` (7.2 s and 6.6 s, machine load average 20 to 22 from other agents). Rule 10: re-run alone `pnpm exec vitest run features/idempotent_payment.steps.test.ts` exit 0, 7 passed (load average 22). Unrelated to indexing. Baseline-only: yes (explained load timeouts, passes alone).
- Notes for later: `isMonadic`'s doc comment at the top of expr.ts still lists `index` among the monadic forms (comment only); the stale `optional-length.test.ts` comment about `atIndex`. Both harmless.
