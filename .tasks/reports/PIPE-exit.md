# PIPE exit report

> **Task:** T-PIPE-EXIT · **Measured:** 2026-12-22 on branch `tsl/T-PIPE-EXIT-pipe-exit`, rebased onto `main` `a3f36ebc2` (this branch changes only this report, `.plan/GLOSSARY.md` and the task file) · **Author:** wf126-impl-T-PIPE-EXIT (first draft: wf122-impl-T-PIPE-EXIT)
> **Verdict: every check of Instructions step 2 passes**, one of them on a reading the reviewer should accept or reject: the deletion pattern still matches five lines of one test file (section 7). The full `pnpm check` is the reviewer's (PROTOCOL §9 step 5).

A first measurement on 2026-12-22 found that D-12's rule L1 did not hold, and the task was blocked on **T-PIPE-12** (C07.16). That task is merged, and every number below was measured again after it.

All commands ran from the worktree `../tsl-T-PIPE-EXIT` with `TMPDIR=$PWD/.tmp`, ripgrep, node 26.13.0, lean 4.34.0 and unpiped exit codes. Nothing was fixed here.

## 1. Tasks and findings

- T-PIPE-01 to T-PIPE-12 are `done`, and so is T-P2-58 (delivered by T-PIPE-04).
- `node .tasks/tracker.mjs` → exit 0 (264 tasks, 273 findings, 22 decisions), with no H-13 warning; `node scripts/check-plan.mjs` → exit 0 (768 tasks).
- `.tasks/TRACKER.md` §5 shows C07.1 to C07.16 and C08.2 `closed`. PASS.

## 2. The seam (D-12, L1 to L5)

| Command | Result | |
|---|---|---|
| `node scripts/check-lean-seam.mjs` | exit 0, 2147 source files, 1 exemption (`src/`, legacy until P7) | PASS |
| `rg -n '\.elan/bin/(lake\|lean)' packages scripts spec/scripts tests -g '!packages/cli/src/lean/**'` | exit 1, no match | PASS (L1) |
| `rg -n 'resolveLake\([^)]*\)\s*\.\s*path\|lakeBin' scripts spec/scripts tests -g '!scripts/check-lean-seam.mjs'` (T-PIPE-12) | exit 1, no match | PASS (L1) |
| `rg -n "^import .* from ['\"]" packages/cli/src/lean \| rg -v "from ['\"](node:\|\./)"` | exit 1, no match (40 imports read) | PASS (L2) |
| imports of `cli/src` in the tests of `drt`, `front`, `translate`, `smt`, `tsir`, other than `lean/index.ts` | none; the other hits of `cli/src` are comments and path strings | PASS (L5) |

**Red proofs.** Each scratch file was written, the gate run, and the file removed; the gate then passed again.

| Rule | Scratch violation | Exit |
|---|---|---|
| L1 | `scripts/`: an elan path; `spawnSync("lake", …)` | 1, 1 |
| L1 | `scripts/`: `resolveLake().path` given to a wrapper, held in `lakeBin`, and put in a command string | 1, 1, 1 |
| L1 | the copy from before T-PIPE-12 of `run-check.mjs`, `tsl-census-e2e.mjs`, `dpg1-pack.mjs`, one at a time | 1, 1, 1 |
| L2 | `packages/cli/src/lean/`: imports `@ts-lean/tsir` | 1 |
| L3 | `scripts/`: imports `lean/discovery.ts` | 1 |
| L4 | `packages/translate/src/`: imports `lean/index.ts` | 1 |
| L5 | `packages/drt/test/`: imports `cli/src/pipeline/drt-corpus.ts` | 1 |
| L5, allowed | the same file importing only `lean/index.ts` | 0 |

## 3. Single extraction

- `rg -n 'extractProgram' packages/cli/src` → one line, a comment in `pipeline/extract.ts`. Since T-PIPE-07 the CLI imports the front's `extractTypeValid`, and only that file does. PASS.
- `pipeline.test.ts` "only pipeline/extract.ts imports the front's extraction …" passes (section 6).
- `node scripts/check-extract-callers.mjs` (step 85) → exit 0, 7 files allowlisted, 1515 scanned. PASS.

## 4. Probes

| Probe | Result | |
|---|---|---|
| `TSL_LAKE=/nonexistent pnpm ts-lean verify --report .tmp/x.json` | exit 2, `tried TSL_LAKE=/nonexistent (not an executable file; …)`, no report | PASS |
| `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json --out .tmp/p2.json` | exit 2, `index.ts:2:31: TSL-E001 …`, no report | PASS |
| `verify` with only a fake `lake` on `PATH`, reporting 9.9.9 | exit 2, `lean-toolchain pins 4.34.0 but … reports 9.9.9`, no report | PASS |
| T-P2-58's reproduction, `verify.test.ts` "a workspace whose lake-manifest.json pins another checkout …" | passes on real Lean, 14 s | PASS |

The version probe called `node … packages/cli/src/main.ts` directly with `env -i`, so that no real toolchain could be found.

## 5. Metrics

- **`commands/verify.ts`: 952 lines**, 647 of them report code (lines 205 to 851: the assembler, validator, summary and digest) and 305 everything else, against an expected 450. T-PIPE-04 took the file from 1229 to 741 lines; later tasks added the rest (mainly T-RUN-13, T-P5-12 and T-P6-78). PASS.
- **Lakefile readers: 1.** Only `lean/lakefile.ts:159` reads the text of a `lakefile.toml` to parse it; the other callers use `readLakefile`. `lean/workspace.ts` also checks the header of a workspace it generated, and `pipeline/oracle-build.ts:120` tests that the file exists. PASS.
- `TSL_LAKE=/nonexistent pnpm vitest run packages/cli/test/pipeline.test.ts` → exit 0, 60 passed, 6.3 s. PASS.
- D-07 also expects that, without Lean, only the real-Lean tests fail, each with the `LeanToolchainMissing` message (not part of this task's step 2). With `TSL_LAKE=/nonexistent`, `lean-audit`, `lean-toolchain`, `lean-scenarios` and drt's `run` pass; `axiom-audit` fails at load and 9 of 42 tests of `verify.test.ts` fail. All name the missing toolchain except one: "an ill-typed project is refused …" fails on an empty stdout, because `verify` checks the toolchain before it extracts. **Met except for that one message**; no exit check depends on it.

## 6. Gates and test replacement

- `node scripts/lean-scenarios.mjs --check` → exit 0, 12 scenarios equal the real toolchain's answers. Check steps 81, 82 and 85, run alone (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`) → exit 0. PASS.
- `pnpm vitest run` over `pipeline`, `lean-scenarios`, `lean-audit`, `lean-toolchain`, `axiom-audit` (all in `packages/cli/test`) and `packages/drt/test/run.test.ts` → exit 0, 6 files, 249 passed. `verify.test.ts` → exit 0, 42 passed.
- `describe("ts-lean verify on a broken proof` → no match in `packages`; its cases are the `project-*` scenarios of `pipeline.test.ts`.
- `packages/drt/test/run.test.ts` imports nothing from `cli`. Its three real-oracle sections are in `cli/test/drt-gate.test.ts`.
- `axiom-audit.test.ts` runs its red gates (`debug.skipKernelTC`, `run_cmd` injection, `native_decide`, re-declared toolchain axioms) through `processToolchain`, on real Lean.
- `packages/translate/test/support/goldens.ts` (T-PIPE-10) is gone; `packages/tsir/test/goldens.test.ts` exists.

## 7. Deletion check

`rg -n 'const LAKE\b|lakePath|runTool\(|lakeSrcDir|repositoryPackage|verifyCorpus|verifyProject|function checkLean|libraryConfig|check-lean-axioms: \(\\S' packages scripts` → **five matches, not zero**, all in `packages/cli/test/lean-toolchain.test.ts`: a local variable `lakePath` (lines 71 and 74), and three strings the seam gate is tested against (354, 391 and 412). None is the deleted code, and no source file matches. PASS on that reading, which the reviewer should accept or reject.

## 8. H-13

Resolved 2026-10-01, rejected (D-12). The revisit trigger has **not** fired: no `src/` of another package imports the module or spawns Lean (`drt/src/run.ts` spawns an oracle binary that `cli` builds), and every `package.json` is `private`, with no publish configuration.

## 9. Glossary

`.plan/GLOSSARY.md` gains **Lean toolchain seam**, **Recorded scenario**, **Type-valid extraction** and **Verify target**, in alphabetical position.

## 10. Open items

- None blocks this exit.
- Step 82 is a text scan. A command held in a variable with an unrelated name, or `sh -c "lake …"`, passes it (recorded by the T-PIPE-06 reviewer). A search for the literals `lake` and `lean`, and for `sh -c` and `shell: true`, over `packages`, `scripts`, `spec/scripts` and `tests` found no such spawn (repeated on this tree).
