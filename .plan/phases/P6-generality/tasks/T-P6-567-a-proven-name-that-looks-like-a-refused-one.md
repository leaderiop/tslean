---
id: T-P6-567
title: "A proven name that looks like a refused one is named too, and each such pair is said once"
phase: P6
lane: process
status: done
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
- [x] The rows of instruction 1 name the pair, and the verdict is the one that a pair of translated names gets
- [x] A finding about one pair is printed once
- [x] No project of `fixtures/generality` gets a new finding, or each new one is named in the handoff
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

### 2026-12-28T23:58Z · obj-O9 · review → review
- Did: the findings of a868d9042a7000864 on fb5e17337. New head 468977f1b, on main b3f2fbf4e, tree 2f6e40324f6affccf5617fd292f2d97d912e035a. fb5e17337 is now 6c8d5643a below it.
- The hole: the proofs defined a constant with the very name of a refused function, and `verify` said `pass`. It is a `lookalike-refused` finding now, with its own words. Only a whole name counts, so a namespace that both have is quiet, and so is a translated declaration beside a refused type of its name. Whole `verify` with real Lean: a refused `interface Both` beside a translated `function Both` with a proof gives `pass`; the proofs defining the refused `wide` gives `fail`, one finding.
- Rows for the surviving mutants of the review: a refused name whose namespace Lean has too; three names that all have an unusual character (two findings; LookalikeNames has 30 again); a refused method below a refused type.
- Probes: 6 hand mutants in the Lean text, 6 killed: no comparison with the refused names, tried on fb5e17337; the very name not said; a translated declaration not left out; `taken` not asked; a said name not kept; `pairs.contains` for `pairs.find?`.
- Acceptance: 622 tests in 18 files of packages/cli before the last three rows and the rebase. On 468977f1b: verdict, axiom-audit, pipeline and lean-audit 211 of 211, the 12 Lean scenarios equal to the real toolchain, types, `source-readers`, `source-rows`, `static-steps`, `guards`, `check-gate-readers --any` and `--touches-diff` ok.
- Deviation 1 of the entry before (one line for a pair whose names both have an unusual character): accepted by the reviewer and the coordinator.
- Open: a declaration named `some` is `some\'` in Lean, so a refused look-alike of it beside a proven `some` is not said. The statement prints the prime, the rows of the report do not.
- Next: the reviewer reads the difference; then the gate of ae1bee9ebdd48c5d7.

### 2026-12-29T00:07Z · obj-O1-rev-430 · review → done (head 468977f1b)
- Did: read the whole difference of fb5e17337 and then of 468977f1b (6c8d5643a below it is fb5e17337, range-diff "=").
- Acceptance: 1, the rows name the pair and the audit fails, `packages/cli/test/{verdict,pipeline,axiom-audit,lean-audit}.test.ts` 211 of 211, exit 0. 2, one line for a pair, also where both names have an unusual character (deviation 1, accepted). 3, by the author's reading of the 442 files under `fixtures`: none has such a name, and the rule needs one; I did not verify the projects again. 4, `pnpm check` deferred to the sentinel (§9.2).
- Tree: 2f6e40324f6affccf5617fd292f2d97d912e035a before this entry; base b3f2fbf4e.
- Probes: whole `verify` with real Lean. On fb5e17337: refused by Lean, by the front end (also a name with a mark) and a pair together all fail with the right findings; the hole found there: proofs that define the refused name itself gave `pass`. On 468977f1b: that program, one with a function of the refused name and one with a theorem of it fail with one finding each. `C` beside a refused `C.run`, a refused type beside a translated value or function of its name, and two refused ones pass, as they should.
- Mutants: of my four in the Lean text (roots, `taken`, pairs, namespaces) all lived on fb5e17337. The author added rows and reports his six killed on this head; I did not run mine again before this entry.
- Commands: `lake build` 0, `npx tsc -p packages/tsconfig.json` 0, `check-plan --touches-diff T-P6-567` 0, `check-plan` 0.
- Limits, seen by me too: a look-alike in another namespace, or under another root, passes; `some` is `some'` in Lean and its look-alike is not said.
- Not run: `pnpm check`, whole suites.
- Valid for: this head, and one move of it if range-diff shows only "=".
- Baseline-only: no. Regenerated artifacts: none by me. Flakes: none.
- Next: the gate.
