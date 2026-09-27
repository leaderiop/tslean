---
id: T-P1-07
title: "Array built-ins with spec and monotonicity lemmas"
phase: P1
lane: lean
status: review
owner: omp-lean-p1-07
claimed_at: 2026-09-27T02:21:00Z
size: L
priority: normal
depends_on: [T-P1-04]
human_gate: null
touches:
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/Tests/GridArray.lean"
  - "lean/TsLean/Tests.lean"
  - "lean/TsLean/Tests/Array.lean"
  - "scripts/grids/array.mjs"
  - "scripts/gen-lean-grids.mjs"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "lean/TsLean.lean"
kpis: [TSL-S7]
adrs: [ADR-EL-009, ADR-EL-012]
evidence: []
ccr: CCR-EL-104
---

# T-P1-07 — Array built-ins with spec and monotonicity lemmas

> **Status:** `todo` · **Size:** L · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-04](T-P1-04-jsnum-impl-grid.md)
> **Unblocks:** [T-P1-09](T-P1-09-spec-facade.md), [T-P2-04](../../P2-translator/tasks/T-P2-04-emit-expressions.md)

## Goal

`TsLean.Array` models JS arrays as `List α` with index/`at`/`slice`/`concat`/`join`/`includes` (SameValueZero)/`indexOf` (strict)/`map`/`filter`/`find*`/`some`/`every`/`reduce` (with the TypeError case)/`flat(1)`/`flatMap`/`toSorted`/`sort` (stable; default comparator = ToString + UTF-16), pure and monadic callback variants, `@[partial_fixpoint_monotone]` lemmas for every monadic variant, and `@[spec]` lemmas for the VC facade.

## Why

Arrays are the most-used built-in in the corpus. Callback-taking monadic variants used inside `partial_fixpoint` definitions need monotonicity lemmas, or the translator's output won't compile (Lean carrier notes).

## Read first

- [JsString/Array reference › Array](../../../reference/JSSTRING-ARRAY-semantics.md)
- [Lean carrier notes › partial_fixpoint](../../../reference/LEAN-carrier-notes.md)

## Deliverables

- `Array.lean`
- an array grid (Node computes `includes(NaN)` vs `indexOf(NaN)`, `[10,9,1].sort()`, `slice` with negatives, `reduce` on empty → TypeError, `at(-1)`, …)
- `spec/components/014-jsarray-semantics.md` + a CCR row

## Instructions

1. Default sort: convert elements to JsString via the JsNum `String()` row, then stable sort by UTF-16 order. `undefined` elements last.
2. Comparator sort: the comparator returns `JsResult ε JsNum`. `nan` and `0` mean equal, negative means less, positive means greater. A **`frac`** result has no sign in the model → `fail nonIntegral` (review I2). An inconsistent comparator → `fail unsupported`.

## Acceptance criteria

- [ ] `lake build TsLean` exits 0 with grids
- [ ] a test `partial_fixpoint` def that recurses inside `mapM` over a list compiles (proves the monotonicity lemma works)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The mutating methods (`push`/`sort`/`splice`…) are modelled here as functional updates. The legality of using them on a given array is the front-end's P3 job.

## Out of scope

- Typed arrays, `Array.from` with iterables

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T03:31Z · omp-lean-p1-07 · in-progress → review
- Did: `lean/TsLean/Array.lean` (581 lines): `List α` model with `length`/`getIndex`/`atIndex`/`slice`/`concat`/`join`, SameValueZero (`sameValueZeroNum`+`includes`) versus strict (`strictNum`+`indexOf`/`lastIndexOf`) search, pure and monadic callback ops (`map(M)`, `filter(M)`, `find(M)`, `findIndex(M)`, `findLast(Index)(M)`, `any`/`someM`, `every`/`everyM`, `reduce(M)`, `reduce1(M)` TypeError case, `flat`, `flatMap(M)`), stable merge sort (`toSorted`/`sort`/`sortDefault`) with comparator sign rules, `frac`→`nonIntegral` and inconsistent-comparator→`unsupported` refusals; 11 `@[partial_fixpoint_monotone]` lemmas (one per monadic variant) and 4 `run`-level `*_pure_total` spec lemmas; `JsBuiltinError` throw vocabulary. `lean/TsLean/Tests/Array.lean`: two `partial_fixpoint` defs recursing inside `mapM`/`filterM` callbacks (the acceptance shape) + guards. `scripts/grids/array.mjs` → `GridArray.lean` (260 Node-derived differential guards; caught two real model bugs pre-merge — `findLastIndex`/`findLastIndexM` returned reversed-list indices — plus the lazy SortCompare display boundary, now normative in spec §7). `spec/components/014-jsarray-semantics.md` (EL-COMP-014, normative) + `index.yaml` entry + spec/README.md Change History row. Imports appended to `lean/TsLean.lean`/`Tests.lean`.
- Acceptance: `~/.elan/bin/lake build TsLean` → exit 0 with grids; `~/.elan/bin/lake build TsLean.Tests` → exit 0 (grid 260 guards + `partial_fixpoint` acceptance defs compile and their `#guard`s decide-true); `pnpm check` on the branch → exit 0 (RUNCHECK-EXIT:0, steps 10/12/14/49/50/51/60, incl. `check-lean-axioms: TsLean: 9 source files, 425 declarations, clean` and `gen-lean-grids --check` up-to-date); `node scripts/check-plan.mjs` → exit 0 (3 expected append-only overlap warnings); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → all exit 0 (CCR-EL-104 registered + cited in EL-COMP-014); generator double-run → byte-identical (sha256 -c OK on GridArray+GridNum); `git diff --stat main...HEAD` confined to the touches list.
- Evidence: branch commits 62bddc7 (dispatcher knobs, cherry-pick of T-P1-06's a0ae13d), c39fa1b (model), 6f08271 (acceptance tests), ded3572 (grid), 8aa7ab1 (spec); rebased onto main at 7b4f3aa (T-M0-17's CCR-ordering gate fix df949ed, which un-blocked the register row).
- Deviations: two §6.3 touch additions, both in this task's front matter: `lean/TsLean/Tests/Array.lean` (handwritten module for the `partial_fixpoint` acceptance criterion — the grid file is generated and cannot host it) and `scripts/gen-lean-grids.mjs` (renderGrid hardcoded `import TsLean.Num`/`Result` and the EL-COMP-006 docstring id; extended backward-compatibly with `generated.imports`/`generated.component` knobs — num.mjs untouched, GridNum byte-identical). Spec decisions recorded normatively in EL-COMP-014: dense-array-only v0 (holes refused), unary callbacks, `JsBuiltinError` as the built-in-throw value with P2 owning the composition into module error types, default sort admitting number elements only (UTF-16 string keys arrive with EL-COMP-012's JsString), and lazy SortCompare display.
- Open: none. (The CCR-ordering interlock hit mid-task — registering 104 stranded in-flight 102/103 — was fixed out-of-band by T-M0-17 per the Main agent's adjudication; no action left on this branch.)
- Next: reviewer re-runs the acceptance commands from the branch; T-P1-09 can build `TsLean.Spec` on the `*_pure_total` lemmas and the registered monotonicity lemmas; T-P2-04 emits against the `TsLean.Array` surface.
