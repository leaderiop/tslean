---
id: T-P6-567
title: "A proven name that looks like a refused one is named too, and each such pair is said once"
phase: P6
lane: process
status: in-progress
owner: obj-O9
claimed_at: 2026-12-28T22:13Z
size: S
priority: normal
depends_on: [T-P6-473]
human_gate: null
touches:
  - "packages/cli/src/lean/lookalikes.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/verdict.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/lean-audit.test.ts"
  - "packages/cli/test/fixtures/lean/"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-571.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-571
---

# T-P6-567 — A proven name that looks like a refused one

> **Filed 2026-12-28T20:41Z under PROTOCOL §16** by obj-O3-rev-409, a slice of O9. Found by a868d9042a7000864 in the review of T-P6-473 on top of T-P6-448.

## Goal
A reader of the report cannot take what is proven about one function for a statement about another one whose name looks the same, also when that other one was refused.

## Why
T-P6-473 compares the names of the constants that Lean has. A refused declaration is no constant, so it is compared with nothing. Run with real Lean on f3dce1400 (T-P6-473, T-P6-448 and T-P6-515 together), scripts `.tmp/rv/473/g.mjs` and `g2.mjs` of the reviewer's worktree:

| program | today |
| --- | --- |
| `rest` and `rеst` (Cyrillic е), both translated | `fail`, the pair is named |
| `over`, which Lean gives up on, and `оver` (Cyrillic о) with a proof | **`pass`**: `over` refused with TSL-E500, `оver` 1 PROVEN, and nothing says that they are two names |

What is proven is true of the function it names. The reviewer read, and did not run, that the same holds for every refusal of the front end and of the translator.

In the first row each finding is printed twice, once for each audited library, although it is one pair.

## Instructions
1. Red first: the second row, and the same with a declaration that the front end refuses and with one that the translator refuses.
2. Compare the names of refused declarations with those of the translated ones, by the rule and the table that T-P6-473 has, not by a second one. Two refused names need no finding: nothing is claimed about either.
3. Say which name was refused and which is proven, with the characters shown as T-P6-473 shows them.
4. One pair, one finding, also when both libraries hold it.

## Acceptance criteria
- [ ] The rows of instruction 1 name the pair, and the verdict is the one that a pair of translated names gets
- [ ] A finding about one pair is printed once
- [ ] No project of `fixtures/generality` gets a new finding, or each new one is named in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
