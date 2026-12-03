# Audit of the done mutation areas (T-P2-107, D-15)

> **Task:** T-P2-107 · **Decision:** [D-15](../../../.tasks/decisions/D-15-mutation-ledger.md) ("Areas": a done area is audited by recomputing its full-denominator score) · **Date:** 2026-12-03 · **Main at audit:** 029d446c

Every mutation area accepted before D-15 cited Stryker's standard score. Some of those runs reused incremental results across commits, and some ran under `ignoreStatic`. This table recomputes each area's **strict full-denominator** score from the report its reviewer cited. It also records whether that report can still be checked against its commit, and it names a follow-up task for every area that is below 80, unverifiable, or resting on reused results.

## Formula

The formula is D-15 Decision 8 and 9 as T-P2-95 Instruction 1 states it. T-P2-95's `fullDenominatorScore` has not landed, so the score is computed here by hand.

- **strict** = (Killed + Timeouts with `statusReason` "Hit limit reached") / every mutant of the area.
- Ignored (static), Survived, NoCoverage, RuntimeError, CompileError, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants all count as undetected.
- No time-based Timeout is confirmed yet: T-P2-98 does not exist.
- No equivalent is registered yet: T-P2-109 does not exist. So no handoff-only equivalent adjusts a score.
- **standard** = (Killed + Timeout) / (Killed + Timeout + Survived + NoCoverage). This is Stryker's score.
- When the handoff does not record the Timeout split and the report is gone, the strict score is given as a range. The low end counts every Timeout as time-based, the high end every Timeout as Hit-limit. The low end decides.

**Source verification.** A report is verified when all three of these hold at the commit its run was made at:

- every `files[*].source` is byte-equal to `git show <commit>:<path>`;
- every `testFiles[*].source` is byte-equal to `git show <commit>:<path>`;
- the report's mutant keys (mutator, location, replacement) equal a fresh `@stryker-mutator/instrumenter` 10.1.1 enumeration of the same files at that commit. This proves that no mutant is missing.

A report that no longer exists on this machine is **unverifiable**. The reports were gitignored files in task worktrees that were removed after landing. D-15 Decision 6 says that local copies are never the authority. The two reports that survive were found as copies in the reviewers' scratch directories.

## Table

| Area | Task | Report its reviewer cited (path, commit) | Source verification | Counts: K / T (hit · time) / S / NC / I / RE = total | Standard | Strict full-denominator | Reuse | Verdict | Follow-up |
|---|---|---|---|---|---|---|---|---|---|
| tsir (whole package) | T-P2-63 | `.reports/tmp/stryker/tsir/mutation.json` in the reviewer's worktree, sha256 215548b1…6826. Run on the tree rebased onto d3fa4486, after b85bba8a. | **unverifiable**: report gone (worktree removed) | 6642 / 22 (split not recorded) / 673 / 263 / 0 / 164 = 7764 | 87.68 | **85.55 – 85.83** | none (non-incremental full run) | ≥ 80, unverifiable | **T-P2-111** |
| `type-decls.ts` (first translate file) | T-P2-65 | Reviewer's re-run from the branch at 5ea44c76. The implementer's copy `.tmp/p2-65/type-decls-mutation.json` is at 022a1f48. Same counts. | **unverifiable**: both reports gone | 224 / 0 / 39 / 12 / 0 / 0 = 275 | 81.45 | **81.45** | none | ≥ 80, unverifiable | **T-P2-112** |
| `model-run.ts` | T-P2-71 | Reviewer's clean run at b51daa81, `.reports/tmp/stryker/translate/mutation.json` in `../tsl-T-P2-71-rev` | **unverifiable**: report gone | 2394 / 2 (2 · 0) / 225 / 21 / 35 / 0 = 2677 | 90.69 | **89.50** | none (the reviewer's run is cold; the implementer's incremental run was superseded) | ≥ 80, unverifiable | **T-P2-113** |
| `expr.ts` slices `331-345` and `1218-1241` (re-scoped) | T-P2-72 (merged under its old acceptance) | Reviewer's cold runs at head c8e281b8 (base 4bf9ce37), `.tmp/rev3-*.json` in the reviewer's worktree | **unverifiable**: reports gone | slice 1: 36 / 0 / 0 / 0 / 0 / 0 = 36; slice 2: 25 / 0 / 0 / 0 / 0 / 0 = 25 | 100.00 / 100.00 | **100.00 / 100.00** | none (cold) | ≥ 80, unverifiable | **T-P2-84** (s02 holds slice 1, the `null` arm 331-345); **T-P2-88** (s06 holds the `writesLocal` part of slice 2, 1218-1220 at c8e281b8, line 1233 on main: 12 of its 25 mutants); **T-P2-89** (s07 holds the `thunkList` part of slice 2, 1227-1234 at c8e281b8, lines 1242-1249 on main: the other 13). All three exist, are todo, depend on T-P2-72 and T-P2-95, and are accepted on a cold strict D-15 run, so none was filed. |
| convert: `convert.ts`, `codec.ts`, `adapters/json.ts` | T-P2-73 | Reviewer's non-incremental run at **1098f9d8**. Copy `mutation-rev.json`, sha256 e5d99c8a…10cd1f9. | **verified**: 3/3 sources and 101/101 test files byte-equal at 1098f9d8; 1666 mutant keys = 1666 enumerated, 0 missing, 0 extra | 1555 / 22 (16 · 6) / 45 / 10 / 34 / 0 = 1666 | 96.63 | **94.30** (1571/1666) | none (cold; counts differ from the implementer's incremental run) | ≥ 80, verified | none needed |
| stmt: `stmt.ts`, `funs.ts`, `loops.ts`, `backward-mode.ts` | T-P2-74 (merged under its old acceptance) | Reviewer's fresh run at **fef7b52e**. Copy `reviewer-mutation.json`, sha256 898b7ced…dd74ddb5. | **verified**: 4/4 sources and 115/115 test files byte-equal at fef7b52e; 2515 mutant keys = 2515 enumerated, 0 missing, 0 extra | 2178 / 38 (6 · 32) / 204 / 59 / 36 / 0 = 2515 | 89.39 | **86.84** (2184/2515) | none in the cited run. The implementer's area2 run reused 1,920 of 2,515 results across commits (D-15 Findings); the reviewer did not cite it. | ≥ 80, verified | none needed |
| names: `sourcemap.ts`, `names.ts`, `lean-names.ts`, `scoped-names.ts`, `lean-tokens.ts`, `leandoc.ts` | T-P2-75 (merged under its old acceptance) | Reviewer's non-incremental run at 25c13660, `.tmp/rev-mutation.json` in the reviewer's worktree | **unverifiable**: report gone | 1204 / 35 (split not recorded) / 47 / 8 / 280 / 0 = 1574 | 95.75 | **76.49 – 78.72** | none in the cited run (the implementer's final run reused 1,235 of 1,574) | **below 80**, unverifiable | **T-P2-114** |
| emit: `print.ts`, `program.ts`, `facade.ts`, `translation.ts`, `types.ts`, `oracle.ts`, `externals.ts`, `shapes.ts`, `unions.ts`, `refusal.ts`, `library-args.ts` | T-P2-76 (merged under its old acceptance) | Implementer's re-measure on the tree rebased onto feecd8a7 (9b889867), `.reports/tmp/stryker/translate/mutation.json` in its worktree. The reviewer checked the report itself. | **unverifiable**: report gone. The reviewer had found the sources byte-equal and the enumeration complete (2635). | 2305 / 41 (27 · 14) / 109 / 2 / 178 / 0 = 2635 | 95.48 | **88.50** (2332/2635) | **reused**: 2,268 of 2,635 results across commits (c5104ea2 → feecd8a7), with in-scope `src` changes in `externals.ts` and `unions.ts`. D-15 Decision 7 does not allow this. | ≥ 80, rests on reused results | **T-P2-115** |

Column key: K Killed, T Timeout (Hit-limit · time-based), S Survived, NC NoCoverage, I Ignored (static, `ignoreStatic`), RE RuntimeError.

### Per file, verified reports

The audited unit is the area. Per-file figures are given for the next attestation. They are not a claim.

T-P2-73 (1098f9d8):

| File | Mutants | K | T (hit / time) | S | NC | I | Standard | Strict |
|---|---|---|---|---|---|---|---|---|
| `adapters/json.ts` | 100 | 75 | 0 / 0 | 1 | 1 | 23 | 97.40 | 75.00 |
| `codec.ts` | 528 | 490 | 12 / 0 | 17 | 2 | 7 | 96.35 | 95.08 |
| `convert.ts` | 1038 | 990 | 4 / 6 | 27 | 7 | 4 | 96.71 | 95.76 |

T-P2-74 (fef7b52e):

| File | Mutants | K | T (hit / time) | S | NC | I | Standard | Strict |
|---|---|---|---|---|---|---|---|---|
| `backward-mode.ts` | 336 | 304 | 2 / 0 | 10 | 4 | 16 | 95.63 | 91.07 |
| `funs.ts` | 748 | 624 | 3 / 21 | 79 | 16 | 5 | 87.21 | 83.82 |
| `stmt.ts` | 1333 | 1152 | 1 / 11 | 115 | 39 | 15 | 88.32 | 86.50 |
| `loops.ts` | 98 | 98 | 0 / 0 | 0 | 0 | 0 | 100.00 | 100.00 |

## Notes

- **Instruction 2 (T-P2-72/74/75/76).** All four were `done` when this task was claimed (5fbbc054), so all four are audited here and none is pending.
  - T-P2-72's and T-P2-76's reviewers each recorded that no D-15 amendment had been delivered, so both merged under their old acceptance.
  - T-P2-74's and T-P2-75's task files carry no amendment either.
- **Hybrid false kills.** The verified scores (T-P2-73, T-P2-74) come from iterate-profile runs (`ignoreStatic`). D-15 Decision 8 Phase C (hybrid re-confirmation with full activation) has not been applied: the audit profile T-P2-100 does not exist. Those Killed counts can still fall under Phase C. That re-confirmation belongs to the package attestation (T-P2-69), not to this audit.
- **`adapters/json.ts`.** Its strict per-file score is 75.00: 23 of its 100 mutants are only-static. The convert area as a whole is 94.30, so no area follow-up is needed. The file's static mutants are measured by audit Phase B (T-P2-99, T-P2-100) in the translate attestation.
- **Equivalents.** T-P2-73 (55), T-P2-74 (18), T-P2-75 (62) and T-P2-76 (27) list handoff-only equivalents. None adjusts a score here (D-15 Decision 10).
- **Scripts.** The recomputation and verification scripts were one-off scratch scripts and are not committed. Each check above can be reproduced:
  - counts: read every `files[*].mutants[*].status` and `statusReason` of the report;
  - sources: compare each `files[*].source` and `testFiles[*].source` with `git show <commit>:<path>`;
  - enumeration: run `new Instrumenter(logger).instrument([{ name, content: git show <commit>:<path>, mutate: true }], { plugins: null, ignorers: [], excludedMutations: [] })`, add 1 to the instrumenter's 0-based line and column, and compare the keys.
