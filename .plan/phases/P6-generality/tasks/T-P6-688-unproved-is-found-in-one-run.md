---
id: T-P6-688
title: "A verify that finds something unproved asks Lean once, and the longest cli tests repeat less"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-30T03:20Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/verdict.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "packages/cli/test/proven-needs-every-step.test.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/test/verdict.test.ts"
  - "spec/components/013-tsl-report.md"
kpis: []
adrs: []
evidence: []
---

# T-P6-688 — A verify that finds something unproved asks Lean once

> **Filed 2026-12-30 under PROTOCOL §16** by obj-O3, on the coordinator's order.

## Goal
`ts-lean verify` of a library with an open proof (a `sorry`, or an axiom that the library declares) asks Lean once and no longer four times, and says the same as before.

Corrected 2026-12-30 on the coordinator's order. Filed as: the ten longest files of the cli suite take less than 900 test seconds together (3,482 of 6,716 in the landing of 04:00). Measured: they gain nothing together, 2,647 s of processor before and 2,637 after. So this task is for the user's time, and brings the gate nothing.

## Why
In that landing the cli suite was the last part: 2,011 s. Measured on 1f6f4dc06, `proven-needs-every-step` alone, one worker, processor weight 5, load 60 to 120: 12 runs of `ts-lean verify`, 742 s elapsed, 432 s of processor.

| part | starts | processor s | elapsed s |
|---|---|---|---|
| the Lean programs that audit and read (one run together 11, introspection 6, audit of one library 10) | 27 | 315 | 532 |
| `lake build` of the generated library | 12 | 59 | 80 |
| `lake build` of the proofs, behind the wall | 12 | 16 | 34 |
| the checker of TypeScript | 16 | 13 | 38 |
| Node itself: start, extraction, translation, report | 12 | 37 | (inside) |
| looking for a wall, version, lock | 36 | 3 | 7 |

So 42 % of the elapsed time is waiting for a processor.

One Lean run on a small project, 9.9 s of processor. Its parts, elapsed: start 2.8, load of the libraries 1.1, names that look alike 2.3, axioms 0.6, kernel replay 4.3, the rest 0.6. Nearly all of it is about the 4,000 declarations of `TsLean`, the same each time.

After a finding, `verify` drops the one run and starts three more. For one `sorry`: 7.2 + 12.3 + 10.5 + 11.3 = 41 s. A prototype that goes on in the one run takes 16.5 s and gives the same lines of the introspection and the same finding. This is also what a user waits for while a proof is not done.

## What repeats, by file
- `proven-needs-every-step`: 5 of 12 runs have a finding of the audit, so 20 of the 27 Lean runs. The same TypeScript program is extracted, translated and built in 6 of the 12.
- `library-takes-no-part`: about 24 runs, each on a package of its own; only the start of Lean and the loading repeat.
- `verdict`: answers are kept already while no file changes (T-P6-569).
- `verify-shipped-build`, `kept-library`, `walled-build`, `lean-compiled-files`: the second build is the question that they ask. T-P6-614 and T-P6-569 took what repeated.
- `analyze-lean-replay`: no repeated start is left (T-P6-531). `report-size`: no Lean.

## Instructions
1. **The one run goes on** after a finding that only says that something is not proved: an axiom that a library declares, and a declaration that rests on it or on `sorryAx`. Each library that imports the module has the finding. A finding in the sources needs no further Lean run either. Any other finding ends the run as today, and the separate runs follow; also an axiom of the toolchain (`Lean.trustCompiler`), with which compiled code would run when a statement is read.
   What still finds a fault: the kernel gets every declaration, as before; the rows of `verdict` hold the one run against the separate runs field by field, for each planted finding, in each library.
2. **Names that look alike** cost 2.3 s in each Lean run. Measured by part: 1.1 s are needed work, so at most about 1 s of 10 to 16 is to be gained. Not done here: it would change the program that audits a second time.
3. **`proven-needs-every-step`**: the rows share a store of builds of the test (T-P6-517), so the generated library of one program is built once. The proofs are built and both libraries are audited in each row. The store compares what a kept build was made of, and `build-store.test.ts` and `walled-build.test.ts` hold that; no row here asks about the build of the generated library.
4. Then measure the ten files again, and say what is left. The measured numbers are the answer, 900 s is not to be forced: it may need more than this: the start of Lean and the replay of `TsLean` stay in each run.

## Conditions of the coordinator (2026-12-30, about 04:20)
1. A run that goes on can only give "not proved" to what the finding reaches, and never more than the separate runs give: each outcome of `verdict.test.ts` with the real Lean is compared with the separate runs, whole.
2. The list of findings that go on is closed. An unknown kind, a crash, a time limit or a cut report starts the separate runs, with a row for each.
3. Rows with several findings in one module: `sorry` with a forbidden axiom, `sorry` in a helper that a claim uses, and in one that no claim uses.

**What the separate runs protect against.** A library that puts something into the environment for the compiler or the elaborator has a finding of the kind `extension`, `unsafe`, `shadow`, `redeclare`, `reserved` or `toolchain-name`; compiled code in a statement brings `Lean.trustCompiler`. All of these end the one run, also beside a `sorry`, so the separate runs stay for them.

## Acceptance criteria
- [x] For an axiom and a `sorry`, in the generated library and in the proof library: one Lean run, and the same evidence as the separate runs — `verdict.test.ts`
- [x] For each other kind of finding: the separate runs — `verdict.test.ts`
- [x] The judge compiled and as text says the same; `node scripts/gen-judge.mjs --check` → 0; the recorded scenarios are made again
- [ ] Seconds before and after, for `proven-needs-every-step` and for the ten files in a landing
- [ ] A reviewer who looks at soundness
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T11:55Z · obj-O3 · claimed → review
- **Did:** the one Lean run of `verify` goes on after an axiom that a library declares, and after a declaration that rests on it or on `sorryAx`. The list is closed twice: in the Lean program (`onlyUnproved`, `kernel-audit.ts`) and in TypeScript (`auditsOf`, `audit.ts`), which also takes only the words `axiom`, `sorry` and `admit` of the sources. The rows of `proven-needs-every-step` share a store of builds of the test.
- **The goal is not reached.** The ten files, each alone with one worker, before (3ef05d720) and after (23d4a883d) side by side, one pair each, load 17 to 88, processor / elapsed seconds:

  | test file | before | after |
  |---|---|---|
  | proven-needs-every-step | 361 / 366 | 296 / 295 |
  | verify-shipped-build | 341 / 488 | 339 / 449 |
  | verdict | 299 / 391 | 353 / 491 |
  | lean-compiled-files | 271 / 242 | 274 / 241 |
  | walled-build | 191 / 239 | 185 / 230 |
  | kept-library | 264 / 253 | 270 / 254 |
  | library-takes-no-part | 220 / 283 | 221 / 282 |
  | analyze-lean-replay | 330 / 296 | 328 / 294 |
  | verify-project | 161 / 170 | 161 / 173 |
  | report-size | 209 / 220 | 211 / 222 |
  | together | 2647 / 2947 | 2637 / 2930 |

  `proven-needs-every-step` gains 18 %. `verdict` pays nearly all of it back, because each of its cases with the real Lean now runs the separate runs too and compares them whole. The other eight have hardly a row with such a finding. What the ten files cost is the work that their rows ask for: the start of Lean, the replay of `TsLean`, and builds that are themselves the question. 900 s is not to be had by removing repeated work.
- **What a user gains:** a `verify` of a small project with one `sorry` took 41 s of processor in four Lean runs. One run that goes on took 16.5 s, measured with a prototype on the same workspace. In the test file such a `verify` as a whole went from about 48 to 23 s.
- **Conditions of the coordinator:** 1. every `verify` with the real Lean in `verdict.test.ts` is run again with the separate runs only; steps, failures, audits and introspection are equal, times aside. 2. Rows for each other kind of finding, an unknown kind, an axiom of Lean's own, a finding beside a crash, a cut report, a missing summary; a time limit throws and has its row as before, without a finding beside it. 3. Rows with `sorry` in a helper that a claim uses, one that no claim uses, an axiom beside them, and `sorry` beside `Lean.trustCompiler` and beside `implemented_by`.
- **Commands:** on 27871cf44: 14 test files, 438 passed; `lean-scenarios.mjs --check`, 12 equal. On fc04b840e: `gate.mjs --task T-P6-688 --only static-steps` green; `typecheck:packages`, `check-test-types`, `check-gate-readers --any` ok; 4 files, 125 passed. On 23d4a883d: the ten files above, all passed. The rebases between them are "=" by range-diff. `gen-judge.mjs --check` was run before the last change, which does not touch the text of the judge; `lean-judge-build` passed after it.
- **Probes:** no mistake was planted by hand. The user's yes to that named other tasks only.
- **Regenerated:** `lean/TsLeanJudge.lean`, its hash and ten recordings. In the recordings only the hashes of programs and one line number (2170, now 2174) differ.
- **Deviations:** 1. `proven-needs-every-step` starts `verify-in-store.ts` and no longer `main.ts`. The start through `main.ts` stays in `verify-project`, `verify-interrupt` and `library-takes-no-part-cli`. 2. Instruction 2, names that look alike, was not done: at most about 1 s in each Lean run.
- **Flakes:** none seen.
- **Not run:** a full gate, `pnpm check` (deferred to the sentinel, PROTOCOL §9.2). The seconds in a landing are open.
- **Next:** the review for soundness. After a change of `kernel-audit.ts`: `gen-judge.mjs`, then `lean-scenarios.mjs --write`.

### 2026-12-30T12:10Z · obj-O1-rev-262 · review → done (head b341fd333)
- **Did:** read the whole change and approved it for soundness. The one run goes on only after an axiom that a library declares, and after a declaration that rests on such an axiom or on `sorryAx`; any other finding leads to the separate runs. The list is closed in the Lean program and again in TypeScript.
- **My nine cases with the real Lean** (not in `verdict.test.ts`; each a proof library with a theorem beside it that needs nothing). In each the whole evidence, times aside, equals that of the separate runs.

  | case | Lean runs | said |
  |---|---|---|
  | `def Spec : Prop := sorry`, theorems about `Spec`, an axiom `T : Type` | 1 | what names `Spec` or `T` is UNPROVEN |
  | `bv_decide` on `a &&& b = a → a \|\|\| b = b`, a theorem that rests on it | 1 | both UNPROVEN, by `x._native.bv_decide.ax_1_5`; the free theorem PROVEN |
  | an axiom as an instance of `Decidable`, and `False` as an axiom | 1 | what rests on them is UNPROVEN |
  | axioms with the names `RvNames.sorryAx` and `«Lean.trustCompiler»` | 1 | taken for what they are, axioms of the library |
  | `sorry` in the generated library, proofs that rest on it, name it, or do neither | 1 | no theorem PROVEN |
  | a `partial` function, and an inductive type over an axiom | 1 | what rests on the axiom or on `sorry` is UNPROVEN |
  | `decide +native` | 4 | no theorem PROVEN |
  | `decide (config := { native := true })` | 4 | no theorem PROVEN |
  | `axiom a : Lean.reduceBool true = true` | 4 | no theorem PROVEN, `Lean.trustCompiler` is named |
- **`bv_decide`, the author's question:** TypeScript need not refuse it. Its axiom is one of the library, no theorem that rests on it is PROVEN, and the separate runs say the same.
- **Run by me on b341fd333:** `verdict` and `proven-needs-every-step`, 87 of 87; `gen-judge.mjs --check`; `lean-scenarios.mjs --check`, 12 equal; `static-steps`, `guards`, `source-readers`, `source-rows`: green.
- **By the author, not repeated by me:** the other test files of his 14, and the ten files with their times.
- **Price:** weighed on the user's time, one Lean run for four with an open proof. The suite gains nothing.
- **Mutants:** none, by the author or by me.
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **Valid for:** b341fd333, and a move of it whose range-diff shows only "=".

### 2026-12-30T12:31Z · obj-O1-rev-262 · done → done, the move onto T-P6-458 (head aa9e1886a, base 22730e3c7)
- **Did:** read the range-diff from b341fd333 whole. The change of the rule is the same; what differs is generated: both hashes in `judge-built.ts`, the hashes of the program texts in ten recordings, and the line of three errors (2179 to 2183). Approved. T-P6-458 makes the place of an audit failure depend on the introspection; the build step sets that for the one run and for the separate runs before the audit step asks.
- **Run by me on aa9e1886a:** my nine cases with the real Lean, with the same verdicts and the same number of Lean runs as before; `static-steps` and `guards` green.
- **Red, and not from this task:** `source-readers` (`packages/tsir/test/spread-calls.test.ts`: `packages/translate/src/same-calls.ts:170`) and `source-rows` (`tests/random-numbers.test.ts`: `packages/translate/test/random-recursive-types.test.ts`). Both rows are red on 22730e3c7 without this task.
- **By the author, still running when this was written:** `lean-scenarios.mjs --check`, the types, ten test files. `gen-judge.mjs --check` is green by his word.
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **Valid for:** aa9e1886a, and a move of it whose range-diff shows only "=", or besides that only the generated hashes and line numbers named above, with `gen-judge.mjs --check` and `lean-scenarios.mjs --check` green there.
