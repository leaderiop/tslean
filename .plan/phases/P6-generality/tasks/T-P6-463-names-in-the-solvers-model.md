---
id: T-P6-463
title: "`reify` does not read a name in the solver's model: a counterexample with two equal longer texts, or a record of eight levels, is lost and called an encoder bug"
phase: P6
lane: smt
status: done
owner: obj-O7
claimed_at: 2026-12-28T03:04Z
size: S
priority: normal
depends_on: [T-P6-448]
human_gate: null
touches:
  - "packages/smt/test/model-let.test.ts"
  - "packages/smt/test/replay-rules.test.ts"
  - "packages/cli/test/report-size.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
  - "spec/changes/CCR-EL-488.2.md"
  - "spec/changes/CCR-EL-490.md"
  - "spec/components/010-smt-analyzer.md"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-490
---

# T-P6-463 — The solver's model is read whole

> **Filed 2026-12-28T03:04Z under PROTOCOL §16** by obj-O7, a slice of O7, on the coordinator's order. Found by the review of T-P6-448.

## Goal
Every value that Z3 prints is read, and a value that cannot be read is not blamed on the encoder.

## Why
Z3 prints a part of a value that it uses more than once under a name: `(let ((a!1 (|mk:R8| …))) (|mk:R7| a!1 a!1))`. `reify` met `let` where it wanted a constructor. The report said "encoder bug" and printed the whole model. Not only deep records: a list with equal texts of 11 characters, or with equal inner lists, has a name too. Nothing false was reported, but a real counterexample was lost.

## Read first
- `parseModel` in `packages/smt/src/reify.ts`; EL-COMP-010 §7 *Decoding*

## Instructions
1. The names are resolved where a model is parsed, for every sort and place, so no reader of a value knows of them.
2. A short text can stand for a value that fits in no memory: a limit, with its own words.
3. "Encoder bug" only for a value that was read and is of another sort.

## Acceptance criteria
- [x] `npx vitest run packages/smt/test/model-let.test.ts` → exit 0, red before; its values are printed by Z3 itself
- [x] `analyze` on a record of eight levels: REFUTED, confirmed on the real TypeScript
- [x] Hand-applied mutants of each new branch are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Forms of a value that the encoder has no sort for (`(store …)`, `(_ as-array …)`): they are named as unread.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T03:04Z · obj-O7 · claimed → review, head 85969ded2
Branch `tsl/O7-let-in-models`, on T-P6-448 (d726c7ab7), for both change `reify.ts`. That task holds `reify.ts` and `reify.test.ts`, so they are not in `touches`.
- A record of eight levels, `//@ ensures __result > 0`: two of four answered queries were unconfirmed, none is now; both counterexamples of the function are REFUTED.
- A value of more than 10,000,000 characters, or in a form that is not read, has the reason `not replayed: …`, which quotes the form. Messages quote 200 characters of a value; the evidence keeps the whole model.
- Two rows of `reify.test.ts` and one of `replay-rules.test.ts` used a constructor that does not exist, `(jsWeird 1)`, for "encoder bug". They have a value of another sort now, for an unknown form is no longer blamed on the encoder.
- Mutants: 16, of them 14 killed. `no-reverse` and `let-anywhere` could not be noticed in legal SMT-LIB, so their conditions are gone. `first-only` and `as-any` survived at first and have a row each.
- `packages/smt`, 21 files: 392 passed and 2 failed; one of the rows above, repaired, and `check-isolation`, which has a time limit of 1 ms and passed when repeated. After the repair 103 passed in the three files. Typecheck, builtin ids, imports, front hygiene. No whole suite, no `compare-outputs`: no Lean text changes.

### 2026-12-28T05:12Z · obj-O7 · the finding of the review is repaired, head 85b7c6823
Rebased on T-P6-448 (ce190c103), which bounds what a report has of a value. New rows: a parameter that is read, 16 levels in three functions, 17 levels, and 10 levels in thirty functions; each input reads back whole, and the function beside them keeps its finding. By hand, 16 levels: three functions 40 kB (no report before), thirty functions 383 kB and exit 0, in 623 s with 7.1 GB. That memory is the solver's and not of the values: T-P6-470.
123 tests passed in `report-size`, `model-let`, `reify` and `replay-rules`, two commits of T-P6-448 before this head.

### 2026-12-28T05:26Z · obj-O1-rev-262 · review
- Result: approved at 85b7c6823; it lands after T-P6-448, whose bounded writer it needs. Status stays `review` until the gate.
- The program that ended without a report (three functions of 16 levels and `other`) now gives exit 0, a report of 66 kB and all four REFUTED, each confirmed by the real TypeScript and equal in Lean.
- Checked at 85969ded2, and `reify.ts` is the same since: 13,168 random `let` terms against a reader of my own; 240 values printed by Z3; two false readings on purpose, which gave no false counterexample.
- Tests on this head: rev463 (mine, not kept), model-let, reify, replay-rules, report-size: 126, green. The author's mutants I did not repeat.

### 2026-12-28T19:36Z · obj-O1-rev-262 · review → done, at dd7f68fc3
- Result: the approval of 85b7c6823 holds for the moved commits af19ba7c8, 7266990f8 and 36b75da6c (branch `tsl/O7-gate-2-on-main`).
- Compared: `git range-diff ce190c103..85b7c6823 4eb5a3b65..36b75da6c`. The commit with the report rows is "=". The lines changed under `packages/` are the same, and `reify.ts` and `model-let.test.ts` are the same files. The rule text of spec 010 is the same. The text of CCR-EL-490 moved from `spec/README.md` and the head of spec 010 into `spec/changes/CCR-EL-490.md`, word for word.
- Tree: 69bfc746ca0f8a0443346c54963a61b88777c476
- Not repeated: the probes of the entry above and the author's mutants. `pnpm check`: deferred to the sentinel (PROTOCOL §9.2).
- Next: gate 2, by obj-O7.
