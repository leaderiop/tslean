---
id: T-P2-29
title: "`Array#sort` (comparator-less on `string[]`/`number[]`, and with a comparator) lowers to the facade instead of an opaque external"
phase: P2
lane: translate
status: done
owner: claude-impl-p229
claimed_at: 2026-09-30T10:08Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/Tests/GridArray.lean"
  - "scripts/grids/array.mjs"
  - "packages/front/src/registry/*.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "lean/TsLeanCorpus/**"
  - "fixtures/golden/tsir/**"
  - "proof/TsLeanProofs/VisibleFields.lean"
  - "lean/TsLean/String.lean"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
kpis: [TSL-E3]
adrs: []
evidence: [EV-11]
ccr: CCR-EL-171
---

# T-P2-29 — `Array#sort` lowers to the facade

## Goal

`fixtures/apps/visible-fields.ts#unionFields` (`[...new Set([...a, ...b])].sort()`) emits `ext_es_Array_prototype_sort_c2bfd8c6`, an `opaque` external, although `lean/TsLean/Array.lean` already models `sort` with a comparator (`TsLean.Array.sort`, stable merge sort) and `sortDefault` for numbers. No translator row or registry owner routes `Array#sort` to them, and there is no comparator-less STRING sort in the library.

## Why

T-P2-11f (`proof/TsLeanProofs/VisibleFields.lean`) had to state every theorem about the sorted output under the named hypothesis `SortSpec` ("the external returns a permutation of its input sorted by `JsString.le`"), proved satisfiable (`sortSpec_model`) but still a hypothesis about an uninterpreted constant. Interpreting `sort` in the facade removes it: `unionFields_mem`, `unionFields_comm`, `unionFields_witness` and `unionFields_utf16_order` would hold unconditionally.

## Read first

- `lean/TsLean/Array.lean` (`sort`, `toSorted`, `sortDefault`, `mergeSortWith`), `lean/TsLean/String.lean` (`lt`, `le`, `lt_total`).
- `proof/TsLeanProofs/VisibleFields.lean` (`SortSpec`, `sortSpec_model`, `lt_trans'`, `le_trans'`, `le_antisymm'`).
- `packages/front/src/registry/`, the `Array#` rows of the translator (as done for `mapM/filterM` in T-P2-22).

## Deliverables

- `TsLean.Array.sortDefaultStr` (or a generalised `sortDefault` over keys): comparator-less JS `sort()` on `string[]`, compared by `JsString.lt`, with the spec lemmas that make `SortSpec` a theorem (`Perm` and `Pairwise le`), including `JsString.lt_trans`/`le_trans` in `TsLean.String` (the proof file currently reproves them because the library exports only irreflexivity, asymmetry and totality).
- registry owner and translator row for `Array#sort` (both forms; ownership decision on the in-place mutation stays with the front-end), Node-derived grid tests, re-emitted corpus (`VisibleFields`), and `VisibleFields.lean` re-based: `SortSpec` and the `hs` arguments removed.

## Acceptance criteria

- [x] `grep -rn "ext_es_Array_prototype_sort" lean/TsLeanCorpus` finds no hit; `unionFields` builds and `VisibleFields.lean` has no hypothesis argument
- [x] Node grid for the comparator-less string sort (astral vs BMP-high witness `"😀" < "～"`)
- [x] `pnpm check` exits 0

## Out of scope

- `Set#add/delete` and `Map` opaque externals.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T13:20Z · claude-impl-p229 · in-progress → review
- Did (CCR-EL-171; EL-COMP-014 1.4, EL-COMP-012 1.1, spec README 1.172):
  - `TsLean.JsString`: `lt_trans`, `le_trans`, `le_antisymm` (the order is now a strict total order by theorem).
  - `TsLean.Array.sortDefaultStr` (pure `mergeSort` by `JsString.le`) with `sortDefaultStr_perm`, `_sorted`, `mem_sortDefaultStr`, `sortDefaultStr_eq_of_perm_sorted` (uniqueness), `sortDefaultStr_perm_eq`.
  - Comparator sort made EXACT (it is now reachable from translated code): `toSorted`/`sort` return an array of ≤ 1 element without a call, otherwise call the comparator on every ordered pair (`signMatrix`, diagonal included; a thrown exception → model `unsupported` via `cmpSignM`, a frac result → `nonIntegral`) and answer only when the sign matrix is exactly the one induced by the dense ranks of a stable index sort (`sortBySigns`) — i.e. iff the comparator is consistent, where the stable result is unique and equals any conforming engine's. The old rule answered for cyclic comparators: measured on main, `[2,1,0].sort(rock-paper-scissors)` → model `[2,0,1]`, Node `[0,1,2]` (a wrong answer); now `unsupported`. `@[partial_fixpoint_monotone]` lemmas `monotone_cmpSignM/signMatrix/toSorted/sort`. `sortDefault` (numbers) unchanged (argued exact: with ≥ 2 elements every key is compared, keys are totally ordered ASCII).
  - Registry `lib:es/Array#prototype.sort` (modelled); translator rows by shape: `sort()` on `str` elements → pure `sortDefaultStr`, on `num` → `sortDefault`, `sort(cmp)` → `TsLean.Array.sort cmp xs`. Front-end (`lower/expr.ts`): comparator must have exactly 2 params and a single signature; elements that may be `undefined` (option/undef/void/opaque/lib, aliases followed) and comparator-less sorts over other element types stay the opaque external; ownership unchanged (non-fresh receiver → TSL-E313).
  - Grid `scripts/grids/array.mjs`: sorting rows 17 → 123 (9 comparators × 9 rows incl. NaN/inf/ties/throwing/frac/incoherent/cyclic, seeded 70-element LCG rows (seed 29) so V8 TimSort merges, `sort` alias rows, 13 `sortDefaultStr` rows: `"😀"` vs `"～"` both orders, lone surrogates, NUL, precomposed/decomposed, 33-element row). Failure rows are justified by a JS-side simulation of the comparator (throws / frac / inconsistent).
  - Corpus regenerated with the generators: `VisibleFields.unionFields` → `sortDefaultStr`, fault type generic `{ε}`; `External.lean` loses `ext_es_Array_prototype_sort_c2bfd8c6`; oracle entry now `(ε := Empty)`. TSIR golden regenerated.
  - `proof/TsLeanProofs/VisibleFields.lean` re-based: `SortSpec`, `sortSpec_model`, `lex`/`mkS`/`lt_mk`/`lex_trans`/`lt_trans'`/`le_trans'`/`le_antisymm'` and every `hs` removed; `unionFields_some` is now an equation (`= pure (some (sortDefaultStr (dedupStrings (a ++ b))))`).
- Statement diff (pp.all): the kept theorems (`unionFields_none_left/right`, `_mem`, `_nodup`, `_sorted`, `_comm`, `_witness`, `_comm_witness`, `_utf16_order`) lose `(hs : SortSpec)` and generalise the fault type from `TslValue` to `{ε}`; `unionFields_some` becomes the equation. A scratch file stating every pre-T-P2-29 statement at `ε := TslValue` without `hs` is closed by the new theorems (`lake env lean` → no error). No other proof module depends on sort (grep), they build unchanged.
- Tests: new `packages/translate/test/array-sort.test.ts` (fixture `packages/translate/test/fixtures/array-sort/`): 53 emitted-Lean `#guard` rows whose expected values come from running the fixture module itself in Node (+ JS-side justification of each failure row), a code-point-order control rejected, and the unmodelled shapes (1-param comparator, `boolean[]`, `(number|undefined)[]`, `sort(undefined)`) stay `x:es/Array#prototype.sort`, `xs.sort()` on a parameter refused TSL-E313. Red before: with main's `registry/es.ts` the e2e test fails (1 failed / 2 passed); green after (3/3). Grid mutation: flipping the `"😀"`/`"～"` expected row fails the GridArray build.
- Acceptance:
  - `grep -rn "ext_es_Array_prototype_sort" lean/TsLeanCorpus` → no hit; `lake build TsLeanProofs.VisibleFields` ok; `grep -n "SortSpec\|(hs" proof/TsLeanProofs/VisibleFields.lean` → no hit.
  - Node grid: `node scripts/gen-lean-grids.mjs array` → GridArray 795 guards; `lake build TsLean.Tests.GridArray` ok; `gen-lean-grids.mjs --check` up to date.
  - `pnpm check` → exit 0 (second run, 534 s vitest, 4167/4167). The first run failed only in `packages/smt/test/check-isolation.test.ts` (2 timeouts, the T-PS-19 flake under load ~11-14; 12/12 alone) — untouched by this task.
- Other commands: `pnpm tsc -p packages/tsconfig.json` → 0; `pnpm vitest run packages/translate packages/front` → all pass after updating two front expectations; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → ok (241 jobs); `check-lean-axioms` TsLean / TsLeanCorpus / TsLeanProofs / TsLean.Examples / TsLeanCorpus.Oracle → clean; `pnpm ts-lean verify --gate --report <scratch> --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 589 PROVEN (595 before: 6 file-local order lemmas/`sortSpec_model` moved to the library), under external hypotheses 49 → 41, `h:TsLeanProofs.VisibleFields.SortSpec` gone from the register; check-registries/links/ccr/dod-table → 0; `node scripts/check-plan.mjs` → 0 (1 warning, below).
- Touches added: `lean/TsLean/String.lean` (deliverable names it), `packages/front/src/lower/expr.ts` (call shapes), `packages/front/test/origin.test.ts`, `packages/front/test/receiver-mutation.test.ts` (registry list / census now `lib:`), `packages/cli/test/verify.test.ts` + golden digest (SortSpec no longer exists), `spec/components/{012,014}`, `spec/README.md`.
- OVERLAP (reviewer, please note): `packages/cli/test/verify.test.ts` is also in T-P2-43's touches (claimed). My change is one token: `["SortSpec", 1],` removed from the external-hypothesis list. Whichever merges second rebases that line. `spec/components/013-tsl-report.md` (T-P2-43's) still names `SortSpec` as an example external hypothesis; left untouched to avoid the overlap — stale example only.
- Open / residual: an aliased element type (`type F = string; F[]`) comparator-less sort stays the opaque external (the translator resolves only module-local aliases, so the front-end admits literal `str`/`num` elements only). `toSorted` has no registry row (not in scope). The comparator sort costs n² comparator calls in the executable model.

### 2026-09-30T14:10Z · claude-reviewer-p229 · review → done
- Rebased onto main twice (T-P2-48/T-PS-19 at 59625f98, then T-PS-21 at 8a1c0d9f): no conflicts. T-P2-43 has not merged, so `verify.test.ts` and `spec/README.md` (rev 1.172) stay as they are.
- Comparator model (ECMA-262 §23.1.3.30, SortIndexedProperties / CompareArrayElements):
  - `sortBySigns` accepts exactly the sign matrices that some rank function induces. Proof sketch: a consistent comparator is a total preorder, so the stable `mergeSort` by "sign ≤ 0" is sorted, the dense ranks along it are the true classes, and the check passes. Conversely, a passing check means the signs ARE a rank preorder, so the order is its unique stable sort, which is the answer the specification requires (π(j) < π(k) on `<`, and index order on `≤`). This covers every consistency clause: `a =C a` (diagonal), symmetry of `=`, antisymmetry of `<`, transitivity of `<` and `=`, and the mixed rules.
  - NaN is right as "equal": consistency applies to SortCompare, which already maps NaN to +0.
  - `-0` is folded to `int 0` (equal), which is correct.
  - No ToNumber coercion is reachable: a `boolean` result (`as unknown as number`) is refused TSL-E101, an `any` result TSL-E100.
  - `undefined` elements stay the opaque external, and `null` elements are passed to the comparator as JS does. Holes cannot occur (the receiver is a fresh temporary of a list).
  - Side effects: a comparator that writes a captured `let` is refused TSL-E302, and one that mutates a captured `Set` is refused TSL-E313. So the model's n² calls change no observable state.
  - A throw becomes the uncatchable model fault `unsupported` (`tryCatch` does not catch `.model`), and a frac becomes `nonIntegral`. Both are loud; neither is a wrong answer.
- Lean probes against Node:
  - `|a−b|≤1 ? 0 : a−b` on [1,2,3] and [3,2,1] → unsupported. On [1,5,9] → [1,5,9], as in Node.
  - `a<b?-1:1` → unsupported. Node sorts it, but the order is implementation-defined because `cmp(a,a) = 1`.
  - Constant ±1 → unsupported. Constant 0 → identity.
  - A single asymmetric pair → unsupported.
  - mod3 over 9 elements → Node's [3,0,6,9,4,1,7,5,2].
  - ±Inf results → [1,2,3].
  - Frac only on the diagonal → nonIntegral.
  - `sortDefault` [10,9,1,-5,-Inf,0,100,Inf,NaN] → Node's [-5,-Infinity,0,1,10,100,9,Infinity,NaN]. `1e21` → unsafeNumber.
- Extraction probes:
  - Unresolved or unmodelled shapes stay external: `("b"|"a")[]`.
  - These shapes lower correctly: a local `type S = string` (→ `sortDefaultStr`), `(number|null)[]` with a comparator, a record-field comparator, a parameter comparator, nested sorts, `[a, b].sort()`.
  - `xs.toSorted` is refused TSL-E212 (no row, filed T-P2-53).
  - Rest, default-parameter, one-parameter and `undefined` comparators are refused or external.
- Reviewer additions (833dc9b6 before the rebase):
  - Grid comparators `near` (equality not transitive: 6 dedicated rows plus all 9 CMP rows) and `neverZero` (the common idiom, reflexivity broken). Sorting rows 123 → 147; GridArray has 819 guards. Red under a mutation of `sortBySigns` that skips the diagonal (11 guard errors), green restored.
  - `shapes.ts` gains `sortCountingCalls` (TSL-E302) and `sortRecordingCmp` (TSL-E313), asserted refused in `array-sort.test.ts`.
  - EL-COMP-014 wording: comparator purity (§7) and "aliases the IR does not resolve" (§6.3); same CCR, revision 1.4 unreleased.
- PROVEN 595 → 589, accounted for:
  - Removed: `lt_trans'` (now `JsString.lt_trans`), `le_trans'` (now `JsString.le_trans`), `le_antisymm'` (now `JsString.le_antisymm`), `lex_trans` (now private `lexLt_trans`), `lt_mk` (a proof device for the local `lex`), and `sortSpec_model` (now `sortDefaultStr_perm`/`_sorted`).
  - A scratch file re-states all 6 plus every pre-T-P2-29 `unionFields_*` statement at `ε := TslValue` with no `hs`, and closes each from the new theorems and library lemmas (`lake env lean`: no error; `o_utf16` uses only propext/choice/Quot.sound). No user-facing claim is lost. The 8 `unionFields` theorems are strictly stronger (no hypothesis, generic ε): external-hypothesis count 49 → 41, no-declaration count 125 → 119.
- Commands (after the rebase, final branch):
  - `pnpm check` → exit 0 (vitest 156 files / 4174 tests).
  - After the 2nd rebase: `pnpm tsc -p packages/tsconfig.json` → 0; `pnpm vitest run packages/cli` → 148/148.
  - `gen-corpus-lean`, `gen-tsir-goldens`, `gen-lean-grids`, `gen-loop-examples` `--check` → 0.
  - `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 241 jobs ok.
  - `check-lean-axioms` on TsLean, TsLeanCorpus, TsLeanProofs, TsLean.Examples and TsLeanCorpus.Oracle → clean.
  - `pnpm ts-lean verify --gate --report <scratch> --digest …` → verdict pass, 589 PROVEN, digest unchanged.
  - `check-registries`, `check-links`, `check-ccr`, `check-dod-table` → 0; `check-plan` → 0.
- Filed: T-P2-53 (`toSorted` registry and translator rows; imported-alias element types).
- Residual, not a defect: the stale `SortSpec` example in `spec/components/013-tsl-report.md` belongs to T-P2-43.
