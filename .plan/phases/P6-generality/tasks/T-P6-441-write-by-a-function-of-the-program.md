---
id: T-P6-441
title: 'The report of `read = () => K.x` does not cover a client that calls `w(K)`: the assumption speaks of code outside the program only, and the printed row of `read` does not name it'
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T21:59Z
size: S
priority: critical-path
depends_on: [T-P6-302]
human_gate: null
touches:
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/foreign-reach.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/reads-across-foreign-code.test.ts"
  - "packages/front/test/foreign-calls-in-cycles.test.ts"
  - "packages/front/test/ways-out-of-a-program.test.ts"
  - "packages/front/test/refused-writers.test.ts"
  - "packages/front/test/fixtures/refused-writers/**"
  - "packages/front/test/fixtures/refused-writer-forms/**"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/drt-nothing-compared.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/translate/test/reads-across-foreign-code.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - "docs/getting-started.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-472
---

# T-P6-441 — a write by a function of the program that code outside calls

> **Filed 2026-12-27T21:59Z under PROTOCOL §16** by obj-O1, from the line on `w(K)` under O1. An edge of T-P6-316.

## Goal
The assumption on a module constant is false of the client that calls `w(K)`, and whoever reads the row of `read` sees it.

## Why
```ts
export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
```
Run on main at ad51f91a7: `ts-lean verify --project` with the theorem `(read (ε := Empty)).run = some (.ok (.int 1))` by `rfl` gives `verdict pass`, 1 PROVEN. In Node a client that calls `w(K)` makes `read()` 2.
1. The entry `a:unwritten.K.1` is there, and says: "no code **outside the program** is assumed to write it". The write `o.x = 2` is in `w`, which is IN the program (refused, TSL-E314). So the assumption is true of this client and the theorem is false of it.
2. The text `verify` prints for `read` is "1 PROVEN / 1 theorems · assumptions a:realm.1 … a:trust-1", without the entry: the row has the assumptions of `read` itself. The JSON report has `a:unwritten.K.1` on the theorem.

## Read first
- `packages/front/src/foreign-writes.ts`: the note of a module constant
- `packages/cli/src/commands/verify.ts`: `textSummary`
- EL-COMP-007 §9 *A module constant*; EL-COMP-013 §4 *Rests on*

## Instructions
1. The note names each function of the program that is not verified and can write the value, by name, file and line, and says that it is never called on this value. The code outside the program has a sentence of its own. Writers it does not name are counted.
2. Each theorem has a printed row with every assumption it rests on, the same set as in the JSON report. No key of the JSON report changes.
3. Each other kind of entry is looked at for the same words: a refused function of the program must not break a claim without breaking an entry.

## Acceptance criteria
- [x] `npx vitest run packages/cli/test/function-input-register.test.ts packages/translate/test/reads-across-foreign-code.test.ts` → exit 0, red before
- [x] The client that calls `w(K)` is a run, in Node and over Lean, that the note covers by its text; without the entry the run is a wrong value
- [x] Hand-applied mutants are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- To refuse `read`: it would take true theorems away.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:59Z · obj-O1 · claim
- Branch `tsl/O1-constant-given-out`, worktree `../tsl-O1-constant-given-out`. Files shared with claimed tasks: `foreign-writes.ts` with T-P6-435, `verify.ts` with T-P6-411, 415, 421 and 439, the goldens with T-P6-412, 434 and 439. The change is one sentence in the first and one line in the second; the goldens and recordings are made again at the rebase.

### 2026-12-27T22:28Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- The coordinator set the conditions above. The writers are found by the scan that already reads the module state (`module-init.ts`), so the four source files are in `touches`; each change in `extract.ts` and `module.ts` is a few lines, shared with T-P6-321, T-P6-371, T-P6-382, T-P6-407, T-P6-410, T-P6-413 and T-P6-421.

### 2026-12-27T22:54Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: the corpus report holds the text of two entries (`ERROR_CODES`, `initialPaymentState`), and its digest the hash of it.

### 2026-12-28T00:14Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: the 41 writers of the reviewer, each a module of its own. The branch stands on T-P6-449.

### 2026-12-28T01:11Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: the comparison with Node counts only for the TSIR it ran on. The new text changes the hash of two modules, so `ts-lean drt --profile pr` runs again; without it 13 theorems count as never compared.

### 2026-12-28T01:13Z · obj-O1 · implementation, ready for review
- **Branch** `tsl/O1-constant-given-out`, on `tsl/O1-members-handed-on` (T-P6-449), which is on main at 47263abef. Both land in one gate: without T-P6-449 the entry can say that no code writes a constant that some code writes.
- **Rule**: the entry of a module constant speaks of all code that is not verified, about the write and not about a call. "No code outside the program is assumed to write it, or an object it holds, at any time. In the program, the code that is not verified is assumed not to write it either, or an object it holds, and a function that this code gives back does not: `w` (a.ts:4), …". The writers are those the scan of the module state finds, so there is one reading of "writes" (T-P6-449). Code without a name is said as such; a module that was not extracted is said; with no writer it says "no code that is not verified writes what it is given". The first entry of a program names every writer, a later one ten and where the others are named.
- **The false statement**: `K = { x: 1 }`, `read = () => K.x`, `w = (o) => { o.x = 2 }`. `verify` proves `(read (ε := Empty)).run = some (.ok (.int 1))`, and a client that calls `w(K)` makes `read()` 2, with an entry that named only code outside. The theorem stays; the entry it rests on names `w`.
- **Printing**: `verify` prints each theorem on a row with every assumption it rests on; a theorem that no declaration above has goes under "about no declaration above". A property test holds the printed set of each theorem equal to that of the JSON report. No key of the JSON changes; `--gate` prints no row, as before.
- **Rows**: the 15 writers of `refused-writers`; the reviewer's writers, each a module of its own (`w.ts` holds 41, not 40: all 41 are named, in the entry of the first constant and in that of their module); the 26 forms of T-P6-449 where only a client hands `K` to an exported writer, "refused or named, never silent"; five clients in `outside/callers.ts`, run in Node and over Lean.
- **The other kinds of entry**: `a:realm.*`, `a:function-input.*` and the entries of a declaration cover a refused function by their text; a test holds that no other entry speaks of code outside the program alone.
- **Lost programs**: none of 650. `compare-outputs --base` the head of T-P6-449: 82 programs changed. 80 of them in the TSIR only, with the same outcomes and the same Lean text, so no declaration is lost; the 20 that the tool shows in full differ in `assumptions[].note` only. The other two are the two configurations of `unsound-programs`, which have the new file `t441.ts`.
- **Mutants**: 13 of 13 killed (`hand-mutants.mjs`): which entry names all, the count of the rest, the order of the writers, the module that was not extracted, no writer, code that runs only at the load, `writes`, `<binding>`, and the three parts of the printed rows.
- **Evidence**: the eight test files of the change, 610 passed; `record-tsir --check` 430 fine; `gen-tsir-goldens --check` 53 byte-identical; `pnpm typecheck:packages` 0; the probes `w.ts`, `v.ts` and `l.ts` of the reviewer: 41 of 41 named, 26 of 26 refused, and of the 78 later ones 59 refused, 19 named, none silent (run before the last two changes of T-P6-449; the same forms are rows and were run after them). `ts-lean drt --profile pr`: PASS, 142 functions compared; `ts-lean verify --gate`: verdict pass, 956 of 956 PROVEN. The report differs from that of the base in the text of two entries and the hash of their two modules, nothing else. The comparison with Node had to run again: it counts only for the TSIR it ran on, and with the old file 13 theorems counted as never compared.
- `pnpm check` is deferred (§9.2).

### 2026-12-28T01:51Z · obj-O1 · both branches after T-P6-451
- T-P6-449 is 8a6cffa87 and this branch stands on it, both on 48232781a. On these heads: 91 tests of T-P6-449 and the 610 here passed; the recordings are made again; the goldens are byte-identical, so `drt` and `verify` were not run again; `compare-outputs` gives the same two results (1 of 648 for T-P6-449, 82 of 650 here), and no program loses a declaration. The three probe files of the reviewer give 41 named, 26 right, and 59 refused with 19 named.

### 2026-12-28T01:53Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: `verify` names the modules whose comparison with Node is of another TSIR and says what to run; without it the report only has more theorems that were never compared (asked by the coordinator).

### 2026-12-28T01:56Z · obj-O1 · a stale comparison says so
- `verify` prints `STALE COMPARISON` with the modules and the command to run, when `.reports/tsl/drt/pr.json` ran on another TSIR than the one it verifies; before, 13 more theorems counted as never compared and nothing said why. `verify.test.ts` holds that line empty before it compares the digest: 1 passed with the new file, red with that of main, and its message is the instruction. `drt-nothing-compared` has the row of the function. The report itself has no new key, and its digest is the golden.

### 2026-12-28T02:17Z · a868d9042a7000864 · review → done (written by a4acaf9379d5cf3d7)
- **Approved** by a868d9042a7000864 as it stands joined with T-P6-321, at 6821d59d4. Of T-P6-449 alone (8a6cffa87) 8 programs are still false (`Reflect` under a written string, `getOwnPropertyDescriptor(s)` as a known key); joined with T-P6-321 all 8 are refused. So it does not land without T-P6-321.
- **His programs** at 6821d59d4: the 41 writers, the 26 forms and about 110 later ones in 3 shapes, and about 1,190 new ones in 5 shapes. None is false, and every writer on the client's side is named in the entry. About 60 were ill-typed and say nothing. Not done by him: Lean on them, `compare-outputs`, whole suites, mutants.
- **The join**, by a4acaf9379d5cf3d7, read by him: the author's commits are one commit for each task; the branches stay. `writes` is a set of kinds since T-P6-321, and `writers()` asks for one that is not `binding:…`, since the assignment of a name changes no object. `takes` adds "any", `givesThis` and `prototypes`. A key that can be any string: `handedOn` decides, and a plain store is left out.
- **Given up**, right programs: `keys`, `rest` and `owner` of the fixture (now in `members-handed-on/given-up/`): `Object` in a pattern is a value (T-P6-321), and a function taken out of it is not known.
- **On the join**: 9 test files, 1,769 passed; recordings made again; `gen-tsir-goldens --check` 53 equal; the qadi census is fresh.

### 2026-12-28T02:36Z · obj-O6-rev-382 · what the guards of the gate found
- The members that call a function on a chosen `this` come from the catalogue (`CALLING_NAMES`, the same three); two member readers are named in a comment without the spelling that the hygiene check looks for; `verify` pushes the rows of the lemmas one by one, since a call takes no list as long as the program; `refused-writers.test.ts` extracts inside its tests. No output changes.
