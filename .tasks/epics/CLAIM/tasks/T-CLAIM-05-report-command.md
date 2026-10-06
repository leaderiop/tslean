---
id: T-CLAIM-05
title: "ts-lean report: the combined per-property claims report and its gate (TSL-S8)"
phase: CLAIM
lane: evidence
status: done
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
  - "spec/components/009-drt-encoding.md"
  - ".plan/ARCHITECTURE.md"
  - "docs/cli.md"
  - "vitest.config.ts"
  - "packages/cli/test/support/claims-world.ts"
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
- [x] **T-PS-07 acceptance, verbatim:** "`node scripts/check-report-claims.mjs` exits 0 on the corpus report".
- [x] **T-PS-07 acceptance, verbatim:** "a tampered report (PROVEN with `sorryAx`) makes it exit 1". This is `report.test.ts`, plus a manual run on a tampered copy, recorded in the handoff.
- [x] **T-PS-07 acceptance, verbatim:** "`pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied".
- [x] `pnpm vitest run packages/cli/test/report.test.ts packages/cli/test/claims.test.ts` → all pass.
- [x] `node spec/scripts/check-dod-table.mjs` → exit 0 (step 90 has its row).
- [x] The corpus combined report (from step 6) shows:
  - TESTED(K, seed) for every declaration DRT ran;
  - a BOUNDED, REFUTED or unknown headline for every analyzed function;
  - PROVEN theorems with their ASSUMED entries.

  Paste `jq '.summary'` of it in the handoff (D-08 Verification).
- [x] `rg -nE '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src --glob '!claims.ts'` → no match (D-08: only `claims.ts` produces level words).
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `node .tasks/tracker.mjs` exits 0; T-PS-07 is `done` in the merge commit. (`node .tasks/tracker.mjs` → exit 1 on the branch only because `.tasks/TRACKER.md` is stale by design (PROTOCOL 5: trackers are regenerated on main, `node scripts/check-plan.mjs` exits 0 here); T-PS-07 `done` and the tracker regeneration are the reviewer's merge commit, so this box is left for the reviewer.)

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

### 2026-10-06T07:00Z · impl-T-CLAIM-05 · claimed → review (claimed together with `.plan` T-PS-07, one commit, same owner; CCR-EL-215)
- Did: `claims.ts` gains the `tsl-claims/0` view (`PropertyClaim`, `TheoremClaim`, `DeclarationClaims`, `ClaimsInputs`, `ClaimsDocument`), `combineClaims` (pure), `staleModules`, `judgeSpecProperty`/`judgeFidelityProperty`, `rowStatusViolations`, `recorded`, `unsupportedDocument`, and `claimInvariants` for `tsl-claims/0` (re-judges every headline, supporting list, contradiction flag, boundary, stale list from the recorded hashes, summary, contradictions, row statuses against the recorded steps, module coverage, verdict). `commands/report.ts` (I/O only; `runReport(argv, combine)` has a seam so the self-check is testable). `scripts/check-report-claims.mjs` (path mode and corpus mode, exports `checkClaims`, `freshHashViolations`, `rowViolations`, `main`) and `scripts/check-steps/90-report-claims.mjs`. Spec 013 §7, DoD row 46, KPI-GATES TSL-S8 target, ARCHITECTURE §6/§2, `docs/cli.md`, `spec/README.md` CCR-EL-215. Tests: `claims.test.ts` (+29), new `report.test.ts` (27), support `claims-world.ts` (hand-built three-document world, no process).
- Corpus measurement (instruction 2), before writing the gate: `analyze` 96 functions, 0 REFUTED, 0 unconfirmed, 0 BOUNDED, 96 unknown (no `//@ ensures` in the corpus); `drt --profile pr` 86 functions run, 16 not run, 0 divergences, 0 flaky, 0 harness; so a failing-by-REFUTED corpus did not arise and the gate was not weakened. Step 90 cost: `time node scripts/check-report-claims.mjs` 33.3 s wall (warm `.lake`, load ~6-25), `STEP 90-report-claims 30039 ms` inside `pnpm check`.
- Corpus combined report (`jq -c .summary`): `{"ASSUMED":2003,"BOUNDED":0,"PROVEN":1142,"REFUTED":0,"TESTED":82,"UNPROVEN":0,"stale":0,"unconfirmed":0,"unknown":96,"untested":20}`; 327 declarations, 47 modules, verdict pass; TESTED(K, seed) for each of the 82 declarations DRT ran with agreeing cases, `untested` for the 16 not-run and the 4 whose every case was outside the model; unknown (no query planned) for every analyzed function; 1142 PROVEN theorem entries (a theorem about two declarations is listed in each) with their ASSUMED ids.
- Acceptance (commands run in `/Users/mohammadalmechkor/Projects/Perso/tsl-T-CLAIM-05`, exit codes unpiped):
  - `node scripts/check-report-claims.mjs` → exit 0 ("ok (327 declarations, 47 module hashes re-derived from a fresh extraction)"), 33 s.
  - tampered copy: `.tmp/forge/sorry.json` (corpus claims with `sorryAx` pushed into a PROVEN theorem's axioms) → `node scripts/check-report-claims.mjs .tmp/forge/sorry.json` exit 1 ("declarations[6].theorems[0].headline: recorded PROVEN ..., re-judged UNPROVEN ... depends on sorryAx"). Same for kernelChecked=false, a flipped row, a failed build step, a dropped/extra module, a forged stale hash, a REFUTED headline without its record, TESTED with K=0, a forged summary, a flipped input verdict, a dropped declaration: all exit 1 (see "Attacks").
  - `pnpm check` (full, TMPDIR=.tmp, load 5-8, no other run-check) → exit 0, "run-check: all steps passed", 251 test files / 8353 tests, exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential), `baseline-only: yes`; step 90 `ok` 30039 ms.
  - `pnpm vitest run packages/cli/test/report.test.ts packages/cli/test/claims.test.ts` → exit 0, 146 passed.
  - `node spec/scripts/check-dod-table.mjs` → exit 0 (40 rows, 27 modules, planned 6).
  - `rg -n '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src --glob '!claims.ts'` → exit 1 (no match; the task's `-nE` form is `--encoding` in this ripgrep, as T-CLAIM-03 noted).
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (209 registered, 209 cited).
  - `node scripts/check-plan.mjs` → exit 0 (the trackers are stale by design on a branch); `node scripts/check-front-hygiene.mjs` → exit 0 (the word "covers" in a comment tripped it once: reworded); `pnpm typecheck:packages` → exit 0.
  - Generators `--check` (gen-corpus-lean, gen-tsir-goldens, gen-loop-examples, gen-lean-grids, gen-lean-tokens) → all exit 0; nothing regenerated: neither the digest nor any golden, DRT report or Lean file changed (verify.ts, drt, analyze untouched), so no jq claims-part diff is owed. `rg -n "TESTED\(K, seed\)" spec/components/009-*.md spec/components/013-tsl-report.md` → both state it; the two phrases "K is the declaration's agreeing cases (`ok + throw`), never its out-of-model ones" and "`--only` narrows the declarations run, never the scope" are pinned word for word in `report.test.ts`.
  - Census `cmp`: not required by this task, not run. `pnpm check`'s census e2e step wrote under `../qadi/node_modules/.cache` as before (T-TRK-16): the existing `tsl-census`, `tsl-census-e2e` and `tsl-probe` directories; nothing else of mine touches `../qadi`.
- Attacks on my own implementation (forged documents, every one refused; commands in the session): claims document with sorryAx / no kernel replay / REFUTED headline over no record / TESTED K=0 / forged summary (NaN prints "recorded NaN") / flipped row refused→translated (+built) / build status under a failed build step / `translate` step skipped / module entry dropped (declaration without hash entry) / ghost module entry / smt or drt module hash edited without the stale list / contradiction list emptied / pass over stale evidence / pass with reasons deleted / failed input verdict under pass / dropped declaration: all `check-report-claims.mjs <doc>` exit 1. Through the command: stale smt (one hash), stale drt, a verify report attesting another TSIR (both sources stale) → verdict fail, exit 1; `tsl-report/0` and `tsl-drt-report/0` inputs → exit 2 with the regeneration message; missing `--drt` file → exit 2; verify report with `sorryAx` under PROVEN → exit 1 and the theorem judged UNPROVEN; a divergences file of another run → exit 1. Corpus mode re-derives every `modules[].tsirHash` from a fresh `extract` (exit 0 or 1 accepted: the corpus has front refusals; 2 fails) and equates every row (statuses, theorem names and status) with verify's; unit-tested through `freshHashViolations`/`rowViolations`.
- Mutations (claims.ts, check-report-claims.mjs, report.ts; each applied alone, the two test files run, restored): killed 27/27 after two test additions: M1 coverage check dropped, M2 gate recomputation dropped, M3 gate compares shape only, M4/M4b row re-derivation skipped (invariants; combine — M4b survived first, killed by the new "verify row whose statuses disagree" test), M5 `recorded` reverted (NaN cases), M6 DRT hint dropped, M7 headline comparison skipped, M8 stale re-derivation skipped, M9 pass-beside-failure skipped, M10 boundary, M11 contradictions, M12 combine ignores boundary, M13 combine ignores staleness, M14 summary, M15 replay record not required, M16 replay status unchecked, M17 gate ignores verdict, M18 gate row compare dropped, M19 findings dropped, M20 oracle replays ignored; report.ts R1 DRT format check skipped, R2 exit 0 on fail, R3 self-check skipped (survived until `runReport` got the `combine` seam and a test), R4 non-canonical write, R5 divergences not passed, R6 smt format check skipped. Survivors: none.
- Deviations: (1) `touches` amended (PROTOCOL 6.3; check-plan exit 0, no V8/V10 error): `vitest.config.ts` (`report.test.ts` reaches `lean/toolchain.ts` through `claims.ts`, so rule (d) requires a SPAWNING_TESTS line; the in-process test spawns nothing) and `packages/cli/test/support/claims-world.ts`. Several open `todo` tasks also list `vitest.config.ts`; the edit is one line next to `claims.test.ts`. (2) The tsl-claims view differs from the Interface sketch: `DeclarationClaims` adds `extraction`, `translation`, `build`, `deps`; `TheoremClaim` adds `about`; the document adds `steps`, `register` (`{id, kind, modules}`), and `inputs` gains `verify.verdict`, `smt.modules`, `drt.verdict`, `drt.modules`, so the gate re-derives freshness, the boundary and the row bindings from the document alone (C08.7, C08.8 need them). `ReplayOutcome` gains an optional `status` (the replayStatus). (3) C08.7 "an entry that no declaration, smt row or DRT function refers to" cannot hold literally on the corpus: `apps/identity-schema.ts` is a real TSIR module with no declaration (a supporting module, 0 functions/constants/types), so the assumption register's per-module realm entries count as references; without them an unreferenced entry is still a violation (tested both ways). (4) Spec/README numbering: DoD row 46 (rows 40-45 are reserved by the planned-gates table; `check-dod-table` rejects a collision). (5) Several independent sources of one spec property are the k-th occurrence of each query kind of a function's smt rows (the smt report has one row per query, so a second row for the same query kind is the only way a hand-built or merged report can supply "another source"); within one source `judgeSpec` applies. (6) Theorems about no declaration (116 lemmas) are not per-declaration properties and are not in `declarations[]`; they remain in the verify report and its counts. (7) `report` runs `claimInvariants` on all three inputs and turns every violation into a located `verdictReasons` entry (exit 1), rather than refusing them with exit 2; exit 2 is for unreadable documents and wrong formats. (8) A corpus `drt` input is read as `<dir>/pr.json` plus `<dir>/divergences.json`; a divergences file that differs from the report's own records is a verdict reason. (9) The gate corpus mode accepts `report` exit 1 so the document and its reasons are printed. (10) 009 §8.6 still cites 013 §3; its pointer to §7 is not updated (009 is not in `touches`): optional follow-up for T-VAL-06 or a filer.
- Open: gaps for a filer: (a) 009 §8.6 and EL-COMP-010 could cite 013 §7 now that it exists; (b) the document is 1.7 MB (every PROVEN theorem is listed under each declaration it is about, with its ASSUMED ids): if size matters a later task can share theorem evidence by name; (c) `bench` entries have no module/fn so the combined report ignores them (T-CLAIM-03's gap); (d) the corpus has no `//@ ensures` so the spec level is `unknown` everywhere, BOUNDED/REFUTED on the corpus is only exercised by the hand-built tests (T-PS-08 territory); (e) `pnpm check` census e2e writes under `../qadi` (T-TRK-16).
- Next: reviewer rebases (main had not moved at the time: base ba7547b9), reruns the generators' `--check`, `pnpm check` once (vitest.config.ts, scripts/** in the diff), merges this pair together with `.plan` T-PS-07 (`done`, both trackers). T-PS-09 and T-P6-03a/b/c unblock on T-PS-07.

### 2026-10-06T07:10Z · rev-T-CLAIM-05 · review → in-progress (CHANGES REQUESTED; paired T-PS-07 also in-progress; nothing merged)
- Verified OK (branch 46bcc04d on main ba7547b9, no rebase needed): report.test + claims.test 146 pass; check-dod-table, registries, links, ccr, check-plan, hygiene, typecheck:packages, five gen-*.mjs --check, vitest-projects + test-tree-purity all exit 0; the task's `rg` is no match; the corpus summary reproduces exactly (327 declarations / 47 modules / pass; `{ASSUMED 2003, PROVEN 1142, TESTED 82, unknown 96, untested 20, rest 0}`); two full pipeline runs produce byte-identical `claims.json` (1.7 MB); step 90's mode leaves `git status` clean and no `tsl-report-claims-*` dir; a full NO-ARGUMENT gate run with a forged consistent hash (modules + inputs.smt/drt of one module set to `c`*64, patched copy of the gate) exits 1 ("tsirHash cccc... is not the fresh extraction's 4ea0..."). ~50 hand-crafted forgeries across every level (sorryAx, kernelChecked false, TESTED K=0/inflated/with divergences/harness, REFUTED without record, spec REFUTED/BOUNDED/PROVEN/ASSUMED/TESTED headlines, swapped hashes, dropped/ghost/duplicate modules and declarations and theorems, summary +1/NaN/Infinity/1e308, flipped rows, build under failed step, steps emptied, arrays-for-objects, injected stale/contradiction/finding, flipped input verdict, wrong format) are refused; the weakest-part rule (per source `judgeSpec`, strongest across the k-th occurrence sources) is sound; deviations 2-6, the 1.7 MB size, bench entries ignored and the KPI TSL-S8 reword (matches `.research/09-kpis.md:29`) are acceptable.
- Findings (all must be fixed; none is a false pass of a level, every level mutation is refused):
  - [x] **F1 (validator throws).** `claimInvariants` on a `tsl-claims/0` document throws instead of returning located violations, on about 5% of random single mutations (4 seeds x 600-700). Repro: delete `declarations[3].theorems` -> `TypeError: d.theorems is not iterable` (summarize/contradictionsOf run after the "theorems: not an array" violation); delete any `theorems[j].supporting` / `spec.headline` / `fidelity.headline` / theorem `headline` -> `ts-lean internal error: canonical JSON value is not serializable` (propertyMismatch -> toCanonicalJson(undefined)); `declarations[i].assumed` deleted -> `reading 'length'`; replacing a `spec`, `fidelity` or theorem with another object -> `Cannot read properties of undefined (reading 'level'/'headline')`. Through `node scripts/check-report-claims.mjs <doc>` this is an uncaught exception with a stack and exit 1 (fails closed, but not a located violation and `combineClaims`/gate callers cannot rely on it). Fix: every read in `claimsViolations`/`summarize`/`contradictionsOf`/`propertyMismatch` is guarded (shape violation then skip), `recorded()`/canonical rendering never receives undefined; add a fuzz test in `claims.test.ts` (seeded mutations of the hand-built world document: delete/replace each path; assert no throw, and that a changed headline is never accepted).
  - [x] **F2 (prototype keys).** `summary` check uses `k in want` (a plain object): `summary.constructor`, `toString`, `hasOwnProperty`, `valueOf` extra keys are ACCEPTED. Use `Object.hasOwn` (or a Set of the level names) and test `summary.constructor = 1` and a `__proto__` own key.
  - [x] **F3 (theorem trust lists not bound).** Per-theorem `assumed` (hides ASSUMED trust points on a PROVEN theorem: only register membership is checked; 16+27 random edits accepted), `boundaries` other than `fidelity-refuted` (deleting `model-fault` accepted) and `about` (any other id, a ghost id, accepted) are not re-derived or cross-checked against the row/register/other rows listing the same theorem. In path mode the document alone has the evidence: at least require (a) every `about` id is a declaration of the document, (b) the same theorem name has identical `{about, assumed, boundaries, evidence, headline}` in every row it appears in, and each row named in `about` lists it, (c) theorem `assumed` equals the sorted ASSUMED ids of the declarations it is about (or state in 013 §7 exactly which part is unbound and why, and make the no-arg gate compare `assumed`/`boundaries`/`about` with verify's: `rowViolations` compares only name=status).
  - [x] **F4 (surviving mutations in new tests).** Independent mutations (8): 6 killed; SURVIVORS: removing `if (!about.includes(d.id)) ... not about declaration` (claims.ts, theorem under a row it is not about is refused only by this line, no test), and the `new Set(bounds).size !== bounds.length` half of the boundaries sorted/unique check. Add tests that pin both.
- Gaps (not findings for this task, for a filer): 009 §8.6 (lines 465/471/478) still cites "EL-COMP-013 §3" for freshness/TESTED; 009 is not in this task's touches, so update to §7 in a task that touches it. An `unconfirmed` headline (analyze's "encoder bug, TSL-S8") does not fail the combined verdict (analyze also exits 0): consistent with the reworded KPI ("not replayed") and D-08, noted so the owner confirms; no-arg mode only: recomputes hashes and compares rows but not `about`/`assumed`/`boundaries` (see F3).
- Not run (bounce): the full `pnpm check` (owed on the final tree), the 3 KNOWN-FAILURE count, mutations beyond the 8 above (the implementer's 27 stand), census. Load at probes: 6-9 (uptime 6:49 6.19, 6:54 8.91). Next: implementer fixes F1-F4 on this branch, re-hands to review; reviewer re-runs the fuzz (`.tmp/rev/fuzz.mjs` style) and the full gate then.

### 2026-10-06T07:40Z · impl-T-CLAIM-05 · in-progress → review (F1-F4 fixed; paired T-PS-07 back to review)
- Did (F1): `claimsViolations` validates the structure first (`declarationShapeViolations`: every declaration, property, judgement, theorem, assumed entry, string array, `modelFault` enum, serializability; the claim level must be an OWN key of `CLAIM_LEVEL_DEFINITIONS`) and returns when it finds anything; derivations run only on structurally valid input. `same`/`canon` never throw (a non-serializable value equals nothing). `claimInvariants` also wraps the tsl-claims/0 check so a defect of the checker itself would fail closed as one `claims: internal error while re-judging the document` violation (`CLAIMS_INTERNAL`); the fuzz proves it never fires. The gate's `checkClaims`, `rowViolations` and `freshHashViolations` are total on any JSON value. Seeded fuzz in `claims.test.ts` (F1 block): 2165 mutations (delete / replace / duplicate / type-swap at every path of two real combined documents: a two-row clean one and a refuted+contradiction one), 0 throws, 0 internal errors, 0 accepted changed claims (headlines, supporting, summary, verdict, contradictions, `assumed`, theorem `about`/`boundaries`/`assumed`); 123 accepted mutations changed no claim (reorderings and edits of text no claim is read from); plus a test adding `constructor`/`toString`/`hasOwnProperty`/`valueOf` to every object. The reviewer's reproductions (delete `theorems`, `supporting`, `spec.headline`, `fidelity.headline`, theorem `headline`, `assumed`; replace a spec/fidelity/theorem by another object) are located violations; the gate prints them with exit 1.
- Did (F2): `Object.hasOwn` for the `summary` key check, level membership, and the shape of every judgement; audited every `in` / `[key]` lookup in claims.ts, report.ts and the gate: the only `in` was this one; every other bracket lookup is by a fixed or own key or a Map. Tests: extra `constructor`, `toString`, `hasOwnProperty`, `valueOf`, `isPrototypeOf`, `toLocaleString` summary keys, an own `__proto__` key (from JSON), a headline level `constructor`/`__proto__`/`toString`, `claimLevels` with extra key, ids named like prototype members.
- Did (F3): new `theoremBindingViolations` (used by `claimInvariants` AND by `combineClaims`, so an inconsistent verify report fails the verdict): `about` sorted, unique, every id a declaration of the document and its row lists the theorem; the same theorem IDENTICAL in every row; `boundaries` only `model-fault` / `fidelity-refuted`, `model-fault` iff a declaration it reaches (about + direct deps) has `modelFault` != none (new field `DeclarationClaims.modelFault`, verify's, enum-checked) and the register then holds `b:model-fault` (model-boundary); `assumed` sorted, unique and EXACTLY the union of the `assumed` ids of what it reaches plus `external-hypothesis` ids. Gate `rowViolations` (no-arg mode) now also compares `modelFault`, `deps`, row assumptions and, per theorem, `status`, `about`, `assumptions`, `boundaries` apart from the derived `fidelity-refuted`, `kernelChecked`, `axioms` with verify's. Genuinely unbindable (stated in spec 013 §7): the `external-hypothesis` ids of a theorem (the document does not embed Lean hypotheses; only the no-arg gate compares them with verify's `assumptions`), and verify's own record (`about`, `deps`, `modelFault`, `axioms`, rows without a property, the row list) in path mode. `combineClaims` now sorts and de-duplicates `about`. The world (`claims-world.ts`) gets `modelFault: "possible"` on f and the register entry `b:model-fault` to match its theorem's boundary.
- Did (F4): tests for removing "not about declaration" and for the `Set(bounds).size` half (a sorted but duplicated list).
- Spec 013 §7 gains "The trust lists are bound", "Structure first" and "By design (D-08)": an `unconfirmed` headline never fails the combined verdict and `ts-lean analyze` exits 0 with it (verified in analyze.ts: REFUTED/unconfirmed rows are printed, the exit is 0; D-08:128,160); that is by design.
- Mutations (this round, each applied alone to claims.ts / check-report-claims.mjs, claims.test + report.test run, restored): 37 applied; 34 killed at once; 3 survivors (modelFault enum, contradiction-boolean shape check, `combineClaims` about sort) each got a test and were then killed: 37/37 killed. Also killed: the two F4 mutations (`not about declaration` removed, `Set(bounds).size` half removed), summary `in`, judgement-level `in`, serializable check, shape gate removed (net only), every binding check, reach-via-deps, each gate comparison.
- Commands (unpiped, exit codes): corpus no-arg gate `node scripts/check-report-claims.mjs` exit 0 ("ok (327 declarations, 47 module hashes re-derived from a fresh extraction)"); the reviewer's forged-hash no-arg scenario (copy of the CURRENT gate with the `c`*64 forge in modules + inputs.smt/drt) exit 1 ("tsirHash cccc... is not the fresh extraction's 4ea0..."); `pnpm typecheck:packages` 0; check-front-hygiene 0; check-plan 0; check-dod-table, check-registries, check-links, check-ccr 0; gen-corpus-lean, gen-tsir-goldens, gen-loop-examples, gen-lean-grids, gen-lean-tokens `--check` 0; the task's pattern search over packages/cli/src minus claims.ts: no match (grep exit 1; `rg -nE` is not usable here because rg's -E is an encoding flag); vitest packages/cli smt drt translate front tsir: 192 files, 7876 tests passed, exit 0. The `pnpm check` result is in the next line.
- Deviations: (1) `DeclarationClaims.modelFault` added to the format (needed to re-derive `model-fault`); tsl-claims/0 had no consumer outside this task. (2) 009 §8.6 NOT updated: adding 009 to `touches` is refused by check-plan V8 (`T-RUN-06 and T-CLAIM-05 both touch spec/components/009-drt-encoding.md; add a depends_on edge`), and T-RUN-06 (todo) is a main-side plan file; needed on main: either `T-CLAIM-05` in T-RUN-06's `depends_on` (or the reverse), after which lines 465/471/478 of spec/components/009-drt-encoding.md change "EL-COMP-013 §3" to §7 (471: "§3 and §7"). Left as a gap for the filer.
- Open: the fuzz projection ignores a deleted/renamed declaration row that carries no property and the evidence behind an unchanged headline: unbindable from a document alone (spec 013 §7); the no-arg gate binds both.

### 2026-10-06T08:00Z · rev2-T-CLAIM-05 · review → in-progress (CHANGES REQUESTED, round 2; paired T-PS-07 also in-progress; nothing merged)
- Verified OK on b2e71bd7 (rebased on main ef9cf949, plan-only commit): F1 independent seeded fuzz (seeds 31337, 5150, 8675309 plus 99991; ops delete / replace / duplicate / type-swap / `__proto__`+`constructor`+`toString` own keys / 2 MB strings / 3000-deep nesting / cyclic-looking `$ref` strings at every path of 4 bases: clean2, refuted+contradiction, sorryAx, clean): ~14,400 in-process mutations of `checkClaims` (= `claimInvariants` + verdict) and 1,200 through `node scripts/check-report-claims.mjs <doc>` (every 7th mutation, plus deep-nesting probes at 10 positions x depths 6000/15000/40000): never a throw, CLAIMS_INTERNAL never fired, no changed headline/summary/verdict/contradiction/stale/assumed/theorem about-boundaries-assumed accepted. The only accepted-but-changed mutations are the documented unbindable ones (spec 013 §7): the id/module of a row with no property, deleting such a row, deleting/duplicating a name in a PROVEN theorem's `axioms` evidence list in path mode. F2: audited every `in` / bracket lookup in claims.ts, report.ts, the gate (one `in` replaced by Object.hasOwn; the rest are fixed keys, own keys of CLAIM_LEVEL_DEFINITIONS, Maps, or `query` normalised to spec|no-fail): clean. F3: in no-arg mode with the real pipeline output (verify/analyze/drt/report at `.tmp/pipe`), `rowViolations` alone catches each forged field (status, about incl. ghost id, assumed drop/add, boundaries, kernelChecked, axioms, modelFault, deps, row assumed, row statuses); a patched copy of the gate injecting a forged `assumed` after the real pipeline exits 1. F4 and own mutations: 22 applied to claims.ts / gate (about-sorted, about-unique, ghost about, row-lists-theorem, identical-in-every-row, model-fault both directions, deps reach, assumed missing/extra, external-hypothesis filter, boundaries enum, register b:model-fault, assumed unique, and the gate's modelFault/deps/assumptions/about/boundaries/kernelChecked/status/row-count comparisons): 22/22 killed, 0 survivors. Acceptance (unpiped exit 0): report.test + claims.test 168 passed; vitest cli smt drt translate front tsir 192 files / 7876 tests; check-dod-table, check-registries, check-links, check-ccr, check-plan, check-front-hygiene, five gen-*.mjs --check; task `rg -n` pattern no match (exit 1). Spec 013 §7 text for "The trust lists are bound", "Structure first", "By design (D-08)" is accurate and complete against the code, docs/cli.md matches.
- Findings:
  - [x] **F5 (gate throws in path mode; docs say it never does).** `checkClaims` in scripts/check-report-claims.mjs interpolates `verdictReasons[i]` raw (`  because: ${r}`) when `verdict` is not `pass`. A reason that is a deeply nested array (3000 levels, valid JSON that `JSON.parse` accepts) makes the template literal's `Array.prototype.join` overflow the stack: `node scripts/check-report-claims.mjs .tmp/fz/deepreasons.json` -> uncaught `RangeError: Maximum call stack size exceeded`, stack trace on stderr (exit 1, so it fails closed, but it is not a located violation and contradicts docs/cli.md "A malformed document is a located violation, never an exception" and the brief). Repro: `doc.verdict = "fail"; doc.verdictReasons = [<3000-deep nested array>]`. `claimInvariants` itself handles it (one violation). Fix: print reasons only when `typeof r === "string"` (else `recorded(r)`-style bounded rendering, or skip: the shape violation is already reported), and add a test (report.test.ts, path mode, and/or a `checkClaims` unit test) with a deep reason; extend the F1 fuzz in claims.test.ts with a "deep nesting" op and a failing-verdict base so `checkClaims` (not only `claimInvariants`) is under the fuzz. Verify with a mutation (revert the guard -> test fails).
- Plan edit done by this reviewer on main (not a workaround): `ef9cf949 plan(amend): T-RUN-06 depends_on += T-CLAIM-05` (plain depends_on edit on the unclaimed todo T-RUN-06, under the lock, both trackers regenerated, --check-trackers 0). The 009 §8.6 citation fix (`EL-COMP-013 §3` -> `§7`, lines ~465/471/478; 471: "§3 and §7") is now a legal edit for THIS task: add `spec/components/009-drt-encoding.md` to `touches` (check-plan V8 should now pass) and make the three edits in the F5 round, then the follow-up is closed.
- Not run (bounce, per PROTOCOL §9 step 5): the full `pnpm check`, census. Load at runs: uptime 7:26 load 6.10/12.51/14.24, 7:31 10.13/9.81/12.25, 7:35 3.96/7.39/10.68, 7:39 6.55/6.98/9.75.

### 2026-10-06T08:15Z · impl-T-CLAIM-05 · in-progress → review (F5 fixed; 009 §8.6 citations fixed; paired T-PS-07 back to review)
- Did (F5): the gate prints a `verdictReasons` entry only as text (`txt`: a string as itself, any other value through the bounded `recorded`); `recorded` (claims.ts) now names a value nested deeper than 256 levels or not serializable instead of printing it (it used to be `JSON.stringify` unguarded, which itself overflows). AUDIT of every place the gate and `report` interpolate or print an untrusted JSON value (check-report-claims.mjs, report.ts, claims.ts): the reviewer's `verdictReasons` was NOT the only spot. Also unguarded: `verdict is ${JSON.stringify(doc.verdict)}`; in `rowViolations` every `JSON.stringify(<document value>)`, `String(d.id)`/`String(t?.name)`, the `${t?.name}=${t?.status}` keys and the default `sort()` of `sortedUnique` (String(x) of a deep array); in `freshHashViolations` `${m.path}` / `${have.get(m.path)}`; in `report.ts` `String(v.verdict)`/`String(d.profile)` on an input document; and in claims.ts the build functions' `String(x)` on evidence fields. A deep value ALSO made `claimInvariants` quadratic (6 s per call at depth 40000, inside a headline), so the fuzz would have run for hours. Fix: `excessiveDepth` (iterative, total) / `MAX_DOCUMENT_DEPTH = 256` (a real document is ~12 deep): `claimInvariants` returns ONE located violation ("<path>: nested deeper than 256 levels ...") before anything walks the document, `ts-lean report` refuses an input document that deep with exit 2 (InputError, before `combineClaims` reads a field), and the gate's own printers are bounded independently (the deepest path from the gate is `checkClaims`, which prints reasons even when `claimInvariants` already refused).
- Tests: report.test.ts `F5` (3 tests): deep reason / deep verdict at 3000, 6000, 15000, 40000 through `checkClaims` and through path mode (file written as text: `JSON.stringify` overflows on the test side too); 11 row positions + `freshHashViolations` at each depth; `runReport` on a deep verify/smt/drt/divergences document -> exit 2. claims.test.ts F1 fuzz: three new ops `deep0/1/2` (6000/15000/40000 deep array replacing the value at EVERY path of both bases) and `checkClaims` (the gate, not only `claimInvariants`) is called on every mutation: never throws, returns strings, never passes a non-pass verdict; the `refuted+contradiction` base is asserted to be a failing verdict with reasons. Fuzz: now ~4,900 mutations, 1.7 s.
- Did (009): added `spec/components/009-drt-encoding.md` to `touches`; `node scripts/check-plan.mjs` exit 0 (no V8 line); 009 §8.6 lines 465/478 `EL-COMP-013 §3` -> `§7`, line 471 -> `§3 and §7`; README CCR-EL-215 entry extended (no new number). docs/cli.md notes the depth rule.
- Mutations (each alone, report.test + claims.test, restored): M1 `${txt(r)}` -> `${r}`: killed (F5 test AND the fuzz). M2 verdict `recorded` -> `JSON.stringify`: killed (both). M3 `recorded` without its depth guard: killed (F5 test, bounded-length assertion). M4 `claimInvariants` depth guard disabled: killed by the fuzz not finishing (each deep path takes seconds, the run exceeded 250 s: a kill by timeout) AND by the new claims.test `F5` test, which asserts the single located depth violation for depths 3000-40000 and `recorded()`'s placeholders (M4 re-run on that test alone: killed). M5 report.ts depth guard disabled: killed (exit-2 test). M6 `rowViolations` modelFault `recorded` -> `JSON.stringify`: killed (F5 row test).
- Deviations: none beyond adding the depth guard (not asked by the F5 text; needed because the audit found the same hole at more positions and the quadratic cost). Gaps: none known.
- Commands (unpiped, exit codes) on the final tree: five `gen-*.mjs --check` 0 each; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (V8 clean with 009 in touches); vitest packages/{cli,smt,drt,translate,front,tsir}: 192 files, 7897 tests, exit 0 (before the last extra claims test, which passed with report.test: 172/172); corpus no-arg gate `node scripts/check-report-claims.mjs` exit 0; ONE full `pnpm check` exit 0 ("run-check: all steps passed"), exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), `90-report-claims ok` (25.3 s); spec checks (incl. check-dod-table, step 11) run inside it. Load at start of the check: uptime 8:10 load 4.16 4.91 4.77. Census not run (no census item in the F5 task).


### 2026-10-06T08:35Z · rev3-T-CLAIM-05 · review → in-progress (CHANGES REQUESTED, round 3; paired T-PS-07 also in-progress; nothing merged)
- Verified OK on 8db36b96 (main ef9cf949, no rebase needed): the F5 round. Real pipeline (verify/analyze/drt/report) max nesting is 7 levels (verify 6, smt 3, pr 4, divergences 1, claims 7): MAX_DOCUMENT_DEPTH = 256 is ~36x headroom. Boundary exact on all five document kinds (containers at depth 254/255/256 walked, 257/258 rejected, as specified). Own seeded fuzz (seeds 12345 and 987654321, 5,700 mutations; nesting 255..40000 at every path, as raw value, `verdict`/`summary` objects and arrays, plus scalar swaps `PROVEN`/`pass`/1e999/-0/null) against `claimInvariants` on all five documents and `checkClaims` + `rowViolations` + `freshHashViolations` on the claims document: 0 throws, 0 internal-error violations, max 56 ms per input, 0 accepted changed headline/summary/verdict/declaration levels, 0 depth-oracle mismatches. 1e6 wide arrays/objects/50 MB string/1e6 empty arrays/3e5 objects/1e6 repeated strings substituted at each top-level key of each document: no quadratic behaviour and no memory blowup (peak rss 1.2 GB), except F6 below and one linear 2-4 s case (1e6-key object in `contradictions`: linear, only the `recorded` echo of 20 MB). 3e5-element arrays at every array path (depth <= 3) of all five documents x 4 element kinds: only F6.
- Acceptance re-run unpiped on the branch: `node scripts/check-report-claims.mjs` exit 0 (327 declarations, 47 module hashes re-derived); check-registries, check-links, check-ccr (209 registered, 209 cited), check-dod-table, check-plan, check-front-hygiene, `pnpm typecheck:packages`, report.test + claims.test: all exit 0; task `rg -n` pattern over packages/cli/src minus claims.ts: no match. 009 §8.6 citations (465/478 -> 013 §7, 471 -> §3 and §7) are correct and check-ccr/check-links pass.
- Findings:
  - [x] **F6 (wide input throws: stack overflow in `claimInvariants`, `ts-lean report` crashes with exit 1 and a stack trace).** `out.push(...declarationViolations(doc))` (claims.ts:487, verifyViolations) and the other `push(...bigArray)` / `Math.min(...x)` spreads overflow the call stack when the spread array has more than ~120k elements. Repro, no tricks: take a real verify report and set `declarations` to an array of 300,000 strings (`"x"`): `ts-lean report --verify <file> --smt .. --drt .. --divergences .. --out ..` -> uncaught `RangeError: Maximum call stack size exceeded` at verifyViolations (claims.ts:487) via combineClaims, exit 1 (indistinguishable from a failing verdict; the refusal contract is a located violation / exit 2). Same for `claimInvariants(verifyDoc)` with `declarations[].theorems` or `project.modules` = 300,000 junk elements (3 positions found by sweeping every array path to depth 3 of the five documents; the claims document survives via its own paths, but audit them all). A 1.5 MB file triggers it. Fix: never spread an untrusted-size array into a call: replace every `x.push(...y)` / `Math.min(...y)` / `Math.max(...y)` in claims.ts, report.ts, the gate (and `String.fromCharCode(...)`-style) by a loop or `reduce`, e.g. a `pushAll(out, y)` helper; add a test per spread site shape (verify `declarations`, `declarations[].theorems`, `project.modules` at 300,000, through `claimInvariants`, `checkClaims` and the `report` command (expect exit 2 or a located violation, never an exception)); extend the F5 depth guard test with a "wide" op in the fuzz. Verify with a mutation (restore the spread -> the new test fails).
  - Note (not a finding): a 1e6-key object in the claims document `contradictions` takes ~2-4 s (linear; the violation echoes the value). Consider bounding `recorded` output length (e.g. 4 KB) at the same time; optional.
- Not run (bounce, PROTOCOL §9 step 5): the full `pnpm check`, five gen-*.mjs --check, the broad vitest suites, census. Load at these runs: uptime 8:20 3.25/5.01/5.05, 8:26 2.62/3.56/4.30. Wrote nothing under ../qadi.

### 2026-10-06T09:30Z · impl-T-CLAIM-05 · in-progress -> review (F6 fixed; paired T-PS-07 back to review)
- Did (F6): every call spread of an array of untrusted length is gone from `claims.ts`, `report.ts` and `check-report-claims.mjs` (audit: `rg '\.\.\.' ` over the three files, plus `apply`/`concat`/`fromCharCode`: none). `push(...x)` (26 sites in claims.ts, 3 in the gate) became `pushAll(target, items)` (exported, a loop); `Math.min(...depths)` became `minOf`; the other `...` in the files are array-literal / object spreads (not call arguments: they do not touch the stack) or fixed-size call arguments (`spawnSync(..., ...args)`). Contract decision (documented in spec 013 section 7 "Size limits" and docs/cli.md): `claimInvariants` and the gate are total on any width (no cap: a 300,000-element array is judged and its violations reported, gate exit 1); `ts-lean report` refuses an input with an array longer than `MAX_DOCUMENT_ARRAY` = 50,000 elements (real corpus: 327 declarations, 47 modules) with a located exit 2 naming flag, path and length (`oversizedArray`, iterative, run after the depth check), because combining 300,000 junk rows yields a report that violates its own invariants and floods the output. Also fixed two quadratic spots the wide tests exposed (`theoremBindingViolations`: `row.theorems.some` per theorem; `combineClaims`: `list.some` per attributed theorem) with sets: 300,000 theorems about one row now take ~6 s instead of minutes. Optional item done: `recorded` is a bounded printer (MAX_RECORDED_CHARS = 200, marker `...[truncated]`, the walk stops at the cut; a cut value nested past 256 levels is still named as too deep through a bounded probe); a 1,000,000-key object is named in ~0.3 s.
- Tests (report.test.ts `F6`, 21 tests, ~25 s): the three reviewer positions at 300,000 (strings and objects) through `combineClaims`, `claimInvariants`, `checkClaims`; the report command exit 2 at 6 positions of four documents; gate path mode; a seeded wide sweep (150k-300k elements, random element kind, EVERY array path to depth 3 of all five documents: ~3.8 s, asserts < 10 s); `recorded` bounded test. IMPORTANT: vitest workers have a larger stack than a `node` process, so spread overflow does NOT reproduce in-process (the in-process F6 tests pass even on the old code). The mutation-sensitive tests therefore run in child `node` processes with the default stack: 8 in report.test.ts (`default-stack child`: claimInvariants on the three verify positions x 2 element kinds + the real CLI exit 2, gate path mode for claims `declarations`/`modules`) and 8 cases in `packages/cli/test/support/wide-child.ts` (claims theorems, verify theorems (junk, and about-a-row binding violations), verify modules (valid, unreferenced), smt functions, judgeSpec at 300,000 BOUNDED queries, drt functions).
- Fuzz: "extend the seeded fuzz with a WIDE operation" is done as the seeded wide sweep above (own test, same file as the F5 CLI tests, covering all five documents, not as an op inside the claims.test.ts fuzz: an op there would run ~50 paths x 2 bases x 150k elements, over 30 s). Deviation, stated.
- Mutations (each alone, run `-t "default-stack child"`, restored): all spreads restored (old file semantics): 8 child tests killed. Single sites: `modules` (verify) killed; `declarationViolations` killed; `declarationShapeViolations` (claims gate) killed; `modulesViolations("modules")` (claims gate) killed; `Math.min(...depths)` killed (judgeSpec case); `theoremBindingViolations` (the `out.push(...)` sites) killed by `verify.theorems.about`; `moduleCoverageViolations` killed by `verify.modules.valid`. Survivor, justified: `divergencesFileViolations` push at most 3 violations, cannot overflow. Not covered by a failing test: the pre-quadratic `list.some` (the 120 s test bound is the guard, ~6 s now).
- Commands (unpiped, exit codes) on the final tree: `gen-corpus-lean`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check`: 0 each; `tsc -p packages/tsconfig.json`: 0; `check-front-hygiene`: 0; `spec/scripts/check-registries`, `check-links`, `check-ccr`, `check-dod-table`: 0; `check-plan`: 0; vitest packages/cli 708, smt 229, drt 274, translate 578, front 4463, tsir 1667 tests: exit 0 each; `node scripts/check-report-claims.mjs` (no argument): exit 0 (327 declarations, 47 module hashes). Full `pnpm check`: see the final line of this entry.
- Deviations: wide fuzz as its own test (above); cap at the command (50,000) rather than in `claimInvariants`. Gaps: a combined `verdictReasons` list can still hold 300,000 entries when `combineClaims` is called as a library on a wide document (the command refuses first; no cap on reasons). Writes under ../qadi: none (census not run).
- Final gate: full `pnpm check` on the committed tree (HEAD before this line): exit 0, `run-check: all steps passed`, exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential), step 90 ok; uptime at the end 9:14, load 5.17 5.71 5.05 (started at load ~4; no other run-check in `ps`).

### 2026-10-06T09:40Z · rev-T-CLAIM-05 · review → done (APPROVED, round 4; paired T-PS-07 done; merged ff at 907c54fa)
- F6 verified independently: no call spread of an untrusted array on the report/gate path (only `...args` of fixed size and array/object literal spreads); default-stack `node` probes (not vitest) at every array path to depth 3 of the claims/verify/smt/drt/divergences documents, 7 element kinds, 300k and 1e6 elements, through claimInvariants and checkClaims: 88 child runs, no exception, slowest 8.7 s; the gate (path mode) and `ts-lean report` on 176 wide inputs: report exit 2 (located, bounded stderr), gate exit 0/1, none >2 s, no RangeError. Cap MAX_DOCUMENT_ARRAY = 50,000 stated in spec 013 §7, docs/cli.md and `report --help`. `recorded` bounded (214 chars incl. marker). Mutations: pushAll spread restored -> 10 child tests fail; minOf `Math.min(...xs)` -> 2 fail. Full `pnpm check` on the final tree exit 0, 3 KNOWN-FAILURE lines, step 90 ok.
- Gap (not filed): restoring `stack.push(...(deps.get(id) ?? []))` in `theoremBoundaries` (claims.ts:218) survives all 16 child tests although a 300,000-element `declarations[].deps` makes it throw RangeError; the shipped code is correct (pushAll). A child case with a wide `deps` would pin it.
