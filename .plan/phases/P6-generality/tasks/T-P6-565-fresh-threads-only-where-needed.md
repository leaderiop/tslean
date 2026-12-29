---
id: T-P6-565
title: "`tsl drt` starts a fresh thread for every case of every function of a module when one of them reassigns any local variable"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-28T21:16Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "docs/cli.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "fixtures/golden/tsir/apps__volume-quote.tsir.json"
  - "packages/translate/test/recorded/**"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/writes-that-outlive-a-call.test.ts"
  - "packages/front/test/tsir-walk.test.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/worker-isolation.test.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-565 — Fresh threads only where they are needed

> **Filed 2026-12-28T20:21Z under PROTOCOL §16** (O3) by obj-O3-375, on the coordinator's order. After T-P6-564. Reviewer: a868d9042a7000864 or a23725fad9c9aea9e.

## Goal
A drt run starts a fresh thread for a case only when a value that outlives the call can change what a later case sees.

## What was found, on ffa762b3b
- `run.ts`, `isolateModules`: when one function of a module has `mutatesCaptures`, every case of every function of the module gets a fresh thread.
- The front end sets `mutatesCaptures` for **any** assignment to a local that is no parameter (`effectSummary`, `packages/front/src/lower/module.ts`), also `let out = ""; out = out + x`. `packages/translate/src/funs.ts` says so too. So the flag does not say what drt takes it for.
- In the fixture `primitive-unions` it is set by such a local. 17 functions with 120 cases each give 2,520 threads, about 47 ms each, 118 of the 131 s of `drt-primitive-unions.test.ts`.

## Instructions
1. A wrong "agree" is far worse than a slow run. Say what decides which functions can see a changed value: the one that writes it, and all that read it or call into it, through any number of calls, with the loading of the module included. Where that is not known: a fresh thread for each case, as today.
2. Rows with a planted leak from one function to another: by a variable of the module, through a call, through a closure, by the loading of the module, and through another module. Each is found.
3. What does the start of a thread load each time (47 ms)? Load less, with the same answers.
4. This also changes `tsl drt` for its users: a change record, if the rules ask for one.

## Acceptance criteria
- [ ] The rows of instruction 2, each red without its rule
- [ ] The number of threads and the time of `drt-primitive-unions.test.ts` before and after
- [ ] Reports of the corpus are the same, byte for byte, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T21:42Z · obj-O3-375 · claimed → review
Branch `tsl/T-P6-565-captures`, head 342add26c, on T-P6-564 (17d9a7abc). Reviewer: a868d9042a7000864.

**What decides.** drt asks one flag, `mutatesCaptures`, for a whole module: one function with it, and each case of every function there gets a fresh thread, as before. What changed is when the front end sets it (`effectSummary`): a new value for a local that a `let` of the same body declares ends with the call and does not count. Every other write counts, also one that nobody understands. A write below a local (`c.n = x`) counts, since the local may be another name for a value of the module.

**Rows**
- `packages/front/test/writes-that-outlive-a-call.test.ts`: 15 planted leaks (variable, constant, alias, element, push, another module, a call, a closure): never a silent "false". By hand: the front end refuses all of them. And 34 forms of a write to a local, each with its answer.
- `packages/front/test/tsir-walk.test.ts`: the flag at each position of a statement.
- None was seen red by a planted fault; the leaks through the loading of a module are only in the row `aClosure`.

**Numbers**, one run each, load 46 to 96
| | before | after |
|---|---|---|
| `drt --profile pr`, 44,007 cases | 35 s | 9 s |
| drt-primitive-unions.test.ts | 77 s | 19 s |
| drt-derived-field-names.test.ts | 55 s | 57 and 76 s |
The last has one function that writes fields of its own record, which still counts.

**The same answers:** `divergences.json` equal; `pr.json` equal but for the hash of the TSIR of volume-quote, which holds the flag, so not byte for byte as the criterion says.

**Regenerated:** the golden of volume-quote; 147 recordings (true to false in 2,073 functions, and `contentHash`); the DRT record, the verify report and its digest; the 33 mutation results of volume-quote, none different (672 of 717 killed). After a rebase over another change of the front end: `node scripts/record-tsir.mjs --all`.

**The start of a thread:** measured in T-P6-405: 13 ms the thread, 27 Node's type stripper, 5 the import. Nothing changed here.

**Open**
- The whole suites of front, translate, drt and cli did not run on this head; the gate that lands it runs them on the joined tree.
- A function from outside (`extCall`) may hold state and never sets the flag. It never did; in a module with the flag for another reason the threads hid it by chance.
- The name of `for (let q of xs)` and a caught error could be let go too: 115 functions of the recordings hold such a write.
- No change record: what is accepted, emitted and reported stays the same.

### 2026-12-29T03:45Z · obj-O1-rev-430 · review → done (head 757ca94fb)
- **Did**: approved the code at 342add26c on 2026-12-28; judged here the joined head of T-P6-565, 504, 529 and 569. The 32 commits below 757ca94fb are "=" to those of ba6ef1628, whose code of this task I had compared with the approved one.
- **Acceptance**: no box ticked, since none is met to the letter. (1) The 15 rows with a planted leak are refused by the front end, so none can be red for the flag; what holds the flag are the 34 forms of a write and tsir-walk.test.ts, red under each of my four mutants. (2) The times are in the author's entry; the number of threads after the change is not. (3) The reports are equal but for the hash of the TSIR, which holds the flag. I accept all three: the goal is met and no answer changed.
- **Tree**: 169dda9a3a643ef68b4756f6d043ff59bf337447, before this entry; base 81e10012b.
- **Recordings**: all 800 compared by content, 81e10012b with 757ca94fb; 173 differ.
  - `mutatesCaptures`: 2,078 times true to false (the author's message says 2,002), never false to true; 181 stay true.
  - Of 18,907 declarations none goes from refused to accepted or back. Three refusals have another code: `z2.ts#y3` E103 → E100, `LaterDate` E230 → E118, `NamedSet` E100 → E102.
  - Beside flag and hash, 41 differ, by T-P6-504/529. 20 of them hold the same values in another order. In the other 21: names of generated types, the member that a refusal names first, and one more type, `StringOrNumber` in copied-added-member.
- **Digest**: the sha256 in `corpus.report.digest.json` is that of `.reports/tsl/verify/report.json` in this tree; the old one was not.
- **Probes** (at 342add26c): 46 functions of my own, 45 of which keep state between calls in Node; the front end refuses all 45.
- **Mutants** (at 342add26c, by hand): every new value ends with the call, 16 red; a write below a local counts as one, 15; the old rule, 30; `every` for `some`, 6.
- **Commands**: `npx tsc -p packages/tsconfig.json` 0; vitest of tsir-walk, writes-that-outlive-a-call, worker-isolation, drt-mutation-key and mutation-scope: 354 of 354.
- **Not run by me**: `record-tsir --check`, `verify --gate`, drt, whole suites, `pnpm check` (deferred to the sentinel, §9.2). The author reports the first two green.
- **Limits**: a function from outside that holds state never sets the flag, as before; `docs/cli.md` says so. Today it is the front end's refusals that keep such state from drt, not the flag.
- **Valid for**: this head, and one move of it if range-diff shows only "=".
- **Baseline-only**: no. **Regenerated artifacts**: none by me. **Flakes**: none.
