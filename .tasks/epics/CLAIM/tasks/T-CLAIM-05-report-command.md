---
id: T-CLAIM-05
title: "ts-lean report: the combined per-property claims report and its gate (TSL-S8)"
phase: CLAIM
lane: evidence
status: claimed
owner: impl-T-CLAIM-05
claimed_at: 2026-10-06T04:19Z
size: M
priority: critical-path
depends_on: [T-CLAIM-02, T-CLAIM-03, T-CLAIM-04, T-CLAIM-06, T-OUT-02]
human_gate: null
touches:
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
  - "scripts/check-report-claims.mjs"
  - "scripts/check-steps/90-report-claims.mjs"
  - "spec/process/definitions-of-done.md"
  - ".plan/KPI-GATES.md"
  - "spec/components/013-tsl-report.md"
  - ".plan/ARCHITECTURE.md"
  - "docs/cli.md"
kpis: [TSL-S8, TSL-S4]
adrs: [ADR-EL-015, ADR-EL-014]
evidence: []
ccr: CCR-EL-215
decision: [D-08, D-10]
findings: [C08.8, C08.4, C08.5, C08.6, C08.7, C08.9]
fulfils: [T-PS-07]
relates: [T-PS-09, T-P6-03a, T-P6-03b, T-P6-03c]
---

# T-CLAIM-05 — ts-lean report: the combined per-property claims report and its gate (TSL-S8)

## Goal
`ts-lean report --verify <tsl-report/1> --smt <smt-analyze/3> --drt <tsl-drt-report/1> [--divergences <file>] --out <file>` reads the three evidence documents and does five things:
- refuses stale ones against the verified TSIR hashes;
- judges every property of every declaration through `claims`: the spec (BOUNDED(N) / REFUTED), the fidelity (TESTED(K, seed) / REFUTED), the theorems (PROVEN) and the trust points (ASSUMED);
- flags contradictions and the `fidelity-refuted` boundary;
- embeds the evidence it judged;
- writes canonical `tsl-claims/0`.

The gate is `scripts/check-report-claims.mjs`:
- **No argument:** it builds the corpus's combined report in a temporary directory and checks it. Check step 90 runs this mode.
- **With a path:** it checks that document.

Either way it re-judges every level from the recorded evidence and exits 1 on any violation. Spec 013 §7, the DoD row, the KPI-GATES TSL-S8 row, ARCHITECTURE §6 and `docs/cli.md` are updated. This delivers `.plan` task T-PS-07, and unblocks T-PS-09 and T-P6-03a/b/c.

## Why
- **C08.6.** No report shows a property's levels side by side. ARCHITECTURE §6's rule ("a report may never print PROVEN for a property that relies on BOUNDED/TESTED evidence") has no single enforcement point. T-PS-07 (critical-path, every prerequisite done) owes exactly this report and its gate, and KPI TSL-S8 (hard) is measured by it.
- **C08.4, C08.5.** TESTED and ASSUMED now have evidence (T-CLAIM-04, T-CLAIM-02), but no report prints them per property.

## Findings addressed
- **C08.7 (tsirHash binding; amended 2026-10-05, `[claude-filer20]`, from the T-CLAIM-02 review):** `project.modules[].tsirHash` of `tsl-report/1` is only shape-checked (64 lowercase hex, sorted, unique, non-empty on pass); nothing ties it to the declarations in the report. This task binds it, see the Deliverable below.
- **C08.4:** fully. TESTED(K, seed) is printed per declaration by `judgeFidelity`.
- **C08.5:** fully. Every trust point a property rests on is printed as ASSUMED.
- **C08.6:** fully (`fulfils: [T-PS-07]`).

## Decision
- **D-08 Decision 3** (combination), **6** (the cross-property invariant), **7** (freshness), **8** (the `tsl-claims/0` row: inputs, per-declaration content, verdict, exit codes, canonical output, `ts-lean report` as ARCHITECTURE §2's listed command) and **9** (the gate and check step 90). D-08 CLAIM-05.
- **D-08 §10 and D-10 §10:** T-PS-07 is delivered in full by T-CLAIM-05, claimed and merged together (D-01 §3).
- **D-08 Open risks:**
  - step 90's cost is measured and recorded, and step 90 never skips silently;
  - the KPI-GATES TSL-S8 command keeps its name.
- **D-10 §8:** `.plan/ARCHITECTURE.md` order OUT-02 → CLAIM-05 → PIPE-06; spec 013 order … CLAIM-02 → CLAIM-05.
- **V8 note:** this is the only CLAIM task after CLAIM-01 that edits `claims.ts`. It adds the `tsl-claims/0` view and its invariants; CLAIM-02 and CLAIM-03 precede it.

## Read first
- `.tasks/decisions/D-08-claim-levels.md` Decision 3–9, Consequences CLAIM-05, Verification, Open risks.
- `packages/cli/src/claims.ts` and `packages/cli/test/claims.test.ts` (T-CLAIM-01).
- The three evidence formats as they now exist:
  - `tsl-report/1` (T-CLAIM-02; spec 013 §2–§4);
  - `smt-analyze/3` (T-RUN-03, T-CLAIM-03; spec 010);
  - `tsl-drt-report/1` (T-CLAIM-04; spec 009 §8.6) and `divergences.json`.
- `packages/cli/src/main.ts`: commands are auto-loaded from `commands/<name>.ts` (PROTOCOL §8 append-only).
- `.plan/phases/PS-smt/tasks/T-PS-07-*.md` (goal and acceptance, verbatim below), `.plan/KPI-GATES.md:100` (TSL-S8 row), `.research/09-kpis.md:29` (TSL-S8 definition: "SMT counterexamples in reports not replayed on real TS" = 0), and `.plan/ARCHITECTURE.md` §2 (command list) and §6.
- `scripts/check-steps/README.md` (band 90–99: report checks), `spec/process/definitions-of-done.md` (merge-gate table, append rule), `scripts/check-steps/80-drt-pr.mjs` (the temp-dir pattern: a step writes no tracked file).

## Deliverables
- **`packages/cli/src/claims.ts`:**
  - the `ClaimsDocument` view (`tsl-claims/0`);
  - `claimInvariants` extended to it, re-judging each property's headline, supporting list, contradiction flag, boundaries and the verdict from the embedded evidence;
  - `combineClaims(verify, smt, drt, divergences?)`, the pure function that produces the document. `report.ts` does only I/O.
- **`packages/cli/test/claims.test.ts`:** `combineClaims` and the `tsl-claims/0` invariant cases.
- **`packages/cli/src/commands/report.ts`:**
  - arguments, help, reading and decoding the inputs (a wrong format, e.g. `tsl-report/0`, exits 2 with the message);
  - `combineClaims`;
  - `claimInvariants` self-check (a violation is an internal error, exit 1, nothing written);
  - canonical write (`toCanonicalJson`);
  - a text summary per level;
  - exit 0 pass / 1 fail / 2 usage or unreadable evidence.
- **`packages/cli/test/report.test.ts`:** hand-built evidence documents (see Tests).
- **`scripts/check-report-claims.mjs`:**
  - **With `<tsl-claims.json>`:** decode, run `claimInvariants`, and require `verdict === "pass"` and no violation; exit 1 otherwise, printing each violation as `check-report-claims: <located violation>`.
  - **Without an argument:** in `mkdtemp` run, with `--experimental-strip-types packages/cli/src/main.ts`:
    1. `verify --gate --report <tmp>/verify.json`;
    2. `analyze --out <tmp>/smt.json`;
    3. `drt --profile pr --out <tmp>/drt`;
    4. `report --verify … --smt … --drt <tmp>/drt/pr.json --divergences <tmp>/drt/divergences.json --out <tmp>/claims.json`;
    5. then check `<tmp>/claims.json` as above.

    Remove the temp dir in `finally`. A failing sub-command fails the gate with its exit code and output; nothing is skipped silently.
- **`scripts/check-steps/90-report-claims.mjs`:** `title`; `run()` spawns `node scripts/check-report-claims.mjs` with `stdio: "inherit"`.
- **`spec/process/definitions-of-done.md`:** a new merge-gate row, `node scripts/check-report-claims.mjs`, "The combined claims report of the corpus (T-CLAIM-05, EL-COMP-013 §7, ADR-EL-015, TSL-S8; check-step 90-report-claims.mjs) …", numbered as the next free live number at merge time.
- **`.plan/KPI-GATES.md`, TSL-S8 row:**
  - the target reads "0 SMT counterexamples in reports not replayed on the real TypeScript (every REFUTED carries a confirming replay record, re-judged by `claims`)", aligned with `.research/09-kpis.md:29`;
  - the command is unchanged, `node scripts/check-report-claims.mjs`.
- **`spec/components/013-tsl-report.md` §7 (new), "The combined claims report (`tsl-claims/0`)":**
  - inputs, freshness, the per-declaration properties, the combination rules (weakest by parts, strongest headline, contradiction), `fidelity-refuted`, the verdict, exit codes, canonical output;
  - the gate;
  - the CCR citation.
- **`.plan/ARCHITECTURE.md` §6, the producer column:**
  - PROVEN: lake evidence judged by `claims`;
  - BOUNDED and REFUTED: smt tiers and replay judged by `claims`;
  - TESTED: drt evidence judged by `claims`;
  - ASSUMED: the register `verify` builds from the front end's TSIR assumptions.

  §2's `report` command now exists.
- **`docs/cli.md`:** `ts-lean report`, with its inputs, exit codes and the gate.

## Amendment: bind `tsirHash` to the declarations (C08.7)
- **In `combineClaims` and the `tsl-claims/0` invariants:** `modules` (taken from verify's `project.modules`) must cover exactly the module paths the document's declarations (verify `declarations[].module`, smt rows' `module`, DRT functions' modules) refer to: a declaration whose module has no `modules` entry, and a `modules` entry that no declaration, smt row or DRT function refers to while the verify report lists extracted declarations, are located violations. Freshness of smt and DRT evidence is judged against these hashes (already above); the hash itself must not be a free-floating string.
- **In the gate's no-argument mode (`scripts/check-report-claims.mjs`):** it runs `verify` on the corpus in the same temporary directory, so it also recomputes each module's hash from a fresh extraction (`moduleHash`, `packages/cli/src/claims.ts`) and requires `claims.modules[].tsirHash` to equal it: a hash edited in the document (or evidence produced for another TSIR) fails the gate. With a path argument, the document alone cannot recompute a hash; the gate then checks the declaration/module coverage above and says in its output that hashes were not re-derived (never a silent pass).
- **Tests (`report.test.ts`, `claims.test.ts`):** a `modules[].tsirHash` replaced by another valid 64-hex string in a hand-built document with a fresh extraction available → gate exits 1; a declaration of a module absent from `modules` → violation; an unreferenced module entry → violation; mutation proof: drop the coverage check, drop the recomputation, compare only shape.

## Interface
```ts
// packages/cli/src/claims.ts (additions)
export interface PropertyClaim {
  readonly headline: Judgement
  readonly supporting: readonly Judgement[]
  readonly contradiction: boolean
  readonly evidence: unknown        // the exact evidence judged (QueryEvidence[] / FidelityEvidence + ReplayOutcome[] / TheoremEvidence)
  readonly ref: string              // "smt:functions[3,4]" / "drt:functions[12]" / "verify:theorems[7]"
}
export interface DeclarationClaims {
  readonly id: string; readonly module: string
  readonly spec: PropertyClaim | null
  readonly fidelity: PropertyClaim | null
  readonly theorems: readonly (PropertyClaim & { readonly name: string; readonly boundaries: readonly string[]; readonly assumed: readonly string[] })[]
  readonly assumed: readonly Extract<Claim, { level: "ASSUMED" }>[]
}
export interface ClaimsDocument {
  readonly format: "tsl-claims/0"
  readonly inputs: {
    readonly verify: { readonly format: string; readonly sha256: string }
    readonly smt: { readonly format: string; readonly sha256: string }
    readonly drt: { readonly format: string; readonly sha256: string; readonly profile: string; readonly seed: number }
    readonly divergences: { readonly sha256: string } | null
  }
  readonly modules: readonly { readonly path: string; readonly tsirHash: string }[]   // the verified TSIR (from verify)
  readonly claimLevels: typeof CLAIM_LEVEL_DEFINITIONS
  readonly declarations: readonly DeclarationClaims[]                                  // sorted by id
  readonly summary: Readonly<Record<Judgement["level"], number>>                       // headline counts (ASSUMED: entries)
  readonly contradictions: readonly { readonly id: string; readonly property: string; readonly levels: readonly string[] }[]
  readonly stale: readonly { readonly source: "smt" | "drt"; readonly module: string; readonly reason: string }[]
  readonly findings: readonly { readonly id: string; readonly kind: "translation-divergence" | "harness"; readonly detail: string }[]  // D-06 replay findings
  readonly verdict: "pass" | "fail"
  readonly verdictReasons: readonly string[]                                           // empty iff pass
}
/** Pure: no I/O, no clock. Verdict pass iff verify.verdict and drt.verdict are "pass", no contradiction, no stale
 *  evidence, no REFUTED headline, no fidelity-refuted boundary, no replay finding, no violated invariant. */
export function combineClaims(verify: VerifyReportView, smt: AnalyzeReportView, drt: DrtReportView & { readonly functions: readonly unknown[] }, divergences: unknown | null, inputs: ClaimsDocument["inputs"]): ClaimsDocument
```

## Instructions
1. **Claim this task and T-PS-07 in one commit, with the same owner** (`fulfils`, D-01 §3). Reserve a CCR (one, cited by 013 and `spec/README.md`).
2. **Measure the corpus first,** and record it in the handoff: run the no-argument pipeline by hand (verify, analyze, drt pr) and count the analyze rows judged REFUTED and the DRT declarations with divergences.
   - Under D-08 a REFUTED headline fails the combined verdict. If the corpus has any, step 90 cannot pass as decided.
   - In that case stop under PROTOCOL §10 and set the task `blocked`. Record the rows and propose a superseding decision (for example, whether a confirmed `no-fail` counterexample on a fixture is a gate failure or a reported finding).
   - Never weaken the gate (PROTOCOL §11.4).
3. **`combineClaims` and the `tsl-claims/0` invariants,** test-first in `claims.test.ts`:
   - declarations are keyed by TSIR id (`v:<module>#<fn>` for analyze rows; DRT `key`; verify declarations and theorems' `about`);
   - freshness is per module path against verify's `project.modules`;
   - `headline` per property, and `theoremBoundaries` over verify's `deps`;
   - D-06 replay findings are copied into `findings`.
4. **`report.ts`, then `report.test.ts`.**
5. **`scripts/check-report-claims.mjs` and step 90,** then their DoD row. Run `node spec/scripts/check-dod-table.mjs`.
6. **Measure.** Run `time node scripts/check-report-claims.mjs` on the worktree and record it in the handoff (D-08 Open risk: cost). It must pass with exit 0.
7. **Update the docs:** spec 013 §7, KPI-GATES, ARCHITECTURE §6/§2 and `docs/cli.md`; add the CCR entry to `spec/README.md` (append-only cell).
8. **Run** `pnpm check` and `node .tasks/tracker.mjs`.
9. **Merge commit:** set T-PS-07 `done` with a handoff entry in each task pointing to the other (D-01 §3).

## Tests replaced (deleted / moved)
- **New at the interface** (`packages/cli/test/report.test.ts`, hand-built evidence documents, no processes except the gate script, which runs in the documents' modes):
  - **every level appears:**
    - PROVEN with its ASSUMED entries;
    - BOUNDED(N);
    - TESTED(K, seed) with `outOfModel` as a parameter;
    - REFUTED from smt and from drt;
    - the non-claims unconfirmed, unknown, untested and stale;
  - **T-PS-07 acceptance, tampered:** a document whose PROVEN theorem's axioms include `sorryAx` → `node scripts/check-report-claims.mjs <tampered>` exits 1;
  - **TSL-S8:** a REFUTED spec whose embedded replay record lacks `input`/`result` or has `confirmed: false` → exit 1;
  - a stale smt module (hash differs) → verdict fail, `stale` lists it;
  - a REFUTED spec beside a BOUNDED from another source for the same property → contradiction, verdict fail;
  - a theorem about `f` whose dependency `g` has REFUTED fidelity → boundary `fidelity-refuted`, verdict fail;
  - a `tsl-report/0` input → `ts-lean report` exits 2 with the message;
  - two runs on the same inputs → byte-identical output.
- **New** (`claims.test.ts`): `combineClaims` and the `tsl-claims/0` invariants, red and green.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `verify.test.ts`, `analyze.test.ts`, the DRT gate tests, and checks 76/80 (step 90 reuses their products only through fresh runs).

## Acceptance criteria
- [ ] **T-PS-07 acceptance, verbatim:** "`node scripts/check-report-claims.mjs` exits 0 on the corpus report".
- [ ] **T-PS-07 acceptance, verbatim:** "a tampered report (PROVEN with `sorryAx`) makes it exit 1". This is `report.test.ts`, plus a manual run on a tampered copy, recorded in the handoff.
- [ ] **T-PS-07 acceptance, verbatim:** "`pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied".
- [ ] `pnpm vitest run packages/cli/test/report.test.ts packages/cli/test/claims.test.ts` → all pass.
- [ ] `node spec/scripts/check-dod-table.mjs` → exit 0 (step 90 has its row).
- [ ] The corpus combined report (from step 6) shows:
  - TESTED(K, seed) for every declaration DRT ran;
  - a BOUNDED, REFUTED or unknown headline for every analyzed function;
  - PROVEN theorems with their ASSUMED entries.

  Paste `jq '.summary'` of it in the handoff (D-08 Verification).
- [ ] `rg -nE '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src --glob '!claims.ts'` → no match (D-08: only `claims.ts` produces level words).
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `node .tasks/tracker.mjs` exits 0; T-PS-07 is `done` in the merge commit.

## Pitfalls
- **A skipped gate is a failed gate** (D-08 Open risks). If a sub-command fails in the no-argument mode, step 90 fails with its output; never "skip because Lean is missing".
- **The strongest level headlines, the weakest part decides** (D-08 §3). Do not collapse the two rules: the weakest part decides within a property, and the strongest sound level headlines across independent sources.
- **ASSUMED is never a headline.** It is listed with what rests on it (D-08 §3).
- **"A fake theorem reported as PROVEN"** (T-P2-43 review). The combined report reuses verify's attribution (`about`); it never matches theorem names to declarations by text.
- **Contradictions must be visible.** A contradiction is never resolved silently. It is listed, and the verdict fails.

## Out of scope
- Kernel-checked SMT (PROVEN for a spec via reconstructed proofs): ADR-EL-015, no task plans it, and D-08 Open risks states it as not existing.
- Linking user theorems to `//@ ensures` (D-08 Open risks).

## Amendment (2026-10-05, `[claude-filer21]`): non-finite counts and the declaration-row status binding (C08.8)
- **NaN and infinite summary counts.** The summary comparisons of `claimInvariants` (`packages/cli/src/claims.ts`, the two `summary.<k>: recorded <JSON.stringify(...)>` messages, about :403 and :496) print a recorded `NaN` or `Infinity` as `null` (`JSON.stringify`), indistinguishable from a recorded null. Render the recorded value with one helper that prints non-finite numbers as `NaN` / `Infinity` / `-Infinity` and everything else through `JSON.stringify`. Test in `claims.test.ts`: a hand-built document with `summary.proven = NaN` and one with `Infinity` report "recorded NaN" / "recorded Infinity", and a `null` reports "recorded null". Mutation: revert the helper and the NaN case fails by name.
- **Per-declaration row statuses bound to the evidence.** The C08.7 amendment above binds `modules[].tsirHash` to the declarations' module paths and (gate, no-argument mode) to a fresh extraction. It does not state that each declaration row's extraction, translation and build status is bound to the recorded verify steps and TSIR module hashes. Extend the deliverables: `combineClaims` and the `tsl-claims/0` invariants re-derive, for every declaration row, the extraction, translation and build status from verify's recorded `steps` and `declarations[]` entries (the module's step status and the declaration's refusal or outcome) and require equality with the recorded row; a row claiming extracted / translated / built for a module with no `modules[]` hash entry, or whose verify step failed or was skipped, is a located violation. Tests: a hand-built document with one row's status flipped from refused to translated, and a build status ok under a failed build step, is rejected by name in `claims.test.ts` and through the gate with a path argument; mutation: skip the row re-derivation and both fail. (T-CLAIM-06 re-judges per-declaration theorem statuses and the summary counts only.)

## Amendment (2026-10-06, `[claude-filer22]`): spec 013 §7 cites the TESTED definition; old DRT reports are refused with a hint (C08.9)
T-CLAIM-04 (merged) cites "EL-COMP-013 §7" for `judgeFidelity`, and EL-COMP-009 §8.6 defines `TESTED(K, seed)` as the agreeing cases (ok and throw) with the DRT report's `modules` scope being every `apps/` module even under `--only`. Section 013 §7 does not exist yet; this task creates it, so it owes those citations.
- **`spec/components/013-tsl-report.md` §7 (explicit line):** §7 must cite EL-COMP-009 §8.6 and restate the `TESTED(K, seed)` definition (K = agreeing cases, ok and throw; seed from the report), and the DRT report `modules` scope rule (every `apps/` module is recorded, even when the run used `--only`, so freshness is judged against all of them). The two citations must agree with 009 §8.6 word for word on K and on the scope; check with `rg -n "TESTED\(K, seed\)" spec/components/009-*.md spec/components/013-tsl-report.md`.
- **Old DRT document refusal (`packages/cli/src/claims.ts` and `report.ts`):** a `tsl-drt-report/0` document must be refused with an actionable message: `unsupported document: tsl-drt-report/0 (regenerate the report: ts-lean drt --profile pr --out <dir>)`. Today `claimInvariants` says only `unsupported document: tsl-drt-report/0`. The same hint applies to any DRT format other than `tsl-drt-report/1`; `report` exits 2 (wrong format), the gate exits 1.
- **Tests:** `claims.test.ts` and `report.test.ts`: a hand-built `tsl-drt-report/0` document is refused with the message containing `regenerate the report`; a document of another unknown format likewise. Mutation: drop the hint and both fail by name. A test also pins that 013 §7 mentions `9 §8.6`, `TESTED(K, seed)` and `modules` (a text check over the spec file, in `report.test.ts`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
