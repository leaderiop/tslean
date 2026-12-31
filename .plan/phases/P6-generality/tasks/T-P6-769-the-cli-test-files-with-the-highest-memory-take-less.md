---
id: T-P6-769
title: "The six cli test files with the highest memory take 5 to 7 GiB, because a small Lean program in them loads all of Lean, or asks eleven questions in one process"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T06:43Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/cli/test/library-takes-no-part-cli.test.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "packages/cli/test/walled-build.test.ts"
  - "packages/cli/test/lean-judge-build.test.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/cli/test/support/walled-library.ts"
  - "packages/translate/test/derived-field-names.test.ts"
  - "packages/translate/test/derived-instance-names.test.ts"
  - "packages/translate/test/json-parse-in-a-carrying-try.test.ts"
  - "packages/translate/test/minus-zero-census.test.ts"
  - "packages/translate/test/union-helper-names.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-769 — The cli test files with the highest memory take less

> **Filed under PROTOCOL §16** (O7). Memory limits how many test files of `cli` run together (T-P6-587, T-P6-765), and that suite decides the length of nearly every gate.

## Goal
More files of the cli suite fit beside one another, with the same rows.

## Why
- Processor seconds and peak of one file alone, on 362f749e3 under load: verdict 344 s and 7,135 MiB, kept-library 214 and 5,142, lean-wall-reach 79 and 5,012, library-takes-no-part-cli 31 and 4,929, lean-wall 123 and 4,896, walled-build 215 and 4,863. All others stay under 3 GiB.
- In five of them the peak is one Lean process of about 4.1 GiB that reads a proof or a package of the test with `import Lean`. What these use stands in `Lean.Elab.Command`.
- In verdict it is one Lean process of 6.6 GiB that is asked eleven questions, and keeps what each of them loaded.

## Scope
1. `import Lean.Elab.Command` in place of `import Lean` where a test needs no more.
2. verdict asks its questions in groups of three, in the same row.
3. What needs the whole of Lean keeps it, and is named here: the judge of `verify` (`toolchain-name` goes by the names of all of Lean), the rows about a user's own `import Lean`, the row of `library-takes-no-part` about a module named `Lean`, the row of `axiom-audit` about a second copy, and the generator of the tokens. Two recorded scenarios keep it too, since their recordings are of that text.
4. `verify-shipped-build` and `proven-needs-every-step` belong to T-P6-735.

## Acceptance criteria
- [ ] A table: file, processor seconds and peak, before and after, measured in the same way; none of the six over 3.5 GiB.
- [ ] Every row that was there is there and green.
- [ ] The table of memory by which the suite places its files has the new peaks.
- [ ] After landing: the first gate that runs the suite, its elapsed time and the memory counted, beside the last one before.
