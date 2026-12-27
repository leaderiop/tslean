---
id: T-P6-448
title: "A type whose smallest value has a size exponential in its depth stops `drt` for lack of memory, and `verify` gives it to Lean, which does not end"
phase: P6
lane: drt
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-382, T-P6-412, T-P6-435]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/test/shared-types.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-448 — The commands end on a type that many paths lead through

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O7, on the coordinator's order, from T-P6-435.

## Goal
`analyze`, `drt` and `verify` end on every program. A program is refused only for what stays exponential in Lean itself, not for a type that DRT or the replay of `analyze` cannot make a value of: there the report says what was not compared.

## Why
Since T-P6-382 a chain `type K0 = readonly [K1, K1]`, … is written once: 30 levels are about 31 nodes with 2^31 paths. T-P6-382 states that Lean's compiler reads a type as a tree and that no emission can change it. That was not taken apart, so it is a question here and not a premise. Measured 2026-12-27 on a busy machine, under `MemoryMax=8G`:

| Command | Program | What happens |
| --- | --- | --- |
| `arbitraryFor` and one sample | 14 / 18 levels of pairs | 0.2 s / 1.6 s |
| the same | 20 and 30 levels of pairs | out of memory (20: built in 4.8 s, no sample) |
| the same | 20 levels of records with two fields of the next | 1.7 s |
| the same | 30 levels of records | built in 6 ms, then out of memory at the first sample |
| `verify --project packages/translate/test/fixtures/shared-types/tsconfig.json` | `deep.ts`, 30 levels | Lean on `Shapes.lean` for more than 3 minutes with 5.4 GB; stopped after 4 minutes. T-P6-382 measured 12 s for 16 levels |

`analyze` had the same fault in `stringBound`, repaired in T-P6-435.

Not tried: `defaultOf` in `packages/smt/src/reify.ts`. By its text it builds the value of an unbound record input for each path, so a chain of records should do the same there.

## Instructions
1. Lean, first the cause: take `Shapes.lean` apart at 10, 14 and 18 levels, one part at a time, under a cap of memory and time. Candidates: the `abbrev` that unfolds to the pair, a name that spells out the type, a type written in place, `deriving` (`DecidableEq`, `Repr`), a codec, instance search, `sizeOf` lemmas. Compare with one structure for each node that names the one below.
2. Where our text is the cause, repair the text; the program stays accepted. If the repair is large, tell the coordinator its size before it begins.
3. Only what stays exponential in Lean itself is refused, by a diagnostic that names the type, at a limit that was measured.
4. `drt`: the generator stops at a size and the report says so ("not compared with Node beyond …"). The program is not refused for it. Values with shared parts would need no bound, but ADR-EL-014 (EL-COMP-009 §8.7) says that every sample is a tree: say which of the two and why.
5. `smt`: try a chain of records as an unbound input of `defaultOf`. It may answer `unknown`, never hang.

## Acceptance criteria
- [ ] Tests, red before, for each command: a chain of 30 levels ends, and another function of the program is judged
- [ ] What makes Lean run without end is named, with the times of each part at 10, 14 and 18 levels
- [ ] The report of `drt` says what was not compared, and `analyze` answers `unknown` where it makes no input
- [ ] `compare-outputs`: each changed program is named, with the reason; a refusal that is new is of a program that Lean does not take in any form tried
- [ ] Hand-applied mutants of each limit are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
