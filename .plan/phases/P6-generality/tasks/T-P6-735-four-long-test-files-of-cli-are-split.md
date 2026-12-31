---
id: T-P6-735
title: "Four long test files of cli become about thirteen, with the same rows"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T21:18Z
size: M
priority: critical-path
depends_on: [T-P6-720]
human_gate: null
touches:
  - "packages/cli/test/**"
  - "packages/translate/test/recorded/requests/cli/analyze-lean-replay-real.json"
  - "vitest.config.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/translate-front-free-guard.test.ts"
  - "tests/source-rows-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-735 — Four long test files of cli are split

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. ab8aa09ce4c03d8c2 (obj-O7-rev-421) builds it after T-P6-720.

## Goal
No single file decides how long the cli suite of a gate takes, and no row is lost.

## Why
The rows of one file run one after the other. In the gate of 8402a5d78 the cli suite took 574 s, and 517 s of that was one file.

| File | In a gate | Its best | Rows | Longest row | Memory at its peak |
|---|---|---|---|---|---|
| `verify-shipped-build` | 515 s | 201 s | 7 | 30 % | 2.8 GiB |
| `walled-build` | 418 s | 135 s | 22 | 32 % | 4.7 GiB |
| `lean-compiled-files` | 388 s | 168 s | 14, one shared `beforeAll` | 35 % | 2.4 GiB |
| `analyze-lean-replay` | 305 s | 95 s | 38 | | 1.35 GiB |

**Calculated gain: the cli suite goes from 574 s to 340 to 415 s**, with the five or six places that 16 GiB give these files. A gate gains that only down to its next longest suite; script-tests took 426 s there.

**The limit stays 16 GiB** (the coordinator, 2026-12-30). With 24 the suite would take about 280 s, but by measured peaks one gate would then take 18 GiB for cli, 7.9 for script-tests and 11.3 for the largest suite beside them, so 37. §9.2 lets the gates of both landing places run beside each other: two gates and the check of main, at 22.7, are about 97 of the 93 GiB of the machine.

## Scope
1. Split the four files along their rows. A shared `beforeAll` is made once for each new file; when that costs more than the split gives, the file stays whole.
2. The new files get their rows in `SPAWNING_TESTS`, and what names an old file names the new ones.
3. No row changes its name, its body or its timeout.

## Acceptance
- [x] The rows of the four files before and of the new files after, listed by vitest and compared by full name: the same set, each once, none skipped that was not
- [ ] The clock of the cli suite before and after, measured on one tree with these files not reused, beside the calculated gain. It lands only with at least half of that
- [ ] `pnpm check` exits 0

### 2026-12-30T21:18Z · obj-O7-rev-421 · todo → in-progress
- The coordinator puts it before T-P6-727. Added conditions: both clocks under the same load; how many places the memory really allowed; one more measurement with 24 GiB (one gate at a time, PROTOCOL §9.2).

### 2026-12-31T08:00Z · obj-O7-rev-421 · in-progress, the scope by the coordinator's order
- A fifth file: `proven-needs-every-step`. In it and in `verify-shipped-build` a result is shared first where the inputs are equal by content, and only what is still too large is split.
- There is no quiet window for a clock. The task is judged by processor seconds, memory peak and the number of builds and verifies, and by the clock of the first gates after it. This takes the place of the second acceptance line. The run with 24 GiB is dropped with it.

### 2026-12-31T08:23Z · obj-O7-rev-421 · in-progress → review
- Did: five long test files of cli are now thirteen, with the same rows. `verify-shipped-build` → `-build`, `-again`, `-project`; `walled-build` → itself, `-twice`, `-without`; `lean-compiled-files` → itself, `lean-compiled-refused`; `analyze-lean-replay` → itself, `-build`, `-real`; `proven-needs-every-step` → itself, `proven-needs-extraction`. The common parts lie in `packages/cli/test/support/` (`shipped-build`, `walled-runs`, `compiled-files`, `lean-replay`, `every-step`). `SPAWNING_TESTS`, the rows of `gate-rules.mjs` and the recorded requests of `analyze-lean-replay-real` name the new files.
- Rows: 93 before and 93 after, the same set by full name, each once, none skipped. Compared by what ran (JSON reporter), since `vitest list` counts an `it.each` once. A comparison by line shows that only imports, helpers and set-up changed.
- Measured, each file alone, processor seconds / peak in GiB (old on b0e0b1f08, new on e27eaf7af, load 19 to 103):

| File before | Before | After, by file |
|---|---|---|
| `proven-needs-every-step` | 331 / 2.5 | 173, 152 / 2.6, 2.7 |
| `verify-shipped-build` | 295 / 2.9 | 78, 103, 96 / 2.8, 2.7, 2.6 |
| `walled-build` | 131 / 4.9 | 43, 54, 77 / 0.6, 2.6, 4.9 |
| `lean-compiled-files` | 269 / 2.6 | 178, 70 / 2.5, 1.7 |
| `analyze-lean-replay` | 230 / 2.0 | 48, 59, 68 / 1.3, 0.6, 1.4 |

- Together 1,256 s before and 1,199 s after, which is within the spread of one run: the split saves no work. It lets the longest file be 178 s of processor time instead of 331. The heavy Lean runs are the same in number. `lean-compiled-files` has two `lake build` and six modules more, its set-up being made twice.
- Sharing, looked for first as ordered, and left out: of the four `Introspect.lean` runs of the `--lake-root` row only the last two have equal inputs (about 11 s of 596), and that row tests whether files lying beside them are believed. No two verifies of `proven-needs-every-step` have the same program and proofs.
- Acceptance: the types of the tests 0; the thirteen files green with records; `check-gate-readers --any` 0; the tests that name the gate table 0; gate parts static-steps, source-readers, guards, source-rows, documents, test-lists, gate-readers 0. Not run: `pnpm check` (the sentinel, PROTOCOL §9.2).
- Tree: commits ef16ae1dc, bbc21733a, 5af79099b on 1f2117061
- Baseline-only: no
- Probes: none (D-21); no row is new
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry
- Deviations: 1. A fifth file, and the measure without a clock: by the coordinator, entry of 08:00Z.
- Open: the clock of the cli suite, from the first gates after the landing. `proven-needs-extraction` and `walled-build-twice` get no key for their record ("looks behind mounts at a file whose place here is not known"), so they run in every check; the files they come from lost it for the same reason.
- Next: whoever changes `import Lean` in `walled-build.test.ts` (obj-O7) or lands second takes that one line over.

### 2026-12-31T08:56Z · obj-O1-rev-430 · review → done (head 940d84d6b)
- **Did:** compared the five files before with the thirteen after. The lines with `it` and `it.each` are the same set, and no line of a row changed: only imports, `export`, helpers and set-up did. Each new file removes its own folders and its changed environment. Lists that the helpers keep hold paths and reports that are only read, so files that share a worker do not disturb each other.
- **Acceptance:** row 1. Row 2 (the clock) stays open: by the coordinator's order the measure is processor time, peak and number of builds, and the clock is read from the first gates after the landing.
- **Tree:** 940d84d6b joined in my own worktree with main of 09:28 on 2026-12-31 (T-P6-757, T-P6-758, T-P6-740, T-P6-741, T-P6-770 on it), without a conflict. T-P6-757 had changed one of the five files.
- **Commands, there, one file at a time, all green:** walled-build 19, -twice 1, -without 2, proven-needs-every-step 6, proven-needs-extraction 6, verify-shipped-build 3, -again 2, -project 2, lean-compiled-files 4, lean-compiled-refused 10, analyze-lean-replay 18, -build 12, -real 8: 93 together. `check-test-types` 0. Static steps: the partial run passed.
- **By the author, not repeated by me:** the table of processor seconds and peaks, the comparison of the rows by what ran, seven gate parts.
- **Not run by me:** whole suites: in the gate. `affected`.
- **For the landing: a conflict with T-P6-769** (9691a9b19) in `walled-build.test.ts`, since the changed row moved. Whoever lands second keeps this version of the file and writes `import Lean.Elab.Command` for `import Lean` in two places: `walled-build.test.ts` line 212 (`const shell`) and `walled-build-without.test.ts` line 23 (`P.lean`). I checked that T-P6-769 changes no other line of the five files.
- **Limits:** the split saves no work; it makes the longest file shorter.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** a move where range-diff shows only "=", and the two lines above.

### 2026-12-31T09:46Z · obj-O7-rev-421 · note, the first gate
- The cli suite in the gate of the landing (4f19c0d3e, landing place 2): 662 s, 2,158 s of processor time, at most 9 of 16 GiB; 104 of its 120 files reused, 16 run. The two suites before it there, whole and without the split, took 1,725 and 2,138 s. **That is no comparison**: far more was reused, and the load was another. The clock of a whole suite with the split is still open; it has to come from a gate that reuses little.
- The longest file is no longer the suite: under load `lean-compiled-files` 406 s, `proven-needs-every-step` 337, `proven-needs-extraction` 303, `verify-shipped-project` 266, and the other eight 82 to 183 s.
