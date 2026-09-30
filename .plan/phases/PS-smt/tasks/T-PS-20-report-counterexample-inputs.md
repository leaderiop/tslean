---
id: T-PS-20
title: "`ts-lean analyze` report lists each confirmed counterexample: the inputs and the real result"
phase: PS
lane: smt
status: done
owner: claude-impl-ps20
claimed_at: 2026-09-30T11:37:55Z
size: S
priority: critical-path
depends_on: [T-PS-12]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/replay-inputs.test.ts"
kpis: [TSL-S8, TSL-E5]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-20 — `ts-lean analyze` report lists each confirmed counterexample: the inputs and the real result

> **Status:** `done` · **Size:** S · **Lane:** smt · **Priority:** critical-path
> **Depends on:** [T-PS-12](T-PS-12-wire-spec-annotations.md)
> **Unblocks:** [T-PS-07](T-PS-07-claim-levels.md)

## Goal

A `REFUTED` entry in the `smt-analyze/1` report carries the replayed input values and the real result, so a user reads the failing input from the report instead of re-deriving it.

## Why

The whole value of a counterexample is the input. Measured 2026-09-30 with the plain command on a booking-overlap function:

```
$ pnpm ts-lean analyze --project tsconfig.json
analyze: 1 functions — 1 REFUTED, 0 BOUNDED, 0 unconfirmed, 0 unknown (394 ms)
```

and the `functions[]` entry:

```json
{ "module": "book.ts", "fn": "overlaps", "verdict": "REFUTED", "depth": 1, "query": "spec",
  "reason": "an ensures clause is violated by the real result", "ms": 394 }
```

It says the function is wrong and not how. The replay already has the answer: `replayCounterexample` returns `args` (`[18,19,17,20]`) and the real result (`false`); `analyzeModule` in `packages/cli/src/commands/analyze.ts` reads `evidence.verdict` and `evidence.reason` and drops the rest. Getting the input today needs a script that calls `solveQueries` and `replayCounterexample` directly.

## Read first

- `packages/cli/src/commands/analyze.ts`: `analyzeModule`, `FunctionVerdict`, the stdout summary
- `packages/smt/src/reify.ts`: `ReplayEvidence` (`args`, `replay`, `verdict`, `reason`)
- spec 010 §5–§6 (report shape); the report is deterministic (no timestamps), keep it so

## Deliverables

- `FunctionVerdict` gains, for `REFUTED` and for `unconfirmed`, an `input` object keyed by parameter name (values as tsl-value JSON, `NaN`/`Infinity` spelled as strings) and a `result` (`actual`, and the `expected` where the ensures is an equality with a lowerable right side, otherwise omitted).
- Stdout: one indented line per refuted function, for example `overlaps  REFUTED  input {aStart: 18, aEnd: 19, bStart: 17, bEnd: 20}  returned false`.
- `reportVersion` bumped to `smt-analyze/2` if any existing consumer keys on the shape (check `packages/cli/test` and `scripts/`); otherwise additive under `/1`.
- Tests: the report for a `score`-style function with a magic-number branch contains the magic number; the report stays byte-identical across two runs.

## Acceptance criteria

- [x] a refuted function's report entry contains the inputs by parameter name and the real result — `pnpm vitest run packages/cli`
- [x] two consecutive runs produce byte-identical report files (no solver-model noise: sort keys, and pick the model deterministically or record the replayed one)
- [x] a value that is not JSON-representable (`NaN`, `Infinity`, `-0` folded) is present and unambiguous
- [x] `pnpm check` exits 0

## Pitfalls

- Z3 chooses any satisfying model; unconstrained parameters get arbitrary values (`b = 281`, or on other runs `9007192708305536`). Determinism matters for the byte-identical report: record what was replayed, and keep the solver's seed fixed.
- Do not print inputs for `unconfirmed` entries as if they were real bugs; label them "unconfirmed model".

## Out of scope

- Claim levels and the multi-source report (T-PS-07).
- Minimising or "prettifying" the counterexample (a shrinking pass would be a separate task).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · Claude (owner session) · created
- Found while re-running the two examples on `docs/tslean-intro.html` through the plain command after T-PS-10/11/12 merged. Both bugs are found (booking 0.36–0.39 s, magic-number `score` 0.92–0.97 s, three runs each) but the input had to be read with a direct engine call.

### 2026-09-30T14:40Z · claude-impl-ps20 · claimed → review
- Did: `packages/smt/src/reify.ts` — `ReplayEvidence.expected?: {value}`: what the FIRST violated ensures demands when it is `__result === e` / `e === __result` (`num eq` or non-negated strict `eq`), `e` evaluated by `evalExpr` over the replayed inputs with `__result` unbound (an `e` that reads the result throws → no expected; no TSIR walk, per the T-P0-38 walk guard). Reporting only: verdicts unchanged. `packages/cli/src/commands/analyze.ts` — one shared `replayedVerdict(evidence, fn, mod)` for the corpus rows and the bench (REFUTED only from a confirming replay, as before); each REFUTED/unconfirmed row and bench entry carries `input` (keyed by parameter name, parameter order), `defaulted` (params the model left unconstrained) and `result` (`{actual, expected?}` or `{threw}`; absent when nothing ran: undecoded inputs, requires violated, runner error/timeout). Values are tsl-value/0 JSON, type-guided by the parameter / result type (`{"int":"18"}`, `{"negZero":true}`, `"NaN"`, `"+Inf"`, `"-Inf"`; a string `"NaN"` in a `str` position is the plain string — the type disambiguates, spec 009 §1); a value with no tsl-value/0 form (bigint) is `{"unencodable": "5n"}`, a tag no decoder accepts. stdout: one line per REFUTED/unconfirmed row, e.g. `  index.ts score  REFUTED [spec]  input {a: 6546435456, b: 0 (unconstrained)}  returned -1`, `... returned 9007199136250225, expected 189812530`; an unconfirmed row reads `unconfirmed model — not a confirmed bug (<reason>)`, never REFUTED.
- Determinism: the old report was never byte-identical — every row and bench entry carried wall-clock `ms` (and `summary.totalMs`, `bench.medianMs`), contrary to the "no timestamps: pure function of the corpus" claim. `reportVersion` bumped to `smt-analyze/2` (tests keyed on `ms`/`totalMs`/`medianMs`): the report has no time; times go to a sibling `<out>.timings.json` (`smt-analyze-timings/1`: `totalMs`, per-function `ms` once, `bench.entries[].ms`, `confirmedCount`, `medianMs`, target). The solver model is deterministic: `runCheck` resets Z3 global params (default seeds) per check (T-PS-14) and the report records the replayed inputs (the confirming model after re-solve rounds). Measured: two runs of a 3-function project + `--bench` → `cmp` identical.
- T-PS-21 shape preserved: `aggregateVerdict`, `benchEntryVerdict`, `summarizeQueries`, per-function summary, `summary.queries` (TSL-S8), bench `query`, `confirmedCount` semantics (spec REFUTED only) unchanged; only `summary.totalMs` moved to the timings file.
- Acceptance: (1) inputs by parameter name + real result — `pnpm vitest run packages/cli/test/analyze.test.ts` 26/26 (score test: `input {a: {int:"6546435456"}, b: {int:"0"}}`, `defaulted ["b"]`, `result.actual {int:"-1"}` + the stdout line; bench entries each carry `input.x` and `result.actual`); `pnpm vitest run packages/smt/test/replay-inputs.test.ts` 6/6 (`expectedOf` cases; replayed wrongOp `expected = a + a`). (2) byte-identical: CLI test runs analyze twice (score + wrongOp) and compares the files byte for byte. (3) NaN/Infinity/-0: unit test on `replayedVerdict` → `{a:"NaN", b:"+Inf", c:{negZero:true}, s:"NaN"}`, result `{negZero:true}`, expected `"-Inf"`, stdout `a: NaN, b: Infinity, c: -0`. (4) `pnpm check` in the worktree → exit 0 (155 files / 4191 tests + 7; Lean build + axioms clean). `pnpm tsc -p packages/tsconfig.json` → 0. `node scripts/check-plan.mjs` → OK.
- Red check: the new test files against main's `analyze.ts` + `reify.ts` → 13 failed (incl. the byte-identical test: rows differed by `ms`, the score input assertion, the smt-analyze/2 and timings assertions).
- Deviations: `touches` narrowed `packages/cli/test/**` → `packages/cli/test/analyze.test.ts` (overlap with T-P2-43 at claim) and added `packages/smt/test/replay-inputs.test.ts`. Timings split out of the report (required for the byte-identical criterion). No spec change (the report shape is not specified in spec/): no CCR.
- Open/residuals: (a) byte-identity holds while the verdicts are; a solver timeout under load changes a verdict and so the report (inherent; no timeout path yields BOUNDED/REFUTED). (b) tsl-value/0's untyped `fromJson` reads a string `"NaN"`/`"+Inf"` as the number sentinel (spec 009 §1); the report is unambiguous only with the parameter types (the function signature). A self-describing report would need a spec 009 change. (c) Bench error reasons may name the bench's temp directory (error paths only). (d) For T-PS-EXIT/T-PS-07: TSL-E5 median is `bench.medianMs` in `<out>.timings.json` (stdout unchanged); TSL-C6 still from `analyze.json` summary.
- Next: reviewer re-runs the red check (restore main's two src files) and the two-run `cmp`.

### 2026-09-30T15:40Z · claude-reviewer-ps20 · review → done
- Review: approved with reviewer fixes. Rebased onto main twice (0f48914c, then 60bc5e98). Main's changes were Lean-only (T-P2-44) and do not overlap this task's files.
- Faithfulness checked. `input` is `evidence.args`, the exact array handed to `runTs`. The worker gets a structured clone, so a function that mutates its argument cannot change the recorded input. It is the confirming model's input after re-solve rounds, or the first model's input for an unconfirmed result, which matches the result shown. `result.actual` is the worker's structured-clone result, read through the tsl-value encoding (`tslToJs`), so -0, NaN and the infinities are kept. `expected` comes from the first violated clause only, and only when that clause is a strict `===` or a num `eq` with `__result` alone on one side. The other side is evaluated by `evalExpr` without `__result`. evalExpr has no calls, object literals or non-spec forms, so `__result === f(x)` throws and has no expected. Clause bindings are only parameters and the result (no mutable state). The encoder refuses object `===` (reference identity), so no record expected can come from a structural equality. The numeric semantics are real JS: `===` (0 === -0, NaN !== NaN), and strings stay strings (`"5"` shows as a JSON string, numbers as `{int}`).
- Defects found and fixed (ee75f2bc):
  1. The string "NaN" was ambiguous. Spec 009 §1 spells the strings "NaN"/"+Inf"/"-Inf" exactly like the number sentinels. A type does not tell them apart in a union position or in a structural fallback (for example a string returned where the signature says `number`). The report now writes such a string as `{utf16:[…]}` (`unambiguous`, recursive through arr/rec/map/set/variant/shared). Both existing decoders read that form back as the exact string (spec 009 §3), so every report value reads back with the untyped decoder, without the signature. stdout still prints `"NaN"`. The canonical encoding has the same collision, and it is a DRT defect in both directions: the oracle's `decStr` rejects a "NaN" argument, and a Lean string result "NaN" reads back as the number. Fixing it needs a spec 009 change and a CCR, so it is filed as T-P4-12. That task also removes this workaround.
  2. `__result === NaN` showed an expected value. It holds for no result, but the report read "returned NaN, expected NaN". `expectedOf` now omits NaN. The infinities are still reported. -0 is reported as evaluated; the comparator in spec 009 already treats negZero as 0.
  3. Bench error paths named the random scratch directory, so the report was not byte-identical across runs. `redactBenchLabel` now writes `<bench>` for the path, its real path or its `file://` URL, in both the reason and the thrown message.
  - Red check: the 4 new or changed tests fail against the implementer's analyze.ts and reify.ts (sentinel string ×2, `<bench>`, NaN expected). Green: `pnpm vitest run packages/cli/test/analyze.test.ts packages/smt/test/replay-inputs.test.ts` → 34/34.
- The implementer's red check was reproduced: main's analyze.ts and reify.ts give 13 failed / 19 passed.
- Determinism: two runs of `analyze --bench` on a 4-function project (score, wrongOp, `__result === 0/0`, a no-query boolean) → `cmp` identical. The report has no `ms`/`totalMs`/`medianMs` (grep). `source` is the absolute tsconfig path, as it was under /1.
- Report consumers: no script, check-step, schema or spec reads `smt-analyze/1`, `ms`, `totalMs` or `medianMs` (git grep). KPI-GATES TSL-E5 measures with `pnpm ts-lean analyze --bench`, and its stdout line is unchanged. A pitfall was added to T-PS-EXIT: TSL-E5 median from stdout or `<out>.timings.json`, TSL-C6 from the report summary, TSL-S8 from `summary.queries.unconfirmed`.
- T-PS-21 semantics intact: `aggregateVerdict`/`benchEntryVerdict`/`summarizeQueries` are unchanged. REFUTED only comes from `replayedVerdict` over a replay whose verdict is REFUTED. Timeout, runner error and undecodable inputs give unconfirmed with no result, and solver unknown or timeout gives unknown. An unconfirmed row's stdout line reads "unconfirmed model — not a confirmed bug", never REFUTED. End to end, a string function refuted on "NaN" shows `{utf16:[78,97,78]}` in the report and `s: "NaN"` on stdout.
- Filed: T-P4-12 (canonical tsl-value/0 sentinel-string collision, spec 009 + both codecs + goldens). T-PS-22: `specs-wiring` SIGKILL test, which kills between `mkdtemp` and `owner.json` under load. It failed once in the first `pnpm check` (1/4239) and passed 3/3 alone. The file is untouched by this task.
- Acceptance: `pnpm tsc -p packages/tsconfig.json` → 0. `node scripts/check-plan.mjs` → OK (265 tasks). `pnpm check` → exit 0 (156 files / 4239 tests + 7; Lean build and axioms clean) on the reviewed tree. The first run had the unrelated T-PS-22 flake.
- Open: none for this task (the residuals are T-P4-12 and T-PS-22).
