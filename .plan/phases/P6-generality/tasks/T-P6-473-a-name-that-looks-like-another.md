---
id: T-P6-473
title: "A name or a text in a printed statement that looks like another one shows which characters it has"
phase: P6
lane: process
status: review
owner: obj-O9
claimed_at: 2026-12-28T09:05Z
size: S
priority: normal
depends_on: [T-P6-469]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/test/**"
  - "docs/getting-started.md"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/lookalikes.ts"
  - "packages/cli/src/lean/lookalikes-table.ts"
  - "scripts/gen-lookalikes.mjs"
  - "tests/test-tree-purity.test.ts"
  - "THIRD_PARTY_NOTICES.md"
  - "spec/changes/CCR-EL-502.md"
  - "packages/cli/src/lean/visible.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/lean/scenario.ts"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/lean/recording.ts"
  - "scripts/lean-scenarios.mjs"
  - "scripts/check-lean-seam.mjs"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-502
---

# T-P6-473 — A name that looks like another

> **Filed 2026-12-28T06:23Z under PROTOCOL §16** by obj-O9, on the coordinator's order, from the review of T-P6-465: the second half of a finding whose first half is part D of T-P6-469.

> **Changed 2026-12-28** by obj-O9, on the coordinator's order: instruction 2 becomes a finding of the audit. The audit compares names in a form in which look-alike characters are equal, and refuses a name only when it is taken for another one of the same library, of Lean or of the same declaration. A project with Greek or Cyrillic names of its own keeps working.

## Goal
A reader of the report cannot take one name of a statement for another, or read a text in another order than it has.

## Why
T-P6-469 refuses a name that Lean's parser does not read back as itself. These read back, tried with the pinned Lean:
- `P.Νat` with a Greek capital Nu is a plain identifier for Lean, printed without marks. As `def P.Νat : Type := Empty`, it makes `∀ (x : P.Νat), …` true for every claim.
- `P.«а»` with a Cyrillic letter has marks, which many honest names have too.
- A string in a statement is printed with a direction mark (U+202E) as it is, so what follows is shown in another order.

## Read first
- `spec/components/013-tsl-report.md` §3 *What a statement does not show*; part D of T-P6-469
- Lean's `isLetterLike` and `isSubScriptAlnum`: what a plain identifier can hold

## Instructions
1. A character that is not seen or changes the direction of the text (the Unicode categories Cc, Cf, Zl, Zp, and spaces other than U+0020) is printed as `\u{…}` wherever the report prints a statement, a name or a hypothesis.
2. A name with a letter that looks like another one has its characters beside it, as compilers do. Greek letters, indices and `ℕ` are in most proofs and stay as they are; the capitals that look like Latin ones (`Α Β Ε Ζ Η Ι Κ Μ Ν Ο Ρ Τ Υ Χ`), `ο` and the Kelvin sign are the ones to show.
3. Take the list of letters from Unicode's table of confusables, with its version, and not by hand.
4. (Added 2026-12-28 on the coordinator's order.) `scripts/lean-scenarios.mjs --write` records nothing while the library of the repository is not built from its sources as they are, and leaves a scenario as it is when a run ended for a reason that is no answer of Lean. Found here: recorded after a rebase and before a build, `broken-proof` had "no such file" as its expected answer.

## Acceptance criteria
- [ ] Rows with a real `verify`: `Νat`, a Cyrillic letter, a character without width, a direction mark in a name and in a string
- [ ] A row with `α`, `hβ`, `x₁`, `ℕ` and `Σ'` in a statement: printed as today
- [ ] The corpus report does not change, or the handoff says which names are marked and why
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A name that Lean does not read back: T-P6-469.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28 — obj-O9 — claimed → review
- Branch: `tsl/T-P6-473`, on `tsl/T-P6-469` at 5a9f1d7ff; it goes onto main after T-P6-469.
- The audit refuses a name that a reader would take for another one of the same libraries or of Lean, and a bound name that looks like another one of its declaration or a constant that this one uses (`lookalike-name`). The shapes come from Unicode's confusables.txt 18.0.0. A direction mark in a name counts as not readable. Characters that are not seen are printed as `\u{…}`.
- Checked at 2fe0c7f7c: five quick checks green; 35 test files, 33 green at first, the other two after a repair (56 tests). The corpus report is unchanged. The audit of TsLeanProofs takes about 2.5 s more processor time.
- Hand mutants: 21, all killed; 17 of them were judged by the Lean libraries of the rows directly, not through the test file.
- Instruction 4: three rows in `lean-scenarios.test.ts` (30 passed); tried with a changed source of the library: exit 1, nothing written.
- Open: `axiom-audit.test.ts` as a whole and the quick checks on the last head, after the timed run of T-P6-493.
