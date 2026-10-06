---
id: T-CLAIM-03
title: "analyze and smt report raw facts; claims judges BOUNDED and REFUTED; the SMT ladder has one owner"
phase: CLAIM
lane: smt
status: done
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
  - "spec/README.md"
  - "packages/cli/test/smt-differential.test.ts"
  - "packages/smt/test/**"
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
- [x] `cmp /tmp/a-before.json /tmp/a-after.json && cmp /tmp/b-before.json /tmp/b-after.json` → identical (no format change: D-10 §8).
- [x] `pnpm vitest run packages/cli/test/analyze.test.ts packages/smt/test` → all pass.
- [x] `rg -nE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` → no match (D-08 Verification).
- [x] `rg -nE '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src/commands/analyze.ts` → no match.
- [x] Deletion check: `rg -n 'function aggregateVerdict|type Verdict =|ReplayVerdict|NO_QUERY_REASON = ' packages/cli/src/commands packages/smt/src` → no match.
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0.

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

### 2026-10-06T06:00Z · impl-T-CLAIM-03 · in-progress → review
- Did: **smt** (`reify.ts`): `ReplayVerdict` deleted; `ReplayEvidence.verdict` is `confirmed: boolean` (every `"REFUTED"` site is `confirmed: true`, every `"unconfirmed"` `confirmed: false`; reasons unchanged); comments in `reify.ts` and `solve.ts` speak of confirmation and tiers (`solve.ts` carried only comment words). **analyze** (`commands/analyze.ts`): `Verdict`, `aggregateVerdict`, `queryVerdict`, `replayedVerdict`, its `NO_QUERY_REASON` and the old `QueryVerdict` are gone. New: `queryEvidence(s, replay, subject?)` (solved query + replay to claims' `QueryEvidence`; `confirmed` is the record's own AND `replayStatus` in `ok`/`thrown`, read in one place, `isConfirmed`), `replayedRow(evidence, fn, mod)` (the row's replay facts: input, defaulted, result, lean, findings, replayStatus, faults, no level), `AnsweredQuery {judgement, query?, depth?, reason?, counterexample?, replay?}`. Every row level is `judgeSpec([that query's evidence])`, every function level `judgeSpec(all its evidence)` (a solve that threw is `judgeSpec([unknown(message)])`, no queries is `judgeSpec([])`), every bench label `benchEntryVerdict` = spec first, stop at the first `confirmed`, return `judgeSpec(seen)` plus the deciding query (the first query whose own judgement has the entry's level) and its replay record for the entry's facts. `summarizeQueries` counts judgements; the TSL-E5 median entries are `benchConfirmedMs` (judgement REFUTED and query `spec`). `run(argv, analyze = runAnalyze)` (test seam) runs `claimInvariants(report)` before writing: a problem prints `ts-lean internal error: invalid smt-analyze/3: <problems>` to stderr, exit 1, report and timings not written. **claims** (`claims.ts`): `AnalyzeRowView.replayStatus?`; `claimInvariants` adds, for function rows AND bench entries: unknown `replayStatus`; a REFUTED row whose status is not `ok`/`thrown`; an `outside`/`failed`/`timeout` row whose level is not `unconfirmed`; and (beyond the task text) validates `bench.entries` (level words, REFUTED needs input and result, unconfirmed needs a reason, BOUNDED carries no record) and re-judges `bench.confirmedCount`. **Tests:** `smt/test/*` retargeted (`.verdict` to `.confirmed`; replay-rules tables take a boolean); `analyze.test.ts`: bench-entry cases kept as orchestration over `ReplayEvidence` stubs + new (a record saying `confirmed` with status `outside`/`failed`/`timeout` never confirms; first deciding query; keep going past an unconfirmed spec; `queryEvidence` table; `benchConfirmedMs`; the self-check describe: genuine report written, REFUTED row without input, REFUTED with `outside`, bad module hash, summary mismatch, each exit 1 with nothing written); the `aggregateVerdict` describe is deleted (the T-PS-21 table lives only in `claims.test.ts`); `claims.test.ts`: `replayStatus` (5 cases) and `bench` (4 cases). **Spec:** EL-COMP-010 rev 1.8 (§6 "BOUNDED is judged by `claims.judgeSpec`", §7 "REFUTED is `claims`' judgement of a confirmed replay record") and `spec/README.md` rev 1.212, CCR-EL-214.
- Acceptance (unpiped, final tree HEAD 384df166 + handoff):
  - `cmp` before/after on three captures: before = `main` (stash of the work) at base 08b5d63b, after = final tree: `pnpm ts-lean analyze --out` (corpus) exit 0/0 `cmp` identical; `analyze --bench --out` exit 0/0 identical (4 entries REFUTED); `analyze --project packages/cli/test/fixtures/analyze-lean-replay/tsconfig.json --out` exit 0/0 identical (REFUTED rows with `lean: agree`, real oracle); `--lean-replay off` project run identical too. stdout identical but for the written paths and times (diff taken with times masked). Reports are time-free, so this is byte identity.
  - `pnpm vitest run packages/cli/test/analyze.test.ts packages/smt/test` exit 0; also with claims, smt-differential, analyze-lean-replay, analyze-bigint, analyze-type-valid: 21 files, 489 tests passed (before the last test additions; the last full run is inside `pnpm check`).
  - `rg -n '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` exit 1 (no match). The task text spells it `rg -nE`: in this ripgrep `-E` is `--encoding`, so the command as written errors; run without `-E` (default regex).
  - `rg -n '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src/commands/analyze.ts` exit 1. (analyze.ts still READS level words: `judgement.level === "REFUTED"` for the stdout filter, the median, the summary counts; it constructs none.)
  - `rg -n 'function aggregateVerdict|type Verdict =|ReplayVerdict|NO_QUERY_REASON = ' packages/cli/src/commands packages/smt/src` exit 1.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (check-ccr: 208 registered, 208 cited).
  - `pnpm check` exit 0, "run-check: all steps passed", load 12 at start, no other run-check running; vitest 8264 passed, 3 failed = exactly the 3 KNOWN-FAILURE evaluate-decision lines, `ratchet: ... 0 unexpected failure(s)`; the whole cli, smt, drt, translate, front and tsir suites are in it.
  - `node scripts/gen-{corpus-lean,tsir-goldens,loop-examples,lean-grids,lean-tokens}.mjs --check` all exit 0 (before the commit and inside the full check); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (trackers stale by design on a branch).
  - `node .tasks/tracker.mjs` exit 1 only for the stale `.tasks/TRACKER.md` (a branch never edits a tracker): left unticked; the merge regenerates it.
- Tree: HEAD 384df166 (code, spec, tests), base 08b5d63b (claim commit); branch tsl/T-CLAIM-03-analyze-reads-claims.
- Baseline-only: yes.
- Probes (mutations, each must fail a named test; first pass 17 of 20 killed, the 3 survivors were test gaps and got tests, then killed): isConfirmed ignores status; bench does not stop at confirmed; bench not spec-first; summarize miscounts; no self-check; self-check exits 0; median counts any query (survived, now `benchConfirmedMs` test); function level from the last evidence only; deciding query picks last (survived, now a test); fallback reason from raw `confirmed`; `rounds` dropped; `exact` inverted (survived, now a test); claims: REFUTED-status rule, non-run-level rule, unknown-status rule, bench count, bench REFUTED record, bench not wired; smt: thrown `confirmed` flipped; block-and-re-solve ignoring `confirmed`. 20 of 20 KILLED, no survivor.
- Regenerated artifacts: unchanged (no translator, tsir, front or drt source changed; every gen `--check` exit 0; the golden digest test passes in the full check; DRT reports were not regenerated and cannot move). Census `cmp` not required (no translator, tsir or front change). ../qadi: the full check's census step reads and writes `../qadi/node_modules/.cache/tsl-census*` as before (known, T-TRK-16); I ran no census by hand.
- Flakes: none.
- Single-owner attack (soundness): analyze consumes `ReplayEvidence`/solver tiers only through `answerQuery`, which produces `QueryEvidence`; there is no other reader of `evidence.confirmed` or of a level word in `packages/*/src` outside claims (`rg 'replayCounterexample|ReplayEvidence|\.confirmed' packages/*/src scripts`: reify.ts, analyze.ts, claims.ts only; the one extra `.confirmed` read in analyze is the bench's stop rule, orchestration). A forged record (`confirmed: true` with status `outside`/`failed`/`timeout`) is unconfirmed and gets no "replay-confirmed" text; a REFUTED row that lost its record, or whose status cannot confirm, or a bad module hash or summary, or a bench entry with the same defects, is refused by the self-check before any byte is written, and T-CLAIM-05 can re-check the written file. Residual: `claimInvariants` cannot re-derive that a REFUTED row's recorded `input`/`result` actually violate the spec (that is the replay's job and its own tests); `exact` is carried in the evidence but `judgeSpec` does not read it.
- Deviations: (1) `queryEvidence` and `benchEntryVerdict` take an optional third argument `subject {fn, mod}` (the interface names two): the evidence's `input`/`ts` are tsl-value/0 JSON, which needs the function's types; without it `input` is `[]`. (2) `replayStatus` and bench entries: the task asked for the three status problems; the bench-entry validation and `confirmedCount` re-judging are additions in the same spirit (a bench REFUTED without a record is the same TSL-S8 hole). (3) `touches` amended (section 6.3, no open task overlaps): `spec/README.md` (CCR-EL-214 register), `packages/cli/test/smt-differential.test.ts` and `packages/smt/test/**` (they read `evidence.verdict`; retargeted to `confirmed`). (4) The acceptance `rg -nE` form does not run on this ripgrep (-E is `--encoding`); run as `rg -n`. (5) `run(argv, analyze = runAnalyze)` is a new optional parameter (test seam for the self-check); main.ts still calls `run(argv)`. (6) `rounds` of the witness is `refinements + 1` (the number of models replayed); D-08 does not define it and the report does not carry it.
- Open: none filed. Gaps: bench entries have no `module`/`fn` so claims cannot name them beyond `bench.entries[i]`; `analyze` still prints the level words in its stdout (display of judgements, unchanged).
- Next: T-RUN-05 (encoder and wire contract on `reify.ts`) can build on `confirmed`; T-CLAIM-05 reads `smt-analyze/3` through `claimInvariants` (now also validating `replayStatus` and `bench`). A merge after T-CLAIM-04-style README bumps must keep both Change History entries (README 1.212 is mine, EL-COMP-010 1.8).

### 2026-10-06T06:20Z · reviewer (independent) · review → done
- Verdict: APPROVED, merged ff-only after rebase onto dfd49b84 (clean; only plan commits had moved; no README/spec conflicts, CCR-EL-214 / README 1.212 / EL-COMP-010 1.8 unchanged).
- Single owner: rg --hidden over packages, scripts, tests, docs, spec, features finds no `ReplayVerdict`, `aggregateVerdict`, `queryVerdict`, `replayedVerdict` (only change-history prose and a test comment); no level literal assigned outside claims in packages/*/src (scripts `*-pack` read Lean theorem statuses; analyze's only literal uses are reads/stdout label). A record with `confirmed: true` and status outside/failed/timeout comes out unconfirmed (`isConfirmed`); a REFUTED row/bench entry without its record, with a non-running status, a bad module hash or summary is refused by `claimInvariants` before any write.
- Byte identity: main (dfd49b84) vs branch: corpus, `--bench`, `--project analyze-lean-replay`, and `--lean-replay off` reports cmp identical; stdout identical modulo pnpm banner path.
- Bench validation and `confirmedCount` re-judge: judged within the soundness intent (same TSL-S8 hole on bench entries), sound, not over-reach.
- Independent mutations: 8 of 8 killed (isConfirmed ignores status; no stop at confirmed; REFUTED-status rule; non-run rule; bench count; bench spec filter; self-check disabled; spec-first order).
- Full `pnpm check` on the rebased tree: exit 0, 3 KNOWN-FAILURE lines, 8264 passed; load 7.0 at start, 10.1 at end.
- Gaps (not filed): see the reviewer report (exact unread by judgeSpec is not a soundness gap; claims cannot re-derive input-violates-spec).
