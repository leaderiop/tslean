---
id: T-CLAIM-03
title: "analyze and smt report raw facts; claims judges BOUNDED and REFUTED; the SMT ladder has one owner"
phase: CLAIM
lane: smt
status: claimed
owner: impl-T-CLAIM-03
claimed_at: 2026-10-06T03:00Z
size: M
priority: critical-path
depends_on: [T-CLAIM-01, T-CLAIM-06, T-RUN-04, T-PS-17]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
  - "spec/components/010-smt-analyzer.md"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-214
decision: [D-08, D-10]
findings: [C08.3, C08.7]
fulfils: []
relates: [T-PS-21, T-RUN-03]
---

# T-CLAIM-03 — analyze and smt report raw facts; claims judges BOUNDED and REFUTED; the SMT ladder has one owner

## Goal
- **smt reports facts only.** `solveOne` reports query tiers. The replay reports `confirmed: boolean`; `ReplayVerdict` and every `"REFUTED"` literal in `packages/smt/src` are gone.
- **analyze decides nothing itself.** Its `Verdict` type, `aggregateVerdict`, the level mapping in `queryVerdict` and `replayedVerdict`, and its copy of `NO_QUERY_REASON` are deleted. Every row and per-function level comes from `claims.judgeSpec`, and `benchEntryVerdict` keeps only its orchestration: decide `spec` first, and stop at the first confirmed replay.
- **analyze checks itself.** It runs `claimInvariants` on its `smt-analyze/3` document before writing it; the format came from T-RUN-03 and is unchanged here.
- **Tests and spec.** The T-PS-21 table lives only in `claims.test.ts`, and spec 010 §6 and §7 are updated.

## Why
- **C08.3.** The SMT verdict ladder is split over three modules:
  - `smt/src/solve.ts` `solveOne` produces the tiers;
  - `smt/src/reify.ts` labels a replay `REFUTED` or `unconfirmed` (`ReplayVerdict`, `:427`; the literals at `:532`, `:553`, `:696`, `:703`, `:720`);
  - `analyze.ts` derives the per-function level (`Verdict` `:174`, `replayedVerdict` `:320`, `aggregateVerdict` `:365`, `queryVerdict` `:381`, `benchEntryVerdict` `:395`).

  A change to "what REFUTED means" (for example D-06's `stack → outside`) must today be made consistently in three packages.
- **C08.7.** The `smt-analyze/3` module hashes that T-RUN-03 records are checked here (`claimInvariants`), so a malformed or missing hash block is an internal error instead of a silent report.

## Findings addressed
- **C08.3:** fully. One owner of the ladder (`judgeSpec`), and producers without level words.
- **C08.7:** the analyze half. Its report's `modules` are validated before writing; T-RUN-03 added them.

## Decision
- **D-08 Decision 1, 3, 5** and the CLAIM-03 list under Consequences:
  - `ReplayEvidence.verdict` becomes `confirmed: boolean`;
  - analyze's `Verdict`, `aggregateVerdict` and level mapping are deleted;
  - `benchEntryVerdict` is reduced to orchestration.
- **D-10 §8 supersedes D-08 CLAIM-03's `smt-analyze/2 → smt-analyze/3`.** The one bump is T-RUN-03's; this task changes no format, and the report bytes are identical for identical inputs.
- **D-06 §7/§8:** the confirmation rules (TS side), which the claims `ReplayOutcome` mapping must preserve.
- **T-CLAIM-01's `AnalyzeRowView`/`AnalyzeReportView`** is the contract. `claims.ts` is not edited here (V8).

## Read first
- `packages/cli/src/claims.ts` (T-CLAIM-01): `judgeSpec`, `QueryEvidence`, `ReplayOutcome`, `NO_QUERY_REASON`, `claimInvariants`, the analyze views.
- `packages/smt/src/reify.ts` as T-RUN-01…04 leave it: `ReplayEvidence` (`:429-445` on `main`), `ReplayVerdict` `:427`, `replayOnce` and block-and-re-solve (`:520-560`), and the confirmation sites (`:690-722`). T-RUN-02 moved the confirmation rules onto `TsReplay`; follow its version.
- `packages/smt/src/solve.ts` (`solveOne`, `SolvedQuery`). Confirm it carries no level word: `rg -n 'REFUTED|BOUNDED' packages/smt/src/solve.ts`.
- `packages/cli/src/commands/analyze.ts` as T-RUN-04 leaves it: `:174-450` (types, `replayedVerdict`, `aggregateVerdict`, `queryVerdict`, `benchEntryVerdict`, `summarizeQueries`, `rowJson`), `analyzeModule` `:453-488`, `runAnalyze`'s bench `:560-613`, and the summary `:618-661`.
- `packages/cli/test/analyze.test.ts:346-458` (bench entry verdict, `aggregateVerdict`, `summarizeQueries`); `packages/smt/test/reify.test.ts` (evidence assertions on `verdict`).
- Spec EL-COMP-010 §6 (what BOUNDED means) and §7 (replay).

## Deliverables
- **`packages/smt/src/reify.ts`:**
  - `ReplayVerdict` is deleted;
  - `ReplayEvidence.verdict` is replaced by `confirmed: boolean`;
  - every `verdict: "REFUTED"` becomes `confirmed: true` and every `"unconfirmed"` becomes `confirmed: false`;
  - the `reason` texts stay (`"an ensures clause is violated by the real result"` and the others).
- **`packages/smt/src/solve.ts`:** changed only if it carries level words (doc comments included: `rg -n "REFUTED|BOUNDED|TESTED|PROVEN"`). It then speaks of tiers and confirmation.
- **`packages/cli/src/commands/analyze.ts`:**
  - `queryEvidence(s: SolvedQuery, replay): Promise<QueryEvidence>` maps a solved query and its replay to claims' evidence;
  - `replayedRow(evidence, fn, mod)` builds the row's replay record (`input`, `defaulted`, `result`, the T-PS-20 fields) without deciding a level;
  - every level comes from `judgeSpec([q])` per row and `judgeSpec(parts)` per function;
  - `benchEntryVerdict` orders `spec` first, stops at the first `confirmed: true`, and returns `judgeSpec` of what it saw;
  - `summarizeQueries` counts judgements by level;
  - the TSL-E5 bench median counts `level === "REFUTED" && query === "spec"`;
  - `replayStatus` (T-RUN-03's first-class replay status, `ok | thrown | outside | failed | timeout`) is read, not recomputed: `replayedRow` copies it and `queryEvidence` derives `confirmed` from it (`ok`/`thrown` only; `outside`, `failed` and `timeout` are never `confirmed`). `AnalyzeRowView` in `claims.ts` gains the optional `replayStatus`, and `claimInvariants` adds problems for: an unknown value, a REFUTED row whose status is not `ok`/`thrown`, and an `outside`/`failed`/`timeout` row whose level is not `unconfirmed`. No format change (the field and its CCR are T-RUN-03's); `claims.test.ts` gains one row per case;
  - before writing, `claimInvariants(report)` runs; any problem prints `ts-lean internal error: invalid smt-analyze/3: …` and exits 1 with nothing written;
  - `Verdict`, `aggregateVerdict`, `NO_QUERY_REASON` and the mapping in `queryVerdict`/`replayedVerdict` are deleted.
- **Tests:** `packages/cli/test/analyze.test.ts` and `packages/smt/test/reify.test.ts` are retargeted (see Tests).
- **`spec/components/010-smt-analyzer.md`:**
  - §6: "BOUNDED is judged by `claims.judgeSpec` …";
  - §7: "the replay reports `confirmed`; REFUTED is `claims`' judgement of a confirmed replay record, never a replay's own label";
  - the CCR citation.

## Interface
```ts
// packages/smt/src/reify.ts (changed field)
export interface ReplayEvidence {
  …                                   // model, depth, args, defaulted, fractions, replay, lean, findings, reason, refinements — unchanged
  readonly confirmed: boolean         // was: verdict: "REFUTED" | "unconfirmed"
}

// packages/cli/src/commands/analyze.ts (internal shape; no level decided here)
async function queryEvidence(s: SolvedQuery, replay: (cex: SolverCounterexample) => Promise<ReplayEvidence>): Promise<QueryEvidence>
export async function benchEntryVerdict(solved: readonly SolvedQuery[], replay: (cex: SolverCounterexample) => Promise<ReplayEvidence>): Promise<{ readonly judgement: Judgement; readonly query?: string; readonly evidence?: ReplayEvidence }>
```

## Instructions
1. **Claim.** T-CLAIM-01, T-RUN-04 and T-PS-17 must be `done`. Reserve a CCR.
2. **Capture before:** `pnpm ts-lean analyze --out /tmp/a-before.json` and `pnpm ts-lean analyze --bench --out /tmp/b-before.json` (the corpus and the bench).
3. **`reify.ts`:** make the field change, then update `smt/test/reify.test.ts` (`verdict: "REFUTED"` → `confirmed: true`). Run `pnpm vitest run packages/smt/test`.
4. **`analyze.ts`:** replace the mapping and aggregation with `judgeSpec`, keep the orchestration, and add the `claimInvariants` self-check.
5. **Diff:**
   - `pnpm ts-lean analyze --out /tmp/a-after.json && cmp /tmp/a-before.json /tmp/a-after.json` → identical;
   - the same for `--bench` (reports are time-free by T-PS-20);
   - the stdout lines are identical.
6. **Update the tests** as below.
7. **Edit spec 010,** add the CCR, then run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **Deleted (moved to `claims.test.ts` in T-CLAIM-01):** `analyze.test.ts` `describe("aggregateVerdict")` (`:416-440`). Replace, don't layer: the T-PS-21 table now lives only in `claims.test.ts`.
- **Changed (still at analyze's interface):**
  - `describe("bench entry verdict")` (`:346-414`) keeps every case, which are orchestration: spec first, stop at the first confirmed, never BOUNDED beside a failing query. The replay stubs return `ReplayEvidence` with `confirmed`, and the assertions read `judgement.level`.
  - `describe("summarizeQueries")` (`:442`) counts judgements.
- **New:** analyze's self-check. A report whose REFUTED row lost its `input` (a tampered row injected through a test seam, or `claimInvariants` called on the produced report with the row edited) → problem listed; `run()` exits 1 and writes nothing.
- **Kept unchanged (regression guards):**
  - the CLI tests `analyze.test.ts:73-330` (reports, bench, depth, spec diagnostics, T-PS-16 symbols);
  - "counterexample inputs in the report (T-PS-20)" (`:459-600`), with byte-identical reports;
  - T-BUG-01's `analyze-bigint.test.ts`;
  - T-BUG-02's `analyze-type-valid.test.ts`;
  - T-RUN-03's `analyze-lean-replay.test.ts`.

## Acceptance criteria
- [ ] `cmp /tmp/a-before.json /tmp/a-after.json && cmp /tmp/b-before.json /tmp/b-after.json` → identical (no format change: D-10 §8).
- [ ] `pnpm vitest run packages/cli/test/analyze.test.ts packages/smt/test` → all pass.
- [ ] `rg -nE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` → no match (D-08 Verification).
- [ ] `rg -nE '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src/commands/analyze.ts` → no match.
- [ ] Deletion check: `rg -n 'function aggregateVerdict|type Verdict =|ReplayVerdict|NO_QUERY_REASON = ' packages/cli/src/commands packages/smt/src` → no match.
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **T-PS-21's bug class.** A function BOUNDED beside an unknown or unconfirmed query must not come back. The whole table is in `claims.test.ts`, and the bench-entry orchestration tests stay here.
- **TSL-S8.** A REFUTED row without its replay record must be impossible. The self-check refuses to write it, and T-CLAIM-05's gate re-checks the written document.
- **D-06 `stack → outside`.** It made a stack-overflow-only replay unconfirmed. Keep that rule where T-RUN-02 put it (on `TsReplay`); the claims mapping reads `confirmed` and validates `replayStatus` (above).
- **Bench labels.** They are redacted (`redactBenchLabel`) and carry no depth. Keep them byte-identical.

## Out of scope
- The report format → T-RUN-03, done.
- The encoder and replay wire contract → T-RUN-05, which follows this task on `reify.ts`.
- The combined report → T-CLAIM-05.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
