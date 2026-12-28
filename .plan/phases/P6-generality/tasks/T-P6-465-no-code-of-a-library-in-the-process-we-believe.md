---
id: T-P6-465
title: "A proof library can make `verify` report `Prf.fermat : False` as PROVEN: its syntax is active while Lean reads our own program, and replaces the lines we believe"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-28T03:41Z
size: L
priority: critical-path
depends_on: [T-P6-429, T-P6-454]
human_gate: null
touches:
  - ".reports/tsl/verify/report.json"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/lean/diagnostics.ts"
  - "packages/cli/src/lean/discovery.ts"
  - "packages/cli/src/lean/helper-watch.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/inspect.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/lakefile.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/lean/recording.ts"
  - "packages/cli/src/lean/scenario.ts"
  - "packages/cli/src/lean/source-scan.ts"
  - "packages/cli/src/lean/start.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/version.ts"
  - "packages/cli/src/lean/workspace.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/report.ts"
  - "packages/cli/test/**"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - "packages/tsir/src/node-crypto.d.ts"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/check-lean-seam.mjs"
  - "scripts/lean-scenarios.mjs"
  - "spec/README.md"
  - "spec/changes/CCR-EL-492.md"
  - "spec/components/013-tsl-report.md"
  - "tests/blocking-calls-guard.test.ts"
  - "tests/pipe-11-lean-run.test.ts"
  - "tests/pipe-12-lean-scripts.test.ts"
  - "tests/step-record.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/test-reuse-changes.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-492
---

# T-P6-465 — No code of a library runs in the process whose output is believed

> **Filed 2026-12-28T03:41Z under PROTOCOL §16** by obj-O2, on the coordinator's order. Found by a23725fad9c9aea9e in the review of T-P6-424; it is older than that task. **A known false result until this lands.**

## Goal
What `verify` states about a proof library is read by a program that runs no code and uses no syntax of that library, and reaches us on a channel that Lean's messages do not share.

## Why
The introspection program begins with `import <proof library>`. One `macro_rules` of the library for `m!"…"` replaces the lines `TSL_THEOREM …` and `TSL_KERNEL …` of our program, and `verify` reports `Prf.fermat : False` as PROVEN with all five steps `pass`.

## Read first
- `packages/cli/src/lean/{introspect,kernel-audit,audit,toolchain}.ts`; `spec/components/013-tsl-report.md`; ADR-EL-013

## Instructions
1. Our programs are read with the syntax of Lean and TsLean alone and load the libraries as data (`importModules`, `loadExts := false`). No initializer, no extension with effects, no `#eval` of a library runs there. Show for each what happens with a library that has them.
2. The lines we believe go to a file of our own, with a value that only this run knows and a closing line. That is the second lock, not the first.
3. The whole class: list each place where text that Lean prints becomes a statement of ours with a library or a generated module imported (introspection, both audits, `gaveUpIn` of T-P6-448, the DRT oracle, the scripts of the check, the corpus report). Can the imported library change it? Repair it here, or name it.
4. The spec and the report say what `verify` promises against a dishonest library, and what not: building a library runs its code on the machine.

## Acceptance criteria
- [x] With a real `verify` from the command line: the reviewer's program; a forged `TSL_KERNEL`; a notation that shadows a word of our program by accident; an `initialize` that prints; a library that is right and uses heavy syntax, which goes on working
- [x] A library whose module has the name of a toolchain module does not take its place in our programs
- [x] The list of instruction 3 is in the handoff, each place with its answer
- [x] The reports of the corpus, the proofs and the foreign projects do not change, or each change is named with its reason
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T03:41Z — obj-O2 — claim
- Base: T-P6-429 on T-P6-454. It lands right after them; T-P6-424 is rebased on it. T-P6-427 waits. Reviewer: a23725fad9c9aea9e.

### 2026-12-28T04:56Z · obj-O2 · claimed → review
- Branch `tsl/T-P6-465-on-383`, head 37c416ab2, on T-P6-429 (a9098a243). Reviewer: a23725fad9c9aea9e.
- Did: `LeanToolchain.inspect` (`packages/cli/src/lean/{inspect,toolchain}.ts`): the audit and the introspection run with the toolchain's own `lean` by its full path, import the toolchain alone, load the libraries with `loadExts := false`, and report to a file of their own. `packages/cli/src/lean/compiled.ts`: the generated library is built first, marked, and compared after everything is read. The register entry `b:proof-library-build` names what is not covered.
- Attacks, each a row with a real build in `packages/cli/test/library-takes-no-part.test.ts`. "Before" is a5ce6bddd:
  - a macro for `m!`: all steps pass, `P.fermat : False` listed. Now `P.t` with its statement. One row runs the command line on a project.
  - a program named `lean` in `.lake/build/bin`: before, its lines were believed (`P.fermat : False`, 7 replayed). A library module named `Lean`: before, the introspection broke. Now both pass with the true answer; a proof library that imports its own `Lean` is refused.
  - `initialize` that prints: before, `P.fermat : False` listed. Now not run, and the audit names it.
  - an unexpander and a notation: before, `False` and `1 ≠ 1` were shown. Now `P.Harmless` and `P.Same 1 1`.
  - a notation `work`: before, a right library failed. A statement with the text `TSL_KERNEL {`: before, `verify` threw. Now both pass.
  - code that writes `G.lean` and `G.olean` while the proofs are built, and puts the same bytes back: the audit fails and names both files.
  - a library with its own syntax, macros, simp set, classes, matches and private names passes.
- The list of instruction 3 (can the imported library change it?):
  - Introspection, kernel audit of `verify`, `scripts/check-lean-axioms.mjs`: could; repaired here.
  - The version check (`lake env lean --version`, also in the check records): could, by a program named `lean`; it asks the `lean` beside `lake` now.
  - `gaveUpIn` (T-P6-448, not on this base): it reads what `lake build` prints. With one build for both libraries a proof library could print a line at a place of a generated file. The generated library has a build of its own now; T-P6-448 must read that build only.
  - The located failures of a build that fails: the proof library can print a false place. The step fails either way and nothing is claimed.
  - The DRT oracle: imports `TsLean`, the generated modules and what they import. No proof library and no Lean file of a project is among them. Not changed.
  - `scripts/gen-lean-tokens.mjs`, `scripts/test262-subset.mjs`: import `TsLean` of this repository. The build steps of the check use the exit code of `lake`. Not changed.
  - The corpus report and the foreign proofs come from `verify`.
- The path of `lean`: the `lean` in the folder of `lake`, asked `--print-prefix` outside the project with `ELAN_TOOLCHAIN` set to the pin. A pin that is no release of `leanprover/lean4` is refused (elan takes a folder for one), and so is a proof workspace with another pin. `LEAN_PATH`, `LEAN_SRC_PATH` and `LEAN_SYSROOT` are not handed on. `LD_PRELOAD` and `ELAN_HOME` are the environment of who calls `verify`: a library cannot set them, and they are not touched.
- Outputs: the corpus answers of the introspection are equal byte for byte. The report has one new entry, `b:proof-library-build`, and the digest follows. The recorded scenarios: the call is `inspect`, their report lines are the old ones; `project-introspection-failure` has a new library, for the old one broke our program by a name and no longer can.
- Deviations: `lake` with no `lean` beside it is an error now. What a statement does not show (a library's `LE Nat`) is T-P6-469; the spec says it is not covered.
- Next: T-P6-424 is rebased on this. All records of checks end once, for `packages/cli/src/lean` is an input of their key.
- Tests, on this branch: 998 passed in 19 files (attacks, verify, claims, scenarios, toolchain, audit, pipeline, drt, oracle build, interrupts, the check records); `tests/vitest-projects.test.ts` had one timeout at load 134 and passed alone. The verify features: 166 passed. On the older base a5ce6bddd, 46 files with 1025 tests: 102 red, all stand-ins for `lake` with no `lean` beside them or a workspace with no `lean-toolchain`, repaired since and green above; the other files were not run again after the rebase.
- `node scripts/lean-scenarios.mjs --check`: 12 equal. Step 89 (foreign proofs): exit 0, tempo 82 PROVEN. `check-report-claims`, type check, seam gate, spec checks: ok. Not run: `pnpm check`, mutants.
- Cost: the audit and introspection of the corpus take as long as before (one run each, 32 s and 33 s, on a loaded machine); marking the files 0.13 s, twice; one more start of `lake`.
- Open: after landing 3 (T-P6-415, four doors of the Lean module) this needs a rebase.
- Correction of the counts above: 19 files with 861 different tests on this branch (`tests/step-record.test.ts` ran twice and was counted twice); 44 files, not 46, on the older base.

### 2026-12-28T06:44Z · obj-O2 · review
- The repairs of both reviews are on `tsl/T-P6-465-on-landing-3`, head d381bdef3: landing 3 (6b3d04a2e), T-P6-454, T-P6-429 with its guards commit, then this task. Reviewer a23725fad9c9aea9e approved the code at 0845a557a; after it came 00bff9fa1 (a test helper) and d381bdef3 (one entry off the list below).
- What a library says of its own constants no longer reaches the printer (`onlyBorneOut` in `packages/cli/src/lean/inspect.ts`). Kept: matchers that Lean makes again from their patterns; which type is a structure, with everything else about it taken from the kernel's constants; and, asked of the generated library only, which `casesOn` has fewer cases. Before: a structure registered again made the printer leave out a function or swap two fields.
- Statements look different: a parent is always shown (`b.toA.x`), and so is a field with its default value. Three statements of the corpus report changed (`{ unit := () }`).
- A statement too deep for Lean's printer has a text of its own; at c0563be51 it ended the introspection.
- Tests: at c0563be51, 82 files, 3 red, repaired. At 0845a557a the 32 files that reach `verify`: 1178 of 1180, the 2 red repaired by 00bff9fa1. At d381bdef3: 7 files, 395 passed; guards, source-readers and static-steps of the gate green; spec checks ok.
- Hand mutants: 40, 36 killed. The 4 that live: the mark without the inode in the real build (the change time finds it, and a unit row kills it); `collectAxioms` for `axiomsOf` (it falls back to the same walk, for the state it asks is the toolchain's); the place of declarations left off the list (rightly: Lean reads it from a copy the filter leaves alone, so it was taken off); a matcher made with less of what the module says (it could only be printed as a call).
- Not run: `lean-scenarios --check`, the verify features and step 89 on this head, `pnpm check`, Stryker.
- `lake` with no `lean` beside it: a plain elan installation does not lead there, for both are in one folder and links are followed; a wrapper script of one's own named `lake` does.
- Next: the rebase after landing 3, the recordings and the digest made again there, then `git range-diff` by the reviewer. A name that holds `»` is T-P6-469.

### 2026-12-28T10:46Z · obj-O2 · review, the reports of the foreign projects
- Step 89 on the joint branch (8fed1a97d): exit 0; std-semver 27 theorems and tempo 82, all PROVEN.
- Their two reports were made on 5a22dca22 and on that head and compared field by field. Two things differ, both on purpose: the new entry `b:proof-library-build` in each; and `TempoProofs.daysLater_of_constant` with its first hypothesis, printed `z.off t` where it was `TsLean.JsDate.Zone.off t` (a parent and an instance are always shown). The changes of the corpus report are in the entries above.
- Two stand-ins of tests had a `lake` without a `lean` (`tests/test-reuse-changes.test.ts`, `packages/translate/test/lean-probe-cache.test.ts`): red in the joint gate, repaired in f2a6590f1 and 73cb79d4e. No record was reused wrongly: an unknown version means none is made.
- For the next change of `packages/translate/test/support/lean-probe-cache.ts`: its comment on `version` still says `lake env lean --version`; it is `lean --version` of the `lean` beside `lake`. Left, for the file is in the key of every recorded probe.

### 2026-12-28T10:46Z · a091-successor · review, approved, done
- **Attacked:** a macro that builds a `run_cmd`, a process that the build leaves behind, forged printer options in metadata, a forged matcher, structures registered again, a linked folder, a module named like one of ours, a `lake` wrapper. Findings at 37c416ab2 were repaired up to 0845a557a, or are described: what a build may do while it runs is `b:proof-library-build` and T-P6-472.
- **Still open:** a name that holds `»` can be shown as another statement (T-P6-469).
- **00bff9fa1 and d381bdef3** read: the test helper as asked; the places of declarations come from a copy that the filter leaves alone, which Lean's source confirms. The reasons for the four mutants that live are right.
- **Rebases** onto landing 3, main and the joint branch compared with `git range-diff`: the code is the approved one.
- **393bc84cf, f2a6590f1 and 73cb79d4e** read: stand-ins of tests and one list, no product code.
- **Gate:** 25 checks green on 31ca58180, with `record-tsir --check`; `lean-scenarios` kept from 393bc84cf; step 89 at 8fed1a97d. `pnpm check` is deferred to the sentinel (§9.2). Stryker was not run (D-21). `features/ts_lean_verify*`: 166 passed on 9e95f9247; the other features are left to the sentinel.
- **The reports of std-semver and tempo** compared field by field with the base: `b:proof-library-build` is new in each, and one hypothesis of tempo prints `z.off t`.
