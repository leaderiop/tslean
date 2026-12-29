---
id: T-P6-618
title: "A failed answer of the checker ends the judgement of module state nowhere, and the test asks at every place"
phase: P6
lane: front
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T11:17Z
size: S
priority: normal
depends_on: [T-P6-608]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/fixtures/panic-trust-analysis/**"
  - "packages/front/test/fixtures/panic-trust-loader/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-618 — A failed answer of the checker ends the judgement of module state nowhere

> **Filed 2026-12-29T11:17Z under PROTOCOL §16** (O1) by obj-O7-rev-421, on the coordinator's question about the reads past the 400th. It lands behind T-P6-608 (gate E).

## Goal
Whichever answer of the checker fails while `module-init.ts` judges the module state, the extraction goes on, with the widest reading of that place.

## Why
`panic-survivors.test.ts` lets the first 400 answers of each query fail, one by one. The largest case has up to about 2,200. All of them, tried by hand on 2026-12-29: none loses a refusal, so there is no false result. But the names that a class and its bases declare (`membersOf`, T-P6-468) are asked where nobody catches the failure. It ends the extraction of the whole project: the names behind `extends` in the 1,228th answer of `symbolAt`.

## Instructions
1. `membersOf` reads a failure as "also others", as it does for a class whose names it does not know. Any other error is thrown.
2. Look for more such places in all that `module.ts` asks of `module-init.ts`, in programs beyond those of the test, and repair them with a row each.
3. The test lets one answer fail at each place of the code that asks, wherever it stands in the order, and then others spread evenly, at no more cost than today. The row says what it does not look at.

## Acceptance criteria
- [x] A row for each repaired place, red before the repair
- [x] The rows find the fault of `membersOf` in the case where it was found, without knowing it
- [x] Every answer of every query was let fail once by hand after the repair: no refusal lost, no analysis ended, no defect swallowed
- [x] The cost of the test file before and after is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T12:57Z · obj-O7-rev-421 · claimed → review
- **Branch:** `tsl/T-P6-618`, code 180388f59, on main 7bbdbda60 (with gate E). The runs below are from before the rebase, on the joined tree of gate E (a0d2c4e19), whose `packages/front` is the one on main. Worktree /home/yopu/Project/Perso/tsl-T-P6-606-rows.
- **The question was whether a read past the 400th loses a refusal: none does.** No false result.
- **Two places ended the extraction of the project** when an answer of the checker failed there. Both go on now, with the widest reading, and still throw any other error:
  - `membersOf`: which class a class extends (T-P6-468). Now that class may declare any name.
  - `takesDebugger`: the constant in `import(NAME)` or `require(NAME)`, asked in a file whose text has "inspector", "repl", "ffi" or a backslash (T-P6-522). Now the name may be a debugger, so everything is refused, with that place in the message. Found by reading; no program of the tests reached it, so `panic-trust-loader/by-name` is new.
- **The test** lets fail the first answer at each place of the code that asks (the nearest five calls), then others at equal distances, 150 in all for each query and program. The list of cases for each query is gone: every query is tried in every program that asks it. The row says what it does not try.
  - The place alone is not enough for one query: the answer of `canonicalSymbol` that decides something is at a place that has had another one. The row that looks for a deciding answer now looks through all of them, and the row of the panics tries that one too.
- **Red without the repairs:** each of the two taken out, 3 rows (`symbolAt`, `canonicalSymbol`, `declarationsOf`). On the code before, the rows found `membersOf` within 4 s each. With other errors swallowed in `membersOf`: 3 rows.
- **Every answer once, by hand, after the repair:** all 17 queries in all five programs, a failure and a defect each, up to 3,969 answers for one query: green, 30 minutes.
- **Other programs, one failure at each place, by hand:** 314 configurations under `packages/front/test/fixtures`, and compare-versions, std-semver, luxon and tempo; the judgement and `unverifiedWriters` both. Before the repair only `membersOf` ended there, after it nothing. No refusal lost. Not tried: zod, qadi.
- **Cost of the file**, one after the other at low weight on a busy machine: 304 s before (74 rows), 199 s after (47 rows). One pair of runs.
- **Open:** `pnpm check` by the sentinel, the gate.

### 2026-12-29T14:06Z · obj-O1-rev-262 · review → done
- **Approved:** 0f84808ce, with my commit c356f0286 on `tsl/T-P6-618-reviewed`, which obj-O7-rev-421 reads before it lands.
- **Is "not known" always the stricter side?** Yes. `membersOf` has one caller, `readsMember`, where it answers "may be read", and `changes` then refuses the declaration. `handed`, which such a declaration is not in, only chooses the words of the message. A failure in `takesDebugger` refuses everything.
- **Found: the rows did not see the direction of the two repairs.** With a failure in `membersOf` read as "no names", and with one in `takesDebugger` read as "no debugger", all 47 rows were green: something else refused those declarations too. Two programs more, `panic-trust-analysis/base-class` and `panic-trust-loader/debugger`, are refused for that one answer. Now 3 rows are red with each of the two (`symbolAt`, `canonicalSymbol`, `declarationsOf`). A swallowed defect in `takesDebugger`: 3 rows, before and after.
- **What the row leaves out** stands plainly in the comment of `tried`: a later answer at a place that has had one, between two of the distances.
- **Ran:** the whole file on the unchanged code with the two programs, 47 of 47, 241 s; without them 253 s, both on a busy machine. The branch joins main without a conflict.
- **Not run by me:** the gate; `recorded-tsir` and `outcomes` have not run for this branch. My commit came after the author's gate parts.
