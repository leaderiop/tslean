---
id: T-P6-688
title: "A verify that finds something unproved asks Lean once, and the longest cli tests repeat less"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T03:20Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/lookalikes.ts"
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
The ten longest files of the cli suite take less than 900 test seconds together. They took 3,482 of 6,716 in the landing of 04:00 on 2026-12-30. No row proves less.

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
2. **Names that look alike** cost 2.3 s in each Lean run. The same answer with less work, held by the rows of `lookalikes` and `verdict`.
3. **`proven-needs-every-step`**: the rows with one program share its project and workspace, so that Lake keeps the generated library. The proofs are built and judged for each row. A row that hides a wrong build of the generated library is not possible: the first row builds it, and the audit reads it in each.
4. Then measure the ten files again, and say what is left. 900 s may need more than this: the start of Lean and the replay of `TsLean` stay in each run.

## Acceptance criteria
- [ ] For an axiom and a `sorry`, in the generated library and in the proof library: one Lean run, and the same evidence as the separate runs — `verdict.test.ts`
- [ ] For each other kind of finding: the separate runs — `verdict.test.ts`
- [ ] The judge compiled and as text says the same; `node scripts/gen-judge.mjs --check` → 0; the recorded scenarios are made again
- [ ] Seconds before and after, for `proven-needs-every-step` and for the ten files in a landing
- [ ] A reviewer who looks at soundness
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
