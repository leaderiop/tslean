---
id: T-P6-567
title: "A proven name that looks like a refused one is named too, and each such pair is said once"
phase: P6
lane: process
status: review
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
  - "packages/cli/test/fixtures/lean/*.scenario.json"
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

### 2026-12-28T23:00Z · obj-O9 · in-progress → review
- Did: branch `tsl/T-P6-567`, head fb5e17337. The introspection gets the Lean name that each refused declaration would have (from the source maps: front end, translator, given up on by Lean) and compares it with the names and namespaces of both libraries, by the rule and table of T-P6-473 (`lookalikesOfRefused` in `lookalikes.ts`). New kind `lookalike-refused`; the audit step fails, as for a pair of translated names. A `lookalike-name` that both libraries hold is printed once (`verify.ts`). Spec EL-COMP-013 §1.3, CCR-EL-571.
- Acceptance: before the rebase, 19 test files of packages/cli that read an answer of Lean, and tests/vitest-projects.test.ts: exit 0, 631 passed. After it (no change of packages, lean or scripts came in): `source-readers`, `source-rows`, `static-steps`, `guards` of the gate green, `check-gate-readers --any` ok. `pnpm check` deferred to the sentinel.
- Tree: ebeb8aee4608dbefb32445d9a74f1b8977505f56; base 1d82df313
- Baseline-only: no
- Probes: one program with real Lean, whole `verify`: `first` given up on, `over` refused by the translator (TSL-E502), `wide` by the front end (TSL-E209), each beside a Cyrillic look-alike, one of them with a proof: `audit` fails with three findings, each once. The word that Lean gives up was put in by a stand-in at the first build; the builds after it and the audit are real. 4 hand mutants, 4 killed: the names not handed over; only those of the front end; no removal of doubles; a refused pair dropped for another finding at the same name. None was tried in the Lean text.
- Regenerated artifacts: 10 of the 12 Lean scenarios, only hashes of the program text and line numbers in it.
- Flakes: none
- Evidence: commit fb5e17337
- Deviations: 1. A row of T-P6-473 changed: `café` and `cafe` with a mark, where both names have an unusual character, was said from both sides and is now said once, so 29 findings and not 30, and one expected line is gone. That is the second criterion; the reviewer should say whether it is read rightly.
- Open: a refused name is compared by its whole Lean name, so a theorem in another namespace is not said to look like it; T-P6-473 has the same limit. No project of `fixtures/generality` can get a new finding: none of the 442 TypeScript files under `fixtures` has a character outside ASCII outside its strings and comments (read by a script, the projects were not verified again), and the rule needs one.
- Next: review by a868d9042a7000864.
