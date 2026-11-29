---
id: T-OUT-22
title: "translate() is linear in the locals of a function and in the declarations of a module (name binding and reserved-name sets stop copying)"
phase: OUT
lane: translate
status: done
owner: wf4-impl-T-OUT-22
claimed_at: 2026-11-29T17:47:50Z
size: M
priority: normal
depends_on: [T-OUT-21]
human_gate: null
touches:
  - "packages/translate/src/scoped-names.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/scale-translate.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.19]
fulfils: []
relates: [T-CHK-16, T-CHK-45, T-OUT-21]
---

# T-OUT-22 — translate() is linear in the locals of a function and the declarations of a module

> **Filed 2026-10-11 under PROTOCOL 6.5** from the T-CHK-16 review (`[review-chk16]`), after the reviewer saw a 1e5-`const` function not finish in 240 s and a refused 1e4-member class take 47 s. Re-measured here: the cause is the translator, not the native checker. Performance only: no output changes.

## Goal
`translate(modules)` takes time linear in the number of locals of a function and in the number of declarations of a module: 20,000 `const`s in one function translate in a few seconds (today 32 s), and a module of 5,000 class methods in a few seconds (today 17 s).

## Why
Measured on `main` (throwaway probes under a machine load of 40 to 77, so read the ratios, not the seconds). `extractProgram` (front plus native checker) on one function of N independent `const aI = I` is roughly linear: 2,000 locals 1.1 s, 10,000 2.7 s, 20,000 4.1 s, 100,000 67 s (finished). `translate()` on the same program is quadratic (about 4x per doubling): 2,000 0.25 s, 5,000 1.4 s, 10,000 5.8 s, 20,000 31.9 s. Two independent causes, found by CPU profile:
1. **Locals.** `bind` in `packages/translate/src/scoped-names.ts` (:80) runs once per binding and does `new Set(env.values())` and `new Map(env)`, a full copy of the function's environment per local: O(locals squared) per function (6.7 s of 12 s self time at 10,000 locals).
2. **Declarations.** `declarationNames` in `packages/translate/src/lean-names.ts` (:247, called per declaration from `forDeclaration`, :443 and :447) re-runs `declLeanName` (hence `mangleIdent` and `isPlainLeanIdent`, `names.ts`) over EVERY function, constant and type of the module for each declaration it emits: O(declarations squared) per module. A class of N methods lowers to N module functions: 1,000 methods 0.55 s, 2,500 3.2 s, 5,000 17 s (7.2 s in `isPlainLeanIdent`, 3.3 s in `declarationNames`, 1.5 s in `declLeanName`); the reviewer's 1e4-member class, 47 s, is this.

Real programs are far below the cost (qadi, read-only census of `packages/`: 395 files, at most 28 locals in one function, 15 in the core). The point is that input size must not be a way to hang the toolchain; T-CHK-16 made syntax depth a located refusal and T-CHK-45 made lowering linear, and this closes the translator half.

## Findings addressed
- C10.19: closed by Deliverables 1 and 2.

## Decision
- D-05: the translator owns the names it emits (`DeclarationScope`); how it computes them is its own business, and the emitted text must not change.

## Read first
- `packages/translate/src/scoped-names.ts` (`bind`, `walks`, the callers at :54, :124, :145, :163, :250), `packages/translate/src/lean-names.ts` (`declarationNames`, `reservingFresh`, `forDeclaration`), `packages/translate/src/names.ts` (`isPlainLeanIdent`).

## Deliverables
1. `bind` is O(1) amortised per local: the environment is a persistent structure (or a scope chain with a per-function taken-name set that a scope exit rolls back), so no binding copies the map. The renaming rule is unchanged, including the hidden-outer-binding rule (`\u0000` keys) and the `${base}#0` / trailing-`0` spelling; pin it with the existing name-capture and name-collision tests untouched.
2. `declarationNames` computes the module's own part (functions, constants, types) once per module and `forDeclaration` unions it with the declaration's own source names; `reservingFresh` does not rebuild a prefix set of the whole module per declaration (build the module's prefix set once, add the declaration's).
3. `packages/translate/test/scale-translate.test.ts`: generated cases (linear generation, nothing committed in bulk) of 20,000 locals in one function and 5,000 methods of one class (and 5,000 top-level functions), each translated within a stated generous budget, asserted on a ratio between a size and half of it (not only an absolute time, which the loaded gate would flake).
4. Only if a persistent environment cannot reach linear (record the measurement in the handoff): a locals-per-function bound in the style of `packages/front/src/nesting.ts` (`MAX_SYNTAX_DEPTH`, TSL-E006), refusing the function with a located TSL-E code. Pick the bound from a census of `../qadi` (read-only; today 28 locals per function at most) with at least 100x headroom. Not the default.

## Acceptance criteria
- [x] 20,000 locals in one function translate in under 10 s on a loaded machine, and the 10,000 to 20,000 ratio is under 3 (`scale-translate.test.ts`); the mutation "copy the environment per binding" fails it.
- [x] 5,000 methods of one class translate in under 10 s, ratio under 3; the mutation "recompute the module's names per declaration" fails it.
- [x] Goldens, corpus and digest regenerate byte-identical (no output changes), D-11 order (TSIR goldens, Lean corpus, digest).
- [x] Mutation proof, KILLED/SURVIVED, at least 10.
- [x] `pnpm check` exits 0 (baseline-only: the 3 KNOWN-FAILURE tests)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- The renamed ids must stay identical: a scope that forgets a hidden outer binding re-uses a name Lean still holds (`let mut` shadowing error, T-P0-58).
- The whole 1e5-local figure also depends on the Lean side (a 100-statement body is a Lean recursion-depth error today, T-OUT-21); this task is about the translator's own time.

## Out of scope
- Lean's elaboration of long bodies (T-OUT-21) and deep expressions (T-OUT-23).
- Slow but correct linear costs (1e5 statements 98 s, 1e6 array elements 72 s through `extractProgram`): not a defect of this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T19:10Z · wf4-impl-T-OUT-22 · in-progress → review
- Did:
  - `packages/translate/src/scoped-names.ts`: `bind` no longer copies the environment. One walk owns one mutable binding table (`bound`, a multiset `taken` of emitted names, an undo log); an `Env` is a `Scope` handle (depth on the walk's path, undo-log mark), and every read or bind through a handle first rolls the table back to it. Each binding is undone at most once: linear in the bindings. A handle read after the walk left it (not on the current path) throws an internal error instead of misreading. The renaming rule is the old one line for line (source name if free, else the id, `${base}#0`, trailing `0`s, the `\u0000` hidden-outer entry).
  - `packages/translate/src/lean-names.ts`: `moduleDeclarationNames` (the module's function, constant and type names) and `reservedLayer` (a reserved set with its `_` prefixes, over an optional parent layer). `forDeclaration` builds the module's layer once per module (`moduleReserved`, cached by path) and layers the declaration's own `sourceLeanNames` on it, so neither `declLeanName` over the module nor the module's prefix set is recomputed per declaration. `declarationNames` and `reservingFresh(…, ReadonlySet, …)` keep their signatures and meaning (name-capture.test.ts calls them); `reservingFresh` also takes a `Reserved`.
  - `packages/translate/test/scale-translate.test.ts` (new): generated TSIR through `support/translate-one.ts` (`moduleOf`/`functionOf`), nothing committed in bulk. 20,000 locals in one function, a class of 5,000 methods (the record type and one `C.mI` function with `self` per method, the shape `lowerClass` emits) and 5,000 top-level functions, each timed at N/2 and N alternately, fastest of 5, asserted < 10 s and ratio < 3. Plus two tests that the per-module layer reaches every declaration (a namesake spelled like a candidate, `lt_2`, and one extending a candidate, `loop_1_st`, in a second module after a first one).
- Measurements (`translate()` only; machine load 10 to 90):
  - main: locals 2,500 216 ms, 5,000 782, 10,000 3,104, 20,000 13,895 (ratio 4.5); top-level functions 1,250 476 ms, 2,500 1,806, 5,000 7,626 (4.2); class 2,500 3,219 ms, 5,000 14,080 (4.37).
  - branch: locals 10,000 137 to 214 ms, 20,000 287 to 517 (ratio 2.09 to 2.41); class 2,500 to 5,000 ratio 1.50 to 1.95; top-level 2,500 to 5,000 ratio 2.00 to 2.48; top-level 40,000 2.3 s.
- Acceptance:
  - test first: `scale-translate.test.ts` against main's `scoped-names.ts`/`lean-names.ts` → 3 failed (locals: 16,113 ms, ratio 4.18; class: 14,080 ms, ratio 4.37; top-level: ratio 4.12)
  - `pnpm vitest run packages/translate/test/scale-translate.test.ts` → exit 0, 5 passed
  - mutation "copy the environment per binding" (M1) → scale 20,000-locals test fails; "recompute the module's names per declaration" (M2) → both 5,000 tests fail
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 49 goldens byte-identical
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 132 corpus files byte-identical
  - `pnpm vitest run packages/cli/test/verify.test.ts` (the digest gate) → exit 0, 33 passed (digest unchanged; no claims-part change)
  - `pnpm vitest run` scale-translate, shadowing, name-capture, name-collision, lean-names, lean-reserved-names, translation, program, long-function-body → exit 0, 124 passed
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0 (524 tasks valid; the stale-tracker warning a branch has by design)
  - `pnpm check` (full, detached, on tree 9ce3fd47 before this entry) → exit 0, "run-check: all steps passed"; vitest 3 failed | 10582 passed (310 files): only the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; scale-translate.test.ts passed inside the loaded gate (7.0 s); loadavg after 23.71 25.88 31.43
- Tree: 9ce3fd47477f83a4189807a424fbf4b5c4b5fefa (before this entry); base baee33f1
- Baseline-only: yes
- Probes (mutations, vitest over scale-translate, shadowing, name-capture, name-collision, lean-names; script in the implementer's scratch dir): 13 run, 12 KILLED, 1 SURVIVED.
  - M1 copy the environment per binding: KILLED (scale locals)
  - M2 recompute the module's names per declaration: KILLED (scale class, top-level)
  - M3 rebuild the module's prefix set per declaration: KILLED (scale class, top-level)
  - M4 drop the hidden-outer-binding entry: KILLED (shadowing "a third binding of a repeated id")
  - M5 no rollback on scope exit: KILLED (shadowing sibling scope, repeated id)
  - M6 no decrement of `taken` on overwrite/undo: KILLED (shadowing sibling scope)
  - M7 no path check of a handle: SURVIVED, equivalent for a correct walk (a defensive check; no walk reads a handle off its path)
  - M8 layer ignores the module's prefixes: KILLED (new per-module layer test; survived before that test was added)
  - M9 layer ignores the module's names: KILLED (same; survived before)
  - M10 `taken` tested on keys, not emitted names: KILLED (shadowing)
  - M11 handle not pushed on the path: KILLED (26 failures)
  - M12 module layer shared across modules (first module's for all): KILLED (new per-module layer test; survived before)
  - M13 trailing-`0` loop dropped: KILLED (shadowing)
- Regenerated artifacts: unchanged (goldens, corpus, digest byte-identical; none listed in touches).
- Flakes: during development, `scale-translate.test.ts` "5,000 top-level functions" failed once when run alongside 7 other files at loadavg ~90 (the two sizes were then timed back to back). Fixed by timing the sizes alternately, fastest of 5; afterwards 4 runs at loadavg 89 to 91 green (ratios ≤ 2.48) and green inside the full gate. `lean-reserved-names.test.ts` "the committed token table equals the pinned toolchain's" failed once in the same loaded run while the worktree's `.lake` was a broken copy (nested `.lake/.lake`, fixed by copying `.lake/build`); green on every later run, including the full gate.
- Evidence: commits 682457a1, 97de42d9, 165ebdb4, 972941a6
- Deviations:
  1. The class case is synthetic TSIR in the shape `lowerClass` emits (record `C`, functions `C.mI` with `self : C`), not TS run through the front: the test times `translate()` only and D-05 Decision 6 makes `support/translate-one.ts` the way a translator test builds input. The reviewer may reject it in favour of an `extractTypeValid` run.
  2. `scale-translate.test.ts` also holds two non-timing tests (the per-module reserved layer at `translate()`), added because M8, M9 and M12 survived the existing tests: `name-capture.test.ts` calls `declarationNames` directly and never through `forDeclaration`. Inside touches.
  3. Deliverable 4 (a locals-per-function bound) not taken: the persistent environment is linear (measured above).
- Open: none.
- Next: the reviewer re-runs the scale test and the M1/M2 mutations; the 20,000-locals function is refused TSL-E500 after renaming (T-OUT-21), which the test asserts so a reorder that skips the renaming is seen.

### 2026-11-29T19:34Z · wf4-rev-T-OUT-22 · review → done
- Did: reviewed (PROTOCOL §9, a different agent from the implementer). Diff against Deliverables 1 to 3, Out of scope, Pitfalls and D-05: `bind` no longer copies the environment (one table per walk, multiset `taken`, undo log, handles rolled back on read; the renaming rule, the `\u0000` hidden-outer entries, `#0` and the trailing `0`s are the old lines); `forDeclaration` layers the declaration's own `sourceLeanNames` over a per-module reserved layer (names and `_` prefixes) built once per path, which equals the old union because the prefix set of a union is the union of the prefix sets. Read-order audit of every walk (`let`, `if`, `switch`, `forOf`, `loop`, `try`, lambda, `withEmissionNames`'s `effects` after the body): each handle is read only while on the path, so the off-path check cannot fire on a well-formed walk. Files changed: the task file plus the 3 `touches`; tracker diff vs main empty. No spec, no regenerated artifact listed or changed.
- Acceptance (re-run from the branch, reviewer's own runs):
  - `pnpm vitest run packages/translate/test/scale-translate.test.ts` → exit 0, 5 passed (4.6 s, loadavg 11.7)
  - `pnpm vitest run packages/translate/test/` → exit 0, 85 files, 982 passed (before rebase); after the final rebase on 73cbd072: translate tests + `front/test/sibling-declarators.test.ts` + `cli/test/verify.test.ts` → exit 0, 88 files, 1154 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 49 goldens byte-identical (before and after each rebase)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 132 corpus files byte-identical (before and after each rebase)
  - `pnpm vitest run packages/cli/test/verify.test.ts` (digest gate) → exit 0, 33 passed: digest unchanged, no claims-part change
  - M1/M2 equivalents (R1, R2 below) → KILLED by the scale test
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` exit 0 (524 tasks valid; stale-tracker warning by design on a branch)
  - full `pnpm check`, detached, on the branch rebased onto 47a5e119 (tree cf66ad57): exit 0, "run-check: all steps passed"; vitest 3 failed | 10634 passed (313 files), the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests; scale-translate passed in the loaded gate (9.3 s). An earlier full run on 56449ee2 was the same (3 known | 10604 passed).
  - main then moved to 73cbd072 (T-CHK-37 front lowering, T-OUT-25 a new translate test and spec text; no `packages/translate/src` change): rebased and re-ran what those commits can affect (typecheck, goldens and corpus `--check`, all translate tests, sibling-declarators, verify digest), all green, per §9 "If main moved".
- Tree: 9752d4a1 (before this entry); base 73cbd072
- Baseline-only: yes
- Probes:
  - Independent probe through the real front (`extractTypeValid`, throwaway, `.tmp/`): `export class C { readonly x!: number; mI(): number { return I } }`, 2,500 and 5,000 methods. translate() on the branch 157 ms / 294 ms (ratio 1.87); with main's two source files swapped in, 2,842 ms / 11,572 ms (ratio 4.07). In v0 a real class type is refused TSL-E107 so its methods are refused TSL-E507 at translate; the implementer's synthetic record-plus-`C.mI` shape is the emitted (more demanding) path. Deviation 1 accepted on this evidence.
  - Mutations (reviewer's own script, vitest over scale-translate, shadowing, name-capture, name-collision, lean-names, lean-reserved-names): 15 run, 12 KILLED, 3 SURVIVED.
    - R1 snapshot of the bound values per bind (O(n) per local): KILLED (scale locals, ratio)
    - R2 module layer rebuilt per declaration (cache bypassed): KILLED (scale class and top-level)
    - R3 `taken` never decremented: KILLED (shadowing sibling scope)
    - R4 rollback stops one entry short: KILLED (shadowing sibling scope)
    - R5 hidden-outer entry skipped: KILLED (shadowing third binding)
    - R6 parent layer's prefixes ignored: KILLED (new per-module layer test)
    - R7 parent layer's names ignored: KILLED (new per-module layer test)
    - R8 the layer's own names ignored: KILLED (name-capture, 8 tests)
    - R9 one layer for all modules: KILLED (new per-module layer test)
    - R10 trailing-`0` `while` made an `if`: SURVIVED. Needs four bindings of one repeated id; the rule is unchanged from main and no existing test has that shape (pre-existing gap, not introduced here).
    - R11 `Scope.get` reads the table without rolling back: KILLED (shadowing repeated id)
    - R12 a function's own source names dropped: KILLED (name-capture, name-collision)
    - R13 a constant's own source names dropped: SURVIVED. The same mutation on main's source (`declarationNames(null, …)` for constants) also survives the same tests (42 passed): a pre-existing gap, not introduced here.
    - R14 path not truncated on enter: KILLED (10 tests)
    - T1 test mutation: MAX_RATIO 3 → 30 with R1 applied: SURVIVED. The 10 s budget alone does not catch a cheap quadratic at this load; the ratio is the load-bearing assertion, as the test comment says. Informational.
- Regenerated artifacts: unchanged (goldens, corpus, digest byte-identical after the rebase; none listed in touches, R4 nothing to regenerate).
- Flakes: none in the reviewer's runs (loadavg 11 to 30).
- Evidence: reviewer logs in the worktree `.tmp/` (full-check-1.log, full-check.log, rev-mut.log, rerun.log), commit bdaa4cce
- Deviations: 1 accepted (real-front probe above); 2 accepted (the layer tests kill R6, R7, R9, which no other test kills); 3 accepted (Deliverable 4 not needed: measured linear); 4 (implementer's `.lake` copy and development flakes) noted, not reproduced.
- Open: two pre-existing test gaps seen by mutation (R10 four-fold repeated id, R13 a constant's own source names in its fresh supply); neither is a regression of this task, no task filed.
- Next: merge.
