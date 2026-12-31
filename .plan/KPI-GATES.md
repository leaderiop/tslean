# KPI gates per phase

> **Doc ID:** TSL-PLAN-GATES · **Version:** 1.0 · **Date:** 2026-09-26 · KPI definitions and baselines: [.research/09-kpis.md](../.research/09-kpis.md) · Evidence: [EVIDENCE-LOG](../.research/evidence/EVIDENCE-LOG.md)

A phase exit task (`T-<phase>-EXIT`) measures every row of its gate, writes the values into `reports/<phase>-exit.md` with the command and commit SHA, and **fails the exit** if a **hard** row misses. A missed **soft** row is recorded with a remediation task.

A row that reads the nightly differential report (TSL-S3) also names its age: `node scripts/fetch-nightly-report.mjs --check-age`. At a phase exit and at a release it must exit 0, so the report is at most 7 days old. No daily check runs it, because it turns red by time alone.

## Baseline (M0), re-measured by T-M0-EXIT

| KPI | Baseline (research) | Measurement |
|---|---|---|
| TSL-S1 type-valid inputs | 37/47 = 78.7 % (EV-05) | `node scripts/check-fixture-types.mjs --report` |
| TSL-C1 real-code extraction | 226/554 = 40.8 % (EV-03) | `node scripts/qadi-census.mjs` (legacy) |
| TSL-C2 whole-module rate | 8/42 = 19 % | same census |
| TSL-M1 gain per change | +0.75 declarations per commit (EV-03) | git-log replay (method in EV-03) |
| TSL-M2 idiom share | ≈ 20 % | line ranges in `src/extract.ts` (EV-02) |
| TSL-M3 front-end fragility | 436 (EV-02) | `grep -c` trio (EV-02) |
| TSL-M4 out-of-lockfile deps | 3 | manual audit |
| TSL-S5 axioms | 0 | `#print axioms` audit |
| TSL-P1 front-end time (47 fixtures) | 376 ms syntax-only (EV-06) | bench script |
| TSL-P2 scaling | ≈ 59 ms/kLOC with full typing (EV-19) | bench on qadi core |

## M0 exit (T-M0-EXIT)

| # | KPI / check | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | Fixture typecheck gate live | runs in `pnpm check`; baseline allowlist ≤ 10 and shrinking | hard | `node scripts/check-fixture-types.mjs` |
| 2 | TSL-S6 determinism gate live | 100 % byte-identical double run | hard | `node scripts/check-determinism.mjs` |
| 3 | Live soundness gaps | sort order fixed (EV-11); `===` audited; number model declared as an assumption | hard | tasks T-M0-06/07/08 done |
| 4 | Workspace skeleton | `pnpm test` runs package smoke tests; package typecheck passes | hard | `pnpm check` |
| 5 | ADR-EL-001…017 | authored with status Proposed; registries/links/ccr green | hard | `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` |
| 6 | Plan lint | tracker regenerates identically | hard | `node scripts/check-plan.mjs` |

## P0 exit (T-P0-EXIT): front-end

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | TSL-S1 | the corpus extracts with 0 error-category diagnostics (exit code ≠ 2), **and** a planted ill-typed file makes `extract` exit 2 with TSL-E001 (so the gate is tested, not assumed) | hard | `pnpm ts-lean extract --project fixtures/tsconfig.json` + the BDD scenario in T-P0-16 |
| 1b | TSL-S4 | 0 undeclared assumptions (independent lint) | hard | step `73-assumptions.mjs` (T-P0-20) |
| 1c | TSL-S5 | 0 axioms/sorry in anything Lean the phase produced | hard | `node scripts/check-lean-axioms.mjs TsLean` (if built) |
| 1d | TSL-C4 | construct-coverage table exists and matches `SyntaxKind` | hard | `pnpm vitest run packages/front/test/construct-coverage.test.ts` |
| 2 | TSL-M3 | 0 positional child reads / string kind comparisons / name-text matches in `packages/front` | hard | `node scripts/check-front-hygiene.mjs` (T-P0-EXIT adds it) |
| 3 | TSL-M4 | 0 out-of-lockfile deps locally **and in CI** (Go/TypeScript clone removed from `.github/workflows/check.yml` by T-P0-15; the TypeScript patch per H-9) | hard | `pnpm check` with Go absent from `PATH` + workflow review |
| 4 | TSL-S6 | 100 % determinism for TSIR | hard | `node scripts/check-determinism.mjs --tsir` |
| 5 | Parity | every legacy-accepted fixture is accepted, or refused with a justified entry | hard | `reports/P0-parity.md` complete |
| 6 | TSL-P1 | ≤ 250 ms for 47 fixtures, with types | hard (09: must be green) | `node scripts/bench-front.mjs` |
| 7 | TSL-P2 | recorded for qadi core (≈ 59 ms/kLOC baseline) | soft | `node scripts/tsl-census.mjs --bench` |
| 8 | TSL-C1 (front-end only) | ≥ the baseline 40.8 % of qadi declarations (at the pinned qadi SHA) produce valid TSIR | hard (09: must be green) | `node scripts/tsl-census.mjs` |
| 9 | TSL-C3 baseline | generality census recorded **if** H-4 is resolved (else recorded as pending) | soft | `node scripts/tsl-census.mjs --corpus generality` |

## P1 exit (T-P1-EXIT): Lean library

| # | Check | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | `lake build TsLean` + `lake build TsLean.Tests` | green, in `pnpm check` (steps 50–51) | hard | `~/.elan/bin/lake build TsLean TsLean.Tests` |
| 2 | Node-derived grids (JsNum, JsString, Array) | 100 % agreement | hard | `node scripts/gen-lean-grids.mjs --check && ~/.elan/bin/lake build TsLean.Tests` |
| 3 | TSL-S5 | 0 `axiom`/`sorry`; only standard axioms | hard | `node scripts/check-lean-axioms.mjs TsLean` |
| 3b | TSL-S7 / TSL-E1 baselines | grid sizes and VC auto-discharge baseline recorded | soft | exit report |
| 4 | Facade proofs | ≥ 3 example theorems proved using only `TsLean.Spec` (loop, early return, `partial_fixpoint` while-loop) | hard | `~/.elan/bin/lake build TsLean.Examples` |
| 5 | TSL-E4 | experimental Lean features listed (`mvcgen`) and isolated behind the facade | hard | reviewer check |
| 6 | Canary | Lean RC canary script runs | soft | `sh scripts/lean-canary.sh` |

## P2 exit (T-P2-EXIT): translator

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | TSL-S2 | 0 open divergence classes (the Nat model is gone from the new pipeline) | hard | `reports/P2-exit.md` divergence table |
| 2 | TSL-M2 | 0 % idiom-specific code in `packages/*` | hard | the idiom-name ban in `check-front-hygiene` (corpus/qadi function names) + review |
| 3 | TSL-E2 | 100 % hand-written proofs compile unchanged after a no-op regeneration | hard | `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` |
| 4 | Corpus build | `lake build TsLeanCorpus TsLeanProofs` green | hard | lake |
| 5 | Non-Effect proof port | every non-Effect legacy theorem ported or documented obsolete | hard | `reports/P2-proof-port.md` |
| 6 | TSL-C1 (end to end) | ≥ 60 % of qadi declarations extract **and** translate **and** typecheck in Lean | hard (09: must be green; human waiver only) | `node scripts/tsl-census.mjs --translate` |
| 7 | TSL-M1 | ≥ +5 declarations per capability commit (rolling 8) | hard (09: must be green; human waiver only) | census replay |
| 8 | TSL-C3 | ≥ 30 % of the generality corpus | soft | census `--corpus generality` |
| 9 | TSL-E6 | kernel-checked SMT share measured | soft | exit report |
| 10 | TSL-S6 | Lean output determinism | hard | step `78-lean-determinism.mjs` |
| 11 | Front refusal-guard mutation census ([D-16](../.tasks/decisions/D-16-mutation-gate-scope.md)) | 100 % of the selected guard mutants (each mutant that removes, inverts or empties a condition or block controlling a TSL-E emission, in any `packages/front/src` file) detected or registered equivalent, at the exit commit | hard | runner guard-census record verified by `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` (T-P2-155) |

> The ≥ 80 Stryker attestations of tsir, translate and front-core (scoped to `.plan/mutation-scope.json#front-core`) are DoD merge-gate 45/52 ([D-15](../.tasks/decisions/D-15-mutation-ledger.md), D-16), not KPI rows; front-rest is advisory. Later exits apply row 11 through their exit tasks (step 67 enforces it). P4 row 2 (DRT harness mutation) is unchanged.

Row 6 today:

<!-- qadi-figure: made by `node scripts/tsl-census.mjs --translate`, do not edit -->
qadi at commit `e0365e0d`, its core opened as one project
(`packages/core/tsconfig.src.json`): of 995 declarations, 115 functions and
values are extracted, 115 of them translated to Lean and 115 accepted by Lean,
and nothing is proven about them, because no proof was written. 509 declarations
are refused. The others are 312 types, 111 of them accepted by Lean, and 59
re-exports.
<!-- /qadi-figure -->

## P3 exit: ownership

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | Alias corpus | every `fixtures/ownership/negative/*` refused with its expected `TSL-E3xx` code | hard | `pnpm vitest run packages/front/test/ownership` |
| 2 | TSL-C5 | refusal precision ≥ 95 % on a sample of 50 real refusals | soft | `reports/P3-refusal-sample.md` |
| 3 | Realm assumptions | present in every report | hard | report schema check |

## P4 exit: DRT

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | TSL-S3 | 0 divergences per ≥ 10⁶ cases over the corpus (nightly config), with the number of extracted exported functions compared, of all, beside it (`.reports/tsl/drt/ceilings.json`) | hard | `pnpm ts-lean drt --profile nightly` |
| 2 | Harness mutation check | 0 of the seeded translator bugs survive (list in T-P4-07), with the number not compared beside it, at its ceiling, and the kill rate over all | hard | `node scripts/drt-mutation.mjs` |
| 3 | TSL-S7 | ≥ 98 % of the curated test262 subset | soft | `node scripts/test262-subset.mjs` |
| 4 | TSL-P4 | ≥ 10⁴ cases/s per core recorded | soft | `pnpm ts-lean drt --bench` |
| 5 | TSL-C1 | ≥ 70 % | soft | census |
| 6 | TSL-C3 | ≥ 45 % | soft | census `--corpus generality` |

## PS exit: SMT

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | TSL-S8 | 0 SMT counterexamples in reports not replayed on the real TypeScript (every REFUTED carries a confirming replay record, re-judged by `claims`) | hard | `node scripts/check-report-claims.mjs` |
| 2 | TSL-E5 | median < 1 s from false property to confirmed counterexample on the seeded-bug set (T-P4-07's list) | soft | `pnpm ts-lean analyze --bench` (T-PS-08) |
| 3 | TSL-C6 | BOUNDED result for ≥ 80 % of corpus functions | soft | `.reports/tsl/smt/analyze.json` (T-PS-08) |

## P5 exit: adapters

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | Effect proof port | every Effect-based legacy theorem re-proved | hard | `reports/P5-proof-port.md` |
| 2 | TSL-C1 | ≥ 75 % | soft | census |
| 3 | TSL-S7 | ≥ 98 % | soft | test262 subset |

## P6 exit: generality

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | Truth of the results (H-20, D-32; replaces "TSL-C3 ≥ 60 %", now a hard row of the P14 exit) | T-P6-316 and T-P6-332 are `done`: 0 known false statements, 0 accepted programs of the study that Lean rejects, a level for each declaration, and the D-32 score published with no threshold | hard | the two gate reports and `node scripts/tsl-census.mjs --corpus generality` |
| 2 | TSL-C1 | ≥ 80 % | soft | census |
| 3 | Demo properties | ≥ 3 PROVEN properties per generality library | hard | report |
| 4 | TSL-S3 | 0 divergences per ≥ 10⁷ nightly cases, with the number of extracted exported functions compared, of all, beside it (`.reports/tsl/drt/ceilings.json`) | soft | nightly record (T-P4-08) |
| 5 | Refusal transparency (H-15) | every refusal of a scored library has a registered root cause (a `TSL-E###` code of `spec/components/008-tsl-diagnostics.md`), and each consequence refusal (TSL-E217, TSL-E507, TSL-E244, TSL-E213 on a program name) links to the refusal that caused it; TSL-C5 (refusal precision) ≥ 98 % on a sample of n = 50 refusals of the scored libraries; 0 declarations extracted from unchecked input in the `controls` group (T-P6-29) | hard (H-14 plan change 12) | `node scripts/tsl-census.mjs --corpus generality` (consequence class and controls line of `report.md`) + the n = 50 refusal sample in the exit report |

H-20 ([D-32](../.tasks/decisions/D-32-score-of-running-code.md), owner, 2026-12-26): row 1 is replaced as shown. The paragraphs below keep the history of the old row; where they call it unchanged or hard, D-32 supersedes them.

H-14/H-15 (owner, 2026-12-01): row 1 is unchanged and stays **hard** (H-15: not re-baselined). The generality corpus is the one D-13 selects (`.tasks/decisions/D-13-generality-corpus-readmission.md`; vendored by T-P6-01b); luxon@4262a38 and compare-versions@497a7e0 are a non-scored `controls` group, and their last scored rows (3.08 % at `11abcc5b`) are frozen in `.reports/tsl/census/generality/retired.md` (T-P6-29). The TSL-C3 counting definition is written by T-P6-33 (H-15) below; a stricter definition never moves the 60 % threshold. Row 5 (refusal transparency) is hard (H-14 plan change 12).

H-19 ([D-18](../.tasks/decisions/D-18-zod-row3-waiver.md), owner-delegated agent panel wf_c500faeb-881, 2026-12-15, open to the human owner's veto): row 3 is **waived for zod@ca42965 only**, at the P6 exit, because zod's parse core is refused by design under ADR-EL-006 clause (d) (written `any`) and also needs out-of-subset constructs. The waiver lapses if any D-13 §6 zod core declaration extracts at the exit commit (T-P6-EXIT re-measures). The row-3 threshold (≥ 3 PROVEN) is unchanged for @std/semver and @formkit/tempo. Row 1 is not affected: zod stays scored with every refusal in the TSL-C3 denominator, and H-19 is never cited as a waiver or re-baseline of row 1.

### TSL-C3 counting definition (D-32)

T-P6-320 ([D-32](../.tasks/decisions/D-32-score-of-running-code.md)). TSL-C3 says how much of the code that runs is modelled and confirmed. One function counts it, `runningScore` in `packages/cli/src/tsl-c3.ts`, for `node scripts/tsl-census.mjs --corpus generality` and for `ts-lean verify` (the line `verify: TSL-C3 (D-32)`); the census fails when the line that `verify` prints is not what the census counts from the same levels.

- **Rows (the denominator).** Each function and constant that the front end has an outcome for (`v:`), refused or not, and each **member that a class writes itself**: a method, a getter or setter, a constructor, and a function that a field holds. Only what has code is a row: a signature, an abstract member and a field with data are none. A getter and a setter of one name are one row, and so are the overloads of a method. A **generic function is one row**, however many types it is called with (the manifest lists its instances, `generics`).
- **No rows.** A re-export and a type, which run nothing; a member that a class only inherits, a constructor that it does not write, and the accessors of an Effect service. So the denominator is the same whether a class is refused or accepted, and a subclass adds only what it writes. For the three libraries it is 555. The study counted 558: 296 values and 262 members of the 41 classes of zod. Three of these are not rows of their own: `Class.constructor` in `src/types.ts` of zod is in both numbers, since its class is accepted, and `OK` in `src/helpers/parseUtil.ts` of zod is one generic function and was three values (`OK__null`, `OK__str`, `OK__undef`). 60 % is 333 rows of 555, and 335 of 558.
- **When a row counts (the numerator).** At level L3 or above (EL-COMP-013 §2.4): Lean accepted its definition, it reaches no built-in without a model, and Node ran it and gave the answers of the model. In the census the comparison with Node is its own (EL-COMP-009 §8.8), and only the verdict *equal* counts: not *weak*, not a function that only threw. A member of a refused class is at L0. A generic function is at the lowest level of its instances, and one that is refused is at L0. A function that a field holds has the level of the constructor, which has its code, but L2 at most: running the constructor does not call it. `ts-lean verify --project` compares nothing with Node, so no row counts there, and its line says so.
- **Not valid.** While a false statement is open the score says nothing, and "NOT VALID" stands with the reason in the line of the score, before the number: a program that the unsound suite or the suite of the false theorems expects to fail (`expected-failures.json`, one list for both), or an open task about a false statement (`critical-path` with TSL-S2 as its only KPI, or an edge of T-P6-316). The census prints both. The committed files, `--check` and `verify` know the list only: where it is empty they say "NOT KNOWN TO BE VALID" there and name the command that knows the tasks, and never "valid". The rate of each library and each score in `census.json` (`validity`) have the mark too.
- **Beside it.** The count of each level, the rate of each library, the share under the condition of the keyed reads, and until the P11 exit the older count below.
- **Where a share is asked for.** At the P11 exit 60 % of std-semver and 60 % of tempo, each on its own; at the P14 exit 60 % of all rows.

### The older count (H-15)

T-P6-33 (owner ruling H-15, 2026-12-01). One definition, implemented once in `packages/cli/src/tsl-c3.ts` (`tslC3`) and used by both `node scripts/tsl-census.mjs --corpus generality` and `ts-lean verify` (its `verify: TSL-C3 (H-15)` summary line), so the two report the same numerator and denominator on the same library (the census fails when they differ, check-step 88).

- **Unit.** A declaration outcome of a library's front end (`ts-lean extract`): one per source declaration, `v:` (value) or `t:` (type), with the status `extracted`, `typeOnly`, `reexport` or `refused`. Only the libraries of the `scored` group count (`GENERALITY_GROUPS`, D-13 §7); `controls` are never counted. A type the front end synthesizes (a structural type with no source statement of its own) is not a declaration and never counts: it is why `ts-lean verify` once reported 7/21 on compare-versions where the census reported 1/21.
- **Denominator.** Every declaration outcome **except re-exports** (a re-export declares nothing): `extracted` + `typeOnly` + `refused`, values and types.
- **Numerator (end to end).** A declaration counts only when it is extracted (`extracted`, or `typeOnly` for a type declaration), **and** translated to a Lean declaration of its own id, **and** that declaration is in the Lean-typechecked build (`lake build` of the library's generated workspace, as `ts-lean verify --project` runs it: report `build: "built"`). A declaration the translator refuses, or that Lean does not build, does not count. A failed build counts the modules `lake` built all the same: a module Lean rejects and the modules that import it count nothing (`build: "not-built"`) and are listed after the count, the others keep theirs (T-P6-317, D-31; before it, one Lean error set the whole library to 0). Where `lake` gives no answer for a module, nothing of it counts (`build: "not-determined"`).
- **Type-only outcomes on their own line.** The census and `verify` print the type declarations apart from the values: `typeOnly` outcomes, how many of them are end to end, and the refused type declarations, beside the value line (extracted, end to end, refused by the front end, refused by the translator). The rate itself is end-to-end declarations over the denominator, over the scored corpus as a whole (summed numerators over summed denominators) and per library.
- **The threshold (superseded by D-32 for the P6 exit).** Row 1 stayed TSL-C3 ≥ 60 %, hard; this definition replaces the pre-H-15 one (front-end `extracted` values over every outcome, re-exports included, nothing built) and, whichever way it moves the number, never re-baselines it. The P2 row 8 and P4 row 6 soft targets keep their numbers and are read under this definition from T-P6-33 on (the command they name now measures it).

## P7 exit: cutover

The [ARCHITECTURE §5 cutover checklist](ARCHITECTURE.md#cutover-checklist-t-p7-01) is 100 % done, all gates run on `ts-lean`, legacy is deleted, and H-3 is resolved.

## P9 exit: everyday code

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | No known false statement; the unsound and false-theorems suites have no expected failure | 0 | hard | the adversarial study in .plan/reports/P9-exit.md, on the final tree |
| 2 | TSL-S3 on the corpus and the three libraries | 0 divergences, with the number of extracted exported functions compared, of all, beside it (`.reports/tsl/drt/ceilings.json`) | hard | `pnpm ts-lean drt --gate`, T-P6-314 |
| 3 | D-32 score by library and by module, beside the study's bound | published | hard | `node scripts/tsl-census.mjs --corpus generality` |

## P10 exit: named state and identity

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | No known false statement; the unsound and false-theorems suites have no expected failure | 0 | hard | the adversarial study in .plan/reports/P10-exit.md, on the final tree |
| 2 | TSL-S3 on the corpus and the three libraries | 0 divergences, with the number of extracted exported functions compared, of all, beside it (`.reports/tsl/drt/ceilings.json`) | hard | `pnpm ts-lean drt --gate`, T-P6-314 |
| 3 | D-32 score by library and by module, beside the study's bound | published | hard | `node scripts/tsl-census.mjs --corpus generality` |

## P11 exit: numbers, library, types and contracts

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | No known false statement; the unsound and false-theorems suites have no expected failure | 0 | hard | the adversarial study in .plan/reports/P11-exit.md, on the final tree |
| 2 | TSL-S3 on the corpus and the three libraries | 0 divergences, with the number of extracted exported functions compared, of all, beside it (`.reports/tsl/drt/ceilings.json`) | hard | `pnpm ts-lean drt --gate`, T-P6-314 |
| 3 | D-32 score by library and by module, beside the study's bound | published | hard | `node scripts/tsl-census.mjs --corpus generality` |
| 4 | D-32 score of std-semver, and of tempo, each on its own | ≥ 60 % | hard | census |

## P12 exit: classes and shared objects

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | No known false statement; the unsound and false-theorems suites have no expected failure | 0 | hard | the adversarial study in .plan/reports/P12-exit.md, on the final tree |
| 2 | TSL-S3 on the corpus and the three libraries | 0 divergences, with the number of extracted exported functions compared, of all, beside it (`.reports/tsl/drt/ceilings.json`) | hard | `pnpm ts-lean drt --gate`, T-P6-314 |
| 3 | D-32 score by library and by module, beside the study's bound | published | hard | `node scripts/tsl-census.mjs --corpus generality` |
| 4 | Theorems of the pure corpus | unchanged | hard | `packages/cli/test/verify.test.ts` |

## P13 exit: checked any and unknown

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | No known false statement; the unsound and false-theorems suites have no expected failure | 0 | hard | the adversarial study in .plan/reports/P13-exit.md, on the final tree |
| 2 | TSL-S3 on the corpus and the three libraries | 0 divergences, with the number of extracted exported functions compared, of all, beside it (`.reports/tsl/drt/ceilings.json`) | hard | `pnpm ts-lean drt --gate`, T-P6-314 |
| 3 | D-32 score by library and by module, beside the study's bound | published | hard | `node scripts/tsl-census.mjs --corpus generality` |
| 4 | Special rules for `unknown` left | 0, or each explained | hard | T-P13-03 |

## P14 exit: async

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | No known false statement; the unsound and false-theorems suites have no expected failure | 0 | hard | the adversarial study in .plan/reports/P14-exit.md, on the final tree |
| 2 | TSL-S3 on the corpus and the three libraries | 0 divergences, with the number of extracted exported functions compared, of all, beside it (`.reports/tsl/drt/ceilings.json`) | hard | `pnpm ts-lean drt --gate`, T-P6-314 |
| 3 | D-32 score by library and by module, beside the study's bound | published | hard | `node scripts/tsl-census.mjs --corpus generality` |
| 4 | D-32 score | ≥ 60 % (335 of 558 at 71744b2c2) | hard | census |

## P15 exit: the outside world

| # | KPI | Target | Hard? | Command |
|---|---|---|---|---|
| 1 | No known false statement; the unsound and false-theorems suites have no expected failure | 0 | hard | the adversarial study in .plan/reports/P15-exit.md, on the final tree |
| 2 | TSL-S3 on the corpus and the three libraries | 0 divergences, with the number of extracted exported functions compared, of all, beside it (`.reports/tsl/drt/ceilings.json`) | hard | `pnpm ts-lean drt --gate`, T-P6-314 |
| 3 | D-32 score by library and by module, beside the study's bound | published | hard | `node scripts/tsl-census.mjs --corpus generality` |
