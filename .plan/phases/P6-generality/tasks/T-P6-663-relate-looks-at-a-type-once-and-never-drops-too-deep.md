---
id: T-P6-663
title: "How an argument relates to a parameter type is asked once for each pair of types, and an answer 'too deep' refuses"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-30T01:13Z
size: M
priority: normal
depends_on: [T-P6-649]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/deep-flow-relations.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/input.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-663.md"
  - "packages/front/test/deep-types-cost.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-663
---

# T-P6-663 — The relation of an argument to a parameter type, in depth

> **Filed 2026-12-29 under PROTOCOL §16** (O7) by obj-O7 on the coordinator's order. Found by the row of T-P6-649 that counts the calls of every function of the front end.

## Goal
`relate` (`lower/call-flows.ts`) answers in a time that grows with the types and not with the paths to them, and where it cannot look deep enough it refuses, whatever other rule would refuse as well.

## Why
**The time.** `relate` goes along each path to a type and stops at 8 levels (`MAX_DEPTH`), so it costs the width of the type to the power of 8. One `ts.push(t)` with tuples of 8 levels, each of which mentions the next one 2, 3 or 4 times, took 0.7 s, 1.7 s and 9 s (2026-12-29).

**The answer at the limit.** It is a residual, which refuses (TSL-E305), with one exception by the code: where the declared parameter mentions a type parameter with a constraint (`take<T extends Len>(x: … T …)`), a residual of the declared reading gives way to the reading with `T` filled in (`libraryCallFlowRefusal`). That one compares the argument with its own type and finds nothing. So a list that lands at a `Len` is refused with TSL-E305 up to level 7, and from level 8 on not by this rule (from about level 5 with `| undefined`, which takes two steps a level).

**No wrong result is known.** Measured on 2026-12-29 at 1 to 12 levels, with tuples, lists, records and options: each such call is still refused, by another rule. A function of a package is an external the model knows nothing about (TSL-E214), a value that others can write is TSL-E309, and an overload that a project adds to a library function is TSL-E214. The functions of the library itself have no declared type of that depth. A parameter without such a type parameter is refused with TSL-E305 at every level tried, up to 20. But the rule rests on the others here, and a catalogue row or a registered package with such a type would open it.

## Instructions
1. Keep the answer for each argument type, parameter type and what else it depends on: the depth, the substitution, `bound`, and what the argument shows (`origins`). Or make it independent of the depth, with a set of pairs that are open.
2. "Too deep" in the declared reading refuses and does not give way. A constraint that cannot be taken apart for another reason gives way as today (T-P6-65).
3. Compare over all our programs.

## Acceptance criteria
- [x] The calls of `relate` and of what it calls grow as the types do, in the row of T-P6-649, for tuples of width 2 and 4
- [x] A row for each shape at 7, 8 and 12 levels, with a constrained type parameter, asks the relation itself and is refused by it
- [x] None of the 739 programs changes, or each change is named
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-30T14:13Z · obj-O7 · claimed → review
- **Did:** branch `tsl/O7-port-371` on d10f77443 (`tsl/R3-291`, place 2: T-P6-684, 693, 699, 681, 458, 688, 291 and 698 on place 1's a18138b78), behind T-P6-371: 9b4686e6b, 8d6d035e6, 95b5cb114, bec02b8ae. Reviewed as 6ae366bdf, d8db5cbe6, cd2d889dc, f2a134882 on dc48fe2ca; those ids stand below where a result was measured on them. The port changes one comment in `call-flows.ts` and one in the test, as the reviewer asked, and the two generators of random programs, which take their numbers from `tests/support/random.ts` now (`tests/random-numbers.test.ts` was red). The way of instruction 1, second half: no answer depends on the depth.
  - `answerOnce` (`lower/call-flows.ts`) keeps the answer for a pair of an argument type and a parameter type, with what else it depends on: the substitution, `bound`, and what the argument shows. A pair met again below itself counts as related there. A "related" and a refusal that rest on an open pair are dropped when that pair is not related, so they are asked again on another way; only a flow is final.
  - The other way, with the depth in the key, would refuse `f<T extends Len>(x: Tree<T>)` for any recursive `Tree`, since "too deep" now refuses.
  - A type that grows at each level has no last pair. Past 100 levels or 2,000 pairs the type was not read to its end, and that refuses, in the declared reading too.
  - `holdsNoRecord` looks at each type once.
  - A lost read of the parts of a union or an intersection answers the type itself. Met again, it would now count as looked at, or as related. `isPart` refuses there, at six places, and ends an endless call in `characterSource`. `certain` refused such a read already, so no program was accepted wrongly; the written arguments of `lower-panic.test.ts` said that it holds without `certain` too, and that is true again.
- **Why no flow is lost:** of related, refused and flow, a record has the last one among its parts and a union the first, so what an open pair turns out to be can only move an answer towards a flow. One exception, on the safe side: in a constraint a member that finds nothing is left out of its union (`relateToUnion`), so a flow can be named where the plain reading says refused. There the residual would have left the answer to the reading with the type parameter filled in, so a call can be refused that this one would accept, never the other way.
- **Numbers:** `ts.push(t)` with tuples of 8 levels that mention the next one four times: 3.4 s before, 0.15 s now (both measured today, whole extraction); 30 levels 0.23 s.
- **What changes for a program:** a flow below level 8 is named as one, where it was "nested deeper than 8 levels" (`deepTuple`). A recursive type without a flow is related, where it was refused (`faIntoFb`, `loopParam`). Both only in the relation; the three rows of `call-flows.test.ts` that said otherwise are changed.
- **Programs:** With the last commit (d8db5cbe6 to cd2d889dc): 0 of 757 changed. 6ae366bdf to f65671fcb, T-P6-672 on top: 0 of 758 changed. Before the last commit: 1 of 757 changed (dc48fe2ca to 6ae366bdf, both sides run): the fixture `call-flows`, by the declarations this task adds to it. The outcomes of its 637 other declarations are equal.
- **Found by the reviewer, repaired in cd2d889dc:** a refusal that rested on an open pair was kept as final and could hide a flow in a union (`mask`). His check, 1,500 random programs of five records with unions and refused fields over 6 seeds, against e7fc51704 (T-P6-371): no flow of the base is lost, and 62 are found that it missed.
- **Rows:** tuple, list, field, option, function result and map entry at 7, 8, 12 and 15 levels, each a flow (TSL-E305, by the constraint of `T`) and its counterpart with a `Len`; recursion beside and behind the flow; 60 random programs of seven records that recur through each other, against a plain search; 201 programs with unions and refused types, the program of the reviewer first, against a calculation of what each says (the old line turns two of them red); a growing type; the count of calls for width 2 and 4. An option takes 15 levels at most: the mapper ends there (TSL-E118).
- **Planted mistakes, each found:** a kept answer that rested on a flow; the old place of the pair it rested on; "not read to its end" that gives way. The first two are found only by the row `keptBehindR`, not by the random programs, where any flow ends the search.
- **Lost reads:** a new row in `call-flows.test.ts` answers every read of the parts with the type itself, for every call of the fixture that is not related: none becomes related. With the six guards off, 52 do, and each guard taken off alone turns the row red. The older census (`PANIC_SITE`) on two of these lines does not tell the difference.
- **A limit that stays:** a generic that recurs, filled in (`Tree<Len>`), is a type the mapper refuses, so such a call is refused by the second reading, as before.
- **Commands:** `--only static-steps` green on cd2d889dc; package types and test types green; 46 files that read the changed ones, on 6ae366bdf: 4,821 of 4,822 rows, the red one is repaired in d8db5cbe6; on cd2d889dc `call-flows`, `deep-flow-relations`, `deep-types-cost` and the four `lower-panic` files: 1,001 of 1,001 rows
- **On the port:** the commits are those that were read on e7f526787, unchanged. The checks of the whole stack are in the handoff of T-P6-371 of the same time.
- **Not run:** whole suites (in the gate), `pnpm check` (the sentinel's).
- **Next:** review of the port. Lands with T-P6-371.

### 2026-12-30T14:15Z · obj-O1-rev-430 · review → done (head b43e5a125)
- **Did:** review of the port, 9b4686e6b, 8d6d035e6, 95b5cb114 and bec02b8ae on d10f77443, approved. The source is what I read and approved on dc48fe2ca, with one comment corrected; the test takes its random numbers from `tests/support/random.ts`.
- **Acceptance:** the first three criteria hold; the comparison of the programs is the author's. Whole suites: in the gate.
- **Tree:** b43e5a125, worktree /home/yopu/Project/Perso/tsl-O1-rev-448.
- **Probes:** my 1,500 random programs were run on the older join and not again: the code is the same.
- **Commands,** on 831d2b356: `call-flows`, `deep-flow-relations` and the four `lower-panic` files: 1006 passed.
- **By the author, not repeated by me:** as in the entry of T-P6-371.
- **Not run by me:** `pnpm check`, whole suites.
- **Limits:** none beside the author's.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** b43e5a125, and a move of it whose `git range-diff` shows only equal patches.
