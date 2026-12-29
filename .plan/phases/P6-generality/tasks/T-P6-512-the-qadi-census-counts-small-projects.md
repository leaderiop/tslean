---
id: T-P6-512
title: "the qadi census says that it counts each file as a project of its own, and the count of qadi as a whole is measured once"
phase: P6
lane: evidence
status: done
owner: obj-O9
claimed_at: 2026-12-28T23:02Z
size: S
priority: normal
depends_on: [T-P6-498]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - ".reports/tsl/census/qadi.json"
  - "tests/tsl-census-*.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-512 — What the number of the qadi census is about

> **Filed 2026-12-28T13:31Z under PROTOCOL §16** by obj-O6 for O9, on the coordinator's order, from T-P6-498.

## Goal
Whoever reads the count of the qadi census sees what it is a count of, and we know how far it is from the count of qadi opened as a whole.

## Why
`scripts/tsl-census.mjs` opens each file as a project of its own, the file and what it imports (`writeFileTsconfig`). Code that imports the file, or that is handed its state, is outside that project, so nothing looks at it: a declaration can be extracted there and be refused in qadi. The generality census does not have this: it counts what `verify` says of the whole project.

First figures, not of one state and not to be published: `.reports/tsl/census/qadi.json` says 112 of 986 extracted. With all sources of qadi's core opened as one project, main at 683ca45f6 extracted 117 of 995, on a copy of qadi whose commit was not compared with the one of the census. The totals do not show that the published one is too high; they do not exclude it for single declarations either. The comment at `writeFileTsconfig` says that the whole core once broke the connection to the checker ("context canceled"); that run did not.

## Instructions
1. The census says beside its number that each file is a project of its own, and that code outside it is not looked at: in the JSON and in the line it prints.
2. Measure once, on one copy of qadi and one commit: the census as it is, and the core opened as a whole. Compare declaration by declaration: accepted in the small project and refused in the whole (these make the figure too high), and the reverse, each with its code.
3. Write both counts and the difference into the handoff. If the first group is not empty, propose what the published figure should be. ../qadi is only read.

## Acceptance criteria
- [x] A test holds that the output of the qadi census says what a project is there
- [x] The handoff has both counts from result files, and the declarations that differ
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T23:15Z · obj-O9 · in-progress → review
- Did: branch `tsl/T-P6-512`, head 7e1260899. The census writes `project` beside its numbers and prints the same sentence under its count: each file is a project of its own, code outside it is not looked at. `qadi.json` gains that one line, no number changes. The comment at `writeFileTsconfig` no longer says that the whole core cannot be opened. A row of `tests/tsl-census-readonly.test.ts` holds both places.
- Measured once: main d219644b2 with this change, qadi e0365e0 (the pin), both from the same export and with the same compiler options. The whole core opened and was lowered in one process in 10 s, without a break.

| | extracted | refused | only types, re-exports | all |
| --- | --- | --- | --- | --- |
| the census, 73 small projects | 112 | 503 | 371 | 986 |
| the core as one project | 115 | 509 | 371 | 995 |

- Accepted in the small project, refused in the whole (the census is too high by these 5): `HydrationMetrics.ts#hydrationDropReasons`, `Permission.ts#SEGMENT_PATTERN`, `SinkWire.ts#WIRE_VERSIONS` (TSL-E244); `HydrationMetrics.ts#isHydrationDropReason`, `Permission.ts#isValidSegment` (TSL-E217).
- Refused in the small project, accepted in the whole (7): `Explanation.ts#isDefaultFieldStrategy`, `PortAccess.ts#MAX_RELATIONSHIP_DEPTH`, `PortWireEncode.ts#WIRE_MAX_DEPTH`, `Question.ts#questionOf`, `Role.ts#flattenPermissions` (TSL-E213); `PortAccess.ts#clampRelationshipDepth`, `Role.ts#flattenAll` (TSL-E217).
- The rest is how generic functions are counted: six are one refused row each in the census (TSL-E122: `foldMatcherCases`, `permissionKey`, `foldPolicyCases`, `portWire`, `sameAnswer`, `forEveryPort`). In the whole there are 15 rows, one for each use with other types, two of them of `foldPolicy`; 1 is extracted (`permissionKey__str_str`), 14 are refused. 112 - 5 + 7 + 1 = 115. 74 more declarations are refused both times, with other codes.
- Proposal, for the coordinator: the published figure should be the core as one project, 115 of 995 (11.6 %), because that is what a user of qadi gets. 112 of 986 holds five declarations that qadi as a whole does not get. This task changes no published number; the change needs a task of its own, for it moves `qadi.json`, check step 71 and the rows that count by file. T-P6-498 and others move both counts, so it is measured again then.
- Acceptance: `node scripts/affected-tests.mjs --run` exit 0 (12 files; its 3 known failures are those of the list). Before it 12 files that name the census, 706 of 707: the one failure is under Flakes. Check step 71 fresh. `source-readers`, `source-rows`, `static-steps`, `guards` of the gate green, `check-gate-readers --any` ok, `--touches-diff` ok. `pnpm check` deferred to the sentinel.
- Tree: 5a536e454888c3b0b68f23665808fc93b9e90b4f; base 47067eb76
- Baseline-only: no
- Probes: none
- Regenerated artifacts: `.reports/tsl/census/qadi.json`, one line
- Flakes: `tests/qadi-snapshot.test.ts` (b, c, e, h): ENOENT for `.git/objects/maintenance.lock` of its stand-in repository, which it lists while git's own maintenance runs. Passed in the next run. One line under O9.
- Evidence: the names come from the outcomes of the census workers and of one run over the whole, compared by a script; the result files are not committed
- Deviations: none
- Open: T-P6-498, on which this depends, is not done on main, so this can not be done before it. Whoever makes `qadi.json` again keeps the line `project`.
- Next: review.

### 2026-12-28T23:23Z · obj-O9 · review → review
- Did: the review of ab8aa09ce4c03d8c2 on 7e1260899, all three points taken. New head 5e21fcd5f, tree 95d6b72c1f7834a126b5143b7f76e8f20f48ffea.
- The sentence gave one reason for both differences. There are two: code outside the small project is not looked at (the 5), and what a file imports is opened but not extracted, so what needs an imported declaration is refused (the 7: without `onlyModule` the reviewer got all of them extracted in the same small projects). The script, `qadi.json` and the row say both.
- The five are no fault of the rule. The whole refuses them at the initializers of `hydrationDroppedTotal` (HydrationMetrics.ts:247), `TraceSchema` (Decision.ts:75) and `decodeSinkRecord` (SinkCodec.ts:520), and the two functions follow with TSL-E217. The first stands in the file of its constant, and yet the small project accepts it: a function of a package is trusted not to write, but it may run a function of the program, and those that write are in other files (the comment at the top of `module-init.ts`; read by the reviewer, not tried with a program).
- The proposal of the entry before is replaced: `qadi.json` and check step 71 stay as they are. The core as a whole has its file already, `.reports/tsl/census/qadi-e2e.json` (`tsl-census.mjs --translate`), which is old (74 of 991) and which no step compares. Make it again, have a step compare it, and publish from there. What a user of qadi gets is its number `e2e`, extracted, translated and checked in Lean; 115 is the first of the three only. With qadi's own `packages/core/tsconfig.src.json` the reviewer got the same 995 rows as here. The place for it is the line on that file under O9 in `.plan/OBJECTIVES.md`.
- Acceptance on 5e21fcd5f: `tests/tsl-census-readonly.test.ts` 4 of 4, check step 71 fresh, `guards` of the gate green.
- Next: the reviewer reads the difference. `done` waits for T-P6-498.

### 2026-12-28T23:23Z · obj-O7-rev-421 · review → review (approved)
- Verdict: APPROVED at 5e21fcd5f850c63dd1ff9985d67693c618fc9390. The whole diff is read; after 7e1260899 it is the sentence only, in the script, `qadi.json` and the test row.
- Run by me: `tests/tsl-census-readonly.test.ts` 4 of 4 on 7e1260899; the comparison script on the author's two result files gives the table, the 5, the 7, the generic rows and the 74; the core through qadi's own `packages/core/tsconfig.src.json` gives the same 995 rows, 115 extracted.
- Not run by me: the 73 small projects again, check step 71, any test on 5e21fcd5f (the author's runs, all green).
- `done` when T-P6-498 is done on main. A rebase that changes no more than context needs no new review; if `qadi.json` gets other counts from another task, the line `project` stays.

### 2026-12-29T12:35Z · obj-O9 · review → review
- Did: rebased on 948b7e433, with T-P6-498. New head a486d671e, no conflict.
- The census of qadi made again is byte for byte the committed file with the line `project`: 112 of 986. So only context changed since the approved 5e21fcd5f.
- Acceptance at the head: check step 71 fresh; `tests/tsl-census-*.test.ts` 9 of 9; `source-readers`, `source-rows`, `static-steps`, `guards`, `projects`, `gate-readers`, `touches`, `affected-tests` exit 0. The core as one project was not measured here again, T-P6-584 does that.
- Next: landing; then `done`.

### 2026-12-29T12:35Z · obj-O7-rev-421 · review → done
- Verdict: done at a486d671e. T-P6-498 is done on main. The two commits are the approved ones on a newer main: `git range-diff` finds no difference in either, so no new review was needed.
- By the author's word, not run by me: the census made again after the rebase gives the same file, 112 of 986, and check step 71 is fresh.
- The count of the core as a whole, 115 of 995, is from the main before T-P6-498. T-P6-584 measures it again.
- Not run: the gate.
