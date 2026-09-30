---
id: T-P4-05
title: "Comparator, classification, shrinking and the `ts-lean drt` gate"
phase: P4
lane: drt
status: done
owner: claude-impl-p405
claimed_at: 2026-09-30T13:11:12Z
size: L
priority: critical-path
depends_on: [T-P4-02, T-P4-03, T-P4-04, T-P4-10]
human_gate: null
touches:
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/cli/src/commands/drt.ts"
  - "scripts/check-steps/80-drt-pr.mjs"
  - ".reports/tsl/drt/**"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/index.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/cli/test/drt.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S3, TSL-P4]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-174
---

# T-P4-05 — Comparator, classification, shrinking and the `ts-lean drt` gate

> **Status:** `done` · **Size:** L · **Lane:** drt · **Priority:** critical-path
> **Depends on:** [T-P4-02](T-P4-02-lean-oracle.md), [T-P4-03](T-P4-03-arbitraries.md), [T-P4-04](T-P4-04-ts-runner.md)
> **Unblocks:** [T-P4-06](T-P4-06-test262-subset.md), [T-P4-07](T-P4-07-drt-mutation.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md), [T-P5-07](../../P5-adapters/tasks/T-P5-07-schema-inputs.md), [T-P4-08](T-P4-08-nightly-ci.md), [T-P5-03c](../../P5-adapters/tasks/T-P5-03c-effect-drt.md), [T-P6-03a](../../P6-generality/tasks/T-P6-03a-generality-proofs-a.md), [T-P6-03b](../../P6-generality/tasks/T-P6-03b-generality-proofs-b.md), [T-P6-03c](../../P6-generality/tasks/T-P6-03c-generality-proofs-c.md)

## Goal

`pnpm ts-lean drt --profile pr|nightly [--seed s]` runs every translated exported function: generate → TS runner → Lean oracle → compare. Lean `fail`/`div` are counted as out-of-model coverage. Divergences are shrunk and written to `.reports/tsl/drt/divergences.json` with seed and minimal input. The PR profile (e.g. 200 cases per function) runs in `pnpm check`; nightly is ≥ 10⁶ cases in total.

## Why

TSL-S3 (0 divergences) is the P4 hard gate, and the evidence level TESTED(K, seed) comes from here (ARCHITECTURE §6).

## Read first

- `spec/components/009-drt-encoding.md`
- fast-check shrinking API

## Deliverables

- `compare.ts` (−0 policy, NaN equality for reporting, undefined vs missing), `run.ts`, the CLI subcommand, the run-check step, a JSON report (per function: cases, ok, throw, out-of-model, divergences)
- `ts-lean drt --bench` (cases/s per core, TSL-P4)

## Instructions

1. Out-of-model ratio per function is reported. > 50 % means the generator mostly hits `fail`, so add preconditions (or use PS-05).

## Acceptance criteria

- [x] `pnpm ts-lean drt --profile pr` exits 0 on the corpus
- [x] the nightly profile completes and records ≥ 10⁶ cases with 0 divergences (paste the report summary)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Timeouts on the Lean side (div?) must not be counted as passes or as failures. They're a third bucket.

## Out of scope

- The test262 subset (T-P4-06)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-30T16:40Z · claude-impl-p405 · in-progress → review
- Did: `packages/drt/src/compare.ts`: strict `parseLeanLine` (exactly the five §7.2 shapes, else `garbled`); a type-guided `compareValues` applying ONLY the EL-COMP-009 §2/§7.4 equivalences (-0 = int 0; Lean `{frac:""}` = any TS fraction; absent OPTIONAL field = `undefined`), strict everywhere else (NaN only NaN, exact bigint-digit integers, UTF-16 code-unit strings, ordered maps/sets, undeclared/duplicate/one-sided record fields, variant tags, unresolved refs); `classify` into four buckets — agree / outside (Lean fail, none, `div?`, crash; Node call-stack RangeError) / divergence (kinds ok/ok, throw/throw, ok/throw, throw/ok, error/*, timeout/*, unencodable/*, shape) / harness (oracle `error`, protocol violation, runner failure, ill-typed sample, ambiguous answer). A Node `Error` object never equals any Lean value; `undeclaredFields` (exact records). `packages/drt/src/run.ts`: per-declaration seeds (`functionSeed`), literal pools, pipelined `OracleProcess` (head-of-queue timeout → `div?`, crash → restart and re-send the rest; a self-identifying sync probe after every chunk proves answer pairing; unsolicited lines = harness), pipelined `ModuleWorker` per module (worker classifies Error/stack RangeError/class instances/functions/symbols/accessors/holes before the structured clone; fresh worker per call for a module with `mutatesCaptures`), post-state check of every argument not declared mutated, timeout/crash cases re-run once with 6× budget (report independent of load), each (declaration, kind) confirmed on fresh processes (else `flaky`) and shrunk by fast-check replay (`seed` + `path`) under "same divergence kind recurs", minimal re-run once more; deterministic `tsl-drt-report/0` (no timings), `mergeReports` for process shards. `packages/cli/src/commands/drt.ts`: `ts-lean drt --profile pr|nightly [--seed] [--cases] [--only] [--jobs N processes] [--timeout] [--oracle] [--no-build] [--out] [--bench] [--verbose]`, writes `<out>/<profile>.json`, `divergences.json`, `bench.json`. Check-step `80-drt-pr.mjs` (= DoD merge-gate 36, reports in a temp dir). `arbitrary.ts`: optional literal pools (`ArbitraryOptions.literals`, 25 % weight; unchanged without). Spec: EL-COMP-009 rev 1.2 §8, DoD rev 1.100 (row 36, reservations 36–41 → 37–42), README 1.174, CCR-EL-174.
- T-P4-12 (coordinator heads-up): the comparator never decides agreement on the sentinel spelling. Lean answers are read type-directed (`retype`: "NaN" at a string-typed position incl. through `T | undefined`/containers/records is the string, at a number-typed one the number); at an unguided position a Lean sentinel matching Node under either reading is a harness failure (never agreement); Node values are encoded from JS types, never re-read from JSON; inputs spelled "NaN"/"+Inf"/"-Inf" are sent as `{utf16}` (the oracle accepts it). No codec was touched: T-P4-12 can proceed independently; once it lands, the untyped-ambiguity branch in `cmp` should be removed (it would then call a real divergence "ambiguous") and `unambiguousJson` becomes a no-op.
- Acceptance: `pnpm ts-lean drt --profile pr` → exit 0: 86 functions, 16 603 cases, agree 13 311, outside 3 292 (fail:nonIntegral 1 750, fail:unsafeNumber 335, none:external 1 207), divergences 0, flaky 0, harness 0 (16 not run: not exported). `pnpm ts-lean drt --profile nightly --jobs 4` → exit 0: **1 000 070 cases, agree 801 000, outside 199 070 (nonIntegral 106 605, unsafeNumber 19 844, none:external 72 621), divergences 0, flaky 0, harness 0**, 55.9 s (seed 0x5eed4050; `.reports/tsl/drt/nightly.json`). An earlier nightly (pre-fix) found a comparator false positive (a `string | undefined` result "+Inf" read as a number: reported as a divergence, fixed in `retype`, test added) — no real Node/Lean mismatch was found on the corpus. `--bench` (TSL-P4, soft ≥ 10⁴/s/core): 4 986 cases/s per process on PR, 17 893 cases/s with 4 processes on nightly, measured at load average 70–240 (other agents); not met per process on this machine. `--jobs 1` vs `--jobs 4` reports byte-identical; two runs byte-identical.
- Tests: `pnpm vitest run packages/drt/test/compare.test.ts packages/drt/test/run.test.ts packages/cli/test/drt.test.ts` → 28 + 23 + 4 passed. Seeded bugs via a mutating proxy in front of the real oracle (int+1, bool flip, dropped element → confirmed, shrunk, minimal re-run reproduces; any seed), outside (fail, hang-always, crash-always), retries (hang-once, crash-once), harness (garbled, error, double answer), flaky; fake-oracle fixture for Node-side kinds (extra field, class instance, arg mutation, TypeError, non-termination, wrong type, module state, missing module/export) and equivalences. Red checks: 15 comparator mutants and 10 engine mutants (shrink without re-check, no confirmation, no retry, no re-send, no post-state, pass ignoring harness, no exotic/undeclared detection, isolate ignored, no sync probe) each turn tests red.
- Gates: `pnpm check` → exit 0 (14m32s, 159 files / 4284 tests, step 80-drt-pr PASS); `pnpm tsc -p packages/tsconfig.json` → 0; check-registries/links/ccr (170/170)/dod-table (36 rows, 23 steps) → OK; `check-plan` → valid (append-only overlap warning on spec/README.md with T-P2-12). No Lean changed (oracle built by lake in the step).
- Touches extended (front matter): run.test.ts, cli drt.test.ts, arbitrary.ts (literal pools), drt index.ts/node-runtime.d.ts, spec 009/DoD/README.
- Open: TSL-P4 per-process rate below 10⁴ on this loaded host (driver thread: generation + inhabits/encodingInhabits self-checks ≈ 27 %); record on an idle machine at P4-EXIT. Blind spots stated in every report (record key order, declared-mutated post-state, fraction magnitude, -0, optional absent=undefined, module state sharing, non-exported). `throw` agreements: 0 in the corpus (no corpus function throws a modeled value); covered by the fixture tests.

### 2026-09-30T19:40Z · claude-reviewer-p405 · review → done
- Did (review): adversarial review of comparator, buckets, engine and CLI. Equivalences are exactly EL-COMP-009 §2/§7.4's: `-0 = int 0` only between zeros (spec §2: sign-observing ops are refused by the translator); a Lean `{frac:""}` equals only a TS **fraction** (never an int, zero, NaN or ±Inf — `sameNumber` requires `frac` on both sides; tested); absent optional = `undefined` only at a declared optional field (generators emit both corners on inputs, so an `in`/`Object.keys`-sensitive Node function diverges on its result). Outside bucket is exactly the Lean protocol's own `fail`/`none`/`div?`/crash plus Node's stack RangeError; `none:external` is the oracle's static closure fact (every such function reaches an opaque of `External.lean`; after T-P2-30 the corpus's 100 %-external FieldPathShape functions are now compared, 0 divergences), and every function > 50 % outside or with no agreement is a report warning. Flaky fails the gate; a Node hang vs a Lean answer stays `timeout/ok` after the 6× re-run unless Node actually answers; sync probe proves pairing; `--jobs 1` vs `--jobs 4` byte-identical (re-checked). Record key order: the model has no key-enumeration operation on declared records (translator), so it is a model-scope blind spot, as stated.
- Fixes (red → green, commit `T-P4-05: review — …`): (1) a declaration whose effect summary declares a mutated parameter was run and compared on its result alone (ADR-EL-014 requires post-state; the protocol answers none) — now not run and a harness failure (once across `--jobs` shards), every argument of a run declaration must be unchanged (none in the corpus: TSL-E501); test `a declaration whose effect summary declares a mutated parameter is a harness failure…` was red (verdict pass). (2) The nightly cases per function were computed over the `--only` selection, so the reported replay command (`--only <one fn>`) asked 10⁶ cases of one function and ran out of memory (reproduced) — `profileCases` computes over the whole corpus and the replay names `--cases`; tests red (`profileCases is not a function`, replay lacked `--cases 40`). (3) The shrinker isolates a function that mutates captured state. EL-COMP-009 §8.1/§8.3/§8.6 and the CCR-EL-174 README cell updated.
- Seeded translator bug (scratch copy, not committed): `PredicateTree.evalTree` `JsNum.lt field self.bound` → `JsNum.le`. The PR profile (200 cases) and the nightly profile (12 049 cases for evalTree) **pass** — generator power, not the comparator: at 20 000 cases the gate fails with 2 confirmed `ok/ok` divergences, first case #12 783, shrunk to `{tag:"compare", op:"😀", bound:5}, 5` (node `false`, lean `true`), minimal re-run. Filed into T-P4-07 (a P4-EXIT dependency) as an acceptance mutation that the PR profile must detect (correlated-value generation), with `arbitrary.ts`/`run.ts` added to its touches.
- Acceptance re-run on the rebased branch (main cade7604): `pnpm ts-lean drt --profile pr` → exit 0: 86 functions, 16 603 cases, agree 13 714, outside 2 889 (nonIntegral 1 754, unsafeNumber 335, none:external 800), 0 divergences/flaky/harness; `pnpm ts-lean drt --profile nightly --jobs 4` → exit 0: 1 000 070 cases, agree 825 174, outside 174 896, 0 divergences; reports regenerated. `pnpm vitest run` drt/cli drt tests → 57 passed; `pnpm tsc -p packages/tsconfig.json` → 0; check-registries/links/ccr/dod-table (36 rows, 23 steps) → OK; `check-plan` → valid. `pnpm check` → exit 0 (4 345 tests, step 80-drt-pr PASS) after the T-P2-12 rebase; two intermediate runs at load average 140–190 failed only on 5 s vitest timeouts in untouched files (front ownership, extract, features), each green when re-run alone. spec/README renumbered 1.177 (after T-P2-12 1.175 and T-P2-30 1.176), DoD 1.100 / reservations 37–42 unchanged (main added no DoD row).
- Open: T-P4-07 (generator power: boundary flips escape both profiles). For P4-EXIT: the nightly floor counts outside cases (174 896 of 1 000 070 are not compared); TSL-S3 should be read with the per-function out-of-model ratios (T-P4-EXIT instruction 1). T-P4-12 still open (untyped sentinel ambiguity is a harness failure meanwhile).
