---
id: T-P6-513
title: 'A result rests only on compiled files that this run made: a project that ships them in the folder of the generated workspace proves `double 2 = 6` of `n * 2`'
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2026-12-28T14:06Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/lakefile.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/workspace.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "vitest.config.ts"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "spec/changes/CCR-EL-510.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-510
---

# T-P6-513 — A result rests only on compiled files that this run made

> **Filed 2026-12-28T13:39Z under PROTOCOL §16** (O1) by obj-O1, on the coordinator's order. An edge of T-P6-316.

## Goal
A compiled file that came with a project never stands for a source of that project, neither for the generated library nor for the proof library.

## Why
On main at 87e5b9e52, with the real command: `export function double(n: number): number { return n * 2 }` and the theorem `double 2 = 6`. A clean run refuses it. The project then brings `workspace/` beside the report, with an `Index.olean` that was compiled from `n * 3` and the `Index.trace` of the true program: Lake takes the module for built, `P.t` is PROVEN, the audit is clean, the verdict is `pass`. No code of the project runs for it. The replay through the kernel does not help: what is wrong is the definition, not a proof.

## Instructions
1. What Lake made in the generated workspace is of this run. Never delete a file of the user: a link, or a name that is not on our fixed list, makes the run fail and names it.
2. At `--lake-root` the compiled files are the user's and stay: T-P6-515 builds from the sources in a folder of its own. Until then the report names the packages that were compiled before the run (the coordinator's decision of 2026-12-28).
4. Measure the second run before and after; do not soften the rule for it.

## Acceptance criteria
- [x] A row by the real command for each program that was false on main, red before — for `--project`: `verify-shipped-build.test.ts`, first row (without the repair it is red: mutant `never-emptied`). The two at `--lake-root` stay false; their rows are criteria of T-P6-515
- [x] Rows: a link, a foreign file and Lake's files without our lakefile are refused by name, and nothing is removed — `pipeline.test.ts`, "emptyWorkspace"
- [x] A row: a proof folder inside the workspace is refused
- [x] The time of a first and of a second run, before and after
- [x] The docs and EL-COMP-013 say that the workspace is made anew
- [x] Rows, two runs in a row, both pass: `--project` alone, `--project` with a proof library, `--lake-root` in a new project. The manifest that a run removes and Lake makes again is not taken for a file that was changed after the generated library was built — `verify-shipped-build.test.ts`, each of the three rows with `verify` runs it twice; mutant `manifest-late` for the order
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T14:13Z · obj-O1 · claimed → review
- Did: `emptyWorkspace` and `foreignEntry` (`packages/cli/src/lean/workspace.ts`): before each build of the generated workspace, `verify --project` removes `.lake/` and `lake-manifest.json`, so every compiled file there, the manifest and any override are of this run. Refused by name, with nothing removed: a name that neither `verify` nor Lake puts there, a link in the place of a generated file or folder or anywhere in `.lake/`, Lake's files without our lakefile, the workspace itself as a link, and a `--proof-dir` inside the workspace. For `--lake-root`, `compiledPackages` (`lakefile.ts`) asks Lake for the folders of the compiled modules before anything is built there; the packages that have some are named in `project.compiledBefore` and on the terminal.
- Why the workspace keeps its documented name and is not a fresh folder for each run: `--workspace` and `workspace/` beside the report are documented and read after the run (the census scripts give their own).
- Why only Lake's two entries are removed: the files in `tsir/` and `<Root>/` have a rule by content already (EL-COMP-013 §1.1: only a file that has the form of ours is replaced or removed, any other refuses the write). A rule by name alone, my first version, would have deleted a `tsir/notes.json` of the user.
- False before, real command, main at 87e5b9e52:
  1. `--project`: `double 2 = 6` PROVEN of `n * 2`, verdict `pass`, by a shipped `Index.olean` of `n * 3`. Now refused as in a clean run.
  2. `--lake-root`: the source says `def MyP.claim : Prop := 1 = 2`; `MyP.t : MyP.claim` PROVEN by a shipped compiled file made from `:= True`. **Still false**; the report now names the package. T-P6-515.
  3. The same with `D.claim` in a package required by path. **Still false**, named; T-P6-515.
- Tried and not false on main: a forged proof in the proof library or in a required package (the kernel rejects it on replay).
- Programs lost: a second run in the same workspace with another `--namespace` is refused (it names the tree of the first); so is a workspace with a file of the user in it at the top. No program of the corpus changes; recordings changed: 0 (none uses `--lake-root`).
- Not covered here, on purpose: code of the proof library that runs during its build and writes into the workspace afterwards (T-P6-472); a package that asks for a ready build of its release, and Lake's artifact cache, at `--lake-root` (T-P6-515).
- Acceptance: `npx vitest run --maxWorkers=2` on `verify-shipped-build`, `pipeline`, `verify-project`, `verify-interrupt`, `library-takes-no-part`, `run-check`, `load-flakes`, `stryker-lean-skip`, `front-hygiene`, `lean-toolchain`, `blocking-calls-guard`, `gates-on-the-repository`: exit 0, 12 files, 1036 tests. `npx tsc -p packages/tsconfig.json`: exit 0. `node scripts/check-plan.mjs --check-trackers`: exit 0.
- Time (one small project with a proof library, load falling from about 50 to 16, processor time in brackets): before, first run 11.4 (12.7) and 10.0 (11.2) s, second run 11.2 (11.9) and 9.1 (10.0) s; after, first run 10.7 (12.1) and 12.5 (14.1) s, second run 9.9 (11.1) and 11.7 (13.3) s. The difference is smaller than that between two equal runs. A large project pays the build of its generated modules and proofs in each run; that is not measured.
- Tree: base commit f09735aa0
- Baseline-only: no
- Probes: `node scripts/hand-mutants.mjs`: 21 mutants, 21 killed, 0 survived, 0 errors
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: the first version of `emptyWorkspace` ran before the extraction; the row "a refused project … nothing is written" found it. It runs before the build now.
- Changed after the first review (the text above describes 52323d5a0):
  - The workspace is emptied once in each run, after the extraction, no longer before each build: T-P6-448 builds a second time in one run. So no code of the project may run before the last build of the generated library: T-P6-448 builds the proof library only after it (25e2fe563, its `break` in the loop over `target.builds` must stay when the two are merged). Code of the proof library that writes there during its own build stays open until T-P6-472.
  - At `--lake-root` each theorem of such a run has the assumption `b:compiled-before`: in its row, the counts, the terminal, the digest (`onCompiledBefore`) and the claims report. Verdict and exit code stay as for the other named assumptions.
  - Found by a868d9042a7000864: a folder with a name of `Object.prototype` was let through instead of refused; the search for compiled files followed links without end. Both repaired, with rows.
  - The first `verify --lake-root` of a new project passes: `lake env`, which gives the module folders, writes a missing manifest, and it is asked before the files are first recorded. The check still looks at that file (found on main by a868d9042a7000864).
  - Results: 21 files, 1364 tests, exit 0; after the rows of two runs, the 8 files they concern again: 931 tests, exit 0; `tsc` exit 0; 31 mutants, 31 killed, 0 survived, 0 errors. All on base f09735aa0. After the move onto 9e79aae90 (T-P6-493 and others landed; no conflict in code) `tsc` and the 21 files ran again: 1367 tests, exit 0; the mutants were not run again.
- Owed before `done`: the second run on tempo and on qadi, before and after.
- Open: T-P6-515. The second run builds the generated library and the proofs again; TsLean in `--root` stays built.
- Next: T-P6-472 on top of this.

### 2026-12-28T15:31Z · obj-O1-rev-430 · review → done
- Did: independent review of 9da55b087 on main 9e79aae90: sources, spec, docs and tests read. Against 12a43972c, which was read before, sources, spec and docs differ only by `compiledBefore ??=` and the comment on the order.
- Acceptance: the test runs and the mutants are the author's (21 files, 1367 tests, exit 0, on the staged tree of this head; 31 of 31 mutants killed on f09735aa0, not run again on this head). `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 94f4098bb42c107605a0c476501ebc207e04ea66
- Baseline-only: no
- Probes, by the reviewer, `verify --lake-root` on 9da55b087:
  - A new project without a manifest: verdict pass, 1 PROVEN, no `b:compiled-before`. The same project failed on 02ac577a6.
  - The same project again: verdict pass, the theorem rests on `b:compiled-before`, the terminal says NOT CHECKED AGAINST THE SOURCES.
  - A project that holds a compiled file of a generated module with another content, below no declared library, and a theorem that is true only of that file: the build fails, 0 theorems, verdict fail.
  - On 54cd030e7: a declared library with the name of a generated module and another content is refused by Lake, in the first and in the second run.
- The time that was owed, measured by the author, two runs in one workspace, before = 9e79aae90, after = 9da55b087. Wall time in s, in brackets user + system processor time; one measurement each, load 50 to 66:

| | first run | second run |
|---|---|---|
| tempo before | 76.9 (86.6 + 65.7) | 37.6 (30.0 + 4.7) |
| tempo after | 61.6 (83.8 + 44.7) | 62.4 (84.6 + 55.5) |
| qadi core before | 52.3 (83.7 + 40.3) | 35.0 (29.5 + 5.9) |
| qadi core after | 68.1 (87.0 + 44.0) | 77.7 (86.6 + 46.5) |

  A second run costs about what a first one costs: 1.7 and 2.2 times the wall time of before, about 4 times the processor time. This is the price of the rule, since what an earlier run left is what nobody checked. T-P6-517 brings it back. The reports of the second runs are the same before and after (the author's comparison). qadi core was measured without a proof library.
- Regenerated artifacts: none by the reviewer
- Flakes: none
- Deviations: the reviewer ran no test file and no mutant, and did not repeat the measurement.
- Open: T-P6-515 (at `--lake-root` a false result is still possible, and named), T-P6-472, T-P6-517.
- Next: the gate, by the author.

### 2026-12-28T16:29Z · obj-O1 · out of the joint gate, repaired
- Did: `packages/cli/test/verify-shipped-build.test.ts` starts processes and was not in `SPAWNING_TESTS` of `vitest.config.ts`; rule (d) of `tests/vitest-projects.test.ts` was red in the joint gate. The line is added. Everything else is the approved text, moved onto main 5267ad588 (`git range-diff`: both commits equal).
- Results on the moved tree with this line: `tests/vitest-projects.test.ts`, `verify-shipped-build`, `pipeline`, `claims`, `lean-toolchain`, `front-hygiene`, `run-check`, `load-flakes`, `stryker-lean-skip`, `blocking-calls-guard`, `gates-on-the-repository`: 11 files, 1187 tests, exit 0. `npx tsc -p packages/tsconfig.json`: exit 0. `node scripts/check-gate-readers.mjs --any`: exit 0.
- Next: a look at this head by the reviewer, then the gate.

### 2026-12-28T16:30Z · obj-O1-rev-430 · done → done (head b2271a012, on main c6895a32f)
- Did: read the repaired head. `git range-diff 9e79aae90..01066c74f c6895a32f..b2271a012` shows the two approved commits as "="; the third only adds the line to `SPAWNING_TESTS` and the entry above.
- Tree: b410c288a8de76cd918d9d78d3c15f59809d892f
- Acceptance, by the reviewer on this head: `tests/vitest-projects.test.ts` → 9 passed. The other runs are the author's, in the entry above. `pnpm check`: deferred to the sentinel (§9.2).
- Flakes: none
- Next: the gate, by the author.
