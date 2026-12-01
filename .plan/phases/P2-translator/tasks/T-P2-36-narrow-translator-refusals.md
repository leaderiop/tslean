---
id: T-P2-36
title: "Narrow the T-P2-32 translator refusals: static type tests, string/map iteration, definitely-assigned `let`"
phase: P2
lane: translate
status: done
owner: wf23-impl-T-P2-36
claimed_at: "2026-12-01T07:07:19Z"
size: M
priority: normal
depends_on: [T-P2-32]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/narrow-translator-refusals.test.ts"
  - "packages/translate/test/fixtures/narrow-translator-refusals/**"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-268
---

# T-P2-36 — Narrowing translator refusals

> **Filed by:** T-P2-32 (omp-translate-32), 2026-09-29. None of these occurs in the corpus today (0 goldens); each was ill-typed Lean or a silent drop before T-P2-32, now a registered refusal.

## Goal

Translate, exactly, what T-P2-32 refuses only for lack of an emission:

1. `typeTest` `isUndef`/`isNull`/`isArray` and an undecided `typeof` (`TSL-E500`; used to emit `TsLean.Value.isUndef`, which does not exist): decide from the static type where it fixes the answer (an option's absent value, a statically non-array type), as `typeofDecision` does for `typeof`; refuse only a genuinely dynamic test.
2. `for…of` over a string (code points, ECMA-262 §22.1.5) and over a `Map` (entries in insertion order) (`TSL-E500`).
3. `let x: T;` with no initialiser (`TSL-E508`; used to emit `TsLean.TslValue.undef : T`): TypeScript's definite-assignment check (strict) guarantees a write before any read; emit a well-typed placeholder only where the front-end proves it unobservable (a TSIR flag), otherwise keep the refusal.
4. `yield*` / generator blocks stay with the P5 adapters.

## Acceptance criteria

- [x] each item has a Node-vs-Lean row (real compiler) or keeps a documented refusal
- [x] `pnpm check` exits 0 (full gate: train wf23-train-6)

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/test/**` → `packages/translate/test/narrow-translator-refusals.test.ts`, `packages/translate/test/fixtures/narrow-translator-refusals/**`, `packages/translate/test/expr.test.ts`, `packages/translate/test/stmt.test.ts`

### 2026-12-01T08:40Z · wf23-impl-T-P2-36 · in-progress → review
- Did:
  - `packages/translate/src/expr.ts`: `typeTestDecision` (beside `typeofDecision`) decides `isArray` (true on array/tuple), `isUndef` (undef/void), `isNull` (null), false on every other type whose `typeof` is fixed, and on an option `isNone` / `!isNone` (the option's absent value is the `undefined` or the `null` it was declared with); the operand's bindings are kept. Still `TSL-E500`: an operand of an opaque or library type, alone or in an option (and `none: "both"`, which has no Lean carrier: the front refuses it `TSL-E123`, `leanType` throws, so never reached). `iterableList` iterates a string by code point (a closed right fold over the UTF-16 units: a high surrogate followed by a low one is one element, any other unit, lone surrogates included, its own; ECMA-262 §22.1.5) and a `Map` by entry (`JsMap.entriesOf`, insertion order, keys unwrapped with the `setKey` constructor the key type names, as `setValues`); `iterableElem` gives the binding's type (string, `[K, V]` tuple). Other iterables (tuple, option) keep `TSL-E500`.
  - `packages/translate/src/stmt.ts`: `let x: T;` (no `undefined` in `T`) is emitted `let mut x : T := <placeholder>` when `placeholderOf` has one (num `0`, str `""`, bool `false`, bigint `0`, a literal, array `[]`) AND `definitelyAssigned` proves, over the statements after it in its block (`emitIn` now passes them to `emitStmt`), that every path writes it (`x = e` with `e` not naming it, or an `if` whose test does not name it and whose branches each write it or leave) or leaves (`return`/`throw`/`break`/`continue`) before naming it; any other mention (closure, loop, `try`, compound assignment, a read after a branch that skipped the write) keeps `TSL-E508`, as does every type without a placeholder (record, union, map, set).
  - Tests: new `packages/translate/test/narrow-translator-refusals.test.ts` + fixture `packages/translate/test/fixtures/narrow-translator-refusals/` (Node-vs-Lean, real compiler, 40 `#guard` rows + a contradicting control; `missing`/`nulled` are rewritten to `isUndef`/`isNull` typeTests since the front lowers `x === undefined` to an equality); `expr.test.ts` (6 type-test cases, 2 iterable cases), `stmt.test.ts` (3 placeholder/E508 cases; the old E508 and isArray refusal assertions now use a read-after-declaration and a library-typed operand); `tuples.test.ts` audit row 9 (`mapForOf`) moves from REFUSALS to "emitted".
  - Spec: EL-COMP-008 1.56 (E500 trigger list, E508 row, example and fix), spec/README 1.263, CCR-EL-268 (reserved at claim).
  - `vitest.config.ts`: one `SPAWNING_TESTS` entry (the new test file elaborates Lean); append-only per §8, not listed in touches.
- Node values (`node --experimental-strip-types` on the fixture, 2026-12-01): isArrNums [true,true], isArrTuple true, isArrStr false, isArrOpt [false,true,true], missing [true,false], nulled [true,false], countCodePoints ["",abc,a😀b,\uD800,\uDC00\uD800,\uD83D\uD83D\uDE00,😀😀,\uD800\uD800,a\uDC00] = [0,3,12,1,2,11,20,2,2], joinCodePoints ["", "[a][b]", "[a][😀]"], sumMap [0,6,6], valuesInOrder ["xyz","a","cb"], pick [1,2], sign [pos,neg,zero], lateWrite [0,6].
- Acceptance:
  - each item has a Node-vs-Lean row: `npx vitest run packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 3 passed (items 1, 2, 3 each with real-compiler rows; item 4 `yield*`/generator blocks unchanged, `TSL-E500`, P5); documented remaining refusals: EL-COMP-008 E500/E508 rows.
  - `pnpm check` exits 0: deferred to §9 step 5 (§7 as amended 2026-12-01; no exception (a)/(b): the `vitest.config.ts` hunk is a SPAWNING_TESTS membership change).
- Pre-review gate (§7):
  - `npx vitest run packages/translate` → exit 0, 98 files, 1169 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0; `--step 74-corpus-lean` → exit 0; `--step 75-lake-corpus` → exit 0
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 10 passed (membership-only SPAWNING_TESTS change)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (stale-tracker and append-only overlap warnings only); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 each.
- Tree: see `git rev-parse HEAD^{tree}` of this commit; base main 80a3e39d (claim).
- Baseline-only: n/a for the implementer (no full run).
- Probes (implementer mutations, each applied alone, the named test file(s) run, then restored): 29 run, 28 killed, 1 equivalent.
  - M1 isArray tuple→false → expr.test "isArray: an array or a tuple…"; M2 isUndef drops void → expr.test "isUndef…"; M3 isNull null removed → expr.test "isNull…"; M4 undecided tag → false → expr.test "keeps TSL-E500 for a test the static type does not decide"; M5 isUndef noneHit inverted → expr.test "isUndef…" + narrow (real compiler); M6 undecided payload taken as false → expr.test "keeps TSL-E500…"; M7 type tests not dispatched → expr.test isUndef/isNull/isArray; M8 none/some swapped → expr.test isUndef/isNull/isArray
  - M9 string iterable refused → narrow + expr.test "a string iterates…"; M10 map iterable refused → tuples.test + expr.test; M11 iterable guard removed → expr.test "keeps TSL-E500 for any other iterable"; M12 pairing drops low check → narrow (Lean guard `u #[0xD800, 0xD800]`); M13 pairing drops high check → narrow (`u #[0x61, 0xDC00]`); M14 map key constructor always str → narrow (`valuesInOrder`); M15 string iterated by code unit → narrow
  - M16 map element type not recorded in `ctx.locals` → SURVIVED, equivalent: `ctx.locals` is read only by `localType`, whose consumers (`leanIsOption`, `optionCallee`, `assertCalleeApplicable`, `narrow`, `optionNone`, `calleeParams`) act only on a declared option, union or function type; the binding's declared type is a tuple (map) or a string, neither, so every reachable emission is identical. Kept for symmetry with arrays/sets.
  - M17 a leaving statement not a leave → stmt.test "emits the placeholder…"; M18 self-reading write counts → stmt.test "keeps TSL-E508 for a read…"; M19 `if` test naming it allowed → same; M20 branch read ignored → same; M21 both-written `if` → open → stmt.test "emits…" + narrow; M22 open branch counts as written → stmt.test "keeps TSL-E508…"; M23 end of block a read → stmt.test "emits…"; M24 `names` skips lambdas (closure hole) → stmt.test "keeps TSL-E508…"; M25 rest not passed → stmt.test (2); M26 proof skipped → stmt.test (2); M27 array placeholder dropped → stmt.test "emits…"; M28 placeholder for every type → stmt.test "keeps TSL-E508 for a type with no placeholder value"; M29 wrong num placeholder → stmt.test "emits…" + narrow.
- Regenerated artifacts: unchanged (no corpus occurrence: `gen-corpus-lean --check` byte-identical, check-step 74/75 green; no TSIR change).
- Flakes: none (load 15–52 during the runs, other waves).
- Evidence: this branch; fixture and test above.
- Deviations:
  1. Goal item 3 says "a TSIR flag" from the front-end. The proof is the translator's own, over TSIR (`definitelyAssigned` in stmt.ts): a front-end flag needs `packages/tsir/src/schema.ts` and `packages/front/**` (outside touches, and §7 exception (a)). The translator's check is stricter than TypeScript's (it also refuses a read inside a closure, which TS's definite-assignment analysis does not see), so the Goal (placeholder only where unobservable, otherwise the refusal) holds. Reviewer to accept or file a follow-up for the flag.
  2. Touches amended (§6.3): `spec/README.md` (the CCR register: CCR-EL-268 needs its Change History entry; append-only cell, overlaps T-P2-16/T-P2-17/T-P6-27 only there) and `packages/translate/test/tuples.test.ts` (it pinned the `for…of` over a Map refusal as tuple-audit row 9; no in-flight task lists it, check-plan V9/V10 clean).
  3. Claim commit 80a3e39d added `T-P2-36` to `depends_on` of T-FLOW-31, T-FLOW-32, T-BLT-37, T-VAL-08 (expr.ts) and T-OUT-24, T-OUT-26 (stmt.ts): check-plan V10 refused the claim otherwise (precedent 8c202d6c, 749e7e02).
  4. The none-`both` option is left undecided in `typeTestDecision` (unreachable: no Lean carrier).
- Open: `packages/translate/src/model-run.ts` (the reference run of module-constant initialisers, outside touches) still treats a `for…of` over a string or a Map as undecided, so a constant whose initialiser runs one is refused `TSL-E502` (loud, not wrong). EL-COMP-008 is also in T-P6-27's touches: this branch edits the E500/E508 rows in place and the Document Control revision (1.56); a rebase conflict there is resolved by keeping both Change History rows and re-bumping.
- Next: reviewer — §9; the full gate is the reviewer's / the train's.


### 2026-12-01T08:50Z · wf23-rev-T-P2-36 · review → in-progress (changes requested)
- §9 step 1: diff read against Goal/Deliverables; tracker diff vs main empty; diff inside touches (the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry, shared-append per §8, owner decision 2026-12-01). Deviations 1–4 accepted: the translator's own `definitelyAssigned` is stricter than a TSIR flag (reviewer probes: the front already refuses a hoisted function, a function declaration or an arrow that reads an unassigned `let`; `switch`/`try`/loop writes keep TSL-E508), the touches amendments and the V10 edges are justified, `none: "both"` is unreachable.
- §9 step 2: `npx vitest run packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 3 passed.
- §9 step 4 (cheap gates): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (stale-tracker warnings only); `gen-corpus-lean --check` → 138 byte-identical; spec check-registries/links/ccr → 0; `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- §9 step 3 (reviewer mutations, each alone, tests: narrow-translator-refusals, expr, stmt, tuples): 16 run, 7 killed, 2 equivalent, 7 survivors that are test gaps:
  - killed: map entries reversed (expr.test + narrow); option of an undecided payload decided (`someHit === undefined` guard removed; expr.test E500); tuple not an array (expr.test + narrow); `names` skips arrays (narrow); a non-naming leaving statement not a leave (narrow); map key constructor not filtered (expr.test).
  - equivalent: both-leaving `if` → "written" (both map to "not read"); `iterableElem` str → undefined (as the implementer's M16).
  - SURVIVED: codePoints bounds `55296`→`55297`, `56319`→`56318`, `56320`→`56321`, `57343`→`57342` (no row pairs a high surrogate at D800/DBFF or a low one at DC00/DFFF); `written` ignores a read in the else branch (`if (t === "read" || e === "read")` → `if (t === "read")`); bigint placeholder → none; literal-type placeholder → none.
- Findings (changes requested):
  - [ ] F1 (soundness-bearing, critical): the four surrogate range bounds of `codePoints` (expr.ts) are unpinned; a one-off boundary is a silent wrong code-point count. Add Node-vs-Lean `#guard` rows at the boundaries, e.g. `u #[0xD800, 0xDC00]` (U+10000, one element), `u #[0xDBFF, 0xDFFF]` (U+10FFFF, one), `u #[0xD7FF, 0xDC00]` (two), `u #[0xDBFF, 0xE000]` (two), with the Node values recorded; each of the four bound mutations above must fail.
  - [ ] F2 (soundness-bearing): `definitelyAssigned` with a read in the ELSE branch is untested (the existing case reads in the then branch only). Add a stmt.test case `if (x) n = 1 else { <read n>; n = 2 }; return n` → TSL-E508, killing the `e === "read"` removal.
  - [ ] F3: the bigint and literal-type placeholders (`placeholderOf` cases `bigint`, `lit`) are reached by no test. Pin both (stmt.test lines for `let n: bigint` and `let n: "a"`, and ideally one real-compiler row each, since an ill-typed placeholder is only caught by Lean).
- Not run (bounce before step 5): the pre-merge gate, rebase, R4.
- Note (not a finding): `Array.isArray` on a record or `object`-typed operand is decided `false`; in the model's value domain a record is never an array (the front refuses passing an array where a record is expected: probe `f([1, 2])` with `f(x: {length: number})` → refused), consistent with `typeof`.

### 2026-12-01T09:05Z · wf23-impl-T-P2-36 · in-progress → review (review findings F1–F3 fixed)
- Did (tests and fixture only; no source change):
  - [x] F1: `narrow-translator-refusals.test.ts` gains four Node-vs-Lean `#guard` rows at the surrogate range bounds: `u #[0xD800, 0xDC00]` → 10 (U+10000, one two-unit element), `u #[0xDBFF, 0xDFFF]` → 10 (U+10FFFF, one), `u #[0xD7FF, 0xDC00]` → 2 (two elements), `u #[0xDBFF, 0xE000]` → 2 (two). Node (`countCodePoints` of the fixture on `String.fromCharCode(...)`, 2026-12-01): 10, 10, 2, 2.
  - [x] F2: `stmt.test.ts` "keeps TSL-E508 for a read…": `let n; if (x) n = 1 else { return n; n = 2 }; return n` → TSL-E508 (a read in the else branch).
  - [x] F3: `stmt.test.ts` "emits the placeholder…": `let n: bigint` → `let mut n : Int := (0 : Int)`, `let n: "a"` → a `JsString.ofUtf16 "a"` placeholder. Real-compiler rows: fixture `pickBig(c, a: bigint, b: bigint)` and `litWrite(c)` (`let r: "a"`), with `#guard`s `pickBig true 1 2 = 1`, `pickBig false 1 2 = 2`, `litWrite true = "a"`, `litWrite false = "b"` (Node: 1n, 2n, "a", "b"), and text assertions in "emits each construct…". The bigint row takes its values from parameters: the front refuses a `1n` literal here (`TSL-E100`), `BigInt(1)` (`TSL-E213`) and `b + b` (`TSL-E212`) — front behaviour, unchanged, not this task's.
- Mutations (each alone, restored; script in the private scratch dir): 10 run, 10 killed.
  - M30 `55296`→`55297`, M31 `56319`→`56318`, M32 `56320`→`56321`, M33 `57343`→`57342`, M34 `55296`→`55295`, M35 `57343`→`57344` → each killed by narrow "type-checks with the real compiler and evaluates to the Node results" (the new bound rows).
  - M36 `if (t === "read" || e === "read")` → `if (t === "read")` → stmt.test "keeps TSL-E508 for a read that a write does not precede on every path".
  - M37 bigint placeholder → `undefined` → stmt.test "emits the placeholder…" + narrow "emits each construct…"; M38 literal placeholder → `undefined` → same two; M39 bigint placeholder a `JsNum` literal (ill-typed) → narrow "emits each construct…".
- Pre-review gate (§7): `npx vitest run packages/translate` → exit 0, 98 files, 1169 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0; `--step 74-corpus-lean` → exit 0 (no source change since the previous entry; 75 not re-run: translator output unchanged, `gen-corpus-lean --check` byte-identical).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (stale-tracker warnings only); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 0, 138 byte-identical; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → 0.
- Acceptance: Node-vs-Lean rows → `npx vitest run packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 3 passed; `pnpm check` exits 0: deferred to §9 step 5.
- Touches: unchanged (all edits in `packages/translate/test/stmt.test.ts`, `narrow-translator-refusals.test.ts` and its fixture dir); the `vitest.config.ts` hunk is still the one `SPAWNING_TESTS` entry (shared-append, §8).
- Flakes: none (load 33–41, other waves).
- Next: reviewer — finding-specific tests and mutations, then §9 step 5 / train.

### 2026-12-01T09:30Z · wf23-rev-T-P2-36 · review (approved (train))
- Re-review after changes requested (§9: steps 1–4 for the new diff 89f7f98d..84948302, finding-specific tests and mutations, then the pre-merge gate on the rebased tree).
- §9 step 1: the new diff is tests and fixture only (`narrow-translator-refusals.test.ts`, its `input.ts`, `stmt.test.ts`), inside touches; whole-branch diff inside touches (the `vitest.config.ts` hunk is the one `SPAWNING_TESTS` entry, shared-append per §8, owner decision 2026-12-01); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviation (bigint row from parameters, the front refusing `1n`/`BigInt(1)`/`b + b` here) accepted: the row still makes Lean elaborate and evaluate the `(0 : Int)` placeholder. Step-75 not re-run by the implementer: accepted (no source change), and re-run by the reviewer below.
- Findings F1–F3 verified closed:
  - F1: Node values reproduced (`node --experimental-strip-types` on the fixture, `String.fromCharCode(...)`): `[D800,DC00]` 10, `[DBFF,DFFF]` 10, `[D7FF,DC00]` 2, `[DBFF,E000]` 2 — match the four new `#guard` rows.
  - F2: the else-branch read case is present and kills the `e === "read"` removal.
  - F3: bigint/literal placeholders pinned in stmt.test and by real-compiler rows; Node `pickBig(true,1n,2n)` 1n, `pickBig(false,…)` 2n, `litWrite(true)` "a", `litWrite(false)` "b" reproduced.
- §9 step 2: `npx vitest run packages/translate/test/narrow-translator-refusals.test.ts packages/translate/test/stmt.test.ts` → exit 0, 26 passed.
- §9 step 3 (reviewer mutations, independent, each alone and restored; tests narrow-translator-refusals + stmt + expr): 12 run, 12 killed, 0 survivors.
  - `55296`→`55297`, `x ≤ 56319`→`x ≤ 56318`, `56320`→`56321`, `k ≤ 57343`→`k ≤ 57342`, `x ≤ 56319`→`x < 56319` → each killed by narrow "type-checks with the real compiler…".
  - `t === "read" || e === "read"` → `t === "read"` → stmt.test "keeps TSL-E508 for a read…".
  - bigint placeholder → `undefined`; literal placeholder → `undefined`; bigint placeholder as a `JsNum` 0 (ill-typed) → each killed by stmt.test "emits the placeholder…" + narrow "emits each construct…" + real compiler; literal placeholder as `""` of type str → stmt.test "emits the placeholder…".
  - test mutations: guard `[DBFF,DFFF]` expected 10→2; `pickBig true 1 2` expected 1→2 → each killed (real compiler).
- Rebase onto main 58aa7626: one conflict in the `spec/README.md` Change History cell (T-P2-17's 1.265 on main): both entries kept, ours re-numbered to 1.266 and the Revision bumped to 1.266 (§8). EL-COMP-008 merged cleanly (1.56 above main's 1.55).
- R4: the task lists no regenerated artifact; `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; no digest input changed.
- Pre-merge gate on the rebased tree (§9 step 5 / §9.1):
  - `npx vitest run packages/translate` → exit 0, 99 files, 1166 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0; `--step 74-corpus-lean` → exit 0; `--step 75-lake-corpus` → exit 0
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 10 passed
  - cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (stale-tracker warnings only); spec `check-registries`, `check-links`, `check-ccr` → 0 (262 registered, 262 cited).
- Full gate: not run (merge train, §9.1); the "`pnpm check` exits 0" line is ticked by the train. Baseline-only: n/a (no full run).
- Flakes: none (load 28–33, other waves).
- Verdict: approved (train)
train: ready

### 2026-12-01T10:40Z · wf23-train-2 · review → in-progress (changes requested by train wf23-train-2)
- Changes requested: **rebase conflict with T-P6-35** (merged on main by train wf27-train-1, CCR-EL-271). Cherry-picking this branch onto main e37503fc stops at d90a69e7 with two conflicts: `spec/README.md` (Document Control Revision and the Change History cell: main has 1.268 / CCR-EL-271, this branch 1.266 / CCR-EL-268) and `spec/components/008-tsl-diagnostics.md` (Change History: both add revision 1.56, CCR-EL-271 vs CCR-EL-268).
- [x] rebase onto main, keep both entries in both cells (§8 append-only), renumber this task's entries (spec/README above 1.268, EL-COMP-008 above main's 1.56) and bump both revisions; re-run the spec checks (`check-registries`, `check-links`, `check-ccr`) and the pre-merge gate, then `train: ready` again.
- Not carried by train wf23-train-2; no full gate ran on this branch.

### 2026-12-01T11:20Z · wf23-impl-T-P2-36 · in-progress → review
- Did: rebased the branch onto main 5a7ed394 (which carries T-P6-35, CCR-EL-271). One stop, at the spec commit (originally d90a69e7): both conflicts resolved per §8 (append-only Change History cells), both entries kept, this task's renumbered:
  - `spec/README.md`: main's 1.268 (CCR-EL-271), 1.267, 1.266 kept; CCR-EL-268 entry prepended as **1.269**, Revision 1.268 → **1.269**; the entry's cross-reference updated to "EL-COMP-008 revision 1.57".
  - `spec/components/008-tsl-diagnostics.md`: main's 1.56 (CCR-EL-271) kept; CCR-EL-268 entry prepended as **1.57**, Revision → **1.57**. The `TSL-E500` / `TSL-E508` rows applied without conflict (T-P6-35 changed only `TSL-E122`).
  - `vitest.config.ts`: the single `SPAWNING_TESTS` line applied cleanly (shared list, §8).
  - No code, test or fixture change; no new guard or branch, so no new mutations (the previous entries' list stands).
- Commands (in /home/yopu/Project/Perso/tsl-T-P2-36, on the rebased tree):
  - `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `node spec/scripts/check-links.mjs` → exit 0 (262 links); `node spec/scripts/check-ccr.mjs` → exit 0 (265 registered, 265 cited)
  - `node scripts/check-plan.mjs` → exit 0 (585 tasks, 8 warnings); `node scripts/check-front-hygiene.mjs` → exit 0; `pnpm typecheck:packages` → exit 0
  - `npx vitest run packages/translate` → exit 0, 99 files, 1166 passed
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 2 files, 10 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → 0; `--step 88-census-generality-fresh` → 0; `--step 74-corpus-lean` → 0; `--step 75-lake-corpus` → 0 (one module per command)
- `pnpm check` exits 0: deferred to §9 step 5 (merge train).
- Flakes: none (load 13–17).
- Note: T-P6-27 (in review, wf25) also renumbered itself onto main e37503fc as spec/README 1.269 / EL-COMP-008 1.57; whichever of the two lands second keeps both entries and renumbers per §8.
- Open: none new.

### 2026-12-01T11:25Z · wf23-rev-T-P2-36 · review (approved (train))
- Re-review after the train bounce (rebase conflict with T-P6-35). Branch head 351e9480 on main 5a7ed394 (`git merge-base --is-ancestor main HEAD` → yes; main unchanged during the review).
- §9 step 1: `git range-diff 58aa7626..40e12f0b 5a7ed394..62b8d6e6` (previous approved branch vs the rebased one): every code, test and fixture commit is identical (`=`); only the spec commit differs, by the conflict resolution: `spec/README.md` keeps main's 1.268 (CCR-EL-271), 1.267, 1.266 and prepends CCR-EL-268 as 1.269 (Revision 1.269, cross-reference "EL-COMP-008 revision 1.57"); `spec/components/008-tsl-diagnostics.md` keeps main's 1.56 (CCR-EL-271) and prepends CCR-EL-268 as 1.57 (Revision 1.57); the E500/E508 rows unchanged from the approved version. §8 append-only rule followed. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; whole diff inside touches (the `vitest.config.ts` hunk is the one `SPAWNING_TESTS` entry, shared-append per §8, owner decision 2026-12-01). Main between 58aa7626 and 5a7ed394 changed no file under `packages/translate` (only `vitest.config.ts` SPAWNING_TESTS lines). Implementer note on T-P6-27 (also numbered spec/README 1.269 / EL-COMP-008 1.57 on its branch) accepted: whichever lands second renumbers per §8; not a finding here.
- §9 step 2: `npx vitest run packages/translate/test/narrow-translator-refusals.test.ts` (in the package run below) → passed; acceptance "Node-vs-Lean rows" holds.
- §9 step 3 (spec probes, the only new diff; each alone, restored with `git checkout --`): CCR-EL-268 citation in EL-COMP-008 renamed → `check-ccr` exit 1 (killed); register entry renamed CCR-EL-999 → `check-ccr` exit 1 (killed). Code mutations from the previous review (12 run, 12 killed) stand: code commits identical by range-diff.
- §9 step 4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (585 tasks, 8 warnings); `gen-corpus-lean --check` → 0, 138 byte-identical; `gen-tsir-goldens --check` → 0, 51 byte-identical; `check-registries` → 0; `check-links` → 0 (262); `check-ccr` → 0 (265 registered, 265 cited).
- R4: the task lists no regenerated artifact; both generators byte-identical above; no digest input changed.
- Pre-merge gate (§9 step 5 / §9.1) on the rebased tree:
  - `npx vitest run packages/translate` → exit 0, 99 files, 1166 passed
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 2 files, 10 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → 0; `--step 88-census-generality-fresh` → 0; `--step 74-corpus-lean` → 0; `--step 75-lake-corpus` → 0 (one module per command)
- Full gate: not run (merge train, §9.1); the "`pnpm check` exits 0" line is ticked by the train. Baseline-only: n/a (no full run).
- Flakes: none (load 15–22, other waves).
- Verdict: approved (train)
train: ready

### 2026-12-01T11:42Z · wf23-train-3 · review → in-progress (changes requested by train wf23-train-3)
- Changes requested: **rebase conflict with T-P6-27** (merged on main 299b745c, solo, CCR-EL-266). T-P6-27 landed as `spec/README.md` 1.269 and `spec/components/008-tsl-diagnostics.md` 1.57, the same numbers this branch uses for CCR-EL-268. Cherry-picking 5a7ed394..eb95745f onto main 299b745c in a detached stack worktree stops at the spec commit (originally 69b79a7e, "EL-COMP-008 1.56 and spec/README 1.263 (CCR-EL-268)") with two conflicts: `spec/README.md` (Document Control Revision and the Change History cell) and `spec/components/008-tsl-diagnostics.md` (Revision and Change History). `vitest.config.ts` merges cleanly (shared `SPAWNING_TESTS`, §8). `git merge-tree --write-tree main tsl/T-P2-36-narrow-translator-refusals` reports the same two files.
- [x] rebase onto main, keep both entries in both cells (§8 append-only), renumber this task's entries (spec/README above 1.269, EL-COMP-008 above 1.57, and the cross-reference in the CCR-EL-268 entry) and bump both revisions; re-run the spec checks (`check-registries`, `check-links`, `check-ccr`) and the pre-merge gate, then `train: ready` again.
- Not carried by train wf23-train-3; not boarded (the board held train wf28-train-2); no full gate ran on this branch.

### 2026-12-01T12:50Z · wf23-impl-T-P2-36 · in-progress → review
- Did: rebased the branch onto main 8c73d453 (which carries T-P6-27, CCR-EL-266, and T-P2-67, CCR-EL-272). One stop, at the spec commit (originally 69b79a7e); both conflicts resolved per §8 (append-only Change History cells), both entries kept, this task's renumbered:
  - `spec/README.md`: main's 1.270 (CCR-EL-266), 1.269 (CCR-EL-272), 1.268 … kept; CCR-EL-268 entry prepended as **1.271**, Revision 1.270 → **1.271**; the entry's cross-reference updated to "EL-COMP-008 revision 1.58".
  - `spec/components/008-tsl-diagnostics.md`: main's 1.57 (CCR-EL-266) kept; CCR-EL-268 entry prepended as **1.58**, Revision → **1.58**. The `TSL-E500` / `TSL-E508` rows applied without conflict (T-P6-27 added only `TSL-E246`).
  - `vitest.config.ts`: the single `SPAWNING_TESTS` line applied cleanly; it is outside `touches` by the owner decision of 2026-12-01 (PROTOCOL §8: `SPAWNING_TESTS` is shared like an append-only list, a membership-only hunk counts as inside touches, no §7 exception (b)).
  - No code, test or fixture change; no new guard or branch, so no new mutations (the previous entries' list stands). T-P6-27 changed translate test fixtures only (index-semantics, flow-conversions, index-eval-order), none of this task's files.
- Commands (in /home/yopu/Project/Perso/tsl-T-P2-36, on the rebased tree):
  - `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `node spec/scripts/check-links.mjs` → exit 0 (262 links); `node spec/scripts/check-ccr.mjs` → exit 0 (267 registered, 267 cited)
  - `node scripts/check-plan.mjs` → exit 0 (585 tasks, 5 warnings: stale trackers, active 008/README overlaps with T-P3-10 and T-P6-04, both append-only); `node scripts/check-front-hygiene.mjs` → exit 0; `pnpm typecheck:packages` → exit 0
  - `npx vitest run packages/translate` → exit 0, 100 files, 1170 passed
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 2 files, 10 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → 0; `--step 88-census-generality-fresh` → 0; `--step 74-corpus-lean` → 0; `--step 75-lake-corpus` → 0 (one module per command)
  - `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical (no regenerated artifact changes; none listed)
- `pnpm check` exits 0: deferred to §9 step 5 (merge train).
- Flakes: none (load 10–20).
- Open: none new.

### 2026-12-01T11:57Z · wf23-rev-T-P2-36 · review (approved (train))
- Re-review after the train wf23-train-3 bounce (rebase conflict with T-P6-27). Branch head af9bfe59 on main 8c73d453 (`git merge-base --is-ancestor main HEAD` → yes; main unchanged during the review, so no further rebase needed).
- §9 step 1: `git diff --stat 014bf7ff HEAD` → only this task file changed since the last code/test commit (code, tests, fixture identical to the reviewed version). The new diff is the spec conflict resolution: `spec/README.md` keeps main's 1.270 (CCR-EL-266), 1.269 (CCR-EL-272), 1.268 (CCR-EL-271) and prepends CCR-EL-268 as 1.271 (Revision 1.271, cross-reference "EL-COMP-008 revision 1.58"); `spec/components/008-tsl-diagnostics.md` keeps main's 1.57 (CCR-EL-266), 1.56 and prepends CCR-EL-268 as 1.58 (Revision 1.58); E500/E508 rows as approved. §8 append-only rule followed; no revision number of this task duplicated (the duplicates 1.128/1.137/1.141 in spec/README exist on main, pre-existing). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Whole diff inside touches: the `vitest.config.ts` hunk is the one `SPAWNING_TESTS` entry, which PROTOCOL §8 (owner decision 2026-12-01) makes shared-append and counts as inside touches; no §7 exception (b). Deviation claim "none" holds.
- §9 step 2 (acceptance): Node-vs-Lean rows → `npx vitest run packages/translate/test/narrow-translator-refusals.test.ts` passed (in the package run below, and alone in step 3 before mutation); "`pnpm check` exits 0" left to the train.
- §9 step 3 (independent probes, each alone, restored with `git checkout --`): 3 run, 3 killed, 0 survivors.
  - CCR-EL-268 citation in EL-COMP-008 renamed CCR-EL-998 → `check-ccr` exit 1; register entry renamed CCR-EL-999 → `check-ccr` exit 1.
  - `expr.ts` surrogate bound `55296`→`55297` on the new base → narrow-translator-refusals "type-checks with the real compiler…" fails (1 failed | 2 passed).
- §9 step 4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (585 tasks, 5 warnings: stale trackers, append-only overlaps); `gen-corpus-lean --check` → 0, 138 byte-identical; `gen-tsir-goldens --check` → 0, 51 byte-identical; `check-registries` → 0 (5); `check-links` → 0 (262); `check-ccr` → 0 (267 registered, 267 cited).
- R4: the task lists no regenerated artifact; both generators byte-identical; no digest input changed.
- Pre-merge gate (§9 step 5 / §9.1) on the rebased tree af9bfe59:
  - `npx vitest run packages/translate` → exit 0, 100 files, 1170 passed
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 2 files, 10 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → 0; `--step 88-census-generality-fresh` → 0; `--step 74-corpus-lean` → 0; `--step 75-lake-corpus` → 0 (one module per command)
- Full gate: not run (merge train, §9.1); the "`pnpm check` exits 0" line is ticked by the train. Baseline-only: n/a (no full run).
- Flakes: none (load 16–52, other waves; check-steps started after the 1-minute load fell below 24).
- Verdict: approved (train)
train: ready

### 2026-12-01T12:31Z · wf23-train-4 · review → in-progress (changes requested by train wf23-train-4)
- Changes requested: **rebase conflict with T-P0-69** (merged on main ffbccd7f by train wf28-train-2, CCR-EL-261). T-P0-69 landed `spec/README.md` Revision **1.271** with its CCR-EL-261 entry, the same revision number this branch uses for CCR-EL-268. `git merge-tree --write-tree --name-only main tsl/T-P2-36-narrow-translator-refusals` (main ffbccd7f, branch 2b5dfc60) reports one conflict: `spec/README.md` (Document Control Revision and the Change History cell). `spec/components/008-tsl-diagnostics.md` and `vitest.config.ts` merge cleanly (T-P0-69 did not touch EL-COMP-008).
- [x] rebase onto main, keep both entries in the Change History cell (§8 append-only), renumber this task's entry above 1.271 (main's 1.271 is CCR-EL-261) and bump the Revision; the EL-COMP-008 1.58 cross-reference in the CCR-EL-268 entry stays valid unless main moves EL-COMP-008 again. Re-run the spec checks (`check-registries`, `check-links`, `check-ccr`), check-step 88 (T-P0-69 regenerated the generality census, so confirm `88-census-generality-fresh` still passes on the rebased tree) and the pre-merge gate, then `train: ready` again.
- Not carried by train wf23-train-4: the board `.git/tsl-train` was held by train wf28-train-2 and then wf26-train-1 throughout; this train never boarded and ran no full gate on this branch.

### 2026-12-01T12:36Z · wf23-impl-T-P2-36 · in-progress → review
- Did: rebased the branch onto main ffbccd7f (which carries T-P0-69, CCR-EL-261, `spec/README.md` 1.271). One stop, at the spec commit (originally e66766f0); one conflict, `spec/README.md`, resolved per §8 (append-only Change History cell): main's 1.271 (CCR-EL-261), 1.270 (CCR-EL-266) … kept; the CCR-EL-268 entry prepended as **1.272**, Revision 1.271 → **1.272**. Its cross-reference "EL-COMP-008 revision 1.58" stays valid (main did not move EL-COMP-008; T-P0-69 touched EL-COMP-005 only). `spec/components/008-tsl-diagnostics.md` and `vitest.config.ts` (`SPAWNING_TESTS` membership line, shared-append per §8) applied cleanly.
  - No code, test or fixture change; no new guard or branch, so no new mutations (the earlier entries' list stands). T-P0-69 changed `packages/front/src/lower/module-init.ts`, translate module-statements fixtures/test and the generality census, none of this task's files.
- Commands (in /home/yopu/Project/Perso/tsl-T-P2-36, on the rebased tree):
  - `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `node spec/scripts/check-links.mjs` → exit 0 (262 links); `node spec/scripts/check-ccr.mjs` → exit 0 (268 registered, 268 cited)
  - `node scripts/check-plan.mjs` → exit 0 (585 tasks, 5 warnings: stale trackers, append-only overlaps); `node scripts/check-front-hygiene.mjs` → exit 0; `pnpm typecheck:packages` → exit 0
  - `npx vitest run packages/translate` → exit 0, 100 files, 1171 passed
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 2 files, 10 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → 0; `--step 88-census-generality-fresh` → 0 (T-P0-69's regenerated census still fresh with this branch); `--step 74-corpus-lean` → 0; `--step 75-lake-corpus` → 0 (one module per command)
  - `node scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical; `node scripts/gen-corpus-lean.mjs --check` → 138 byte-identical (no regenerated artifact changes; none listed)
- `pnpm check` exits 0: deferred to §9 step 5 (merge train).
- Flakes: none (load 22–36, other waves).
- Open: none new.

### 2026-12-01T12:45Z · wf23-rev-T-P2-36 · review (approved (train))
- Re-review after the train wf23-train-4 bounce (rebase conflict with T-P0-69). Branch head a275c415 on main ffbccd7f (`git merge-base --is-ancestor main HEAD` → yes; main unchanged during the review, so no further rebase needed).
- §9 step 1: `git range-diff 8c73d453..af9bfe59 ffbccd7f..a275c415` → every code, test, fixture and EL-COMP-008 commit identical (`=`); the only changed commit is the spec one, and only in `spec/README.md`: main's 1.271 (CCR-EL-261), 1.270 (CCR-EL-266), 1.269 (CCR-EL-272) … kept, CCR-EL-268 prepended as 1.272, Revision 1.271 → 1.272 (§8 append-only). EL-COMP-008 on main is still 1.57, so the entry's cross-reference "EL-COMP-008 revision 1.58" holds. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Whole diff inside touches: the `vitest.config.ts` hunk is the one `SPAWNING_TESTS` entry, shared-append per PROTOCOL §8 (owner decision 2026-12-01), so no §7 exception (b). Deviation claim "none" holds.
- §9 step 2 (acceptance): Node-vs-Lean rows → `npx vitest run packages/translate/test/narrow-translator-refusals.test.ts` passed (in the package run below); "`pnpm check` exits 0" left to the train.
- §9 step 3 (independent probes, each alone, restored with `git checkout --`): 3 run, 3 killed, 0 survivors.
  - CCR-EL-268 register entry renamed CCR-EL-997 → `check-ccr` exit 1; EL-COMP-008 citation renamed CCR-EL-996 → `check-ccr` exit 1.
  - `expr.ts` surrogate bound `55296`→`55297` on the new base → narrow-translator-refusals fails (1 failed | 2 passed).
- §9 step 4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (585 tasks, 5 warnings); `gen-corpus-lean --check` → 0, 138 byte-identical; `gen-tsir-goldens --check` → 0, 51 byte-identical; `check-registries` → 0 (5); `check-links` → 0 (262); `check-ccr` → 0 (268 registered, 268 cited).
- R4: the task lists no regenerated artifact; both generators byte-identical; no digest input changed.
- Pre-merge gate (§9 step 5 / §9.1) on a275c415:
  - `npx vitest run packages/translate` → exit 0, 100 files, 1171 passed
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 2 files, 10 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → 0; `--step 88-census-generality-fresh` → 0; `--step 74-corpus-lean` → 0; `--step 75-lake-corpus` → 0 (one module per command)
- Full gate: not run (merge train, §9.1); the "`pnpm check` exits 0" line is ticked by the train. Baseline-only: n/a (no full run).
- Flakes: none (load 20–39, other waves).
- Verdict: approved (train)
train: ready

### 2026-12-01T13:30Z · wf23-train-5 · review → in-progress (changes requested by train wf23-train-5)
- Changes requested: **rebase conflict with T-P6-04** (merged on main 07b384c3 by train wf25-train-2, CCR-EL-273). Boarded on `.git/tsl-train` at 13:25Z (main 07b384c3, branch a962adbc); `git rebase main` in the detached stack worktree stopped at d4c3cb71 with two conflicts: `spec/README.md` (T-P6-04 landed Revision **1.272** with CCR-EL-273, the number this branch uses for CCR-EL-268) and `spec/components/008-tsl-diagnostics.md` (T-P6-04 landed EL-COMP-008 Revision **1.58** with CCR-EL-273 / `TSL-E007`, the number this branch uses). Rebase aborted; the branch is unchanged at a962adbc.
- [x] rebase onto main, keep both entries in each Change History cell (§8 append-only): renumber CCR-EL-268 to spec/README 1.273 and EL-COMP-008 1.59, bump both Revisions, and update the "EL-COMP-008 revision 1.58" cross-reference in the spec/README entry to 1.59. Re-run the spec checks (`check-registries`, `check-links`, `check-ccr`), check-step 88 (T-P6-04 regenerated the generality census, so confirm `88-census-generality-fresh` still passes on the rebased tree) and the pre-merge gate, then `train: ready` again.
- Not carried by train wf23-train-5: no full gate ran on this branch.

### 2026-12-01T14:35Z · wf23-impl-T-P2-36 · in-progress → review
- Did: rebased the branch onto main 07b384c3 (which carries T-P6-04, CCR-EL-273, `spec/README.md` 1.272 and EL-COMP-008 1.58). One stop, at the spec commit (originally d4c3cb71); two conflicts, both resolved per §8 (append-only Change History cells), keeping main's entries: `spec/README.md` CCR-EL-268 prepended as **1.273** above main's 1.272 (CCR-EL-273), Revision 1.272 → **1.273**; `spec/components/008-tsl-diagnostics.md` CCR-EL-268 prepended as **1.59** above main's 1.58 (CCR-EL-273), Revision 1.58 → **1.59**; the spec/README entry's cross-reference "EL-COMP-008 revision 1.58" updated to **1.59**. The `TSL-E500` / `TSL-E508` code-table rows applied cleanly (T-P6-04 changed other rows). The other 19 commits applied without conflict; `git diff main --stat` lists the same 12 files as before (the `vitest.config.ts` hunk is the one `SPAWNING_TESTS` entry, shared like an append-only file, §8).
  - No code, test or fixture change; no new guard or branch, so no new mutations (the earlier entries' list stands).
- Commands (in /home/yopu/Project/Perso/tsl-T-P2-36, on the rebased tree):
  - `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `node spec/scripts/check-links.mjs` → exit 0 (262 links); `node spec/scripts/check-ccr.mjs` → exit 0 (269 registered, 269 cited)
  - `node scripts/check-plan.mjs` → exit 0 (585 tasks, 3 warnings: stale trackers on the branch, by design); `node scripts/check-front-hygiene.mjs` → exit 0; `pnpm typecheck:packages` → exit 0
  - `npx vitest run packages/translate` → exit 0, 100 files, 1171 passed
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 10 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → 0; `--step 88-census-generality-fresh` → 0 (T-P6-04's regenerated census still fresh with this branch); `--step 74-corpus-lean` → 0; `--step 75-lake-corpus` → 0 (one module per command)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical (no regenerated artifact changes; none listed)
- `pnpm check` exits 0: deferred to §9 step 5 (merge train).
- Flakes: none (load 5–20).
- Open: none new.

### 2026-12-01T13:35Z · wf23-rev-T-P2-36 · review (approved (train))
- Re-review after the train wf23-train-5 bounce (rebase conflict with T-P6-04). Branch head 15b23cc8 on main 07b384c3 (`git merge-base --is-ancestor main HEAD` → yes; main unchanged during the review, so no further rebase needed).
- §9 step 1: `git range-diff ffbccd7f..a962adbc 07b384c3..d57feeaf` → every code, test, fixture and handoff commit identical (`=`); the only changed commit is the spec one (`!`, 551f4e2a). Its new `spec/` diff vs main: `spec/README.md` CCR-EL-268 prepended as 1.273 above main's 1.272 (CCR-EL-273), 1.271 (CCR-EL-261) … kept, Revision 1.272 → 1.273, cross-reference "EL-COMP-008 revision 1.59"; `spec/components/008-tsl-diagnostics.md` CCR-EL-268 prepended as 1.59 above main's 1.58 (CCR-EL-273), Revision 1.58 → 1.59; the `TSL-E500` / `TSL-E508` rows replace main's current rows (T-P6-04 did not change them). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. 12 files, all inside touches; the `vitest.config.ts` hunk is the one `SPAWNING_TESTS` entry, shared-append per PROTOCOL §8 (owner decision 2026-12-01, restated in the relayed user request), so no §7 exception (b). Deviation claim "none" holds.
- §9 step 2 (acceptance): Node-vs-Lean rows → `npx vitest run packages/translate/test/narrow-translator-refusals.test.ts` passed (in the runs below); "`pnpm check` exits 0" left to the train.
- §9 step 3 (independent probes, each alone, restored with `git checkout --`): 3 run, 3 killed, 0 survivors.
  - EL-COMP-008 Change History citation CCR-EL-268 → CCR-EL-996 → `check-ccr` exit 1; spec/README register entry CCR-EL-268 → CCR-EL-997 → `check-ccr` exit 1.
  - `expr.ts` surrogate bound `k ≤ 57343` → `k ≤ 57342` on the new base → narrow-translator-refusals fails (1 failed | 2 passed).
- §9 step 4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (585 tasks, 3 warnings: stale trackers on the branch); `gen-corpus-lean --check` → 0, 138 byte-identical; `gen-tsir-goldens --check` → 0, 51 byte-identical; `check-registries` → 0 (5); `check-links` → 0 (262); `check-ccr` → 0 (269 registered, 269 cited).
- R4: the task lists no regenerated artifact; both generators byte-identical; no digest input changed.
- Pre-merge gate (§9 step 5 / §9.1) on 15b23cc8:
  - `npx vitest run packages/translate` → exit 0, 100 files, 1171 passed
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrow-translator-refusals.test.ts` → exit 0, 2 files, 10 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → 0; `--step 88-census-generality-fresh` → 0; `--step 74-corpus-lean` → 0; `--step 75-lake-corpus` → 0 (one module per command)
- Full gate: not run (merge train, §9.1); the "`pnpm check` exits 0" line is ticked by the train. Baseline-only: n/a (no full run).
- Flakes: none (load 2.5–6.5).
- Verdict: approved (train)
train: ready

### 2026-12-01T14:20Z · wf23-train-6 · review → done
- Merge train wf23-train-6 (PROTOCOL §9.1): boarded alone on `.git/tsl-train` (main 07b384c3, branch 57246c00). Stack in the detached worktree `../tsl-train-wf23-6`: the branch already sat on main 07b384c3, so the rebase was a no-op (stack top 57246c00). R4: no regenerated artifact listed; nothing regenerated.
- full gate: train wf23-train-6, `pnpm check` on 57246c00 → exit 0, "run-check: all steps passed"; vitest 3 failed | 12610 passed (12613), the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` baseline; baseline-only: yes. No flakes (load 2–20). main did not move during the gate.
- Status done; merged `--ff-only` by the train.
