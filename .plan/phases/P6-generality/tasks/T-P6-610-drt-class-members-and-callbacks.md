---
id: T-P6-610
title: "The differential test never runs a class member on its own, nor a function that takes a callback"
phase: P6
lane: drt
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T09:54Z
size: L
priority: critical-path
depends_on: [T-P6-313]
human_gate: null
touches:
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
  - "packages/cli/test/drt-nothing-compared.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/effect-gate-corpus.test.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/drt/src/as-called.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/handed.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/blind-spots.test.ts"
  - "packages/drt/test/handed.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/no-codec-agreement.test.ts"
  - "packages/translate/test/oracle-class-members.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/unknown-codec.test.ts"
  - "packages/tsir/src/value.ts"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/changes/CCR-EL-610.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/decisions/014-differential-random-testing-gate.md"
  - "vitest.config.ts"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/**"
  - "scripts/throw-free.mjs"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P6-610 — The differential test never runs a class member on its own, nor a function that takes a callback

> **Split off T-P6-313 on 2026-12-29 by obj-O6.** That task has aliases, key orders, numbers and keys that hold `undefined`. These two situations need a new form of input, not another draw.

## Goal
A method, a getter and a constructor of a class are run and compared by themselves, and a function with a callback parameter is run with callbacks that write, that return a value for `void`, and that read further arguments.

## Why
Every declaration of the two kinds stands under `notRun`, so no case can find a false statement about it. S10 and S13 of the [coverage study](../../../reports/coverage-study-2026-12-26.md) are false statements about callbacks; T-P6-302 and T-P6-303 closed those that were known, by reading.

## Read first
- EL-COMP-009 §7.3 (forms), §8 (what is not run), §8.7
- [ADR-EL-014](../../../../spec/decisions/014-differential-random-testing-gate.md): "A form for function values is added with the first declaration that needs one"
- `packages/drt/src/as-called.ts`: the ways a case calls Node, kept by confirmation, replay and shrinker

## Instructions
1. Class members: an instance is drawn as its constructor makes it, with drawn arguments, never as a bag of fields. The request names the constructor's arguments and the member's.
2. Callbacks: a finite table from arguments to answers, the same in Node and in Lean, with one answer for everything else. In Node the same table also writes an object that it can reach, returns a value where the type says `void`, or reads one argument more, by the number of the case.
3. One commit for each, with a seeded defect that only the new cases find. Land class members first.
4. Count both in `situations`.
5. **A drawn value that belongs to no member of a union** (from instruction 5 of T-P6-313, which that task did not do): an open record, the one a union of records with no tag maps to, is drawn field by field, so `{ readonly a: string } | { readonly b: string }` gets a value of no member (`{}`, 5 of 400 samples), which no typed caller passes. Draw one member, then its keys. The TSIR does not say which keys a member has: read T-P6-298 first.

## Acceptance criteria
- [ ] for each situation, a seeded defect is found with the new generator and not with the old one
- [ ] no case holds a value of no member of an untagged union of records, or the report counts such cases by name (instruction 5)
- [ ] the number of declarations under `notRun` for these two reasons, before and after, on the corpus, qadi and tempo
- [ ] the corpus gate still ends within its time budget
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- A callback that writes makes a statement false that rests on `a:function-input`. Such a case is no defect where the entry names it: the report has to tell the two apart.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T09:54Z · obj-O6 · todo → claimed
- Claimed before T-P6-313 is done, on the coordinator's word. Branch `tsl/T-P6-610`, on c683003ec of `tsl/T-P6-313`; it lands after it.
- Order: class members, then callbacks.

### 2026-12-29T16:59Z · obj-O6 · plan amendment (PROTOCOL §6.3, M2)
- `touches` += `.reports/tsl/drt/mutation.json`: check-step 86 is red on 27f02a7a5, 53 of 717 results are of programs whose module this task changed. No active task holds the report.
- `touches` += `vitest.config.ts`: the gate `source-readers` asks for `handed.test.ts` in the list of the tests that start processes.

### 2026-12-29T17:21Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/cli/test/drt.test.ts`, `packages/translate/test/no-codec-agreement.test.ts`, `packages/translate/test/unknown-codec.test.ts`: rows of T-VAL-06, T-TRK-55 and T-P6-412 expect that a parameter which is itself a function is refused; this task gives it an entry. Found by ab8aa09ce4c03d8c2.

### 2026-12-29T17:42Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/cli/test/golden/corpus.report.digest.json`: the report of the corpus says of `Directory.findUser` and `SignatureHistory.signaturesFor` that they are compared themselves, no longer through a function that uses the class. All claims in the digest are the same; its size and hash are not.

### 2026-12-29T18:26Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `.reports/tsl/verify/report.json`: the command of §7 writes it together with the digest. Found by ab8aa09ce4c03d8c2.

### 2026-12-29T19:45Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `support/throw-free.ts`, `throw-free-compared.test.ts` and its fixture: the gate of the landing (check `throw-free`) showed that this comparison calls a method or a get accessor without an object, and that it does not find the Lean text of a member of a class. T-P6-528 holds `support/throw-free.ts` too.

### 2026-12-29T19:54Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` += `scripts/throw-free.mjs`: its text says what the list `not-compared.json` is for.
