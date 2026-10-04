---
id: T-CLAIM-01
title: "claims.ts: the one judgement from evidence to claim level, with moduleHash for freshness"
phase: CLAIM
lane: evidence
status: done
owner: claude-impl-claim01
claimed_at: 2026-10-04T04:52Z
size: M
priority: critical-path
depends_on: [T-PIPE-02]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/tsir/src/canonical.ts"
  - "packages/tsir/test/canonical.test.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015, ADR-EL-014]
evidence: []
ccr: null
decision: [D-08, D-10]
findings: [C08.1, C08.7]
fulfils: []
relates: [T-PS-07, T-PS-21, T-RUN-03]
---

# T-CLAIM-01 — claims.ts: the one judgement from evidence to claim level, with moduleHash for freshness

## Goal
`packages/cli/src/claims.ts` holds D-08's interface:
- the evidence record types;
- one judge per subject: `judgeTheorem`, `judgeSpec`, `judgeFidelity`, `judgeAssumption`;
- the weakest-part rule, `headline` with its contradiction rule, and the `fidelity-refuted` boundary rule;
- `CLAIM_LEVEL_DEFINITIONS`;
- the claim-bearing views of the evidence documents (`tsl-report/1`, `smt-analyze/3`, `tsl-drt-report/1`), with `claimInvariants`, which re-judges every level a document records from the evidence it records.

`ALLOWED_AXIOMS` is imported from the Lean toolchain module (D-10 §8), and `moduleHash` joins `@ts-lean/tsir/canonical.ts`. The tests are evidence tables that need no lake, no Z3 and no oracle.

## Why
- **C08.1.** The PROVEN rule (kernel replay passed and every axiom allowed) is written four times: `verify.ts:529` (`assembleReport`), `:750-751` (`validateReport`), `:920` and `:922-924` (`checkLean`). ADR-EL-015 and ARCHITECTURE §6 need one rule that every report reads.
- **C08.7.** No evidence document names the TSIR it is about. A report built from `verify` evidence about one TSIR and DRT evidence about another would silently combine stale facts. That is the T-P2-12 lesson ("never read a stale report") applied to every evidence source.

## Findings addressed
- **C08.1:** the rule is now in one place (`judgeTheorem`). T-CLAIM-02 deletes the four copies.
- **C08.7:** `moduleHash` and the `stale` judgement exist. T-CLAIM-02/03/04 make each producer record the hashes.

## Decision
- **D-08 Decision 1–7 and the Interface sketch** (`packages/cli/src/claims.ts`, `moduleHash` in `canonical.ts`).
- **D-10 §8 supersedes D-08 CLAIM-01's "`kernel-audit.ts` imports `ALLOWED_AXIOMS` from it".** The single list lives in the toolchain module (`packages/cli/src/lean/kernel-audit.ts`, T-PIPE-02), and `claims.ts` imports it.
- **D-10 §2:** `canonical.ts` is owned by T-CLAIM-01 for `moduleHash`.
- **D-06 §7 table and the `LeanReplay` type:** `ReplayOutcome.lean` uses D-06's kinds, as D-08 anticipates ("If D-06 changes a field, the change is to `claims.ts` only").

## Read first
- `.tasks/decisions/D-08-claim-levels.md`, whole.
- `.tasks/decisions/D-06-ts-runner-and-replay.md`: Decision §7 (TS/Lean table) and the `LeanReplay`/`ReplayFinding` types.
- `packages/cli/src/commands/verify.ts`: `:527-573` (theorem status), `:611-614` (the two `claimLevels` texts to keep verbatim), `:643-766` (`validateReport`'s claim invariants).
- `packages/cli/src/commands/analyze.ts`: `Verdict` `:174`, `QueryVerdict` `:196`, `FunctionRow` `:206-216`, `aggregateVerdict` `:352-374`, `queryVerdict` `:381`, `benchEntryVerdict` `:395`, `summarizeQueries` `:417`.
- `packages/cli/test/analyze.test.ts:346-440`: the T-PS-21 tables to mirror.
- `packages/drt/src/run.ts:660-695`: `DrtReport` and `FunctionReport` (per-declaration counts: agree, ok, throw, outOfModel, divergences, flaky, harness).
- `packages/tsir/src/canonical.ts` (`toCanonicalJson`, `contentHash`).
- Spec EL-COMP-013 §3 and §4, EL-COMP-010 §6 and §7, EL-COMP-009 §8.6; `.plan/ARCHITECTURE.md` §6.

## Deliverables
- **`packages/tsir/src/canonical.ts`:** `moduleHash(module: TsirModule): string` = `sha256(toCanonicalJson(module))`, hex. It is exported through the existing `export * from "./canonical.ts"`.
- **`packages/tsir/test/canonical.test.ts`** (new):
  - `moduleHash` is stable across key order;
  - it differs when one field differs;
  - it equals `createHash("sha256").update(toCanonicalJson(m)).digest("hex")`.
- **`packages/cli/src/claims.ts`:** the Interface below, with no I/O. It imports `ALLOWED_AXIOMS` from `./lean/index.ts`.
- **`packages/cli/test/claims.test.ts`:** the evidence tables (see Tests).

## Interface
```ts
// packages/cli/src/claims.ts — the one claim-level judgement (ADR-EL-015, ARCHITECTURE §6)
import { ALLOWED_AXIOMS } from "./lean/index.ts"      // the only list (D-10 §8)

export type Claim =
  | { readonly level: "PROVEN" }
  | { readonly level: "BOUNDED"; readonly depth: number }
  | { readonly level: "TESTED"; readonly cases: number; readonly seed: number; readonly profile: string; readonly outOfModel: number }
  | { readonly level: "REFUTED"; readonly witness: Witness }
  | { readonly level: "ASSUMED"; readonly register: string; readonly kind: string }
export type NoClaim =
  | { readonly level: "UNPROVEN"; readonly reason: string }
  | { readonly level: "unconfirmed"; readonly reason: string }
  | { readonly level: "unknown"; readonly reason: string }
  | { readonly level: "untested"; readonly reason: string }
  | { readonly level: "stale"; readonly reason: string }
export type Judgement = Claim | NoClaim
export type Witness =
  | { readonly source: "smt-replay"; readonly query: "spec" | "no-fail"; readonly input: readonly unknown[]; readonly outcome: unknown; readonly rounds: number }
  | { readonly source: "drt"; readonly kind: string; readonly input: readonly unknown[]; readonly replay: string }
  | { readonly source: "smt-replay-oracle"; readonly input: readonly unknown[]; readonly ts: string; readonly lean: string }

/* ---- evidence: the producers' raw facts ---- */
export interface TheoremEvidence { readonly name: string; readonly kernelChecked: boolean; readonly axioms: readonly string[] }
/** D-06's replay record, as claims needs it (smt's ReplayEvidence maps onto it in T-CLAIM-03). */
export interface ReplayOutcome {
  readonly confirmed: boolean
  readonly reason?: string
  readonly input: readonly unknown[]                    // tsl-value/0 JSON
  readonly ts: unknown                                  // what the real TypeScript did
  readonly lean?:
    | { readonly k: "agree" }
    | { readonly k: "diverge"; readonly kind: string; readonly ts: string; readonly lean: string }
    | { readonly k: "outside"; readonly reason: string }
    | { readonly k: "harness"; readonly detail: string }
    | { readonly k: "skipped"; readonly reason: string }
  readonly rounds?: number
}
export type QueryEvidence =
  | { readonly query: "spec" | "no-fail"; readonly tier: "bounded"; readonly depth: number }
  | { readonly query: "spec" | "no-fail"; readonly tier: "unknown"; readonly reason: string }
  | { readonly query: "spec" | "no-fail"; readonly tier: "counterexample"; readonly exact: boolean; readonly replay: ReplayOutcome }
export type FidelityEvidence =
  | { readonly run: true; readonly profile: string; readonly seed: number; readonly agree: number; readonly outOfModel: number
      readonly divergences: readonly { readonly kind: string; readonly status: "confirmed" | "flaky"; readonly input: readonly unknown[]; readonly replay: string }[]
      readonly harness: number }
  | { readonly run: false; readonly reason: string }
export interface RegisterEntry { readonly id: string; readonly kind: string }
export interface ModuleHashes { readonly modules: readonly { readonly path: string; readonly tsirHash: string }[] }

/* ---- judges: pure; the only producers of level words ---- */
/** PROVEN iff kernelChecked and every axiom ∈ ALLOWED_AXIOMS; UNPROVEN's reason is today's
 *  "depends on <disallowed, …>" or "the kernel replay did not check it". */
export function judgeTheorem(e: TheoremEvidence): { readonly level: "PROVEN" } | { readonly level: "UNPROVEN"; readonly reason: string }
/** T-PS-21: REFUTED on one confirmed replay (the first); BOUNDED(min depth) only when every query is bounded and
 *  there is at least one; else the first unconfirmed, else the first unknown; no query → unknown(NO_QUERY_REASON). */
export function judgeSpec(queries: readonly QueryEvidence[]): Judgement
/** TESTED(K = agree, run seed) iff K ≥ 1, no divergence (confirmed or flaky), no harness failure, and no oracle replay
 *  with lean.k "diverge" or "harness"; a confirmed DRT divergence → REFUTED (drt witness); an oracle "diverge" → REFUTED
 *  (smt-replay-oracle witness); flaky / harness / all-outside / not run → untested(reason). */
export function judgeFidelity(drt: FidelityEvidence, oracleReplays: readonly ReplayOutcome[]): Judgement
export function judgeAssumption(e: RegisterEntry): Extract<Claim, { level: "ASSUMED" }>
/** Independent evidence for ONE property: REFUTED > PROVEN > BOUNDED > TESTED; weaker ones are `supporting`;
 *  REFUTED beside PROVEN or BOUNDED → contradiction: true (never resolved). ASSUMED is never a headline. */
export function headline(js: readonly Judgement[]): { readonly headline: Judgement; readonly supporting: readonly Judgement[]; readonly contradiction: boolean }
/** ARCHITECTURE §6: a PROVEN theorem about a declaration whose fidelity is REFUTED (itself or a dep) keeps PROVEN and
 *  gains this boundary; the combined verdict fails. */
export const FIDELITY_REFUTED_BOUNDARY = "fidelity-refuted"
export function theoremBoundaries(about: readonly string[], deps: ReadonlyMap<string, readonly string[]>, fidelity: ReadonlyMap<string, Judgement>): readonly string[]
/** Freshness: evidence whose module hashes differ from `expected` is stale (never a claim). */
export function freshness(expected: ModuleHashes, evidence: ModuleHashes, source: string): NoClaim | null

export const NO_QUERY_REASON: string   // moved verbatim from analyze.ts:351 (analyze keeps its copy until T-CLAIM-03)
/** The definitions every report prints. PROVEN and UNPROVEN keep verify.ts:612-613's text verbatim. */
export const CLAIM_LEVEL_DEFINITIONS: Readonly<Record<Judgement["level"], string>>

/* ---- the claim-bearing views of the evidence documents (the contract producers conform to) ---- */
export interface VerifyReportView {                     // tsl-report/1 (T-CLAIM-02 produces it)
  readonly format: "tsl-report/1"; readonly verdict: "pass" | "fail"
  readonly project: ModuleHashes & { readonly claimLevels: Readonly<Record<string, string>> }
  readonly steps: readonly { readonly step: string; readonly status: string }[]
  readonly theorems: readonly { readonly name: string; readonly status: string; readonly kernelChecked: boolean; readonly axioms: readonly string[]; readonly boundaries: readonly string[] }[]
  readonly assumptions: readonly { readonly id: string; readonly kind: string; readonly level: string }[]
}
export interface AnalyzeRowView {                       // one smt-analyze/3 row (T-RUN-03 produces the format; T-CLAIM-03 the judgement)
  readonly module: string; readonly fn: string; readonly verdict: string
  readonly query?: string; readonly depth?: number; readonly reason?: string
  readonly input?: unknown; readonly result?: unknown   // the replay record (T-PS-20 fields)
}
export interface AnalyzeReportView extends ModuleHashes {
  readonly reportVersion: "smt-analyze/3"
  readonly summary: { readonly functions: number; readonly refuted: number; readonly unconfirmed: number; readonly bounded: number; readonly unknown: number }
  readonly functions: readonly AnalyzeRowView[]
}
export interface DrtReportView extends ModuleHashes {   // tsl-drt-report/1 (T-CLAIM-04 produces it): no level words
  readonly format: "tsl-drt-report/1"; readonly profile: string; readonly seed: number
}
/** Re-judge every level the document records from the evidence it records; each string is a located violation
 *  ("theorems[3]: PROVEN but axioms include sorryAx"). Recognizes the views above by `format`/`reportVersion`;
 *  any other document → ["unsupported document …"]. T-CLAIM-05 adds tsl-claims/0. */
export function claimInvariants(doc: unknown): readonly string[]
```

**The invariants `claimInvariants` checks:**
- **`tsl-report/1`:**
  - every theorem's `status` equals `judgeTheorem(...)` (so no PROVEN with `sorryAx` or without `kernelChecked`);
  - every register entry's `level` is `ASSUMED`;
  - `claimLevels` equals `CLAIM_LEVEL_DEFINITIONS`;
  - a `fidelity-refuted` boundary appears only as a string;
  - `project.modules` is non-empty for a verdict `pass`, with sorted, unique paths and 64-hex hashes.
- **`smt-analyze/3` (TSL-S8):**
  - a `REFUTED` row carries `input` and `result`, the replay record;
  - an `unconfirmed` row carries `reason`;
  - a `BOUNDED` row carries `depth` and neither `input` nor `result`;
  - grouping rows by `(module, fn)` and judging each group with `judgeSpec` reproduces `summary`'s per-function counts;
  - `modules` is well-formed.
- **`tsl-drt-report/1`:** `modules` is well-formed. The DRT report contains no field named `level`, and no string value equal to a level word.

## Instructions
1. **Claim.** T-PIPE-02 must be `done` (`ALLOWED_AXIOMS` exported by `packages/cli/src/lean/index.ts`). No CCR.
2. **`moduleHash`:** add it and `canonical.test.ts`, then `pnpm vitest run packages/tsir/test/canonical.test.ts`.
3. **`claims.test.ts` first.** Write it table by table (see Tests), then implement `claims.ts` until green.
4. **`judgeSpec` must reproduce `aggregateVerdict` + `benchEntryVerdict`.** Mirror every case of `analyze.test.ts:346-440` as a `judgeSpec` case over `QueryEvidence` (replay stubs become `ReplayOutcome` values). Keep `analyze.ts` untouched: T-CLAIM-03 deletes its copy.
5. **`CLAIM_LEVEL_DEFINITIONS`:** PROVEN and UNPROVEN copy `verify.ts:612-613` verbatim; the others are written from D-08 §2–§6 and spec 013 §3. Keep them short, one sentence each.
6. **`claimInvariants`:** implement it with the views, and test each rule red and green on hand-built documents.
7. **Finish:** `pnpm typecheck:packages`, `pnpm check`, `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface** (`packages/cli/test/claims.test.ts`, evidence tables, no processes):
  - **`judgeTheorem`:**
    - clean → PROVEN;
    - `sorryAx` → UNPROVEN;
    - a local axiom → UNPROVEN;
    - `Lean.ofReduceBool` (the auxiliary axiom of `native_decide`) → UNPROVEN;
    - `Lean.trustCompiler` → UNPROVEN;
    - `kernelChecked: false` with only allowed axioms → UNPROVEN.
  - **`judgeSpec`:**
    - the whole T-PS-21 table (every case of `analyze.test.ts:346-440`: the bench-entry order `spec` first, stop at the first confirmed replay, never BOUNDED beside a failing query);
    - no query → unknown(`NO_QUERY_REASON`);
    - BOUNDED takes the minimum depth.
  - **`judgeFidelity`:**
    - K counts `agree` only, never `outOfModel`;
    - K = 0 → untested;
    - a flaky divergence → untested;
    - a harness failure → untested;
    - a confirmed divergence → REFUTED with the drt witness;
    - an oracle `diverge` replay → REFUTED (smt-replay-oracle witness);
    - an oracle `harness` replay → untested;
    - `run: false` → untested(reason).
  - **`judgeAssumption`:** always ASSUMED with the register id and kind.
  - **`headline`:**
    - order REFUTED > PROVEN > BOUNDED > TESTED;
    - REFUTED + PROVEN → contradiction;
    - REFUTED + BOUNDED → contradiction;
    - REFUTED + TESTED → no contradiction;
    - ASSUMED never headlines.
  - **`theoremBoundaries`:** a theorem about `f`, where `g ∈ deps(f)` has fidelity REFUTED → `fidelity-refuted`.
  - **`freshness`:** equal → null; a differing hash, a missing module or an extra module → stale, naming the module.
  - **`claimInvariants`:** each rule above, red and green, on hand-built `tsl-report/1`, `smt-analyze/3` and `tsl-drt-report/1` documents, plus an unsupported format.
- **New:** `packages/tsir/test/canonical.test.ts` (`moduleHash`).
- **Deleted:** none here. `analyze.test.ts`'s `describe("aggregateVerdict")` is deleted by T-CLAIM-03, when `analyze` switches.
- **Kept unchanged (regression guards):** `verify.test.ts`, `analyze.test.ts` and `drt` tests. This task changes no producer.

## Acceptance criteria
- [x] `pnpm vitest run packages/cli/test/claims.test.ts packages/tsir/test/canonical.test.ts` → all pass, and the runtime is under 5 s (no processes).
- [x] Every row of `analyze.test.ts:346-440` has a mirrored `judgeSpec` case: the handoff lists the pairs.
- [x] `rg -n "ALLOWED_AXIOMS" packages/cli/src/claims.ts` → an import from `./lean/index.ts` only, no literal list.
- [x] `rg -nE '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src/claims.ts` → matches (the judges). No new such literal outside `claims.ts` was added by this task (`git diff` shows none).
- [x] `pnpm typecheck:packages` → exit 0.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **REFUTED is existential; BOUNDED and TESTED are universal (D-08 §3).** Never let one BOUNDED part promote an aggregate that has an unknown or unconfirmed part (T-PS-21's bug).
- **K counts agreeing cases only.** `outOfModel` cases are printed as a parameter and never inflate K (D-08 §4).
- **Order carefully.** The views are the contract T-RUN-03 (`smt-analyze/3`), T-CLAIM-02 (`tsl-report/1`) and T-CLAIM-04 (`tsl-drt-report/1`) build to. A field renamed later means a `claims.ts` change, which only T-CLAIM-05 may make (V8 ordering). Get the names right here.
- **"A fake theorem reported as PROVEN"** (T-P2-43 review). `judgeTheorem` judges a theorem's evidence, not its name. Attribution (`about`) stays in `verify`'s assembler; do not move it here.

## Out of scope
- Changing any producer or report → T-CLAIM-02/03/04.
- The combined report and its gate → T-CLAIM-05.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T08:00Z · claude-impl-claim01 · claimed → review
- Did: `packages/tsir/src/canonical.ts` gains `moduleHash` (sha256 hex of `toCanonicalJson(module)`); new `packages/tsir/test/canonical.test.ts` (3 tests). New `packages/cli/src/claims.ts` (the D-08 interface: evidence types, `judgeTheorem`/`judgeSpec`/`judgeFidelity`/`judgeAssumption`, `headline`, `theoremBoundaries`/`FIDELITY_REFUTED_BOUNDARY`, `freshness`, `NO_QUERY_REASON`, `CLAIM_LEVEL_DEFINITIONS`, the three views, `claimInvariants`; `ALLOWED_AXIOMS` imported from `./lean/index.ts`, no I/O). New `packages/cli/test/claims.test.ts` (53 evidence tables). No producer changed; `analyze.ts` and `verify.ts` untouched.
- Acceptance:
  - `pnpm vitest run packages/cli/test/claims.test.ts packages/tsir/test/canonical.test.ts` → 56 passed, ~0.7 s, no processes.
  - T-PS-21 pairs (analyze.test.ts → claims.test.ts `judgeSpec`, tags in the test names): "is not BOUNDED when the spec query is unknown…" ↔ `[bench]` same; "…no-fail query is unknown and spec bounded" ↔ `[bench]`; "replays a no-fail counterexample beside a bounded spec" ↔ `[bench] keeps a no-fail counterexample…` (unconfirmed and REFUTED); "is BOUNDED when every query is bounded" ↔ `[bench]`; "stops at a replay-confirmed spec counterexample, deciding spec first" ↔ `[bench] decides spec first…` (the `replay.calls` assertion is orchestration in `benchEntryVerdict`, which T-CLAIM-03 keeps); "keeps an unconfirmed spec counterexample over a bounded no-fail" ↔ `[bench]`; "is unknown when no query was answered" ↔ `[bench]`; `aggregateVerdict` ×3 ↔ `[aggregate]` ×3. `summarizeQueries` is not a judgement (counts) and stays in analyze.
  - `rg -n ALLOWED_AXIOMS packages/cli/src/claims.ts` → the import (line 14) and one use; no literal list.
  - level-literal `rg` on claims.ts → matches the judges and types; `git diff main...HEAD -- packages/*/src` adds no such literal elsewhere.
  - `pnpm typecheck:packages` → exit 0. `node .tasks/tracker.mjs` → exit 0 (one pre-existing warning: T-REF-01 / T-P2-34 overlap).
  - `pnpm check` in worktree: vitest 186 files passed, 1 failed = only `tests/differential/evaluate-decision.differential.test.ts` (3 tests, the known ../qadi baseline). Because the chain aborts at vitest, every `scripts/check-steps/*` module of band 60-82 was run individually: all ok after one fix (below).
- Evidence: commits on branch `tsl/T-CLAIM-01-claims-module`; logs not committed.
- Deviations: (1) `pnpm check` does not exit 0 on the known qadi baseline only. (2) The front-hygiene gate (70) flagged the word "covers" in a `canonical.ts` comment as a corpus function name; reworded, gate green. (3) Design choices inside the sketch: `judgeSpec` sorts `spec` before `no-fail` itself (so the order is testable without processes); the REFUTED witness `rounds` defaults to 1 when the replay record omits it; `headline` with no claim returns the first non-claim, else `unknown("no evidence")`; `theoremBoundaries` follows deps transitively; `judgeFidelity` lets a REFUTED (drt, then oracle) win over untested reasons; an `smt-analyze/3` row without `query` is judged as a `spec` query.
- Open: none. The `Witness.smt-replay-oracle` `ts`/`lean` are strings per the task's Interface (D-08's sketch had `unknown`).
- Next: T-CLAIM-02/03/04 import from `claims.ts`; names of the views' fields are the contract (only T-CLAIM-05 may change them).

### 2026-10-04 · reviewer (Sonnet 5.5) · review → done
- Verdict: approved, merged ff-only.
- Judges checked rule by rule against D-08: judgeTheorem (kernelChecked and all axioms allowed; same condition as verify.ts:508), judgeSpec, judgeFidelity, headline, theoremBoundaries, freshness. No path found where lower or absent evidence is reported higher: unconfirmed/unknown/harness/flaky/all-outside/not-run never become claims; REFUTED needs a confirmed replay (spec), a confirmed DRT divergence, or an oracle `diverge`; TESTED needs K>=1 with no flaky, harness or oracle divergence/harness.
- Design choices accepted: spec sorted first inside judgeSpec (equals benchEntryVerdict's order); rounds default 1; headline with no claim = first non-claim else unknown("no evidence"); transitive boundaries; REFUTED wins in judgeFidelity; a no-query analyze row is judged as spec. `smt-replay-oracle` ts/lean as strings follows ReplayOutcome (D-06 types); accepted.
- Parity: a 5000-case randomized differential of old benchEntryVerdict vs judgeSpec (level, depth, reason, REFUTED query) passed (temp test removed). Differences only where old had no reason (new supplies a default text).
- Mutation tests: 20 mutations of claims.ts (kernelChecked, axiom membership, min->max, K<1, flaky/harness thresholds, contradiction rule, headline order, unconfirmed/unknown order, confirmed flip, freshness compare, outOfModel, transitive deps, oracle diverge/harness, rounds, flaky/confirmed status) each failed at least one test.
- moduleHash: sha256 hex of toCanonicalJson(module), key-order stable; analyze.ts has no per-module hash today, so nothing to match.
- Acceptance re-run in the worktree: claims+canonical tests 56 pass (<1 s); ALLOWED_AXIOMS imported once, used once; typecheck:packages 0; pnpm check (twice, after rebases onto T-VAL-02 and T-SRC-02): only the baseline evaluate-decision.differential failure; scripts/check-steps 49-82 run individually all exit 0. Main kept moving (code merges while the lock was held); the final two rebases were verified by typecheck:packages, vitest packages/cli + packages/tsir (526 pass) and step 70, not a third full check; the change is additive (new files plus one function in canonical.ts).
- Non-blocking notes: NaN `agree` would pass `agree < 1` (producers must give integers); theoremBoundaries does not check the theorem is PROVEN (caller's duty, T-CLAIM-05).
