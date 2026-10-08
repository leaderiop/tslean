---
id: D-08
title: "Where does the one claim-level judgement live (evidence → PROVEN / BOUNDED(N) / TESTED(K, seed) / REFUTED / ASSUMED), and which components produce TESTED and ASSUMED, which nothing emits today?"
status: decided
decided_by: fork-d08 (claim-level decision agent)
date: 2026-09-30
epics: [CLAIM]
adrs: [ADR-EL-015, ADR-EL-014, ADR-EL-004, ADR-EL-002]
reopens: []
human_gate: null
---

# D-08 — One claim-level judgement

## Question

ADR-EL-015 and `.plan/ARCHITECTURE.md` §6 define five claim levels and one rule: a report never prints
PROVEN for a property that rests on BOUNDED, TESTED or ASSUMED evidence. Today:

- **The PROVEN rule is written four times in `verify.ts`**, with its own copy of the allowed axioms:
  - `ALLOWED_AXIOMS` at `verify.ts:39` copies `kernel-audit.ts:48`, which the Lean audit program is built from at `kernel-audit.ts:276`.
  - The rule itself appears at `assembleReport` :529, `checkLean` :920 and :922–924, and `validateReport` :750–751.
- **The SMT verdict is split over three modules:**
  - `smt/src/solve.ts` produces tiers.
  - `smt/src/reify.ts` labels a replay `REFUTED` or `unconfirmed` (`ReplayVerdict`, :427).
  - `cli/src/commands/analyze.ts` derives the per-function level (`aggregateVerdict` :365, `benchEntryVerdict` :395, `queryVerdict` :381, `replayedVerdict` :320).
- **Nothing produces TESTED(K, seed) or ASSUMED.** `tsl-report/0` still lists them as "reserved" (EL-COMP-013 §3). The DRT report (`tsl-drt-report/0`) has per-function counts but no level. The assumption register exists (EL-COMP-013 §4) but never says ASSUMED.
- **No report shows a property's levels side by side.**
  - `.plan` task **T-PS-07** (todo, critical-path, every dependency done) asks for exactly that, plus a gate `scripts/check-report-claims.mjs`.
  - KPI **TSL-S8** is hard ("0 SMT counterexamples in reports not replayed on real TS") and is measured by that gate.
  - T-PS-09 and T-P6-03a/b/c are blocked on T-PS-07.

The implementer cannot decide this alone because:
- The rule has to sit in a package that the producers of evidence (front, smt, drt, the Lean pipeline) do not have to import.
- The report schemas (`tsl-report/0`, `smt-analyze/2`, `tsl-drt-report/0`) all change.
- Two readings of "which level wins" are in tension:
  - T-PS-21 labels a function with the **weakest** level its queries support.
  - ADR-EL-015 prints the **strongest** applicable level.

## Constraints

- **ADR-EL-015.**
  - Z3 is untrusted.
  - REFUTED only after a replay on the real TypeScript (and the Lean oracle, D-06).
  - `unsat` is only bounded, and `unknown`/timeout stays unknown.
  - PROVEN only from the Lean kernel.
- **ADR-EL-014.** DRT is translation validation. TESTED(K, seed) means K DRT cases with 0 divergences. It is a claim about **translation fidelity**, not about a user spec.
- **ADR-EL-002 and `.plan/ARCHITECTURE.md` §3.**
  - The package set is fixed: `tsir → effect`; `front → tsir`; `translate → tsir`; `drt → tsir`; `smt → tsir`; `cli → front, translate, drt, smt, tsir`.
  - Adding a package changes an accepted ADR, so that would need a human gate.
- **ADR-EL-004.** TSIR is "plain immutable data" plus schema, decoding, canonical JSON and hashing; report semantics do not belong in it.
- **CONVENTIONS §3.** The allowed axioms are only `propext`, `Classical.choice`, `Quot.sound`.
- **KPI-GATES.** The TSL-S8 gate command is `node scripts/check-report-claims.mjs`.
- **Neighbouring decisions.**
  - D-07 owns the pipeline and the Lean-toolchain seam. It *supplies* `{kernelChecked, axioms}` per theorem and must not decide PROVEN itself.
  - D-06 owns the replay outcome record (TS runner, plus the Lean oracle per ADR-EL-015). D-08 only maps that record to levels.
  - D-04 owns the tsl-value codec that the witnesses in a REFUTED record are written in.
- **In-flight `.plan` work.**
  - No claimed task touches `verify.ts`, `analyze.ts`, `reify.ts`, `drt/run.ts` or the report specs.
  - T-PS-17 (claimed) touches the SMT encoder only.

## Options considered

### Option A — a `claims` module in `@ts-lean/tsir`

- **Interface:** evidence record types plus a single `judge(evidence[]) → ClaimLevel` in `packages/tsir/src/claims.ts`, importable by every producer package.
- **Seam:** smt and drt could label their own results at the source.
- **Depth / leverage:** high in principle, because one module serves every producer.
- **Locality: poor.**
  - tsir would have to know the DRT report and SMT replay shapes.
  - Those types live in `@ts-lean/drt` and `@ts-lean/smt`, and tsir may not depend on them.
  - So the evidence types would have to move into tsir too, which is a contract migration of three report formats into the IR package.
  - Letting producers "label at the source" recreates the N places that print a level. That is the defect being fixed.
- **Conflicts with ADR-EL-004's charter:** report semantics are not IR data.
- **Rejected.**

### Option B — a new package `@ts-lean/evidence`

- **Interface:** same as A, in a dependency-free package that smt, drt and cli import.
- **Clean seam, but:**
  - ADR-EL-002 fixes the package set, so this needs an ADR change and a human gate.
  - The package would be about 300 lines.
  - Its leverage is no better than C's, because only cli assembles reports: the producers would import it only to label, which is exactly what we don't want.
- **One adapter-free module behind a new package seam:** a hypothetical seam.
- **Rejected.**

### Option C — one `claims` module in `@ts-lean/cli`; producers emit raw evidence; a combined `ts-lean report`

- **Interface:** `packages/cli/src/claims.ts`, which judges raw evidence records.
  - The records are the producers' own output types: theorem introspection, `SolvedQuery` plus the replay outcome, DRT `FunctionReport` plus `DivergenceRecord`, and register entries.
  - Every report (`verify`, `analyze`, the combined `report`) takes its level words and level definitions from it.
- **Seam:** at the report assemblers. cli already depends on every producer.
- **Producers change:** they stop using level words for their own outcomes.
  - smt's replay says `confirmed`/`unconfirmed` instead of `REFUTED`.
  - The DRT gate keeps its `pass`/`fail` gate verdict, which is about harness health, not a claim level.
- **No package-dependency change, no human gate.**
- **Deletion test:** deleting `claims.ts` puts the rule back into verify (four copies), analyze (three functions) and the new report. It earns its keep.
- **Dependency category:** in-process, pure. Tests are evidence tables, with no lake, Z3 or oracle.
- **Chosen.**

### Option D (rejected quickly) — extend `verify.ts`

- Keep the judgement in `verify.ts` and have `verify` read the SMT and DRT reports.
- Rejected because it:
  - welds the judgement to the pipeline D-07 is restructuring;
  - leaves `analyze` with its own copy;
  - makes the heaviest command the only way to see a TESTED level.

## Decision

**Option C.** The details:

1. **`packages/cli/src/claims.ts` is the only place that decides and names a claim level.** It owns:
   - `ALLOWED_AXIOMS` (the only copy; `kernel-audit.ts` imports it to build the Lean audit program, and `scripts/check-lean-axioms.mjs` reaches it through `kernel-audit.ts` as today).
   - The evidence record types.
   - One judge per property kind.
   - The combination rules.
   - The level definitions every report prints (`CLAIM_LEVEL_DEFINITIONS`).
   - `claimInvariants(document)`, which re-judges every recorded claim from its recorded evidence.

2. **Properties (subjects).** A claim is always about one of four subjects, never about a bare declaration:
   - **theorem** — a Lean theorem in the proof library.
     - Evidence: the kernel replay flag and `collectAxioms`.
     - Levels: PROVEN or UNPROVEN.
     - Producer of the evidence: the lake pipeline (D-07).
   - **spec** — a function's SMT queries (`spec` for its `//@ ensures`, `no-fail`).
     - Evidence: the solver tier per query, plus the replay outcome per counterexample (D-06).
     - Levels: BOUNDED(N) or REFUTED; `unconfirmed`/`unknown` are not claims.
     - Producer: smt.
   - **fidelity** — the translation of an exported declaration agrees with the TypeScript.
     - Evidence: the DRT per-function counts, its divergence records, and (after D-06) any SMT replay where the Lean oracle disagreed with the TS.
     - Levels: TESTED(K, seed) or REFUTED; `untested` is not a claim.
     - Producer: drt.
   - **trust point** — an entry of the assumption register.
     - Level: ASSUMED.
     - Producer: the front end's TSIR `assumptions`, plus the manifest's `realmReliances` and fixture deviations, external hypotheses and the model boundary, as registered by `verify` (EL-COMP-013 §4).

3. **Combination rules.** Both readings are kept, each at its own granularity:
   - **Parts of one property combine by the weakest (T-PS-21).**
     - A universal claim needs every part: BOUNDED only when every query of the spec is bounded, at the smallest depth; TESTED only when no case of that declaration diverged or hit the harness.
     - An existential claim needs one part: REFUTED as soon as one replay confirmed.
     - Otherwise the result is the first `unconfirmed`, else the first `unknown`, with its reason.
   - **Independent evidence for one property is headlined by the strongest sound level (ADR-EL-015).** The order is REFUTED > PROVEN > BOUNDED(N) > TESTED(K, seed); weaker levels are listed as supporting evidence.
     - REFUTED dominates because a confirmed counterexample defeats every universal claim.
     - A REFUTED beside a PROVEN or a BOUNDED **for the same property** is a *contradiction*: the verdict fails, and the judge never silently picks one.
   - **ASSUMED is never a headline.** It is what a property *rests on*, and it is listed with the property.

4. **TESTED(K, seed) definition.**
   - K is the declaration's **agreeing** cases (`ok + throw`). Outside-the-model cases are counted, never included in K. The out-of-model count and ratio are printed as parameters.
   - `seed` is the run seed (the declaration's seed is derived from it, EL-COMP-009 §8.6), printed with the profile (`pr`, `nightly`).
   - TESTED requires, for that declaration, K ≥ 1, 0 confirmed divergences, 0 flaky divergences and 0 harness failures.
   - A confirmed divergence makes fidelity REFUTED. Its witness is the minimal input and the replay command.
   - Flaky-only or harness-only results are `untested` with that reason; so is "every case outside the model" and "not run" (not exported, no oracle entry, mutated parameter, refused).

5. **REFUTED needs a replay record (TSL-S8).**
   - A spec is REFUTED only by a replay outcome with `confirmed: true` on the real TypeScript.
   - Once D-06 adds the Lean-oracle answer to the record:
     - an oracle that **disagrees** with the TS on the confirming input also makes that declaration's *fidelity* REFUTED, with a divergence witness;
     - an oracle that **agrees** confirms that the model violates the spec too.
   - An unconfirmed counterexample is never a claim, and it is printed as "not a confirmed bug" (existing analyze wording).

6. **Cross-property invariant.**
   - Suppose a theorem is about a declaration whose fidelity is REFUTED, or one of the declarations it reaches has REFUTED fidelity.
   - Then the theorem keeps PROVEN, because that is a statement about the Lean model under its listed assumptions.
   - It also gains the boundary `fidelity-refuted`, and the combined verdict fails: the model it speaks about disagrees with the TypeScript.

7. **Freshness.**
   - Every evidence document names the TSIR hash of each module it covers: `moduleHash(m) = sha256(toCanonicalJson(m))`.
     - This is added to `packages/tsir/src/canonical.ts` beside `contentHash`.
     - It fits ADR-EL-004's hashing charter; `contentHash` today is per program only.
   - Evidence about a module whose hash differs from the verified program's is judged `stale` (not a claim), and the combined verdict fails.
   - This is the T-P2-12 lesson ("never read a stale report") applied to every evidence source.

8. **Reports.**

   | Document | Change | Levels it prints (all through `claims.ts`) |
   | --- | --- | --- |
   | `tsl-report/1` (`ts-lean verify`) | Adds `project.modules: [{path, tsirHash}]`. `project.claimLevels` becomes `CLAIM_LEVEL_DEFINITIONS` (all five levels plus the non-claims). Theorem status comes from `judgeTheorem`. `validateReport` re-judges every theorem through `claims`. | PROVEN, UNPROVEN; each register entry is ASSUMED |
   | `smt-analyze/3` (`ts-lean analyze`) | Adds `modules: [{path, tsirHash}]`. The row and function verdicts come from `judgeSpec`. REFUTED and unconfirmed rows carry the replay record. | BOUNDED(N), REFUTED, unconfirmed, unknown |
   | `tsl-drt-report/1` (`ts-lean drt`) | Adds `modules: [{path, tsirHash}]`. No level words: it stays raw evidence plus the gate verdict. | none (raw counts) |
   | **`tsl-claims/0` (`ts-lean report`, new)** | The combined per-property report (described below). | PROVEN, BOUNDED(N), TESTED(K, seed), REFUTED, ASSUMED, plus the non-claims |

   Details of `tsl-claims/0`:
   - **Inputs:** `--verify <tsl-report/1> --smt <smt-analyze/3> --drt <tsl-drt-report/1> [--divergences <file>]`.
   - **Per declaration:** `spec`, `fidelity`, `theorems[]` and `assumed[]`, each with its headline level, its parameters, its supporting evidence and a reference into the source document. It also has `summary` counts per level, `contradictions`, `stale` and `verdict`.
   - **Verdict:** `pass` iff the input reports' own verdicts pass, and there is no contradiction, no stale evidence, no REFUTED and no violated invariant.
   - **Exit codes:** 0 pass, 1 fail, 2 usage or unreadable evidence.
   - **Format:** canonical JSON with no timestamps, so it is byte-identical for identical inputs.
   - **Home:** `ts-lean report` is the command `.plan/ARCHITECTURE.md` §2 already lists (`extract|translate|verify|drt|analyze|report`) and that nothing implements yet.

9. **Gate (TSL-S8, T-PS-07's acceptance).**
   - `scripts/check-report-claims.mjs <tsl-claims.json>` is a thin wrapper, like `check-lean-axioms.mjs` over `kernel-audit.ts`.
     - It imports `claimInvariants` and re-judges every level from the evidence recorded in the document.
     - It exits 1 on any violation, e.g. a PROVEN whose axioms include `sorryAx` or that lacks `kernelChecked`, a REFUTED without a confirmed replay record, a BOUNDED with a non-bounded query, a TESTED with a divergence or K = 0, or stale evidence.
   - `scripts/check-steps/90-report-claims.mjs` runs on the corpus inside `pnpm check`:
     - `ts-lean verify --gate --report <tmp>/verify.json`;
     - `ts-lean analyze --out <tmp>/smt.json`;
     - reuse `.reports/tsl/drt/pr.json` written by step 80, or re-run `drt --profile pr --out <tmp>`;
     - `ts-lean report … --out <tmp>/claims.json`;
     - `node scripts/check-report-claims.mjs <tmp>/claims.json`.
   - It gets a new DoD merge-gate row.

10. **T-PS-07 is delivered by this epic in full:** its goal, its script name, its check step, and both of its acceptance lines. D-01 decides the `.plan` bookkeeping (recommendation: close T-PS-07 as delivered by CLAIM-05, which unblocks T-PS-09 and T-P6-03a/b/c).

## Rationale

- **Locality.** One module owns what PROVEN, BOUNDED, TESTED, REFUTED and ASSUMED mean. A change to the allowed axioms, or to the rule that K counts only agreeing cases, lands in one file. Today the PROVEN rule has four copies and two axiom lists.
- **Leverage.**
  - Four reports and one gate read the same judges.
  - The TSL-S8 gate is no longer a separate re-implementation: it re-runs the same judges against the recorded evidence, which is what a tampered-report test needs.
- **Seam placement.**
  - The seam sits where evidence is *assembled*: cli, the only package that already depends on every producer.
  - Producers stay free of report semantics. smt no longer says REFUTED, which only a replay-confirmed and judged outcome may say.
  - The package-dependency rules and ADR-EL-002 are untouched, so there is no human gate.
- **Soundness.**
  - Every level is re-derivable from recorded evidence (`claimInvariants`).
  - Stale evidence is a failure, not a claim.
  - REFUTED against a universal claim is a contradiction, never silently resolved.
  - A PROVEN theorem about a declaration whose translation was refuted is flagged, which is ARCHITECTURE §6's rule made checkable.
- **Cost.** Moderate.
  - Most of the logic already exists (`aggregateVerdict` and its tests, the PROVEN condition) and moves.
  - The new work is the TESTED/ASSUMED judges, `tsl-claims/0`, module hashes and the gate: work T-PS-07 already owes.

## Interface sketch

```ts
// packages/cli/src/claims.ts — the one claim-level judgement (ADR-EL-015, ARCHITECTURE §6)

/** The axioms a PROVEN theorem may rest on (CONVENTIONS §3): the only copy.
 * kernel-audit.ts builds the Lean audit program's `allowedAxioms` from it. */
export const ALLOWED_AXIOMS: readonly string[] = ["propext", "Classical.choice", "Quot.sound"]

/** A claim: what a report may state about a property. */
export type Claim =
  | { readonly level: "PROVEN" }
  | { readonly level: "BOUNDED"; readonly depth: number }
  | { readonly level: "TESTED"; readonly cases: number; readonly seed: number; readonly profile: string; readonly outOfModel: number }
  | { readonly level: "REFUTED"; readonly witness: Witness }
  | { readonly level: "ASSUMED"; readonly register: string; readonly kind: string }

/** Not a claim: reported with its reason, never counted as evidence. */
export type NoClaim =
  | { readonly level: "UNPROVEN"; readonly reason: string }     // a theorem the kernel/axiom rule rejects
  | { readonly level: "unconfirmed"; readonly reason: string }  // a counterexample replay did not confirm
  | { readonly level: "unknown"; readonly reason: string }      // no trustworthy solver answer / no query
  | { readonly level: "untested"; readonly reason: string }     // not run, only outside, flaky or harness
  | { readonly level: "stale"; readonly reason: string }        // evidence about another TSIR

export type Judgement = Claim | NoClaim

/** Replay-confirmed witnesses: tsl-value/0 JSON (D-04 codec). */
export type Witness =
  | { readonly source: "smt-replay"; readonly query: "spec" | "no-fail"; readonly input: readonly unknown[]; readonly outcome: unknown; readonly rounds: number }
  | { readonly source: "drt"; readonly kind: string; readonly input: readonly unknown[]; readonly replay: string }
  | { readonly source: "smt-replay-oracle"; readonly input: readonly unknown[]; readonly ts: unknown; readonly lean: unknown } // D-06

/* ---- evidence: the producers' raw facts (no level words) ---- */

export interface TheoremEvidence { readonly name: string; readonly kernelChecked: boolean; readonly axioms: readonly string[] }

/** D-06 owns this record's producer; claims needs exactly these fields. */
export interface ReplayOutcome {
  readonly confirmed: boolean
  readonly reason?: string
  readonly input: readonly unknown[]           // tsl-value/0
  readonly ts: unknown                          // what the real TS did
  readonly oracle?: "agrees" | "disagrees" | "outside" | "not-run"
  readonly rounds?: number
}

export type QueryEvidence =
  | { readonly query: "spec" | "no-fail"; readonly tier: "bounded"; readonly depth: number }
  | { readonly query: "spec" | "no-fail"; readonly tier: "unknown"; readonly reason: string }
  | { readonly query: "spec" | "no-fail"; readonly tier: "counterexample"; readonly exact: boolean /* removed by T-CLAIM-07 (C08.12) */; readonly replay: ReplayOutcome }

// T-CLAIM-07 (C08.12): the `exact` field above was deleted from the code. Exactness is spent in the replay (an exact
// counterexample is never re-solved; a havoc one is block-and-re-solved, spec 010 section 7), and the level of a
// counterexample rests on `replay.confirmed` alone. Decision 1 stands unchanged; the shipped `QueryEvidence` is
// `{query, tier, replay}` for the counterexample tier.

export type FidelityEvidence =
  | { readonly run: true; readonly profile: string; readonly seed: number; readonly agree: number; readonly outOfModel: number;
      readonly divergences: readonly { readonly kind: string; readonly status: "confirmed" | "flaky"; readonly input: readonly unknown[]; readonly replay: string }[];
      readonly harness: number }
  | { readonly run: false; readonly reason: string }

export interface RegisterEntry { readonly id: string; readonly kind: string }

/* ---- judges: one per subject; pure; the only producers of level words ---- */

export function judgeTheorem(e: TheoremEvidence): { readonly level: "PROVEN" } | { readonly level: "UNPROVEN"; readonly reason: string }
/** T-PS-21: REFUTED on one confirmed replay; BOUNDED(min depth) only when every query is bounded
 * (and there is at least one); else first unconfirmed, else first unknown. */
export function judgeSpec(queries: readonly QueryEvidence[]): Judgement
/** TESTED(K = agreeing cases, run seed) only with K ≥ 1 and no divergence/flaky/harness;
 * a confirmed DRT divergence or an oracle-disagreeing SMT replay is REFUTED. */
export function judgeFidelity(drt: FidelityEvidence, oracleReplays: readonly ReplayOutcome[]): Judgement
export function judgeAssumption(e: RegisterEntry): Extract<Claim, { level: "ASSUMED" }>
/** Independent evidence for one property: REFUTED > PROVEN > BOUNDED > TESTED; a REFUTED beside
 * a universal claim is a contradiction (returned, never resolved). */
export function headline(js: readonly Judgement[]): { readonly headline: Judgement; readonly supporting: readonly Judgement[]; readonly contradiction: boolean }

/** The definitions every report prints (project.claimLevels / claimLevels). */
export const CLAIM_LEVEL_DEFINITIONS: Readonly<Record<Judgement["level"], string>>

/** Re-judge every level a tsl-report/1, smt-analyze/3 or tsl-claims/0 document records from the
 * evidence it records; each string is a located violation. Used by validateReport, analyze's
 * self-check, `ts-lean report`, and scripts/check-report-claims.mjs. */
export function claimInvariants(doc: unknown): readonly string[]
```

```ts
// packages/tsir/src/canonical.ts (addition)
/** sha256 of a module's canonical JSON: evidence documents name the modules they cover by it. */
export function moduleHash(module: TsirModule): string
```

## Consequences for the plan

The CLAIM epic's tasks. IDs are for the writer to finalize.

- **CLAIM-01 — `claims.ts` and its tests.**
  - Deliver the interface above.
  - `kernel-audit.ts` imports `ALLOWED_AXIOMS` from it; its own constant (:48) is deleted.
  - Add `moduleHash` to `@ts-lean/tsir`.
  - Tests: `packages/cli/test/claims.test.ts` as evidence tables. They cover:
    - every level and non-claim;
    - the T-PS-21 table (moved from `analyze.test.ts:416–441` `describe("aggregateVerdict")`: **delete it there**, replace, don't layer);
    - PROVEN with `sorryAx`, a local axiom, `native_decide`'s auxiliary axiom, or without `kernelChecked` → UNPROVEN;
    - K = agreeing cases only;
    - flaky or harness → untested;
    - the headline order and the contradiction;
    - stale evidence.
  - No lake, Z3 or oracle.
- **CLAIM-02 — `verify` reads its levels from `claims`.**
  - **Deletes** `verify.ts:39` `ALLOWED_AXIOMS`, the PROVEN conditions at :529 and :920–924 (their failure messages come from `judgeTheorem`'s reason), and the invariant lines :750–751. `validateReport` calls `claimInvariants`.
  - `claimLevels` text (:611–614) becomes `CLAIM_LEVEL_DEFINITIONS`.
  - `tsl-report/0` → `tsl-report/1` with `project.modules[{path, tsirHash}]`; the decoder refuses `tsl-report/0` with a clear message.
  - EL-COMP-013 §2, §3 and §6 updated: BOUNDED, TESTED, REFUTED and ASSUMED are no longer "reserved"; each register entry is ASSUMED. CCR.
  - Regenerate `packages/cli/test/golden/corpus.report.digest.json`.
  - Existing `verify.test.ts` scratch-proof tests stay; they are behaviour at the command's interface.
  - **Coordinate with the D-07 PIPE tasks that restructure `verify.ts`:** land CLAIM-02 first, or rebase it onto PIPE's pipeline module. The judges do not move either way.
- **CLAIM-03 — `analyze` and smt read their levels from `claims`.**
  - `ReplayEvidence.verdict: "REFUTED" | "unconfirmed"` (`reify.ts:427–442`) becomes the D-06 `ReplayOutcome` (`confirmed: boolean`, `oracle?`). **Depends on D-06's RUN task that changes the replay record.**
  - **Deletes** from `analyze.ts`:
    - the `Verdict` type (:174);
    - `aggregateVerdict` (:365);
    - the level mapping in `queryVerdict` (:381) and `replayedVerdict` (:343).
  - `benchEntryVerdict` keeps only its orchestration (decide `spec` first, stop at the first confirmed replay) and calls `judgeSpec`.
  - `smt-analyze/2` → `smt-analyze/3` with `modules[{path, tsirHash}]`. The `unambiguous` sentinel workaround (:239) goes with D-04, not here.
  - EL-COMP-010 §6 and §7: the verdict vocabulary is judged by `claims`; REFUTED needs the replay record. CCR.
- **CLAIM-04 — DRT evidence carries module hashes.**
  - `tsl-drt-report/0` → `tsl-drt-report/1` with `modules[{path, tsirHash}]`, in `drt/src/run.ts` `DrtReport` and `mergeReports`.
  - No level words are added to drt.
  - EL-COMP-009 §8.6: defines TESTED(K, seed) as K = agreeing cases, with a pointer to `claims`. CCR.
- **CLAIM-05 — `ts-lean report` and `tsl-claims/0`.**
  - Deliver `packages/cli/src/commands/report.ts`, which is auto-loaded (PROTOCOL §8 append-only), with the inputs, freshness check, per-property judgement, contradictions, the `fidelity-refuted` boundary, canonical output and exit codes.
  - Also `scripts/check-report-claims.mjs` and `scripts/check-steps/90-report-claims.mjs`, a new DoD merge-gate row, and KPI-GATES TSL-S8's command (unchanged name).
  - EL-COMP-013 §7 (new): the combined report. Update ARCHITECTURE §6's producer column (TESTED: drt evidence judged by cli `claims`; ASSUMED: the register built from front/TSIR by verify). `docs/cli.md`. CCR.
  - Tests: `packages/cli/test/report.test.ts` on hand-built evidence documents, covering:
    - every level;
    - a tampered PROVEN (`sorryAx`) → `check-report-claims` exit 1 (T-PS-07 acceptance);
    - a REFUTED with no replay → exit 1 (TSL-S8);
    - a stale module → fail;
    - a contradiction → fail;
    - two runs byte-identical.
  - Plus the corpus run in check step 90 (T-PS-07 acceptance: exit 0 on the corpus).
  - Closes T-PS-07.
- **Order:**
  - CLAIM-01 first.
  - Then CLAIM-02, CLAIM-03 (after D-06's replay-record task) and CLAIM-04, in parallel. Their files are disjoint apart from `claims.ts` imports.
  - CLAIM-05 last.
- **Spec and ADR:** EL-COMP-013, 010 and 009 change (one CCR per task that edits them). No ADR changes, and ADR-EL-015 is implemented, not reopened. ARCHITECTURE §6 gets a wording update, not a rule change.

## Migration path

1. **CLAIM-01** adds `claims.ts` and `moduleHash`. `kernel-audit.ts` switches its import, and `analyze.ts` temporarily re-exports `aggregateVerdict` as a call to `judgeSpec`, so both old and new tests pass.
2. **CLAIM-02** switches `verify` to the judges and to `tsl-report/1`, and regenerates the digest golden.
3. **CLAIM-04** adds module hashes to the DRT report.
4. **CLAIM-03**, after D-06's replay record lands, switches `analyze` to `judgeSpec` and `smt-analyze/3`, and deletes the re-export and the moved tests.
5. **CLAIM-05** adds `ts-lean report`, the gate script and check step 90.

Each step keeps `pnpm check` green.

## Verification

- `grep -rn "Quot.sound" packages/*/src` finds exactly one TypeScript definition, `claims.ts`, plus the documentation comments.
- `grep -rnE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/{smt,drt}/src` finds nothing: producers carry no level words.
- `claims.test.ts` covers every level and non-claim, including the T-PS-21 table.
- `report.test.ts`:
  - a tampered PROVEN makes `check-report-claims` exit 1;
  - a REFUTED without a replay record makes it exit 1 (TSL-S8);
  - stale evidence and contradictions fail;
  - two runs are byte-identical.
- `pnpm check` step 90 exits 0 on the corpus. The combined report shows TESTED(K, seed) for every run corpus declaration, BOUNDED/REFUTED/unknown per analyzed function, and PROVEN theorems with their ASSUMED register entries.
- T-PS-07's two acceptance lines hold verbatim.

## Open risks

- **Check-step cost.** Step 90 runs `verify` and `analyze` on the corpus inside `pnpm check`.
  - Mitigation: reuse step outputs that already exist (the lake build of steps 75/76, the DRT pr report of step 80); D-07's pipeline module should expose `verify` without re-building.
  - If it is still too slow, run the gate on the CI job only. Never skip it silently: a skipped gate is recorded as skipped and fails, as `verify` does.
- **D-06 replay record timing.** CLAIM-03 cannot finish before D-06's replay record exists.
  - Mitigation: CLAIM-01's `ReplayOutcome` is D-06's record shape, agreed here.
  - If D-06 changes a field, the change is to `claims.ts` only.
- **Scope of "spec" claims.** SMT can never make a spec PROVEN (ADR-EL-015: only through a reconstructed Lean proof, which no task plans). Linking a user theorem to a `//@ ensures` so that a spec can be PROVEN would need front/proof-library support that no evidence source provides today. It is stated as not existing, never approximated.
- **KPI wording.** KPI-GATES' TSL-S8 row keeps the command `node scripts/check-report-claims.mjs`, which now takes the `tsl-claims/0` path. If the reviewer wants the KPI row to name `ts-lean report --gate` instead, that is a wording change in `.plan/KPI-GATES.md`, not a decision change.
