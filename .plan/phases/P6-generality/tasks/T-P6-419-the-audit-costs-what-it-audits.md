---
id: T-P6-419
title: "The kernel audit takes 6 s for a project with no declarations to replay, paid by every ts-lean verify: it costs what it audits, and finds exactly what it finds today"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-27T20:20Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "spec/changes/CCR-EL-461.md"
  - "docs/getting-started.md"
  - "lean/TsLean.lean"
  - "lean/TsLean/Object.lean"
  - "lean/TsLean/Tests.lean"
  - "lean/TsLean/Tests/ProofTactics.lean"
  - "lean/TsLean/Value.lean"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/lean-audit.test.ts"
  - "packages/cli/test/missing-lean-import.test.ts"
  - "proof/TsLeanProofs/SimplifyPolicy.lean"
  - "scripts/check-steps/50-lake-tslean.mjs"
  - "scripts/gen-lean-tokens.mjs"
  - "scripts/lib/tslean-imports.mjs"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - "spec/process/definitions-of-done.md"
  - "tests/pipe-11-lean-run.test.ts"
  - "tests/tslean-imports.test.ts"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-461
---

# T-P6-419 — The audit costs what it audits

> **Filed 2026-12-27T19:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
`ts-lean verify` of a small project does not pay seconds for the constants of the toolchain.

## Why
Measured on a project with one function: of 7.8 s for the audit 5.9 s are the interpretation of the audit program, with 0 declarations replayed. Every verify pays it, in tests, check steps and for users.

Measured before a change (obj-O2): the time is not the interpretation of the audit program. It is two imports of 2,384 modules, half of them Lean's compiler, because two files of `TsLean` say `import Lean`, and the kernel replay of the 3,756 declarations of `TsLean`.

## Decision (coordinator, 2026-12-27)
- A, this task: `TsLean` imports the two parts of Lean it needs. No rule of the audit is touched. All libraries, the corpus, the foreign projects and the examples build; what a user's proof may lose is listed, documented and named by `verify`; a guard with the number of modules as a ceiling.
- B, T-P6-424, not started: the kernel replay of `TsLean` is not made again by every project.
- C, the audit as a compiled program: no. **Replaced on 2026-12-29 by the coordinator:** T-P6-614 does it, under the five conditions written there.

## Read first
- `packages/cli/src/lean/kernel-audit.ts`, ADR-EL-013.

## Instructions
1. Measure which loops take the time before changing one.
2. The audit judges the same declarations and axioms.
3. Compiled instead of interpreted is allowed only if the compiled program is built from the committed source and its hash is checked.

## Acceptance criteria
- [x] The output is byte for byte the same on the corpus, the proofs and the foreign projects
- [x] Each kind of violation is still found: a planted `sorry`, an axiom, a changed `.olean`, `native_decide`
- [x] Seconds before and after, for no declarations and for the corpus
- [x] A reviewer of its own who looks at soundness only: a091-successor, below
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:56Z · obj-O2 · claimed → review
- Did: `TsLean.Value` imports `Lean.Data.Json` and `TsLean.Object` imports `Lean.Parser.Term`, where both said `import Lean`; `TsLean` itself imports `Std`. `import TsLean` loads 1,332 modules in place of 2,385. **No line of the audit changed** (`kernel-audit.ts`, `introspect.ts`, `audit.ts`, `source-scan.ts`).
- Seconds, each three times, before and after in turn, load 40 to 56 (median; processor seconds in brackets):

  | | Before | After |
  |---|---|---|
  | audit of a project with one function | 9.3 (8.8) | 6.7 (6.5) |
  | introspection of it | 4.1 (4.1) | 4.1 (4.1) |
  | a file that imports `TsLean` | 1.03 (0.97) | 0.54 (0.49) |
  | build of the library | 24.0 (50.7) | 22.6 (43.6) |

  The largest resident size of the audit, mapped files included, is 5.7 GB before and 3.4 GB after. The introspection gains nothing, because it uses the compiler itself. What is left of the audit is mostly the kernel replay of `TsLean`: T-P6-424.
- Why `Std` and not less: the smallest import that builds loses about 20,000 theorems of `Std`, `bv_decide`, and `simp` on a `Std.HashMap`. With `Std` no declaration outside the namespace `Lean` is lost. It costs about 0.2 s per import (0.9 in place of 0.7 s).
- **What a proof may lose** (compared by listing what `import TsLean` loads before and after): of the syntax one tactic of Lean's own tests, 25 commands and 4 `do` elements for writing extensions of the compiler, and 2 attributes (`app_delab` and one of the linter); of the declarations 35,072, nearly all in the namespace `Lean` (corrected below). 33 small proofs, each with a tactic that a proof about our output may use, give the same result before and after. One form that our own proofs use needs an import: a macro that hands a name to a pattern (`rcases h with ⟨$x, _⟩`), in `SimplifyPolicy.lean`: `import Lean.Elab.Tactic.RCases`.
- `docs/getting-started.md` says what works, what needs `import Lean`, and since when; `lean/TsLean/Tests/ProofTactics.lean` holds it. `verify` adds the line to the message when a proof file names a part of the compiler without that import; seen in a real run. The repository has no release notes; the note is in getting-started and in EL-COMP-013.
- `bv_decide` runs, but its proof rests on an axiom of the compiled checker, so the audit refuses it, before and after. The docs say so now.
- Guard: check step 50 counts the modules after the build against `MODULE_CEILING` (`scripts/lib/tslean-imports.mjs`): more is red, fewer is red until the number is lowered, and `import Lean` as a whole in the library is red with its line.
- Same output: `verify` of compare-versions, std-semver, tempo and zod gives byte-equal TSIR, Lean and reports (Lake's two files name the folder); the corpus report differs in line numbers of `SimplifyPolicy.lean` alone, by one, for its new import. luxon is refused before and after (JavaScript sources).
- Violations: `axiom-audit`, `analyze-lean-replay` and `lean-audit` → 108 of 108: `sorry`, an axiom, `native_decide`, `implemented_by`, `unsafe`, a skipped kernel check, a redeclared axiom, a borrowed module name.
- On the merged tree (e63613274): steps 49 to 53, 74 to 76, 80, 81 and 89 → exit 0; `tsc` and the spec checks → exit 0.
- Probes: the guard on the old library (3 problems), `import Lake.DSL` added (1,567 modules) → red.
- Deviations: 1. `touches` was amended. 2. The acceptance row on the review for soundness is open.
- `pnpm check`: not run (PROTOCOL §9.2).
- **At the merge:** every Lean source that imports `TsLean` builds again once, and every recorded probe runs again. Land it with T-P6-415, whose merge makes the same probes run.
- Next: the review for soundness. Its question: does the audit still see all that it saw? The list of findings and the numbers of declarations are equal; what is trusted, the toolchain by its folder, is as before.

### 2026-12-27T22:40Z — obj-O2 — status: review
- On top of the reviewer's d2e7cf4c2, branch `tsl/T-P6-419-names`. The history is linear: the merge commit e63613274 is replaced by c7026f68a, with the same files.
- **Correction:** of the 35,072 declarations that `import TsLean` no longer loads, 432 public names lie outside the namespace `Lean` (counted by the reviewer): most are simprocs such as `Nat.reduceAdd`, others are `Int.Internal.Linear.*` and `Std.Iterators.Types.Internal.TaskIterator`. So "with `Std` no declaration outside the namespace `Lean` is lost" above is not right either.
- **The audit has a new rule** (found in the review): a proof could declare a name that only the compiler has. Before this task the build refused it; after it build and audit passed, and the introspection failed without a place. The audit now refuses it with name, file and line. It asks the environment that the audit program itself is elaborated in, so nothing more is loaded. A copy of the same theorem is accepted.
- `ts-lean verify` with `def reduceIte : Nat := 0` in the proof library → audit: fail, `PrCollide.lean:3:1: reduceIte: Lean's compiler declares this name too (module Lean.Meta.Tactic.Simp.BuiltinSimprocs.Core) …`.
- `axiom-audit.test.ts`: a definition, a theorem with another statement, an inductive, an accepted copy; without the exception for copies that row alone is red.
- Audits of `TsLean`, `TsLeanCorpus`, `TsLeanProofs` → clean. The audit of `TsLean`, three times in turn, seconds: before 6.85, 6.30, 6.25; after 6.75, 6.39, 7.00 (load 56 to 90); no cost larger than the spread.

### 2026-12-28T02:14Z — obj-O2 — status: review
- Branch `tsl/T-P6-419-own-imports`, rebased onto main a8006a580; code tip 0870840e2.
- **Two real reds, both repaired:**
  1. `packages/translate/test/lean-reserved-names.test.ts`: `scripts/gen-lean-tokens.mjs` used `CommandElabM`, which it had only through the old imports of `TsLean`. It says `import Lean` now. The table is the same (223 tokens): a generated name stays readable in a proof that imports Lean too.
  2. Check step 81: eight recorded Lean scenarios hold the hash of the audit program, which the new rule of the audit changes. Recorded again: 12 hashes differ, no answer of Lean.
- **The golden of the corpus report moves:** `SimplifyPolicy.lean` has one import line more, so 31 of its theorems stand one line lower. The reviewer compared both reports field by field, nothing else differs, and the digest that this branch produces is that of his golden. The new golden is a commit of his in the stack of landing 3 (`tsl/O3-landing-3-b`). On this branch alone `packages/cli/test/verify.test.ts` is red for that reason.
- **What the first list left out:** the 282 test files are those outside `packages/cli` and `tests/`. 71 more files there load the Lean module; they and `tests/test-record.test.ts` ran afterwards.
- **What a proof loses when it imports a generated module and no more.** `import Lean` at the top of the file brings all of it back.
  - Commands (35): those that register attributes (`register_simp_attr`, `register_label_attr`, `register_grind_attr`, `register_sym_simp_attr`, `register_linter_set`), the widgets (`#widget`, `#show_panel_widgets`), `postprocess_traces` and its two companions, `reprove`, `test_extern`, `elab_stx_quot`, and the commands with which Lean declares its own simprocs and options of tactics.
  - Tactics (9): all of `Lean.Server.Test.Cancel`, which tests Lean itself. `do` elements (5): the reports and traces of `grind` and `sym`, and `skip` of the compiler. Attributes (2): `app_delab`, `builtin_env_linter`.
  - Declarations: 35,072, 432 of them outside the namespace `Lean`.
  - A macro that hands a name to a pattern (`rcases h with ⟨$x, _⟩`) needs the import too.
  - The numbers of the first entry (25 commands, 4 `do` elements, one tactic) left out what is active only in an open namespace.
- **Tactics in our documentation:** `simp`, `omega`, `decide`, `grind`, `mvcgen`, `split`, `rcases` and macros of them work with `import TsLean` alone (`lean/TsLean/Tests/ProofTactics.lean`, step 51).
- There is no changelog file: `docs/getting-started.md` §4 says what changed and since when, and the history lines of EL-COMP-013 and `spec/README.md`.
- Looked for other texts that lived off the old imports: every place that starts Lean, and every text that names a part of it → none left. All Lake targets build. `scripts/test262-subset.mjs` → pass (99.61 %).
- Results:
  - 282 test files at e0f127ce8, in three parts (971, 570 and 530 tests) → 2,070 of 2,071 passed; the red one is the first above, green at 0870840e2.
  - 72 files at 0870840e2: 70 of the 71, `lean-reserved-names` and `tests/test-record.test.ts` → 1,671 of 1,672 tests passed; the red one is the golden above. The file that did not run is `tests/drt-mutation-post-state.test.ts`, which only the profile `local` runs.
  - No file was repeated.
  - Check steps 49 to 53, 74, 75, 76, 78, 79, 80-lake-oracle, 81, 82, 89 (both) and 90 → exit 0.
- `pnpm check`: not run (PROTOCOL §9.2).

### 2026-12-28T02:20Z · a091-successor · review → done
- **review: approved, a091-successor** (a23725fad9c9aea9e), at 0870840e2 with the handoff c92b730a1.
- **Soundness, run by me**: 20 planted libraries give the same findings of the audit before and after the narrower import (d2e7cf4c2). TsLean with its tests and examples, the corpus, its oracle and the proofs build there. At 8102d2ac2 the tests axiom-audit, lean-audit, missing-lean-import and tslean-imports are green, and check-steps 50 and 89.
- **Run by me on the stack of landing 3**, over T-P6-415, 422, 416 and 444: check-steps 50 and 81, and five test files, 106 tests, green. The corpus report made again: 31 lines of theorems of `SimplifyPolicy.lean` move by one, nothing else.
- **Read by me**: the 12 hashes of the scenarios; every file outside `lean/` that writes `import TsLean` and names a part of Lean's elaborator (13), and each such `.lean` file. `gen-lean-tokens.mjs` was the only one that needed `import Lean` and lacked it.
- **Taken from the author's runs**: the 282 and the 72 test files, and the other check-steps. `tests/drt-mutation-post-state.test.ts` had not run when I approved; the gate of landing 3 runs it on the merged tree.
- **Not looked at**: whether a project outside this repository lives off the old imports. `docs/getting-started.md` says what to write then.
