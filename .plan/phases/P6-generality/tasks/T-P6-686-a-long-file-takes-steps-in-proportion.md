---
id: T-P6-686
title: "The checks of held functions and of declared types go through the whole file for each function, so a long file takes 5 to 8 times the steps for 4 times the lines"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-30T02:48Z
size: S
priority: critical-path
depends_on: [T-P6-640, T-P6-554]
human_gate: null
touches:
  - "packages/front/src/held-early.ts"
  - "packages/front/src/declared-types.ts"
  - "packages/front/src/type-predicates.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/test/places-in-order.test.ts"
  - "packages/front/test/held-early.test.ts"
  - "packages/front/test/declared-types.test.ts"
  - "packages/front/test/same-node-guard.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-686 — The steps of two checks grow with the square of a file

## Goal
The checks of T-P6-640 (`held-early.ts`) and T-P6-554 (`declared-types.ts`) say what they said before, and their steps grow as the file does.

## Why
`packages/front/test/long-programs.test.ts` allows five times the steps for four times the program. Six of its 57 rows are red on the join of the two tasks, at 5.4 to 8.5. For each function both checks go through all statements of its file, and `held-early.ts` goes through all code that runs for each value that a function reaches.

## Instructions
1. Statements of a file are in order and do not overlap, so the one that a node stands in is found by halves. Both files use one helper.
2. What a unit reaches is found once for units that name each other, and the first code that can hold a function is found once per file.
3. The limit of the test stays at 5.

## Acceptance criteria
- [ ] All 57 rows of `long-programs.test.ts` are green with the limit at 5
- [ ] The six shapes are counted at 60, 240 and 960, and what still grows faster than the file is named
- [ ] The answers are equal: on all our programs, and on random programs with import cycles, code that throws and both kinds of modules
- [ ] Each new search is held against a search through everything

## Handoff log

### 2026-12-30T03:52Z · obj-O7 · claimed → review
- **Did:** branch `tsl/O7-long-programs` on 26c6c3afe (the join of T-P6-640 and T-P6-554): 9c5f0e59f, 692861916, ba52bde30, ca0cce4e5, 394d6ea23. The first two are wrong for JavaScript with JSDoc: 9c5f0e59f loses entries of held functions, 692861916 ends the extraction with an internal error. ba52bde30 loses an entry of declared types in one case, and up to ca0cce4e5 the note could name another holder than before, where an `@import` in a comment leads back to the function. All five land together.
  - `lower/syntax-shape.ts`: `holdersIn` finds the nodes in a list that go round a given one, by halves, as they are listed; `allAround` and `hasOneIn` do the same for places. They take any order and any overlap: the parser lists what it makes of a `@typedef`, an `@overload` or an `@import` before the statement whose comment it stands in.
  - `held-early.ts` (T-P6-640): a unit and a line are found with these. What a unit reaches is a set of bits, found once for units that name each other. The first code of a file that can hold a function is found once per file.
  - `declared-types.ts` (T-P6-554): the statement of a declaration, and which statements are refused, are found with these; the outcomes are grouped by file. `type-predicates.ts`: the function round a predicate too.
- **Other than ordered:** the coordinator asked for a table with an answer for each node. A search by halves needs no entry for each node, and both files ask the same helper.
- **Numbers, 60 to 240 (own counter, all calls in `packages/*/src`), before and after:** answers 5.40 and 4.05, constants 5.72 and 4.21, refused 5.97 and 4.61, write 5.65 and 4.48, ring 5.04 and 4.31, unions 5.62 and 4.06. After, 240 to 960: answers 4.17, constants 4.83, refused 6.16, write 6.10, ring 5.20, unions 4.20. The three above 5 come from the older code named next; the test counts smaller sizes.
- **Still faster than the file, in code this task does not touch:** `module-init.ts` (`holdsState`, `summary`), `types/map-type.ts:431`, `ownership/external.ts` (`searchValue`, `searchName`), tsir `flows.ts:206`, translate `funs.ts:251` and `type-decls.ts:114`. T-P6-690 has them.
- **Answers equal:** The comparison of all 757 programs, 26c6c3afe to 394d6ea23, was still running when this was written; its result goes to the reviewer before `done`. 750 random programs in TypeScript and 750 in JavaScript with JSDoc: equal, each of the two on 394d6ea23 against 26c6c3afe. The random check sees the fault of 9c5f0e59f in 8 of 40 JavaScript programs.
- **A square that stays:** in a JavaScript file whose comments declare something, the holder that is listed first is looked for through the codes of the file, once for each function with an entry. `long-programs.test.ts` has no such file, so it does not count this.
- **Rows:** `places-in-order.test.ts` holds each search against one through everything; `held-early.test.ts` has 19 rows for JSDoc, 18 of them in .js and .cjs for the fault that the reviewer found; `declared-types.test.ts` has a row for a typedef in the comment of a refused function, green on the base too, red when only the first statement is reached.
- **Open question for T-P6-554:** who names a `@typedef` that stands in the comment of a refused function gets the files that the function reads; with a statement between the two, none. That was so before and is kept. Should a refused statement round a typedef count at all?
- **By the reviewer:** 300 JavaScript and 350 TypeScript projects of six and seven programs, on ba52bde30, and 200 JavaScript projects with `@import` cycles on 394d6ea23, against 26c6c3afe: no difference.
- **Commands, on 394d6ea23:** places-in-order, held-early, declared-types, type-predicates-named, long-programs and same-node: 678 of 678 rows, the 57 of long-programs among them; `--only static-steps` green; package types and test types green.
- **After the review of fb0bf1ecc:** `same-node-guard.test.ts` listed a line of `type-predicates.ts` that this task replaced, and was red; the entry is out. (The "same-node" above is `same-node.test.ts`, another file.) Both generated trackers are back to their state on 26c6c3afe: a branch does not change them, and `check-plan` is green without.
- **Not run:** whole suites, `pnpm check`. The panic sweep was still running; its result goes to the reviewer too.
- **Next:** review, then landing with T-P6-640, 554 and 521.

### 2026-12-30T11:01Z · obj-O1-rev-262 · review → done (head 7944cbad0)
- **Read**: the whole change on 26c6c3afe.
- **Found in review, repaired**: JavaScript with JSDoc lost entries of held functions (9c5f0e59f) or stopped the extraction (692861916); a declaration file was no longer named where a typedef stands in the comment of a refused statement (ba52bde30); the guard of T-P6-660 listed a place that is gone (fb0bf1ecc). The author found the fourth himself: the holder named with an `@import` cycle (ca0cce4e5).
- **Random projects against 26c6c3afe**, the whole program and all outcomes, without the content hash: 300 in JavaScript with JSDoc and 350 in TypeScript on ba52bde30, 200 in JavaScript with `@import` cycles on 394d6ea23: no difference. The faults are seen: 30 of 30 differ on 9c5f0e59f, 16 of 200 on ca0cce4e5.
- **By the author**: all 757 programs, 26c6c3afe to 394d6ea23, TSIR and outcomes: 0 changed. The Lean side was not run to its end; it cannot differ, since the change is only in `packages/front`, and the translator depends on `tsir` alone and is given the same documents. 750 random programs in TypeScript and 750 in JavaScript: equal. The four files of the panic sweep, started on fb0bf1ecc: 552 of 552. The six test files on 394d6ea23: 678 of 678, the 57 of long-programs among them. I read the output of the comparison and of the panic sweep.
- **Checks by me**: `static-steps` and `guards` green on 7944cbad0; `source-readers` and `source-rows` green on fb0bf1ecc, from which 7944cbad0 differs in the guard's list, the task file and the two trackers.
- **Limit**: in a JavaScript file whose comments declare something, one search still goes through the codes of the file for each function with an entry; no test counts it.
- Whole suites: in the gate. Not run by me: the six test files on the last head (by the author on 394d6ea23), `pnpm check`.
