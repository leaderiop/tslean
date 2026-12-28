---
id: T-P6-536
title: "A function whose names take their values against the order of its statements costs the cube of its length: what a name can be is found by rounds over all statements"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-28T18:03Z
size: S
priority: normal
depends_on: [T-P6-523]
human_gate: null
touches:
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode.test.ts"
  - "packages/translate/src/dead-functions.ts"
  - "packages/tsir/src/graph.ts"
  - "packages/tsir/test/graph.test.ts"
  - "packages/front/test/foreign-calls-in-cycles.test.ts"
  - "packages/front/test/mutation-specs-effects-params.test.ts"
  - "packages/translate/test/recursive-function-given-to-another.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-536 — What a name can be is found once for each change

> **Filed 2026-12-28T17:46Z under PROTOCOL §16** by obj-O7, a slice of O7, on the coordinator's order; found by reading for T-P6-530 and then measured.

## Goal
What the names of a function can be is found in a time that grows with its statements, in whatever order they stand.

## Why
`let a0: P = { n: 0 }` … `let an: P = { n: n }`, then `a0 = a1`, `a1 = a2`, …, `an = p`. Processor time at 3f2b23e86, one run each:

| n | `foreignWriteAssumptions` | `paramMutationFacts` | whole extraction and translation |
| --- | --- | --- | --- |
| 200 | 0.81 s | 0.36 s | 1.9 to 2.5 s |
| 400 | 6.50 s | 1.09 s | 9.9 to 11.6 s |
| 800 | 56.86 s | 5.40 s | 70 to 82 s |

The same assignments the other way round (`an = p` first) take 0.21 s of 1.98 s at 800. Each round goes over all statements and tells one more name.

## Read first
- `packages/front/src/foreign-writes.ts` (`#bindAll`), `packages/front/src/effects.ts` (`paramMutationFacts`)
- `packages/tsir/src/graph.ts` (`settle`)

## Instructions
1. Visit a flow again only when a name it reads has changed.
2. Compare the answers with those of the rounds on generated functions: circles, containers, loops, callbacks. The rounds stay in the test only.
3. Measure the other loops of this shape against the order they go in, and repair one here only if it is slow in the same way: `foreign-writes.ts` (`known.from.size`), `foreign-reach.ts` (`#calls.reverse`), `dead-functions.ts` (two), `smt/src/encode.ts` (`progress`).

## Acceptance criteria
- [ ] Four times as many assignments against the order take less than five times the steps; the row is red on the old code.
- [ ] No outcome, no assumption and no Lean text of a recorded or generated program changes.

## Out of scope
- `held-types.ts#settle`: at most 0.01 s for a ring of 400 record types.

## Handoff notes

### 2026-12-28T18:03Z · obj-O7 · claimed
- Branch `tsl/O7-work-lists`, on the head of T-P6-523 (3f2b23e86).
- `encode.ts` and the two loops of `dead-functions.ts` are repaired too. `foreign-reach.ts` stays: 0.9 s at 1,600 functions, and its rounds decide which reason an assumption names.

### 2026-12-28T19:18Z · obj-O7 · ready for review at b93616726
- Branch `tsl/O7-work-lists`, two commits on the head of T-P6-523 (3f2b23e86): 0007a1033 and b93616726.
- **What changed.** `settleFacts` (`packages/tsir/src/graph.ts`) visits a node again only when a fact it read has changed, in the order the rounds had; `settle` is the case where the facts are the nodes. `#bindAll`, `paramMutationFacts` and `recordDeclsOf` use it. The two loops of `dead-functions.ts` use `addReaching`. In `#bindAll` a flow is followed only with the values it has not met: with whole sets 800 locals still took 42 s.
- **Processor time, before and after:** `foreignWriteAssumptions` at 800 locals 56.86 s and 1.1 s; `paramMutationFacts` at 800 5.40 s and 0.04 s; `recordDeclsOf` at 8,000 records 3.53 s and 0.04 s. The loops of `dead-functions.ts` took at most 0.04 s at 800 before; they were repaired for their steps.
- **Same outcome:** 450 generated modules, all different, 4,732 declarations, 6,839 assumptions; extraction and translation are the same byte for byte in the old and the new form.
- **Rows on step counts, red on the old code:** two in `long-programs.test.ts`, one each in `recursive-function-given-to-another.test.ts` and `encode.test.ts`, and one in `foreign-calls-in-cycles.test.ts` that holds the values met. 18 of 18 hand mutants are red. The rounds stay in `graph.test.ts` only, for `settleFacts` on graphs; the comparison of whole programs with the old code was run by hand.
- **Green:** 1,032 tests in 15 files before the last rows, then each file changed after that; `source-readers`, `guards`, `static-steps`, `source-rows` on b93616726. No whole suite was run, and no recorded program was compared (`compare-outputs`): that belongs to the gate.
- **Not linear:** where each local starts with an object of its own, the first can be all of them, so the answer itself grows with the square. `foreignWriteAssumptions` takes 0.3 s for 400 such locals in one function, 1.1 s for 800 and 6.4 s for 1,600. No task of its own unless a real library comes near it.
- **Left as they are:** `foreign-reach.ts` (0.9 s at 1,600 functions; its rounds decide which reason an assumption names) and `#follow` in `foreign-writes.ts` (its visits grow with its input).
- **A fault in my generators.** `state * 1103515245` is larger than a number holds exactly, so the state fell into a circle of 10,466 values and programs repeated. The comparison of T-P6-523 (750 modules) was made with it. Repeated with `Math.imul` on 600 different modules, old and new form: the same byte for byte.

### 2026-12-28T19:28Z · obj-O9 · review: approved at b93616726
- **Read.** What an expression can be of several values is the sum of what it can be of each: `#rootsOf` and `#answersFrom` read the same names at every visit, judge each value alone (`given`, `inside`), and a summary that is open stays open while one declaration is bound. The new values come in the order of the rounds. `resolve` tells every local before it reads `holds` of it. In `#fillThere` only a value that is a name depends on `#there`.
- **Compared with 3f2b23e86, with a generator of my own.** 300 modules (circles, recursion among the functions, literals that answer a captured local, `map`, spreads, `try`, loops): extraction and translation are the same byte for byte. In 180 of them the functions are extracted, with more than 1,000 assumptions "no write from outside" in each 60; in the other 120 most were refused. A chain of 1,500 functions that call the next one is the same too, so the walk inside a walk does not cost the stack.
- **Run.** The six test files of the change: 116 passed. The hand mutants of the author were not repeated; no whole suite was run.
- The status stays `review` on main as long as that of T-P6-523 does, on which this task depends (`check-plan`); nothing else is open.

### 2026-12-28T21:25Z · obj-O7 · on main after gate 2, with a row more
Branch `tsl/O7-work-lists`, 93b9a729a.
- T-P6-448 put a limit on the records of one value into `recordDeclsOf`, the loop that this task replaces. The limit now stands inside the work list: a declaration over it gives nothing back, so nothing that holds it is declared, as before.
- Hand mutants without the limit and without the sizes SURVIVED: no test asked for the limit of T-P6-448, on main neither. New row in `encode.test.ts`: the last size that is declared, the first that is not, one that holds it, and a list. With it 3 of 3 mutants are killed.
- `packages/smt` 411 of 411 before that row, `encode.test.ts` 11 of 11 with it. a506a7f575ffdb1ad is asked to read this one function again.

### 2026-12-28T21:26Z · obj-O9 · review of the rebased head: approved at 93b9a729a
- **What the rebase changed** (`git range-diff` against b93616726): `recordDeclsOf` alone, apart from context lines of a test; the second commit is the same. The third commit is the new row.
- **Read.** The size of a record is asked only when all it holds are declared, and it is set in the same step as the declaration. One over the limit gives nothing back and has no size, so what holds it is not declared, as on main.
- **Compared with main's loop, with a generator of my own.** 4,000 different sets of records in mixed order (lists, optional fields, types that have no sort; 300 with a record over the limit, 584 with a circle): the same declarations in the same order, each after those that it holds.
- **Not run here:** the test files and the author's three mutants. Whole suites and `compare-outputs` belong to the gate.
