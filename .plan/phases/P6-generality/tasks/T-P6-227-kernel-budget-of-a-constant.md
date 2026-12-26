---
id: T-P6-227
title: "The depth budget and the `sort()` rows of the reference run describe Lean's elaborator, not the kernel"
phase: P6
lane: translate
status: done
owner: wf185-impl-T-P6-227
claimed_at: 2026-12-26T00:21Z
size: M
priority: normal
depends_on: [T-P6-222, T-P6-232]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/funs.ts"
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/String.lean"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/**"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "packages/translate/test/fixtures/constant-from-plain-object/**"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/model-run-forms.test.ts"
  - "packages/translate/test/map-get-interpreted.test.ts"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/mutation-model-run-numbers.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/test/fixtures/mutation-model-run/harness.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/constant-undefined-field.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-400
---

# T-P6-227 — a constant over a list of 40 elements is refused, and Lean computes it

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-222, from its probes. Loud: a refusal without need, never a wrong value.

## Goal
The reference run refuses a constant for its size only where Lean's kernel takes too long or fails, and `sort()` has a row.

## Why
Since T-P6-222 the proof of a constant is `by decide +kernel`, not `rfl`. `DEPTH_BUDGET` (250) and the weights `BIND_COST`, `FRAME_COST`, `ELEMENT_COST` and `BUILD_COST` were measured on the elaborator's recursion limit, which the kernel does not have. Measured in one block, whole Lean run, start of 1.5 to 3 s included, on a loaded machine:

| Form | Elements | Estimate | Kernel |
|---|---|---|---|
| `for…of`, `reduce` | 2000 | 16018 | passes |
| `map(f).length` | 2000 | 32027 | passes |
| nested `for…of` | 60 × 60 | 978 | 9.7 s |
| nested `for…of` | 80 × 80 | 1298 | 38 s |
| `new Set([…]).size` | 100 | about 1600 | 8 s |
| `Map#get`, a read of a plain object | 100 | about 1600 | 39 to 42 s |
| `sort()` of numbers | 100 | none | 6 s |
| `sort()` of numbers | 300 | none | 29 s |
| `sort((a, b) => a - b)` | 30 | none | rejected |

So the limit is time, not depth, and it differs by form. `sort()` is refused with the reason that Lean's evaluator does not unfold its merge sort, which the kernel does. The bound of a power, `LEAN_POW_THRESHOLD` (`10^k` with `k` past 256), is the elaborator's too: `floatPast256` of `es-global-functions` is a value for Lean.

## Read first
- `packages/translate/src/model-run.ts`: `DEPTH_BUDGET`, `TEXT_BUDGET`, `Run.note`, `Run.keyed`, `sortDefaultRow`, `LEAN_POW_THRESHOLD`
- `lean/TsLean/Array.lean`: `toSorted`, `sortDefaultStr`; `lean/TsLean/Map.lean`: `set`, `ofEntries`

## Instructions
1. Measure what makes `Map` and `Set` grow faster than their comparisons, and prefer a definition the kernel evaluates in fewer steps to a budget, if no theorem statement changes (amend `touches`).
2. Replace the depth estimate by one of time, measured per form, or show that one budget bounds every form.
3. Give `sort()` and `toSorted()` a row that is Node's order; `sort(cmp)` of two elements or more stays refused unless its definition reduces.
4. Update `KERNEL_COMPUTES` of `constant-initialiser-17.test.ts`, which lists the constants refused without need, to what remains.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-kernel-budget.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows below the limit and a located refusal above it for each form of the table
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rules are killed
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The text limits (`TEXT_LIMIT`, `TEXT_BUDGET`), measured by T-P6-222.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T23:35Z · wf181-impl-T-P6-227 · todo → todo (plan note: not claimed, draft finished)
- Not claimable for 4 h 30 min: `model-run.ts` was held by T-P6-222, then T-P6-216, then T-P6-232, which claimed it within seconds of the merge of T-P6-216. T-P6-232 is in `depends_on` now. T-P6-228 and T-P6-230 wait for the same file.
- The draft is on the local branch `tsl/T-P6-227-kernel-budget` (worktree `../tsl-T-P6-227`, one commit on 7763e8ef2). NOT merged, NOT reviewed. The claim commit is still to be made. It conflicts with the branch of T-P6-232 in `model-run.ts`, `constant-long-text`, `mutation-model-run-exprs` and `mutation-model-run-stmts`.
- `touches` is the list of files of the draft (estimate miss: `funs.ts`, two library files, twelve test files more).
- Measured (Lean 4.34.0):
  - Lean rejects for heartbeats and for depth, never for time. Time follows heartbeats at about 0.5 s of processor per million, for loops and texts alike, and memory grows with them.
  - `Map` and `Set` grow with the square of their keys, no faster; the constant was high. Equality of two texts took 2.6 million heartbeats a comparison, 0.8 with a tail call along the units.
  - A `for…of`, a `reduce` and a search do not nest (22000 elements pass). `map` and `filter` do (4000 pass, 4500 fail), and so do operations put off on a value nobody reads (1600 appends pass, 1800 fail).
  - The kernel evaluates equal terms once: a list with a period hides its cost, so the table of *Why* above is not a base for a budget.
- Draft: one count of work (500000 steps, 65 % of the heartbeats of a declaration) and one of depth (5600); every form at its exact limit is accepted by Lean, the closest at 105 of 200 million heartbeats. `sort()`, `toSorted()` and both with a comparator have rows, after the merge sorts of `Array.lean` were made structural (`stableSort_eq` proves the former one; no statement changes). The power threshold is gone. `KERNEL_COMPUTES` is gone, nothing was left in it.
- Run on the draft: its task tests and 14 neighbouring files, `tests/vitest-projects.test.ts` → 955 passed, after the rebase; the five `gen-* --check` → exit 0 and 66 affected files (5 tests red then, fixed since) before it; 76 hand-applied mutants, each killed or its line deleted.
- Left for the claim: the CCR number (`CCR-EL-XXX` in the spec files), the digest and `.reports/tsl/verify/report.json` (new library declarations), check-steps, the source guards, and the rows T-P6-232 adds to the changed test files.
- Filed: T-P6-256 (a long list literal in a pure constant). The draft also does Instruction 1 of T-P6-236: texts of 8000 units pass in each of five forms.

### 2026-12-26T01:06Z · wf185-impl-T-P6-227 · in-progress → review
- Did: the draft of the entry above, rebased over T-P6-232 and onto `main`, as one commit (CCR-EL-400). What the draft measured and decided is unchanged.
- Merged with T-P6-232 in `model-run.ts` (read these hunks first):
  - `ev` judges what is claimed of a value, `value` counts it, `evaluated` computes it. A cast takes its argument through `value`, so the argument is counted and not judged twice.
  - A `let` keeps T-P6-232's held type and this task's put-off depth. A spread puts its operation off before its tags are checked.
  - `constant-kernel-budget.test.ts` declares its record types and holds each node once: a run enumerates the flows of its declaration since T-P6-232.
- Probed for this merge (Lean 4.34.0): what a list converted or cast where it lands costs, which the run does not count by itself. Number lists taken as `(number | string)[]` or `(number | undefined)[]` (1000, 4000, 20000 elements) and record lists taken to fewer fields or cast to a tagged record (500, 1500, 3000): every one below its estimate, the closest at 48 % of it with distinct elements (`for…of` over 4000 converted numbers, 30 of 61 million heartbeats). The lists past 4000 numbers and 500 records repeat their elements, so they say less about cost: they show that the depth does not grow.
- Acceptance:
  - `npx vitest run packages/translate/test/constant-kernel-budget.test.ts` → exit 0, real Lean included, in the run of 12 files below. Red before the fix: with `model-run.ts` and `funs.ts` of `main`, the translator refuses 18 constants of `input.ts` (`looped`, `nested`, `numberSet`, `sortedNumbers`, …), and none with this change.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - Mutants → 82 applied on the merged tree, 82 killed. The first run left 5 alive, all among the 6 added for the merged lines (the depth put off by a spread update, a spread merge, a `let` and an argument; the count of a cast's argument); 5 rows added, one or more for each. The list is `muts.tsv` in the draft directory plus those 6.
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` → exit 0 (final tree)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Final tree: `pnpm typecheck:packages` → exit 0; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-tokens` with `--check` → exit 0; 12 test files (598 tests: the task's, nine neighbours, `vitest-projects`, `mutation-guard-census`) → exit 0.
- Before the last rebase (it brought T-P6-253 and plan commits; five test rows were added since): 68 affected files → 2006 passed; 13 guard files and `vitest-projects` → 246 passed; `packages/cli/test/verify.test.ts` → 22 passed; the 17 static steps of §9.2 → exit 3, all ok; steps 49, 50, 51, 52, 53, 71-census, 73, 75, 76, 78, 80-lake-oracle, 80-drt-pr, 81, 88, 89, 90 → ok (78 first failed when my own time limit of 590 s killed the run; alone → ok); `gen-lean-grids --check`, `check-front-hygiene`, `check-lean-axioms.mjs TsLean`, `check-plan`, `check-plan --touches-diff` → exit 0.
- Digest: only `bytes` and `sha256` of the report move. The claims part is equal to `main`'s. In the report, the kernel replays 2879 declarations where it replayed 2852, and two theorems no longer rest on `Quot.sound`.
- Hubs: none held.
- Deviations: no whole package suite and no full check (§9.2). `touches` past the filing is an estimate miss (see the entry above).
- Open: T-P6-256 (a long list literal in a pure constant). T-P6-236 keeps the text limit of 1200 bytes, which is the translator's.

### 2026-12-26T02:04Z · wf185-rev-T-P6-227 · review → in-progress
- Verdict: **changes requested** (a defect in the code: the run answers `completes` for constants Lean's kernel rejects, so the whole module fails). Not merged, no pre-merge gate, no full check (§9.2).
- Re-run, on e648d9b29: `constant-kernel-budget.test.ts` → exit 0, 80 passed (Lean results possibly from the probe cache); `gen-corpus-lean --check` → exit 0; the three `spec/scripts` checks → exit 0; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff` → exit 0. Tracker diff empty.
- Probe: 56 constants, each at the largest list size the translator emits (binary search on `translate()`), over 16000 distinct numbers and texts, elaborated by plain `lean` 4.34.0 from the emitted text. The WORK budget holds in the 35 Lean accepts (at most 127 of 200 million heartbeats). The DEPTH count does not: 21 are `(kernel) deep recursion detected`. On `main`, ten of these forms (all but the call and the `x % 3` ones) are located refusals at 200 elements already, so the failures are new with this branch.

| Form (loop or list of n) | Emitted up to | Lean passes | Lean fails | Estimated depth at the failure (budget 5600) |
|---|---|---|---|---|
| `t = Math.max(t, x)` (`min` and `reduce` alike, fail at 3911 and 3252) | 3911 | 1000 | 1300 | 25 |
| `t = Math.abs(t)` (`reduce` alike) | 9777 | 1300 | 1700 | 20 |
| `t = Math.sign(t)` | 9777 | 1700 | 2200 | 20 |
| `t = -t` | 9777 | 3000 | 9777 | 20 |
| `t = f(t, x)`, `f` returning `Math.max(x, y)` | 2793 | not measured | 2793 | 35 |
| `t = t.slice(0, 1)` | 1117 | 200 | 350 | 1765 |
| `s = s.trim()` | 1117 | 350 | 500 | 2515 |
| `s = s === "a" ? "b" : "a"` | 1117 | 350 | 500 | 2515 |
| `t = new Set([...t])`, texts | 557 | 500 | 557 | 5591 |
| `new Map(xs.map((x) => ["a", x])).size`, and `.get("a")`, `Object.fromEntries(…)["a"]` | 2437 | 700 | 900 | 1820 |
| `new Set(xs.map((x) => x < 5)).size` (`(x) => "a"` alike, fails at 2795) | 2790 | 700 | 900 | 1820 |
| `new Map(xs.map((x) => [String(x % 3), x])).size`, the `Set` and the `Object.entries` of it | 1473 to 1857 | not measured | 1473 to 1857 | 2966 to 3734 |

- Findings:
  - [x] F1. "A number an operation answers is evaluated with it" (`num`: `this.deferred = 0`; `libCall`: `isNum(v) && e.receiver === null`) is false for the operations that check no range. `neg`, `Math.abs`, `Math.sign`, `Math.max`, `Math.min` answer `pure` of a term (`-i`, `if 0 ≤ i then i else -i`, `foldl maxStep`), which stays put off. The row "`Math.max(t, x)` adds 0" of the task's test pins the wrong rule. Judge every numeric row (`floor`, `trunc`, `round`, `pow`, `mod`, `neg`, `parseInt`, …; `floor` at 9777 and `pow` at 8889 do pass), or make the Lean definitions force their result, if no statement changes.
  - [x] F2. `DEFER_DEPTH` (5) was measured on `t + "a"` and is given to every library form. `slice` nests at least three times as deep, `trim` and `=== … ? … : …` more than twice, `new Set([...t])` more than its estimate. Measure each row of `REFERENCE` that takes its receiver or an argument unevaluated, and give each its own depth (or one bound above all of them); the comparison of two texts inside a choice too.
  - [x] F3. A `Map`, a `Set` or a plain object with keys that are texts or booleans is a `foldl` nobody forces: it nests with each element of its SOURCE list, duplicates included. `mapOfPairs` and `setOfArrayRow` note no depth since `call.nest(buildCost * (i + 1))` was removed. Distinct text keys hide it (the work budget stops them near 300). Number keys (`setM`, `addM`) pass.
  - [x] F4. Lean rows for F1 to F3 at the edge of the new estimate, in the fixture (`FORMS`, `edge`), and probes of the neighbouring rows not listed here: the general rule, not these twelve forms.
  - [x] F5. The texts that state the wrong rule: the DEPTH comment of `model-run.ts`, the 008 row and its history ("only a list built by a callback and the operations put off …"), and the measurements in the handoff.
  - [x] F6. Test rows for surviving mutants of my own: `{ v: error.value, …, deferred: 0 }` (catch binding); `[0, 0]` for `[listed, listed]` in `sortCompareRow`; `walk(Number(t))` for `walk(Number(t > s ? t : s))` in `sliceRow`; `weight >= LITERAL_WEIGHT` (no row sits at the exact weight). `this.keyed(o, key)` for `this.keyed(o, key, true)` in `ownRead` survives because `plain` is dead where `sought` is given: drop the argument.
- Mutations: 41 of my own applied (14 test files of the task and its neighbours, `TSL_LEAN_PROBE=skip`), 36 killed, 5 survivors (F6).
- Read and accepted: the merge with T-P6-232 in `ev` / `value` / `evaluated`, the cast, the `let`; the structural sorts and `stableSort_eq`; `sameUnits_iff`; `touches` past the filing (an estimate miss).
- Scripts kept for the next round, in the worktree: `.tmp/rev/gen.mjs` (search and emission), `forms2.mjs`, `forms3.mjs`, `split.py`, `run.sh`, `res.py`; copy a `forms*.mjs` to `forms.mjs` to run it.

### 2026-12-26T06:40Z · wf185-impl-T-P6-227 · in-progress → review
- Did: F1 to F6. The general rule is now: an operation is put off on its operands, by a depth measured for it, unless its definition has to know them whole (`SETTLED`). That it is monadic settles nothing.
- F1. `NUM_DEPTH` gives each numeric operation its depth and `REFERENCE` each form its own, with no default (a new form does not compile until it is decided). Settled: `+`, `-`, `*`, `/`, `Math.floor(a / b)`, `Math.pow`, the text of a number, the number a text is, `some`, `every`, `includes`, `indexOf`, `Set.has` of a number. Not settled: `-t`, `%`, `Math.abs`, `sign`, `max`, `min` (per argument), the roundings, `Number.isInteger` and the like, every comparison.
- F2. `DEFER_DEPTH` stays for what only joins or picks. Own depths: a text read (18), an index (14), a length (10), `slice` (30), a test (4), a kind (7), a field (2), a choice (5).
- F2, two more causes. (a) A choice whose TEST is an operation was taken for evaluated (`t = t.length === 1 ? "bb" : "a"`): the emission binds it only when a BRANCH is one. (b) A call in a branch was taken for an operation, and the call of a pure function is none.
- F3. A text or boolean key puts off `SEED_DEPTH` (12) for each element of the source list, duplicates included.
- F4. 33 forms more in `input.ts`, all but one (a length of 16000) at the largest size emitted, all Node's value in Lean; the next size is refused in `refused.ts`; four of them far past the limit are `(kernel) deep recursion detected` in the control.
- F5. The DEPTH comment, the `TSL-E502` row and its history. The measurements of the entries above on "operations put off" (1600 appends) hold for an append only.
- F6. A row for each of the four mutants; `plain` is gone from `ownRead`. `literalPairs` weighs `LITERAL_WEIGHT` exactly.
- Measured, plain `lean` 4.34.0, iterations of `t = op(t)` that pass / fail: `map` 4063 / 4128, `!t` the same, a choice 2013 / 2045, an append 1612 / 1672, `abs` 1342 / 1392, `max(t, x)` 1000 / 1037, a one-key `Map` and a boolean `Set` 727 / 751, `new Set([...t])` 542 / 561, `trim` 443 / 458, `=== ? :` 414 / 428, `slice` 294 / 304, `split(…)[0]` and `JSON.stringify([t])[2]` 274 / 284. A length does not nest: 250000 elements pass.
- Probe of the rule, with the budget at 7000 in place of 5600 (0.87 of what Lean takes), each constant at the largest size emitted, elaborated by plain `lean`: 418 forms (each operation alone, on a value put off, over long texts and lists), and 297 generated loops of random expressions over numbers, booleans, texts, lists, records, options, sets and unions: 0 rejected. 810 more loops with a 2 MB stack at a share of 0.9: two `flip(b)` rejected, which raised the choice from 4 to 5. 10 forms and 3 loops have no emission for another reason.
- What it costs: `t = x > t ? x : t` and `t = Math.max(t, x)` are refused past 693 elements, `t = Number(t) < 2` past 700, where Lean passes 3000 (the run keeps one depth for a value, not one for its kind and one for what it holds). A refusal without need, never a failed module.
- Acceptance (tree rebased onto `main` 48038c8f4, final code):
  - `npx vitest run` of the task test, the 38 other files that name the run or `TSL-E502`, 13 guard files and `tests/vitest-projects.test.ts` → exit 0, 53 files, 1620 passed, real Lean included
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0; `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-tokens`, `gen-lean-grids` with `--check` → exit 0
  - Mutants: 133 applied to the changed lines and rows (task test, `TSL_LEAN_PROBE=skip`), 130 killed, after rows were added for the survivors of the first runs. The other three were the depths of `Map.new`, `Set.new` and `Array.isArray`, which put off nothing: they are 0 since. Two `Math.max(…, 0)` that no row could tell apart are deleted.
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` → exit 0
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Also: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-lean-axioms.mjs TsLean` → exit 0; the 17 static steps of §9.2 → exit 0, all passed; `packages/cli/test/verify.test.ts` → 22 passed (the digest does not move).
- Rebase: conflicts in `spec/README.md` (1.409), `008-tsl-diagnostics.md` (1.123) and `SPAWNING_TESTS`, both sides kept. `git rerere` offered an old resolution that dropped other tasks' lines; it is forgotten.
- Filed: T-P6-283 (a field that nested spreads give twice fails in Lean) and T-P6-287 (a spread of one of two literals crashes the translator), both met by the generated loops, both older than this task.
- Hubs: none held. Deviations: no whole package suite and no full check (§9.2).

### 2026-12-26T06:45Z · wf185-rev-T-P6-227 · review → in-progress
- Verdict: **changes requested** (one defect in the code, F7: two constants, each within the budget, are emitted, and Lean's kernel rejects the one that reads the other, so the module fails). Not merged, no pre-merge gate (§9.2). F1 to F6 are closed.
- Minimal case (300 distinct numbers in `N`), plain `lean` 4.34.0 on the emitted text: `(kernel) deep recursion detected` at `SECOND`. `main` refuses `FIRST` (TSL-E502) and so `SECOND`, so the failed module is new with this branch.

```ts
function trims(xs: ReadonlyArray<number>, t0: string): string { let t = t0; for (const x of xs) { t = t.trim() } return t }
function size(xs: ReadonlyArray<number>, t0: string): number { return trims(xs, t0).length + 1 }
const FIRST: string = String(size(N, "a"))
export const SECOND: number = size(N, FIRST)
```

- Cause: `Run.constantValue` keeps the `work` and the `text` of a constant and only what is put off on its VALUE (`deferred`, 0 here: the text of a number is settled). A reference to a constant is not its value: the kernel unfolds it where something needs it, at the bottom of what the reader put off on it, and evaluates its whole run there. The depth that evaluation takes (the `peak` of its run) is counted nowhere; `peak` is not even kept apart from the reader's.
- Probed at the largest size the translator emits, 58 forms over constants and lists, 49 statement and `reduce` forms (8 more have no emission):

| Reader (n iterations) | Constant it reads | Emitted up to | Lean |
|---|---|---|---|
| `t = t.trim()` | text of a number, itself 300 trims | 309 | rejects |
| `t = t.trim()` | the same through `function K() { return C }`, or as `C.trim()` | 309, 308 | rejects |
| `new Set([C]).has("2")` picks the text, then `t = t.trim()` | the same | 307 | rejects |
| `t = t + "a"` | the same | 841 | rejects |
| `t = t.trim()` | `WS.filter((y) => y === "zz")[0] ?? "a"`, `WS` a constant `map` of 1400 and 2000 texts | 306, 304 | rejects |
| `t = t.trim()` | `WS.find((y) => y === "zz") ?? "a"`, 1400 texts | 307 | rejects |
| three constants, 300, 200 and 200 trims, each read by the next | | the second already | rejects |

  The same forms written inline, in one constant, pass: the kernel evaluates the argument first. Readers that look at the value in each iteration (`Math.abs(t)`) pass too. The statement forms (`if`, `switch`, `continue`, `break`, nested loops, field updates, records, calls, `reduce` with a record) all pass at their edge: no finding.
- Findings:
  - [x] F7. Count the depth of a constant's own run where it is read. Tried here and taken back: `peak` saved, set to 0 and restored beside `work` in `constantValue`, and `this.peak` (`run.peak` in `runConstant`) recorded in place of `deferred`. With it the 31 forms of `c`, `d` and `g` (the first four rows, the last, a `filter` over 1300 texts) are refused past the sum or pass in Lean (`a` and `b`, the 1400 and 2000 texts, were not run again), and the 858 tests of the seven `model-run` / `constant-kernel-budget` files stay green. It refuses more than it must where the reader evaluates the constant at once (`Math.abs` over a constant of 690 `Math.abs`: 105 iterations instead of 797): measure whether an operation that settles or looks at its operand can take the constant's depth apart from what is put off after it, or record the cost.
  - [x] F8. Rows for F7 in `input.ts` (a constant reading a constant, at the edge) and `refused.ts` (one past it), with one chain of three constants; and the DEPTH comment of `model-run.ts` and the `TSL-E502` row say that a constant is evaluated where it is read. No test tells the two rules apart today.
- Re-run on 283c24828: `constant-kernel-budget.test.ts` → exit 0, 172 passed; `gen-corpus-lean --check` → exit 0; `check-registries`, `check-links`, `check-ccr` → exit 0; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff` → exit 0. Tracker diff empty. The `pnpm check` line stays unticked.
- Mutations: 19 of my own (18 in `model-run.ts` over the seven files, 1 in `funs.ts`, `TSL_LEAN_PROBE=skip`), all killed.
- Read and accepted: the depths per operation and per form, `SETTLED`, `choose`, the `logic` and `cond` forms, `Seeds.seeds`, the `ownRead` clean-up, the resolution of the rebase.
- Scripts kept, in the worktree: `.tmp/rev2/` (`mini.mjs` is the case above; `edge.mjs` with `a` to `g`: `BL=650 BLOCKS=2 MAX=1300 PLAIN=1 PAR=5 CHUNK=3 node --experimental-strip-types .tmp/rev2/edge.mjs d`).

### 2026-12-26T07:23Z · wf185-impl-T-P6-227 · in-progress → review
- Did: F7 and F8. The depth of a constant's own run is kept (`Run.constantValue`, `runConstant`) and counts where the constant is read: below what the reader puts off on it, constant after constant.
- F7, the rule. It is finer than the one tried in review. A value carries what is put off on it and, while it is the constant itself (its name, a local, a parameter), the depth of that constant's run (`Held.unread`). Three things can follow:
  - An operation that looks at it to go on has it evaluated there, at the depth of the statement, and only what is put off on its VALUE stays. These are the ones whose Lean definition matches on the operand in the monad: `%`, the comparisons of numbers, `Math.max`, `min`, `abs`, `sign` and the roundings on the kind of a number; a `for…of` and `map`, `filter`, `find`, `some`, `every`, `reduce` on the list.
  - An operation that settles its operand leaves nothing, as before.
  - Any other operation, and any value that holds the constant (a list, a record, a choice, a result), keeps the whole run below it. `-C` is one: `JsNum.neg` answers `pure (flip a)` and does not look.
- `Math.abs` over a constant is emitted up to 797 iterations again, where the rule tried in review stopped at 105.
- Measured, plain `lean` 4.34.0, budget at 7000 in place of 5600, each constant at the largest size emitted: 0 rejected in all of these.
  - 217 forms: 13 numbers, 7 lists and 5 texts read from constants, by looking and by other loops; every list form over chains of up to four constants. 215 accepted; the other 2 are refused at every size, for their depth.
  - The review's sets `a`, `b`, `c`, `d`, `g` (58 forms, `a` and `b` with the 2000 texts included): 53 accepted, 5 refused. Set `e`: 49 of 57 accepted, 8 with no emission.
  - 520 generated chains of two or three constants, each a loop of random expressions over numbers, booleans, texts and lists that starts from or reads the constant before: 488 accepted, 32 with no emission or refused. 362 of them are within 100 of the budget.
- What it costs: a constant that sits in a list, a record or a choice, or that is given to `slice`, `concat` or `sort`, counts whole even where Lean evaluates it early; so does a second read of a constant the kernel has by then. A refusal without need, never a failed module.
- F8. `input.ts` has eight forms at their edge and `refused.ts` the next size: a constant trimmed (108), appended to (388), read through a function (108), searched for in a list (151), negated (978), looked at (797), gone through (791), and a chain of three constants (56). `constantFar` (300 trims over a constant of 200) is `(kernel) deep recursion detected` in the control. With the rows of the count, 29 tests more. The DEPTH comment, the `TSL-E502` row and its history say that a constant is evaluated where it is read.
- Red before: with the `model-run.ts` of the last review, 22 tests of the task file fail.
- Acceptance (tree rebased onto `main` f0538c9b8, no conflict):
  - `npx vitest run` of the task test, every test file that names the run or `TSL-E502`, the source guards and `tests/vitest-projects.test.ts` → exit 0, 55 files, 1706 passed. The task test alone, uncached, real Lean included → exit 0 (199 passed, before the last two rows, which run no Lean).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0; `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-tokens`, `gen-lean-grids` with `--check` → exit 0
  - Mutants: 57 applied to the changed lines and rows (task test without the Lean rows), 57 killed. The first run left 11 alive and the second one; rows were added for them.
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` → exit 0
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Also: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-227`, `check-lean-axioms.mjs TsLean` → exit 0; the 17 static steps of §9.2 → exit 3 (its pass), all ok; `packages/cli/test/verify.test.ts` → exit 0 (the digest does not move).
- Hubs: none held. Deviations: no whole package suite and no full check (§9.2).
- Probes kept, in the worktree: `.tmp/rev2/h.mjs`, `i.mjs` (the forms) and `r.mjs` (the generator, `SEED` and `COUNT`), run with `edge.mjs` as in the last entry; `.tmp/mut7.py` (the mutants).

### 2026-12-26T10:11Z · wf189-impl-T-P6-227 · review → review
- Did: rebased onto `main` 71744b2c2, no conflict. No code changed: `git range-diff` shows the nine commits equal to those up to 6ac6dd4e7. The third review was cut off by the reboot of 2026-12-26 and left no result; a fresh one can start. F7 and F8 are answered in the entry above.
- Re-run on the rebased tree:
  - `npx vitest run packages/translate/test/constant-kernel-budget.test.ts` → exit 0, 201 passed (26 s; Lean results may come from the probe cache)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-227`, `check-registries`, `check-links`, `check-ccr` → exit 0
- Not run again: the 55 files, the mutants, the Lean measurements and the other generators of the entry above. What `main` gained since f0538c9b8 is the heavy-run queue, its test and plan files.
- `pnpm check` exits 0: deferred to the sentinel (§9.2).

### 2026-12-26T11:33Z · wf189-rev-T-P6-227 · review → done
- Verdict: **approved**, merged at once (§9.2). F1 to F8 are closed. No defect in the code found; two test rows added (below).
- Read: the diff of F7 and F8 line by line (`Held`, `within`, `hold`, `looks`, `constantValue`, `choose`, the field write), `funs.ts`, the Lean sorts and `sameUnits`, the spec rows. Tracker diff empty, `check-plan --touches-diff` → exit 0.
- Deviations judged: the list of what the implementer did not run again after its rebase is covered by the runs below. What a constant inside a list, a record or a choice costs is a refusal without need, never a failed module: accepted.
- Re-run on 23f5253ba: `constant-kernel-budget.test.ts` → exit 0, 201 passed (Lean results may come from the probe cache); `gen-corpus-lean --check`, `check-registries`, `check-links`, `check-ccr`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` → exit 0.
- Probes, plain `lean` 4.34.0 on the emitted text, each constant at the largest size the translator emits:
  - 150 forms of my own: constants that are texts, flags, lists, records, unions, tuples, functions, sorted lists, and maps, sets and objects with one text key, read by loops of `trim`, `!`, `-`, `Math.abs`, `slice`, spreads, closures, comparators and callbacks. With the budget at 7000 in place of 5600 and no heartbeat limit: 130 accepted, 20 with no emission. With the real budget and Lean's own 200000 heartbeats: 128 accepted, 22 with no emission. 0 rejected.
  - 90 generated chains of two or three constants (a seed of my own), budget at 7000: 90 accepted.
- Mutations: 30 listed, 29 applied (the text of one did not match): 24 killed, 5 alive. One is equivalent (a call's block body starts with nothing put off: each statement resets it). The other four are killed by the rows added:
  - "no other form looks: a constant it is given stays put off": the closed list of the forms with `looks`, and the depths of `slice`, `at` and `Set.has` over a constant. Kills `looks` given to each of the three.
  - "a field written keeps what is put off on the others", one more case: what is put off on the value written. Kills its removal from the maximum.
- Pre-merge gate, on the tree rebased onto 7cf0552db:
  - `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4490 passed (record 40578bb2089a410c); `packages/cli` → exit 0, 994 passed (record 31565f3c579833b6)
  - the five `gen-* --check`, the cheap gates, `check-lean-axioms.mjs TsLean` → exit 0; the static steps → exit 3 (its pass); the source guards, the eight listed test files, the digest test → exit 0
  - steps 49, 50, 51, 52, 53, 71-census, 73, 75, 76, 78, 80-lake-oracle, 80-drt-pr, 81, 88, 89, 90 → exit 0
- `main` moved to 26a5bd637 (T-P6-254, names of derived fields in the translator, and plan commits). Rebased without conflict and run again: the five generators, typecheck, the spec checks, the static steps (exit 3), the guards, the digest test, and 34 test files (the constants, the run, the sorts, the names, `vitest-projects`; 1193 passed) → exit 0.
- R4: no regenerated artifact changes after either rebase. Digest: only `bytes` and `sha256` of the report differ from `main` (new library lemmas).
- `pnpm check` exits 0: deferred to the sentinel (§9.2). baseline-only: yes (no failure seen). Hubs: none held.
