---
id: T-P6-502
title: "The Lean library does not build on Lean 4.38.0-rc2: three modules break, and the canary shows only warnings"
phase: P6
lane: lean
status: done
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
- [x] `sh scripts/lean-canary.sh <the version of the upgrade>` → `canary: build pass`
- [x] A build that fails shows its first error in the output of the canary, by a row
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The decision when to upgrade (H-7).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T08:11Z · obj-O6 · claimed → review
- Order: the coordinator asked for it before the upgrade: one source for both releases, and a canary that is red for each module that does not build. The pin stays 4.34.0 (H-7).
- Did:
  - `String.lean`: the bytes of a text are brought to one form first, by `simp only` with the lemmas that both releases have, and rewritten after.
  - `External.lean`: the parameter `given` of `indices` is `entries`. `given` is a word of the syntax of contracts in 4.38, as are `requires`, `ensures` and `throws`.
  - `Loop.lean`: three steps of an induction name their hypotheses from the end, since `fixpoint_induct` of 4.38 has one more.
  - `if_pos` and `if_neg` are `ite_eq_left` and `ite_eq_right` in `Lib/DateZone.lean`, `Fixpoint.lean` and `Examples/While.lean`; 4.34.0 calls the old names deprecated too.
  - `scripts/lean-canary.sh` builds `TsLean.Tests` too, and `scripts/lean-canary-known.txt` names no failure any more. A row holds what lake is asked for.
- Nothing that the library says has changed: of all 5782 constants of `TsLean*`, types, definitions and axioms are identical before and after, compared on 4.34.0 from two builds. The axioms are only `propext`, `Quot.sound` and `Classical.choice`. Not in this comparison: `example`s, which have no name, and the names of parameters, of which `given` is the one that changed.
- Instruction 2, the names that the translator emits: its list of words (`lean-tokens.ts`) is made by `scripts/gen-lean-tokens.mjs` from the pinned toolchain, and one of the places it tries is the name of a parameter of a `def`. So the generator finds these four words when the pin changes. Read in the source, not run on the candidate.
- Acceptance:
  - `sh scripts/lean-canary.sh`, which chose 4.38.0-rc2 → exit 0, `canary: build pass`, 80 deprecation warnings
  - `lake build TsLean TsLean.Examples TsLean.Tests` on 4.34.0 → exit 0, no deprecation warning
  - `npx vitest run tests/lean-canary.test.ts` → exit 0, 19 passed
  - `documents`, `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists` of the gate → green
- Tree: 1098159e72451058a38c3b8d122e04535dcf4bdc; base 508587047
- Baseline-only: no
- Probes: a false `example` in `TsLean/Tests/Clock.lean`, in a copy on 4.38.0-rc2. What the canary built before (`TsLean TsLean.Examples`) → exit 0, so the old one was green with it. What it builds now → the error of that module, and `canary-known.mjs` exits 1 and prints it. My own time limit ended that build (exit 124) after the error and before the end, so the exit code of lake itself was not seen there.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit 3dd096147
- Deviations: none
- Open: `TsLeanCorpus` and `TsLeanProofs` were not built on the candidate; the canary does not ask for them. The 80 warnings on 4.38 are not looked at.
- Next: it changes the library, so it ends most records. It goes with T-P6-728 and T-P6-230 + 236.

### 2027-01-01T10:59Z · obj-O1 (reviewer) · review → done (f9390f467)
- **Read:** the whole diff. The Lean changes are steps of proofs and, in `External.indices`, the name of a parameter (`given` is now `entries`). No statement of a theorem changes. The canary builds `TsLean.Tests` too, and its list of known failures is empty.
- **Run by me:** in `.tmp/pin` and `.tmp/next` of the worktree, `lake build --no-build TsLean TsLean.Examples TsLean.Tests` finds all built, on 4.34.0 (70 jobs) and on 4.38.0-rc2 (139 jobs). `Clock` and `GridDateZones` were missing on the candidate; I built them, exit 0.
- **Not checked by me:** the comparison of the 5,782 constants, a run of the canary script, and the probe with the false `example`. `TsLeanCorpus` and `TsLeanProofs` were not built on the candidate by anybody.
- **Suites: run by landing place 2, not by me,** on 039dde16b (main ee4b98b33 with T-P6-487, 502, 728, 230 and 236), as the place reported it at 11:58 local time: front 406 files, 23,666 tests, cli 128 files, 3,125 tests, drt 51 files, 1,114 tests and 1 skipped, all green. translate 464 files with one red test, which is of T-P6-236. `changed-built-in-table` and `cli/drt.test.ts` were red on time limits at a load of 99 to 126 and green when repeated alone. `tests/heavy-queue.test.ts` was red on a count of the idle processor and was being repeated.
- **Not ended when I wrote this:** the script tests and some script checks of that gate. The place merges only when they are green.
- **Nobody ran** a whole `pnpm check` or mutation tests for this task.
