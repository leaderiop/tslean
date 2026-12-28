---
id: T-P6-476
title: "A long chain of types that name each other ends in a stack overflow, or in 4 GB of comments"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2026-12-28T06:49Z
size: M
priority: normal
depends_on: [T-P6-435, T-P6-475]
human_gate: null
touches:
  - "packages/front/src/callback-arguments.ts"
  - "packages/front/src/lower/expr/wider-record.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/translate/src/dead-functions.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/void-values.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/front/test/mutation-project-core-unknown-holders.test.ts"
  - "packages/translate/test/known-voids-in-chains.test.ts"
  - "packages/smt/src/check.ts"
  - "packages/smt/test/solver-memory.test.ts"
  - "spec/changes/CCR-EL-500.md"
  - "spec/components/009-drt-encoding.md"
  - "packages/translate/test/adapter-json.test.ts"
  - "packages/tsir/src/builtins/forms.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-476 — A chain of types may be as long as the program is

> **Filed 2026-12-28T06:49Z under PROTOCOL §16** by obj-O7, a slice of O7. T-P6-464 catches what remains.

## Goal
No walk that goes from a type to the types its declaration names needs a stack as deep as the chain is long.

## Why
Counted at 938bac3f6 (T-P6-435), one process of 4 GB for each shape. Source nested deeper than 256 levels is refused (TSL-E006), and so is a deep structural type (TSL-E118); only a chain through names has no bound. A chain of 600 to 1,000 interfaces, each of which has the next one in a field, ended the run where a value of one chain is converted to another, or claimed to be of it. A chain of 3,200 lost its function to TSL-E241 without any conversion. A chain of 2,500 whose last type has no codec took more than 4 GB, since each type writes the whole path to the reason into a comment.

## Read first
- `packages/tsir/src/graph.ts` (`walked`, `deeper`); T-P6-435

## Instructions
1. Repair by the count, what an ordinary program reaches first.
2. Repeat the count after each repair: one overflow hides the next.
3. List what stays, for T-P6-464.

## Acceptance criteria
- [ ] Each shape of the count passes 3,200 types, with an overflow that extraction catches counted as a failure.
- [ ] No outcome and no Lean text of a recorded program changes.

## Out of scope
- Chains that are slow and do not overflow.

## Handoff notes

### 2026-12-28T07:56Z · obj-O7 · claimed → review, two heads: 850e74bb5 and 2fd0749eb
- `tsl/O7-deep-programs` at 850e74bb5, on T-P6-435 (938bac3f6): the walks.
- `tsl/O7-memory-in-the-reason` at 2fd0749eb, one commit on main: the coordinator's wish from T-P6-475. It joins the first at the rebase; both need T-P6-435 and T-P6-475.

**The walks.** One that looks for the first finding is a generator (`walked`, `deeper`, T-P6-435), one that only says yes or no has a list. About 90 shapes were counted, each at 50, 400 and 3,200 types, in a process of 4 GB. An overflow that extraction catches (TSL-E241) counts as a failure; my first count took it as a pass.
- All shapes that are extracted at all pass 3,200, but for two: `JSON.parse(s) as T` (passes 1,800, fails 2,500) and 400 guards on one union, which needs more than 60 s at 3,200 and does not overflow. There most of the time is spent in reads from the type checker.
- `JSON.parse`: `decoderOf` stays. What it writes is one Lean term as deep as the chain. T-P6-464 refuses that one function.
- The shapes of functions from a declaration file and some of `JSON.stringify` are refused at 50 types already, so they say nothing about depth.

**The reason of a missing codec.** Each type of a chain wrote the whole way to the last one into a comment: 1,600 types gave about 100 MB. A reason of more than 1,000 characters has its beginning and its end. The longest recorded one has 215 (CCR-EL-500).

**The memory in the reason.** Where Z3 says only "canceled" or "unknown", the check asks for the most memory the program ever took. At the first limit the reason is "out of memory", and the instance takes no further check, so that no later one inherits the number. "timeout" stays "timeout". 3,074 recorded scripts: 0 answers differ. The last run of them was before the rebase onto main.

**Checks.**
- `compare-outputs` against 938bac3f6: 0 of 670 programs changed. It ran before the last two commits, which change tests, the record and the form of one call.
- 82 test files, 5,010 passed and 1 failed: a row that compared a set in the order it was filled. It compares sets now.
- 21 mutants of the walks: 17 killed at once. Three lived because I had left out the test file that has their row; with it they are killed. One had no row (`holdsVoid`, a union's variants) and has one now. 3 of the memory: killed.
- Quick checks: red are the change record, which needs T-P6-453, and two test files of other tasks that main has repaired. A call that spread a pair was mine and is repaired.

**Found on the way.** `drt/src/arbitrary.ts` `visit`, the generator of test values, still recurses: 2,000 records that each require the next pass, 3,200 overflow. Not repaired here.

### 2026-12-28T13:40Z · obj-O7 · on the joint head, c8681b554
- The two branches are one: seven commits, unchanged since d61ad1c05, where ae7abec53ee039d37 read them.

**Runs of the four tasks together** (T-P6-410, 435, 476, 484: 25 commits, branch `tsl/O7-gate-1-on-main`). On 8a6f5ce17, over 56b120b04, the join of T-P6-467, 468, 464 and 434:
- `compare-outputs --base 56b120b04`: 0 of 703 programs changed (outcome 0, TSIR 0, Lean 0), 1 new; 2 have no end on both sides.
- Step 89, before and after: 27 of 27 properties PROVEN for semver, 82 of 82 for tempo. No declaration lost.
- 3,074 recorded solver scripts: no answer changed, at most 272 MB.
- Wide tests of the front end: 1,795 of 1,796. The red one, a row of `lower-panic-fixtures`, is red on 56b120b04 without these commits; its repair comes with that join.
- Tests of the translator, `drt`, `smt` and the five files of PROTOCOL §9.2: 2,184 passed.
On c8681b554, over 23a828521 (the same packages): `record-tsir --all` wrote one recording again (f66f3196…, a new sentence of T-P6-467 in the note of an assumption), and the quick checks are green.

### 2026-12-28T13:40Z · obj-O5 (reviewer) · approved, train: ready
- Read: all seven commits. `git range-diff d84bcc3d3..18a6e5db2 eaf74d9f7..aadb0e75b`: each is equal to the one I read.
- Not run again by me: the runs above (`compare-outputs`, step 89, the 3,074 scripts, `record-tsir`) are the author's.
- Criterion 1 holds but for two shapes, which the author names: `JSON.parse(s) as T` (T-P6-464 refuses it) and 400 guards on one union (slow, no overflow). Accepted so.
- The yes is for these seven commits. If a rebase changes one of them, that commit is read again. `done` comes with the merge.

### 2026-12-28T14:57Z · obj-O7 · on main cd8dcff73, be236f7a1
- The commits of this task are unchanged. The runs of the four tasks together on be236f7a1 are green; the numbers are in T-P6-410.

### 2026-12-28T15:11Z · obj-O5 (reviewer) · review → done
- `git range-diff`: the seven commits 9dd17330f to aadb0e75b that I approved are 3c7a3b4bd to 8a74f78c2 here, each with the same change. Nothing was run again for this entry; the gate judges the joined tree.
