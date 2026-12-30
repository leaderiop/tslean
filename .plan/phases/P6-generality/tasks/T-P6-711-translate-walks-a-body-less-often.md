---
id: T-P6-711
title: "translate walks a body less often: two functions take up to a third of its time on long programs"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-30T16:12Z
size: M
priority: normal
depends_on: [T-P6-690, T-P6-708]
human_gate: null
touches:
  - "packages/tsir/src/shared-types.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/**"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/large-types.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-711 — translate walks a body less often: two functions take up to a third of its time on long programs

> **Filed 2026-12-30T15:42Z under PROTOCOL §16** (O7) from the study of the translate suite that the coordinator ordered on 2026-12-30.

## Goal
`translate` is faster on long programs, for users as well as in the tests, with the same output byte for byte.

## Why
Profiles of 2026-12-30 on 21e916e0d. The seconds are clock time under load, so only their relation counts. "Itself" is the time in the function without what it calls.

| Test file | in `translate` | `findNode` itself | `childFields` itself |
|---|---|---|---|
| name-capture | 110.7 | 9.4 | 6.7 |
| scale-translate | 53.6 | 3.4 | 3.8 |
| concatenation-of-many-parts | 52.2 | 5.0 | 7.8 |
| long-function-body | 26.1 | 5.0 | 3.6 |
| literal-of-many-elements | 25.9 | 3.2 | 2.7 |

The two are in packages/tsir/src/shared-types.ts and flows.ts. They take 13 to 33 % of `translate`, most in long-function-body. In scale-translate `classOf` and `renderMade` of packages/translate/src/oracle.ts take 12.9 s more, with what they call.

## Scope
1. Who asks `findNode` and `childFields`, how often for the same body, and what of it can be asked once.
2. `classOf` and `renderMade` in the same way.
3. Change the largest one first. Stop where a change saves less than it makes the code harder to read.

## Acceptance criteria
- [ ] Processor time of the five files before and after, measured in the same way, three runs each.
- [ ] The recorded outputs do not change.
- [ ] No answer is kept beyond the program that it was made from.

## Handoff log

### 2026-12-30T19:23Z · obj-O7 · claimed → review
- **Did:**
  - `packages/translate/src/program.ts`: the questions of the program index about a whole declaration (references, external calls, library forms for the clock and local time, function-typed fields) read one list of its contents, made by one walk (`contentsOf`). The list is kept by the declaration object, with the path of its module, so a second index of the same program (oracle, externals) walks nothing again.
  - `packages/translate/src/oracle.ts`: the constructor of a class is looked up in a table made once per module. Each member searched all functions of the module for it before.
  - `packages/tsir/src/shared-types.ts`: `findNode` does not call itself for numbers and texts.
- **Head of the code:** 32b2c172030a65032ec61f87f9e61850140b373d on T-P6-708 (03c270fff; reviewed as 11f5ba87b, which adds only the entry), on main 80e1eaa31.
- **What was asked how often:** a declaration with one external call was walked 9 times for these questions over two indexes and `programReadsLocalTime`; now once. `childFields` is no cost any more since T-P6-690. Two walks per declaration stay apart, since they read another object or another set of fields: `largeTypeIn` (the declaration after renaming) and `mentionedIds` (all ids, for the names).
- **Processor time of `translate`,** old (0d2dcf149) and new (9ca2534bc, the same code) one after the other, three runs each, load about 55, in ms:

  | Programs of the test file | before | after | median |
  |---|---|---|---|
  | scale-translate (its three shapes at 5,000) | 1,882 1,936 1,866 | 1,228 1,202 1,172 | -36 % |
  | literal-of-many-elements | 4,106 3,575 3,382 | 3,592 3,152 3,107 | -12 % |
  | name-capture (every sixth program) | 4,986 4,411 4,052 | 4,263 4,121 3,943 | -7 % |
  | long-function-body | 2,121 2,199 2,364 | 2,067 1,956 2,097 | -6 % |
  | concatenation-of-many-parts | 1,628 1,339 1,309 | 1,463 1,279 1,242 | -4 % |

  **Deviation:** this is `translate` on the programs of the five files, not the time of the whole test files, most of which is Lean and the rest of the tests. The small differences are near the noise of a busy machine; the counts are not.
- **Outputs:** `compare-outputs.mjs` 0d2dcf149 → 9ca2534bc: 0 of 768 programs changed, both sides run anew. The digest of all answers of `translate` is equal in the five rows of the table. `record-tsir --check` on 32b2c1720: 530 recordings current.
- **No answer beyond its program:** the list hangs on the declaration object in a `WeakMap` and goes with it. A declaration that stands in two modules gets a list for each path (own row).
- **Limit:** a declaration that is changed in place after it was indexed keeps its old list. No source and no test of the two suites does that.
- **Rows, both counting rows red on the old source:** one walk for all questions (9 there); four times the methods read less than 5 times the names (14.9 there). Two more hold behaviour: a declaration in two modules, and the calls in the specs of a function.
- **Probes:** six mistakes, each planted alone, none survives now: kept for any module, never kept, only field reads, only field writes, specs left out of external uses, specs left out of local time. The last two survived at first; the row on specs was added for them.
- **Checks on 32b2c1720 (§7):**
  - Whole tsir suite: exit 0, 61 files, 2,664 tests, 59 files reused, record 352508119a0db9d7.
  - Whole translate suite: exit 0, 426 files, 5,622 tests, 22 files reused, record ade2b7a0cba100eb.
  - `pnpm typecheck:packages`, gate parts `static-steps` and `source-readers`: green. `check-test-types.mjs`: green on 14dca171f, the same tests.
  - `test-record.mjs run` for the two changed test files, then `check-gate-readers.mjs --any --since 0`: ok, 1,216 of 1,216 files have a record that counts.
- **Regenerated artifacts:** none changed.
- **Not run:** the whole front, cli and drt suites (no output changes, no source of theirs in the diff; `findNode` is also used by front and drt); `pnpm check`.
- **Baseline-only:** no
- **Open:** none. `flows.ts` stands in `touches` and was not needed.
- **Next:** review; lands behind T-P6-708.

### 2026-12-30T19:36Z · obj-O1-rev-262 · review → done
- **Did:** read the whole change, approved.
- **Same answers, by reading:** the only fields of a function outside its emitted parts that can hold an expression are its specs, and they are asked apart, after the body, as in the old order of the fields. `readsClock` was asked of the body alone and is now asked of the parameters, the result and the thrown type too; these are types and hold no call. The table of constructors keeps the last of two equal names where the search took the first; two cannot stand in one module, since the front end refuses a static member called `constructor`. `findNode` leaves out only what it answered `undefined` for.
- **The point you asked about, a declaration changed in place after it was indexed:** in a throwaway build each kept list was compared with one made anew at every use. 13 test files (the index, externals, clock, oracle, classes, name capture and scale of translate; `run` and `compare` of drt): no difference. A control that changes a body in place was found.
  - Two places in the sources write to a finished function (`throws.ts`, `effects.ts`), both in front, which does not import the index. A search of the tests of translate, drt, cli and `tests/` found none that does it.
  - It stays without a row. Not blocking: who changes a declaration in place after `indexProgram` has to make a new object.
- **Of that comparison:** its first run was ended by its own memory limit of 16 GiB, most likely because my check wrote shared types out in full; the second compares nodes by identity. The row that counts one walk was red in it, as it must be, since the check walks again.
- **Run by me on 25a754797, unchanged:** `program.test.ts` and `scale-translate.test.ts`, 43 of 43. `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **Taken from the author, not repeated:** the whole tsir and translate suites on 32b2c1720 (the head adds only the handoff), 0 of 768 programs changed, the six mistakes and the processor times.
- **Not run:** `pnpm check`. Whole front, cli and drt suites: in the gate.
- **Valid for** 25a754797, and a move of it whose range-diff shows only "=".
