---
id: T-P6-502
title: "The Lean library does not build on Lean 4.38.0-rc2: three modules break, and the canary shows only warnings"
phase: P6
lane: lean
status: claimed
owner: obj-O6
claimed_at: 2027-01-01T07:04Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "lean/TsLean/String.lean"
  - "lean/TsLean/External.lean"
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean/Lib/DateZone.lean"
  - "lean/TsLean/Fixpoint.lean"
  - "lean/TsLean/Examples/While.lean"
  - "scripts/lean-canary.sh"
  - "scripts/lean-canary-known.txt"
  - "tests/lean-canary.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/changes/CCR-EL-827.md"
  - "spec/CHANGES.md"
  - "packages/translate/test/recorded/**"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-827
---

# T-P6-502 — The library on the next Lean

> **Filed 2026-12-28T11:41Z under PROTOCOL §16** by obj-O1-rev-401, on the coordinator's order. Found by the job `lean-canary` of the nightly run 52269024669 (2026-12-28).

## Goal
The library builds on the Lean version of the next upgrade, and the canary says what breaks.

## When
With the next Lean upgrade, not before. H-7 (owner, 2026-09-26): stay on 4.34.0 until the release that ships `Std.WP`, then upgrade once. Until then the job `lean-canary` is green with a notice that names this task, while exactly the failure of `scripts/lean-canary-known.txt` is there (T-P6-501). When a newer candidate turns it red, the file gets the new failure, or this task starts.

## Why
Measured at main of 2026-12-28 in a temporary copy, on `leanprover/lean4:v4.38.0-rc2`:

1. `lean/TsLean/String.lean:153`, in `unitsOfUtf8_string`. The nightly sees only this one, and prints none of it, because it shows the last 30 lines of the log and they are warnings:
   ```
   Tactic `rewrite` failed: Did not find an occurrence of the pattern
     (List.toByteArray ?m.76).data.toList
   in the target expression
     unitsOfUtf8 { data := { toList := List.flatMap String.utf8EncodeChar s.toList } }.data.toList 0 0 out = …
   ```
   There it builds with `rw [← String.utf8Encode_toList (b := s), List.utf8Encode]` and `exact go _ _`. Not tried on 4.34.0.
2. With that repair, `lean/TsLean/External.lean:124:30`: `unexpected identifier; expected '_' or forbidden token`, at `def indices (length : JsNum) (given : …) (absent : α)`. `given` seems to be a word of the syntax now (not checked).
3. With that repair, `lean/TsLean/Loop.lean` at 94, 95, 115, 395 and 396: `Application type mismatch`, an argument of `hstep s`, `body s`, `run.eq_def (body g₂) s` and `hbody s hs`. The name `s` is there the hypothesis, not the state.
4. What imports `External` or `Loop` was not built, so more can follow.

Besides that `if_pos` and `if_neg` are deprecated, for `ite_eq_left` and `ite_eq_right` (mostly `Lib/DateZone.lean`).

## Instructions
1. Repair the modules one after the other until `lake build TsLean TsLean.Examples TsLean.Tests` passes on the new version. Whatever also builds on the old one can land before the upgrade.
2. The names that the translator emits: does the new version read one of them as syntax, as it does `given`? See T-P6-276.
3. Empty `scripts/lean-canary-known.txt` once the library builds. (That the canary prints the errors of the log is done by T-P6-501.)

## Acceptance criteria
- [ ] `sh scripts/lean-canary.sh <the version of the upgrade>` → `canary: build pass`
- [ ] A build that fails shows its first error in the output of the canary, by a row
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The decision when to upgrade (H-7).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
