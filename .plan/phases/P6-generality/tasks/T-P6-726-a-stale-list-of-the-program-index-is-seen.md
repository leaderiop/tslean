---
id: T-P6-726
title: "A kept list of the program index is compared with a fresh one"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2026-12-30T19:56Z
size: S
priority: normal
depends_on: ["T-P6-711"]
human_gate: null
touches:
  - "packages/translate/test/program.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-726 — A stale list of the program index is seen

> **Filed 2026-12-30T19:56Z under PROTOCOL §16** (O7) on the coordinator's order, from the review of T-P6-711.

## Goal
A test is red when a list that the program index keeps for a declaration is no longer that of the declaration.

## Why
Since T-P6-711 `packages/translate/src/program.ts` keeps, for each declaration, what one walk of it found, as long as the declaration lives. If a pass changed a declaration in place, a later index would give the old list, and the emitted Lean could be wrong without a word. The reviewer of T-P6-711 compared all kept lists with fresh ones over 13 test files and found no difference, with a patch of the source that cannot stay. No row holds it.

## Scope
1. Over a small set of recorded programs: translate one, with its oracle, then ask the index with the kept lists and an index of the same declarations without them. Every answer is the same.
2. A declaration that is changed in place after the first index makes that comparison red.
3. The types of the recorded programs share parts. The comparison goes by identity and writes none of them out: as JSON, a run was killed at 16 GiB.

## Acceptance criteria
- [x] The row over the recorded programs, with programs that have references, external uses, a clock read and a function in a field among them.
- [x] The row with the change in place.
- [x] The two rows take a few seconds together.

## Log

### 2026-12-30T20:03Z · obj-O7 · claimed → review
- On `tsl/T-P6-726`, on e26fc4a1c (T-P6-711). Only `packages/translate/test/program.test.ts` changes.
- The fresh lists: the same modules with each declaration as a new object. The index keeps by the declaration object, so nothing is kept for these; the nodes in them are the same ones, so the comparison ends at them, and no shared type is written out.
- Programs: the recorded apps (53 modules, 257 declarations) and five recorded fixtures of other tests: `clock-reads`, `external-result-type`, `effect-gen-emission`, `record-fn-field-error-type`, `date-objects`. The row is also red when none of them holds references, an external use, a clock read, a function in a field, a use of local time or an oracle entry any more. Each is translated with its oracle between the two questions.
- Mistake made on purpose: a line in `translate` after `indexProgram` that takes the last statement from one body in place turns the row red (the kept lists and the fresh ones differ). It is gone again.
- Times under load: 1.6 s and 5 ms for the two rows, the file 8 s (39 rows, green).
- Run: static-steps and source-readers of the gate, types, the record of the test file with check-gate-readers. Not run: the suite of translate, the full check.

### 2026-12-30T20:06Z · obj-O1-rev-262 · review → done
- **Did:** read the change, one test file, approved. The comparison is right: a copy of each declaration has nothing kept, and its nodes are the same ones.
- **Tried:** a line at the start of `renderProgramOracle` that takes statements from one body in place turns the first row red. My first try stood in `argumentDecoder`, which `translate` never calls, and was green for that reason.
- **Limit, not blocking:** where `atHeldTypes` rebuilds a function, `translate` indexes the new object, and the row compares the list of the old one. A write in place that meets only such a function is not seen. The others of the same programs are the original objects, so a pass that writes to all it meets is seen.
- **Run by me on 4861e2a3b:** `program.test.ts` 39 of 39; `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **Not run:** the suite of translate and `pnpm check`. Whole suites: in the gate.
