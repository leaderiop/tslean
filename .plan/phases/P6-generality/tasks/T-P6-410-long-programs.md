---
id: T-P6-410
title: "The cost of a program grows with the square or the cube of its length for chains of functions over an object and for many literals in one function, and a walk over calls overflows the stack"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-27T18:13Z
size: L
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/effects.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/declaration-order.test.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/refusal-closure.test.ts"
  - "packages/front/test/support/calls-made.ts"
  - "packages/front/test/support/node-stubs.d.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/dead-functions.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/test/initialiser-reach.test.ts"
  - "packages/translate/test/mutation-emit-program.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/open-function-locals.test.ts"
  - "packages/tsir/src/clock.ts"
  - "packages/tsir/src/graph.ts"
  - "packages/tsir/src/groups.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/walk.ts"
  - "packages/tsir/test/graph.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/translate/test/function-uses-skipped.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/recorded/**"
kpis: []
adrs: []
evidence: []
---

# T-P6-410 — Long programs

> **Filed 2026-12-27T18:13Z under PROTOCOL §16** by obj-O7, on the coordinator's order, from the repair of T-P6-302 of 2026-12-27.

## Goal
The time of the front end and of the translator grows with the size of the program, and no walk of `packages/front`, `packages/tsir` or `packages/translate` has a depth that grows with the number of its declarations, statements, members or branches.

## Why
Processor time, on main and on the train of O5 alike:

| Program | sizes | `extractProgram` | `translate` |
| --- | --- | --- | --- |
| functions that hand an object on, callee first | 500 / 1000 / 2000 | 1.3 / 4.4 / 14.2 s | 0.2 / 0.4 / 0.9 s |
| functions that answer the object the next one answers, caller last | 500 / 1000 / 2000 | 1.1 / 3.3 / 15.9 s | 0.1 / 0.2 / 0.4 s |
| the same, caller first | 500 / 1000 / 2000 | 2.6 / 10.7 / 47.3 s | 0.1 / 0.2 / 0.4 s |
| a ring of functions over an object | 500 / 1000 / 2000 | 2.8 / 7.2 / 24.7 s | 0.3 / 0.5 / 1.1 s |
| function literals in one function | 200 / 400 / 800 | 1.2 / 3.3 / 10.8 s | 3.1 / 23.5 / 176.7 s |

8,000 functions `f<i>(n): void { return f<i+1>(n) }` end `translate` in a stack overflow (`components` in `packages/translate/src/program.ts`).

## Read first
- `packages/front/test/scale-sweep.test.ts`; `packages/front/test/foreign-calls-in-cycles.test.ts` (growth by counted reads).
- `packages/front/src/foreign-writes.ts#summary` and `#foreignOf`: a walk over calls without a stack.

## Instructions
1. Each quadratic and cubic cost above by its cause, in the profile; the result of the program does not change.
2. Every walk over calls, types that mention one another, statements, members or branches whose depth grows with the program: found by reading and by one generated program per shape.
3. The branch starts at the train of O5, which holds T-P6-302.

## Acceptance criteria
- [x] Tests, red before, that fail in seconds: one generated program per shape (chain, ring, nesting, long lists of statements, members, branches, literals), growth by counted steps
- [x] The table above measured again
- [x] `node scripts/compare-outputs.mjs`: no program changed; `record-tsir.mjs --check` equal
- [x] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The depth of an expression that TypeScript itself cannot check.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:49Z · obj-O7 · claimed → review
- Did:
  - `packages/tsir/src/graph.ts` (new): `stronglyConnected`, `mentionedFirst`, `addReaching` and `settle`, all without recursion. `settle` finds facts by rounds and visits only what reads a changed fact, in the order of the full rounds, so each message and each "first cause" stays the same. It replaces the "repeat over all until nothing changes" loops of `front`, `tsir` and `translate`. One is left, in `packages/drt/src/arbitrary.ts`, which is not in the scope.
  - `closeOverRefusedDependencies` (`module.ts`) reads what a declaration mentions once, and a round visits the users of what the last one took.
  - `functionUses` (`stmt.ts`) is no longer a walk through every later statement for each local function. This was the cubic cost of many literals. A statement that names none of the locals in question only declares its own, and those are read when asked.
  - Walks without a stack: `external.ts` (names), `deadZoneBlocker` (`funs.ts`), `shapes.ts`, `codec.ts`, `type-decls.ts`, `restMarks` (`convert.ts`, for a chain of types).
  - A commit of its own: `#holdsFunction` (`dead-functions.ts`, T-P6-358) met the shared types of T-P6-382 and took a step for each path. It is in the second train already (b0f5a054d).
- Measured (seconds, `extractProgram` / `translate`; wall time on a busy machine, the table under Why is processor time):

  | Program | sizes | before | now |
  | --- | --- | --- | --- |
  | hand an object on, callee first | 500 / 1000 / 2000 | 1.3 / 4.4 / 14.2 and 0.2 / 0.4 / 0.9 | 1.5 / 2.3 / 4.4 and 0.3 / 0.4 / 0.9 |
  | answer the object, caller last | 500 / 1000 / 2000 | 1.1 / 3.3 / 15.9 and 0.1 / 0.2 / 0.4 | 0.6 / 1.2 / 2.3 and 0.1 / 0.2 / 0.5 |
  | the same, caller first | 500 / 1000 / 2000 | 2.6 / 10.7 / 47.3 and 0.1 / 0.2 / 0.4 | 0.9 / 1.3 / 2.4 and 0.2 / 0.3 / 0.4 |
  | a ring | 500 / 1000 / 2000 | 2.8 / 7.2 / 24.7 and 0.3 / 0.5 / 1.1 | 1.7 / 2.6 / 6.3 and 0.4 / 0.6 / 1.7 |
  | literals in one function | 200 / 400 / 800 | 1.2 / 3.3 / 10.8 and 3.1 / 23.5 / 176.7 | 0.8 / 1.2 / 2.5 and 0.1 / 0.2 / 0.4 |
  | 8,000 `void` functions | 8000 | stack overflow | 8.5 and 2.1 |
- Acceptance:
  - `long-programs`, `refusal-closure`, `initialiser-reach`, `mutation-emit-shapes` on beeb03bc8 → 15 failed, 82 passed: 8 shapes by counted steps, the closure over refused declarations, 6 stack overflows. On this branch → all pass.
  - The step of `long-programs` is a call of a function of `packages/*/src`, counted by V8. 240 against 60 of a shape must be below 5; it is 3.8 to 4.2.
  - Nesting has no row: a source nested deeper than 256 levels is refused TSL-E006 on both sides.
  - `node scripts/compare-outputs.mjs --base beeb03bc8` → exit 0: 0 of 659 programs changed (outcome 0, TSIR 0, Lean 0), 0 new, 0 gone. One program has no result on either side: `shared-types`, whose TSIR the tool writes out path by path. Its test passes here.
  - Generated modules with stores of functions between locals, the old translator against the new one: 200 modules on beeb03bc8 and 600 on the base before it (73a6a3b21) → the same text in all.
  - `node scripts/record-tsir.mjs --check` → exit 1 with 11 problems on this base. The owner of the train has made 11 changes of recordings since (six written, five dropped). NOT equal yet: to be run again after the rebase.
  - Targeted: `front`, `tsir`, projects, scope and layers → 7,791 passed, 2 failed; the 2 (rows of `lower-panic-fixtures`) fail on a clean beeb03bc8 too and are repaired in the train. `translate` → 1,890 passed.
  - `npx tsc` over `packages` → clean. `pnpm check`: left to the sentinel (PROTOCOL §9.2)
- Tree: e42834872e244bc15755e94f25a9cfc9a7295432 (before this entry); base beeb03bc8 (`tsl/train-303-358-382`, since moved)
- Baseline-only: no
- Probes: about 60 hand mutants of the new branches. The first pass left about 15 alive; each got a row that kills it, or the branch was found to do nothing and is gone (`shapes.ts`, `module.ts`, `Queue`, `captures.ts`). None is known to survive. Most ran before the rebase on T-P6-382.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: branch `tsl/T-P6-410-long-programs`
- Deviations:
  1. Not flat, T-P6-435: a constant whose value goes through 540 calls (our evaluator, `model-run`), and 1,000 literals that each call the one before (our `foreign-writes.ts`). A ring of types is still read to its depth by `restMarks`; 2,500 pass.
  2. Two savings were taken out because tests forbid them: the answers of the checker about a union kept in the adapter, and `childFields` read once. Both are lines in OBJECTIVES (O7, O3).
- Open: one large union asked at every use still costs its members times its uses.
- Next: rebase on the head the train's owner sends, then `record-tsir.mjs --check` and `compare-outputs.mjs` once more.

### 2026-12-27T23:05Z · obj-O7 (second owner) · finding 1 of the review (agent a4acaf9379d5cf3d7)
- The finding: the skipping walk of `functionUses` tied a local that waited (`const z = w; w = f; const o = z`): when it was judged, `w` had been tied meanwhile.
- The repair: what waits can only be `open`, so it is judged for that alone (`opens`, split off `takes`). Its statement named no tied local, so the full walk never ties it. No wake before a tie is needed. The other half needs no order either: a local becomes `open` only where it is declared, and what waits reads only locals declared before it. Only a `let` and a `for…of` bind a local to a value in the TSIR; the loop variable of a plain `for` and a pattern are `let`s; a parameter and a caught value are in neither set.
- `packages/translate/test/function-uses-skipped.test.ts` (new) compares the uses of the walk that skips with those of the walk through every statement, on 132 functions (11 bodies, 3 functions, 4 lists). For that `stmt.ts` exports `usesWalk`, a switch for tests.
- Red with the old line (`joinedLater`). Mutants: what waits ties → `function-uses-skipped`; what waits never opens, `isOpen` does not wake, `readsOpen` does not wake → `function-uses-skipped` and `open-function-locals`.
- The rewired programs of the reviewer (`fuzz.ts`, 60 s): 4,033 programs, 0 differ; with the old line 9 of 1,844.
- Work of `translate` for 200 / 400 / 800 literals in one function: 2,110,220 / 4,541,244 / 10,367,246 calls, the same as at 2b231eefc.
- `npx tsc -p packages/tsconfig.json` → exit 0. Not run: the whole suites, `compare-outputs` and `record-tsir --check`, which come after the rebase.

### 2026-12-28T01:46Z · a4acaf9379d5cf3d7 (reviewer; entered by obj-O7 from its message) · approved in code at cae98a7d3

- The five commits on 246e88e77 are those reviewed on 1d3590efc (97187b154): `git range-diff` shows `=` for all five.
- The two conflicts with T-P6-382 are resolved rightly: `localDefinitions` in `exact.ts`, the start set of `structural` in `codec.ts`.
- 1d3590efc against 97187b154, nine sets of the reviewer's own, 676 programs, in outcomes, TSIR and Lean: 0 differ. 6,066 rewired
  programs, the walk that skips against the full one: 0 differ. The 11 test files of the change: 1,197 tests passed.
- Open, once, on the final head of the train: `record-tsir --check` and `compare-outputs`. A difference in one of them goes to the reviewer.

### 2026-12-28T05:12Z · obj-O7 · head d9e283c51, tests and recordings alone
`function-uses-skipped`, `initialiser-reach` and `open-function-locals` read recorded programs, as `translate-front-free-guard` asks of every new test of the translator. Still open: the two long runs on the final head of the train.

### 2026-12-28T13:40Z · obj-O7 · on the joint head, c8681b554
- **The closure over refused declarations is written again.** T-P6-488 rewrote the same function and the loop in `types/collect.ts`. Its rules are kept; after the first round only the users of what the last one took are looked at, and the cause of a chain of types is kept once found.
- Against the form of T-P6-488 (9811df7c8): 0 of 701 programs changed (front end), 60,000 generated graphs with cycles equal in names, reasons and order, 300 generated projects equal, whole and as one module.
- Two rows count visits: a chain of functions and a chain of types. Each is red when its shortcut is taken out.
- **A guard:** `why` had no end where a type names an alias that stands for that type. No program is known to give that. The walk stops now at the first type it meets again; the row never ended without it.
- Read by a4acaf9379d5cf3d7 (12b2373a4 approved in code) and by a868d9042a7000864 (all rules of T-P6-488 are there).

**Runs of the four tasks together** (T-P6-410, 435, 476, 484: 25 commits, branch `tsl/O7-gate-1-on-main`). On 8a6f5ce17, over 56b120b04, the join of T-P6-467, 468, 464 and 434:
- `compare-outputs --base 56b120b04`: 0 of 703 programs changed (outcome 0, TSIR 0, Lean 0), 1 new; 2 have no end on both sides.
- Step 89, before and after: 27 of 27 properties PROVEN for semver, 82 of 82 for tempo. No declaration lost.
- 3,074 recorded solver scripts: no answer changed, at most 272 MB.
- Wide tests of the front end: 1,795 of 1,796. The red one, a row of `lower-panic-fixtures`, is red on 56b120b04 without these commits; its repair comes with that join.
- Tests of the translator, `drt`, `smt` and the five files of PROTOCOL §9.2: 2,184 passed.
On c8681b554, over 23a828521 (the same packages): `record-tsir --all` wrote one recording again (f66f3196…, a new sentence of T-P6-467 in the note of an assumption), and the quick checks are green.

### 2026-12-28T13:40Z · obj-O6-rev-382 · review → done
- Verdict: approved at c8681b554, the head over the join of T-P6-467, 468, 464 and 434 (23a828521).
- Read by the reviewer: the six commits of the task are equal to those approved at 12b2373a4 (range-diff). The recording f66f3196… that was made again differs in the note of one assumption, which is the text of T-P6-467, and in the content hash.
- Run by the reviewer on the approved code (12b2373a4 and before): 312 random projects of about 9,080 declarations, the old closure against the new one, equal; 676 programs of nine sets and 6,066 rewired programs, equal.
- Taken from the author's entry above, not repeated: `compare-outputs` with the Lean text (0 of 703 programs changed), step 89 (27 of 27 and 82 of 82 PROVEN), the test files, the quick checks.
- Open: the red row of `lower-panic-fixtures` comes from T-P6-467, not from this task; its repair (`unionParts` in the row flag-dependent-types) lands with that join. After it the branch moves once more; if anything but hashes changes there, the reviewer reads it again.
- `pnpm check`: deferred to the sentinel (PROTOCOL §9.2).
- Next: the gate of T-P6-410, 435, 476 and 484.

### 2026-12-28T13:44Z · obj-O7 · a part of this task is in a commit of T-P6-484
- 908820777 also makes `rows` in `closeOverRefusedDependencies` a map with one row for each id. a4acaf9379d5cf3d7 has read the hunk; the approval stands.

### 2026-12-28T14:57Z · obj-O7 · on main cd8dcff73, be236f7a1
- The 25 commits of the four tasks are unchanged ("=" against 23a828521..c8681b554). One is new, be236f7a1: two tests of this task write their `tsconfig.json` with `programConfig` (T-P6-477). a4acaf9379d5cf3d7 has read it; the approval holds with the results below.

- Quick checks green. `lower-panic-fixtures`, `long-programs`, `refusal-closure`, `declaration-order`, `type-map-checkpoint`, `ownership-params`, `constant-depth`, `function-uses-skipped`, `initialiser-reach`, `open-function-locals`, `graph`: 1,116 of 1,116 passed. The red row of `lower-panic-fixtures` is gone with the repair on main.
- `check-gate-readers --any` green: no new test is missing in `DATA_READERS`.
- Step 89, be236f7a1 against cd8dcff73: 27 of 27 properties PROVEN for semver and 82 of 82 for tempo, before and after.
- After T-P6-493 with 506 is on main, one more short rebase, then the gate.
