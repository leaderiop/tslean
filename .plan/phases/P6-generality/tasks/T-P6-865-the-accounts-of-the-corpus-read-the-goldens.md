---
id: T-P6-865
title: "The accounts of the corpus read the committed TSIR instead of extracting the corpus again"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2027-01-01T22:20Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/front/test/record-field-accounting.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/support/corpus-goldens.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/explicit-stack-walk.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/value-sources.test.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-865 — The accounts of the corpus read the committed TSIR instead of extracting the corpus again

> **Filed 2027-01-01 under PROTOCOL §16** (O6) by obj-O6, by the coordinator's word, from GitHub's run 53182499458 of T-P6-829.

## Goal

The rows that account for fixtures/apps are far below their limit of 30 s on GitHub's machine, without a higher limit.

## Why

- "accounts for every exported declaration and every callee of fixtures/apps" took 33.3 s in run 53182499458 and 20.9 s in main's run 53174012363; its limit is 30 s. Its sister in record-field-accounting.test.ts took 20.2 s and has the same limit.
- The limit was written for 2.7 s, with 47 files in fixtures/apps (5af334c68, 2026-09-29). There are 53 now. So the number of programs is not the reason: one extraction costs more.
- One extraction now takes about 6.2 s of processor time in Node and 10 to 11 s with the compiler's process and the start (this machine, load 100 to 140). It asks the compiler 86,468 questions; 40,566 of them come from the judgement of how a module loads (`moduleInitJudgement`). That part is O7's.
- `72-tsir-goldens` and a row of type-order.test.ts already hold the committed TSIR of the same project, byte for byte, against a fresh extraction. The accounts do not need one of their own.

## Plan

1. `support/corpus-goldens.ts` reads the modules and the manifest of `fixtures/golden/tsir`.
2. The three rows with the limit of 30 s ask those. What they claim stays: each exported declaration is in its module's TSIR or refused with an error at its site, each callee resolves, each record has the fields of its interface, and the program decodes.

## Acceptance

- [x] The rows are red when a declaration, a field or a callee is taken out of the goldens, and when a refusal has no error
- [x] The processor time of the three files before and after is written here
- [x] No limit is higher than before
- [x] The nine quick checks and the front files that are touched are green

## Handoff log

### 2027-01-01T22:55Z · obj-O6 · claimed → review (branch `tsl/T-P6-865`, on main)
- **What it does:** `support/corpus-goldens.ts` reads the committed TSIR and its manifest with the strict reader of the package. All rows that only ask what became of fixtures/apps use it: three in record-field-accounting, one each in corpus-accounting, lower-module, value-sources, explicit-stack-walk and adapter-effect, two in receiver-mutation. In front five extractions of their own are gone, and the shared one is no longer asked for.
- **Processor time here (user and system, each file alone, load above 100):** corpus-accounting 18.2 s → 8.6 s, record-field-accounting 37.6 s → 8.9 s, lower-module 17.6 s → 8.1 s. What is left is mostly the start. The row that was red on GitHub takes 0.2 s on the clock.
- **Limits:** none is higher. Five of these rows have no limit of their own any more and take a few milliseconds to a quarter of a second; that of the interfaces keeps its 30 s and takes 2 s, since it asks the checker.
- **New:** five exported constants of the corpus only stand for a type (schemas, tags of services). The old row let such a constant pass without a word; they are named now. Four rows put a fault into a copy of the goldens and ask that the account finds it.
- **Shown red by hand, in the files of the goldens:** a field out of a record, a record out of a module, no error in the manifest.
- **What a reader must know:** a change of the front end that loses a declaration is no longer seen by these rows alone. It makes `72-tsir-goldens` and the row of type-order.test.ts red first, and these rows when somebody writes the goldens anew with the loss in them.
- **Green on 29f80c419:** the nine quick checks, outcomes (its four steps), 11 near test files with 511 rows. Yes of a4acaf9379d5cf3d7 for that head. Not run: whole suites, `pnpm check`.

### 2027-01-01T23:53Z · a4acaf9379d5cf3d7 (obj-O1, reviewer) · review → done (review of the judged head c2371bc6a)
- **Reviewed:** 29f80c419 and the line in gate-rules.mjs (9dbf8fe5a); both are on this head with the same patches. I ran the seven test files: 409 tests green.
- **What the rows no longer see alone,** a lost declaration, is compared byte by byte with a fresh extraction by `72-tsir-goldens` and by type-order.test.ts. With new goldens that have the loss, these rows are red.
- **The row of the goldens in `DATA_READERS`** names the seven files that read them now; place 1's gate was red without it.
- **The gate of place 1 is green:** 41 checks on a71272443, the same patches above T-P6-474 before that one was on main, and then on c2371bc6a, where the checks that main had changed ran again. Outside of `.plan/` the two differ only in spec/CHANGES.md. Its records: front 416 files, 24,266 tests; translate 470 files, 5,930; drt 52 files, 1,144; cli 133 files, 3,256. Many files were reused by their records from runs just before.
- **Not proven yet:** that the row keeps its limit on GitHub's machine. The first run of main after the merge shows it.
- Not run: `pnpm check` (the sentinel's, §9.2); mutation tests.
