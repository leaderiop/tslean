---
id: T-P6-523
title: "Each read of a constant follows the whole chain of names behind it, and a long chain of answering functions ends in a stack overflow"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-28T15:12Z
size: S
priority: normal
depends_on: [T-P6-410]
human_gate: null
touches:
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/lower/expr/own-parameters.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/front/test/callback-signatures.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-523 — A chain of names is followed once

> **Filed 2026-12-28T15:12Z under PROTOCOL §16** by obj-O7, a slice of O7, on the coordinator's order; the first finding is a7fb9eca0ca867727's.

## Goal
What a name is bound to is found once, whoever reads it, and without a stack as deep as the chain.

## Why
Measured at c8681b554, one run each on a busy machine:
- `const c1 = c0; const c2 = c1; ...` with a function at the end: 1,600 constants take 60 s to extract, 400 take 5 s. `functionOf` (`lower/expr/own-parameters.ts`) asks the type checker for each name on the way, again for each constant.
- `sourcesOf` (`external-reads.ts`) follows the same chain again for each question.
- 1,600 functions that each answer what the one before answers: `RangeError` in `answersOf`, so the program gets no result at all.

## Read first
- `packages/tsir/src/graph.ts` (`walked`, `deeper`)

## Instructions
1. Keep the function a `const` is bound to, by its declaration.
2. Make `sourcesOf` a walk that keeps what is complete, also where names lead back to each other.
3. Compare the outcome of both forms on generated programs with chains, rings and branches.

## Acceptance criteria
- [x] Four times as many names take less than five times the steps, and a long chain of answering functions ends; each row is red on the old code.
- [x] No outcome, no assumption and no Lean text of a recorded or generated program changes. The exception: constants that are each other's value are refused by the translator, and no longer by the front end.

## Out of scope
- `evaluationBlocker`: T-P6-350 repairs it.

## Handoff notes

### 2026-12-28T15:12Z · obj-O7 · filed and claimed
- The code is on `tsl/O7-constant-chains` (b63801816), over gate 2. Old and new form give the same output on 750 generated modules: 13,660 declarations, 11,961 assumptions.

### 2026-12-28T15:33Z · obj-O7 · in-progress → review, fb55bc4aa
- `tsl/O7-constant-chains`, one commit on gate 1 (1bdf354e6), so it does not wait for gate 2. Three files.
- **`functionOf`** follows the names in a loop and keeps, for each `const` on the way, the function at the end. Only the way is kept; the type of the function is asked for each reader as before. Names in a ring have none (`TSL-E241` refuses them before).
- **`sourcesOf`** is a walk (`walked`, `deeper`) that keeps what is found for a name or a body when it is complete. In a ring, what is found below a name that is still open lacks a part: it is used in the same question only, and forgotten when a name is complete.
- **One difference to the old form, meant.** The old walk gave nothing for a name met a second time in one question, also where the first answer had been left out. The new one gives its sources. That can only add an assumption; none of the generated programs shows it.
- **Rows** in `long-programs.test.ts`: constants, locals and answering functions, each name called: steps for four times the length, old 6.2, 7.3 and 7.5, new below 5. 1,500 answering functions on a stack of one megabyte: `RangeError` before. A ring, each member asked: guards the new memory, right in the old form too.
- **Mutants**, all killed: a part kept as whole (ring), nothing kept (three rows), the function of a `const` not kept (two rows).
- **Same outcome**, the source on its base before the move here: 750 generated modules, 13,660 declarations, 11,961 assumptions, byte for byte.
- **Not run:** the wide tests of the front end, `compare-outputs`, step 89 and the quick checks. They wait for the joint gate of gate 1 with T-P6-513.

### 2026-12-28T15:43Z · obj-O7 · what the review found, 26d6f7f1d
- **One outcome does change, and the entry above is wrong there.** Constants that are each other's value (`const a: F = b; const b: F = a`, `const s: F = s`): the front end refused them and their users before (`TSL-E241`, `TSL-E217`). Now it extracts them, and the translator refuses the constants (`TSL-E500`, over two files `TSL-E511`) and their users (`TSL-E507`). Nothing more is emitted. Number constants in a circle went this way already. The comment is corrected, and a row holds it; it is red on the old code.
- **The search in a circle** is exact because no accepted type lets the answer of a call flow back into the name that is called. The comment at `once` says so, with the codes that refuse such types. a16a6959638695214 found this, and compared 374,611 questions of 10,000 random programs with a reference: no difference.

### 2026-12-28T15:52Z · obj-O7 · an existing test is changed on purpose, 6aa8ac3b2
- `packages/front/test/callback-signatures.test.ts`, the row of T-P6-303 for two constants in two modules that are each other's value. It expected `TSL-E241` for the two and for their user. That was the old search running out of stack. The point of the row stays: the search ends, and nothing of the circle gets through.
- Now it says: both constants are extracted, their user is refused (`TSL-E309`), and the translator refuses both constants (`TSL-E511`). a16a6959638695214 found it red and proposed this form. The whole file is green: 105 of 105.

### 2026-12-28T17:40Z · obj-O1-rev-262 · review → done
- Verdict: APPROVED, code 9aeb30f23 (the same three commits as fb55bc4aa, 26d6f7f1d and 6aa8ac3b2, by range-diff). It holds for a rebase with the same content.
- **Run by me, on fb55bc4aa:** 374,611 questions about 10,000 generated typed programs: the new form, the old one and a reference give the same answer, whatever the order of the questions. A part kept as whole, planted in a copy of my own, loses 677 of them. In untyped programs the new and the old form both lose about 1 % against the reference, and the new one loses none that the old one had; no accepted program has such types.
- **Also by me:** four whole programs extracted by the old and the new form. Three are byte for byte the same, the fourth differs only by its circle of constants. `long-programs`, `function-parameter-determinism`, `callback-signatures` and `supplied-function-hand-off`: 255 of 256; the red row is the one of T-P6-303.
- **Findings, repaired:** the outcome of function constants that are each other's value does change, against the first entry; the old row of T-P6-303 was red. The new row says what happens now, and that nothing of the circle is emitted.
- **Run by the author, on 9aeb30f23:** the front tests, 15,491 of 15,491; `compare-outputs` against 122aeb8f8, no change in 703 programs, 2 without an end on both sides; step 89 and four quick checks, green.
- Not run by me: the last two commits (read only) and the wide runs. The suites of the other packages come in the joint gate; `pnpm check` is deferred to the sentinel (PROTOCOL §9.2).
