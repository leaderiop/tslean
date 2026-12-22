# PIPE exit report

> **Task:** T-PIPE-EXIT · **Measured:** 2026-12-22 on branch `tsl/T-PIPE-EXIT-pipe-exit`, cut from `main` `b2c623999` (this branch changes only this report, `.plan/GLOSSARY.md` and the task file) · **Author:** wf122-impl-T-PIPE-EXIT
> **Verdict: not closed (draft).** The commands listed in the task give the expected result, with one reading note (section 7), but D-12's rule L1 (one spawner) does not hold: three scripts still run the resolved `lake` outside the toolchain module, and check step 82 does not see them (section 2). Filed as **T-PIPE-12** (C07.16); this task is blocked on it. After it merges, sections 1 to 8 are measured again.

All commands ran from the worktree `../tsl-T-PIPE-EXIT` with `TMPDIR=$PWD/.tmp`, ripgrep, node 26.13.0, lean 4.34.0 and unpiped exit codes. Nothing was fixed here.

## 1. Tasks and findings

T-PIPE-01 to T-PIPE-11 are `done`, and so is T-P2-58 (delivered by T-PIPE-04). On `main` before C07.16 was filed, `node .tasks/tracker.mjs` → exit 0 and `.tasks/TRACKER.md` §5 showed C07.1 to C07.15 and C08.2 `closed`. **C07.16 is now open.** FAIL until T-PIPE-12 is `done`.

## 2. The seam (D-12, L1 to L5)

| Command | Result | |
|---|---|---|
| `node scripts/check-lean-seam.mjs` | exit 0, 2136 source files, 1 exemption (`src/`, legacy until P7) | PASS |
| `rg -n '\.elan/bin/(lake\|lean)' packages scripts spec/scripts tests -g '!packages/cli/src/lean/**'` | exit 1, no match | PASS |
| `rg -n "^import .* from ['\"]" packages/cli/src/lean \| rg -v "from ['\"](node:\|\./)"` | exit 1, no match | PASS (L2) |
| imports of `cli/src` in the tests of `drt`, `front`, `translate`, `smt`, `tsir`, other than `lean/index.ts` | one hit, a comment (`variant-cast.test.ts:209`) | PASS (L5) |

**Red proofs.** Each scratch file was written, the gate run, and the file removed; the gate then passed again.

| Rule | Scratch violation | Exit |
|---|---|---|
| L1 | `scripts/`: an elan path; `spawnSync("lake", …)` | 1, 1 |
| L2 | `packages/cli/src/lean/`: imports `@ts-lean/tsir` | 1 |
| L3 | `scripts/`: imports `lean/discovery.ts` | 1 |
| L4 | `packages/translate/src/`: imports `lean/index.ts` | 1 |
| L5 | `packages/drt/test/`: imports `cli/src/pipeline/drt-corpus.ts` | 1 |
| L5, allowed | the same file importing only `lean/index.ts` | 0 |

**L1 does not hold: FAIL.** Three scripts take the binary's path out of the module and run it:

- `scripts/run-check.mjs:642`: `run(resolveLake().path, ["build", "EffectLean"])`
- `scripts/tsl-census-e2e.mjs:55,389`: `lakeBin`, then `run(lakeBin, ["build", "--no-build", lean], workspace)`
- `scripts/dpg1-pack.mjs:77`: a command string given to `execSync`

The gate passes on them because they spawn through a wrapper or a string, and the scan that knows this shape (`LAKE_PATH_LEAK`) covers `packages/` only. With that restriction lifted in a scratch copy, the gate reports exactly these three, plus one false positive in `check-steps/52-lake-tslean-examples.mjs`. All three find lake through `resolveLake`, so none has a hard-coded path; what they skip is the port's error and timeout handling.

The T-PIPE-06 reviewer had found them, and its handoff says T-PIPE-11 was amended. No commit on any ref contains that amendment, so T-PIPE-11 closed without them.

## 3. Single extraction

- `rg -n 'extractProgram' packages/cli/src` → one line, a comment in `pipeline/extract.ts`. Since T-PIPE-07 the CLI imports the front's `extractTypeValid`, and only that file does. PASS.
- `pipeline.test.ts` "only pipeline/extract.ts imports the front's extraction …" passes (section 6).
- `node scripts/check-extract-callers.mjs` (step 85) → exit 0, 7 files allowlisted. PASS.

## 4. Probes

| Probe | Result | |
|---|---|---|
| `TSL_LAKE=/nonexistent pnpm ts-lean verify --report .tmp/x.json` | exit 2, `tried TSL_LAKE=/nonexistent (not an executable file; …)`, no report | PASS |
| `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json --out .tmp/p2.json` | exit 2, `index.ts:2:31: TSL-E001 …`, no report | PASS |
| `verify` with only a fake `lake` on `PATH`, reporting 9.9.9 | exit 2, `lean-toolchain pins 4.34.0 but … reports 9.9.9`, no report | PASS |
| T-P2-58's reproduction, `verify.test.ts` "a workspace whose lake-manifest.json pins another checkout …" | passes on real Lean, 30 s | PASS |

The version probe called `node … packages/cli/src/main.ts` directly with `env -i`, so that no real toolchain could be found.

## 5. Metrics

- **`commands/verify.ts`: 935 lines**, 630 of them report code (lines 205 to 834: the assembler, validator, summary and digest) and 305 everything else, against an expected 450. T-PIPE-04 took the file from 1229 to 741 lines; later tasks added the rest (mainly T-RUN-13 and T-P5-12). PASS.
- **Lakefile readers: 1.** Only `lean/lakefile.ts:159` reads the text of a `lakefile.toml` to parse it; the other callers use `readLakefile`. `lean/workspace.ts` also checks the header of a workspace it generated, and `pipeline/oracle-build.ts:120` tests that the file exists. PASS.
- `TSL_LAKE=/nonexistent pnpm vitest run packages/cli/test/pipeline.test.ts` → exit 0, 60 passed, 5.4 s. PASS.

## 6. Gates and test replacement

- `node scripts/lean-scenarios.mjs --check` → exit 0, 12 scenarios equal the real toolchain's answers. Check steps 81, 82 and 85, run alone → exit 0. PASS.
- `pnpm vitest run` over `pipeline`, `lean-scenarios`, `lean-audit`, `lean-toolchain`, `axiom-audit` (all in `packages/cli/test`) and `packages/drt/test/run.test.ts` → exit 0, 6 files, 247 passed. `verify.test.ts` → exit 0, 42 passed.
- `describe("ts-lean verify on a broken proof` → no match in `packages`; its cases are the `project-*` scenarios of `pipeline.test.ts`.
- `packages/drt/test/run.test.ts` imports nothing from `cli`. Its three real-oracle sections are in `cli/test/drt-gate.test.ts`.
- `axiom-audit.test.ts` runs its red gates (`debug.skipKernelTC`, `run_cmd` injection, `native_decide`, re-declared toolchain axioms) through `processToolchain`, on real Lean.
- `packages/translate/test/support/goldens.ts` (T-PIPE-10) is gone; `packages/tsir/test/goldens.test.ts` exists.

## 7. Deletion check

`rg -n 'const LAKE\b|lakePath|runTool\(|lakeSrcDir|repositoryPackage|verifyCorpus|verifyProject|function checkLean|libraryConfig|check-lean-axioms: \(\\S' packages scripts` → **four matches, not zero**, all in `packages/cli/test/lean-toolchain.test.ts`: a local variable `lakePath` (lines 71 and 74), and two strings the seam gate is tested against (354 and 391). None is the deleted code, and no source file matches. PASS on that reading, which the reviewer should accept or reject.

## 8. H-13

Resolved 2026-10-01, rejected (D-12). The revisit trigger has **not** fired: no `src/` of another package imports the module or spawns Lean (`drt/src/run.ts` spawns an oracle binary that `cli` builds), and every `package.json` is `private`, with no publish configuration.

## 9. Glossary

`.plan/GLOSSARY.md` gains **Lean toolchain seam**, **Recorded scenario**, **Type-valid extraction** and **Verify target**, in alphabetical position.

## 10. Open items

- **T-PIPE-12** (C07.16) blocks this exit.
- Step 82 is a text scan. A command held in a variable with an unrelated name, or `sh -c "lake …"`, passes it (recorded by the T-PIPE-06 reviewer). A search for the literals `lake` and `lean`, and for `sh -c` and `shell: true`, over `packages`, `scripts`, `spec/scripts` and `tests` found no such spawn.
