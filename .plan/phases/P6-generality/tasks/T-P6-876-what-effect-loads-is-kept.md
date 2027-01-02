---
id: T-P6-876
title: "What the files of a compared Effect release load is kept with ts-lean, and not read in each process"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2027-01-02T05:20Z
size: S
priority: critical-path
depends_on: [T-P6-847]
human_gate: null
touches:
  - "packages/front/src/lower/loads-the-project.ts"
  - "packages/front/src/lower/effect-loads.json"
  - "packages/front/test/effect-loads.test.ts"
  - "packages/front/test/cycle-outside.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "packages/front/test/support/effect-loads.ts"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/gen-effect-loads.mjs"
  - "tests/run-generators.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-876 — What the files of a compared Effect release load is kept with ts-lean

> **Filed 2027-01-02 under PROTOCOL §16** (O5) by obj-O5, on the order of the coordinator, by way of landing place 1.

## Goal
The first extraction of a process takes at most 0.1 s of processor time more than on main 07528d2d5, the main before T-P6-847.

## Why
T-P6-847 reads the code of the packages behind an import. For Effect that is 203 files with 4.6 MB, read as words once in each process. By processor time the first extraction of `panic-match` takes 1.13 to 1.19 s with it against 0.59 to 0.60 s without, and each test process that extracts a program with Effect pays that.

## Instructions
1. Keep for each file of the installed release of Effect, 4.0.0-rc.117, what the reader says of it, by the SHA-256 of the file's text. Not for 4.1.2 and 4.2.3, which are compared too: they are not installed here, so no row could tell whether their answers are still those of the reader.
2. A text with such a digest gets that answer. Any other text is read as before: a changed file, another release, another package. No name, version or folder decides.
3. A script makes the table from the installed releases, and a row makes it anew and compares, so a change of the reader cannot leave an old answer.

## Acceptance criteria
- [ ] One changed file of Effect is noticed: a row, red without the digest → exit 0
- [ ] The table equals what the reader says of every file of the installed release → exit 0
- [ ] The first extraction of `panic-match` takes at most 0.1 s of processor time more than on 07528d2d5; seconds and instructions in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A store on the disk of the user.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T07:36Z · obj-O5 · the head, its cost and its checks
- **Did:** what the reader of T-P6-847 says of each of the 493 files of the installed Effect, 4.0.0-rc.117, stands in `packages/front/src/lower/effect-loads.json`. `saidIn` takes it for a text with that SHA-256 and reads any other as words. Branch tsl/T-P6-876 = ba3b54d8d, five commits on T-P6-847 (aa61f6354).
- **The key is the SHA-256 of a file's text**, and not the one digest of the whole copy that the comparison of releases has. So a changed file is never found under its old digest, and name, version and folder count for nothing. Accepted by the coordinator.
- **What is kept is what the text says:** the names that it loads, unresolved, their places, and whether it can run a text. Where a name leads is asked of the disk in each extraction. Row: Effect's `Symbol.js` unchanged beside a harmless neighbour, and beside one that leads back to the project.
- **It cannot fall behind unnoticed:** `node --experimental-strip-types scripts/gen-effect-loads.mjs` makes the table in 2.5 s of processor time, and the first row of `packages/front/test/effect-loads.test.ts` makes it again and compares all of it. The command stands in `MAKERS`, so each landing that changes the front end runs it before its gate. A new release of Effect or a change of the reader makes that row red.
- **Only the installed release.** 4.1.2 and 4.2.3 are compared releases too, but not installed here, so no row could tell whether their answers are still right. **A user with another release pays the whole reading once in each process:** about 1.15 s of processor time for the first extraction of `panic-match`, against about 0.6 s with the table.
- **Cost by processor time** (`panic-match`, our process, median of nine runs in turn with 07528d2d5): the first extraction 0.63 s against 0.54 and 0.57 s in two series, the fourth 0.25 to 0.26 s against 0.21 s. The aim was at most 0.1 s more for the first.
- **By instructions**, thousand million, TypeScript's process with it: `panic-match` 12.09 against 11.88 for the first (+2 %), 4.15 against 3.97 for each further one (+5 %); `panic` 9.51 against 9.35 and 2.89 against 2.73.
- **What is left** is asking which files each import can load, about 3,000 questions in an extraction. A shorter way for plain relative names was tried and gave nothing that could be measured.
- **After a conflict in `effect-loads.json`,** take one of the two whole files first and then run the command: the reader loads the table when it starts, and the command uses the reader.
- **Checks on ba3b54d8d:** documents, static-steps, guards, source-readers, source-rows, test-lists and check-test-types, exit 0; the 27 front files that reach the reader, 2,181 rows, green. `plan-state` is red in the gate command as long as T-P6-847 is not on main, for `touches-diff` counts its files too; place 1 ran it above aa61f6354 and reports it green.
- **T-P6-862 comes on top** and makes the table anew with three more things for each file.

### 2027-01-02T10:13Z · obj-O1-rev-430 (reviewer) · review → done (3d41081a7)
- **Read:** all six commits. By range-diff the five up to ba3b54d8d, which had my landing yes, are equal in 3d41081a7. The sixth, 62e16dab5, came from the gate: the first row of `tests/run-generators.test.ts` did not expect `gen-effect-loads` in front. The order is the one that this task set in `MAKERS`, and the row is as strict as before; 11 of 11 in my own run. Neither the handoff nor my review had run that file.
- **Long gate of landing place 1 on cdada240b, by its report:** 10:22 to 11:09, all green but `tests/run-generators.test.ts:93`, which 62e16dab5 repairs. `lower-panic` ran, 174 of 174, and `lower-panic-fixtures`, 372 of 372; `effect-loads` 4 of 4, `what-a-load-gives` 150 of 150. Ran too: generality-census, generality-proofs, outcomes, recorded-tsir, report-claims, features and lean-scenarios. Of the front end 413 of 429 files ran, of translate 377 of 470, of cli 123 of 136, of drt 9 of 53; the others were reused.
- **Short gate on 3d41081a7, by its report:** 12 checks green and none red when this was written; script-tests, which has the repaired row, and gate-readers were still to come. The merge waits for it. `plan-state` is green against main with both tasks in it.
- **Own checks:** 955 installed files were asked, all 493 of Effect among them. The 493 came from the table, and each answer equals what the reader says of the text. An old answer cannot survive: the digest is of the same text that is asked about, and path, name and version count nowhere.
- **Cost, by the author's numbers:** the first extraction of `panic-match` takes 0.63 s of processor time against 0.54 and 0.57 s, within the 0.1 s of the criterion. Who uses another release of Effect pays the whole reading, about 1.15 s.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.
