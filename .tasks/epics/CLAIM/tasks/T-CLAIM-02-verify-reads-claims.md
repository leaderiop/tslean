---
id: T-CLAIM-02
title: "verify reads every level from claims; tsl-report/1 records module hashes; each register entry is ASSUMED"
phase: CLAIM
lane: evidence
status: claimed
owner: T-CLAIM-02-implementer
claimed_at: 2026-10-05T10:06Z
size: M
priority: critical-path
depends_on: [T-CLAIM-01, T-PIPE-04, T-P2-55, T-VAL-05]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/013-tsl-report.md"
  - "features/step-definitions/VerifySteps.ts"
  - "scripts/tsl-census-e2e.mjs"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-207
decision: [D-08, D-10, D-11]
findings: [C08.1, C08.2, C08.5, C08.7]
fulfils: []
relates: [T-P2-10, T-P2-43]
---

# T-CLAIM-02 — verify reads every level from claims; tsl-report/1 records module hashes; each register entry is ASSUMED

## Goal
`ts-lean verify` decides no claim level of its own:
- **Theorem status** comes from `judgeTheorem`, including the theorems step's pass/fail and its "UNPROVEN: …" failures.
- **The assumption register:** each entry is judged ASSUMED (`judgeAssumption`), and the report says so.
- **`validateReport`** re-judges the document through `claimInvariants`.
- **Deleted:** `verify.ts`'s axiom set and its PROVEN conditions.

The report format becomes `tsl-report/1`, which records `project.modules: [{path, tsirHash}]` and prints `CLAIM_LEVEL_DEFINITIONS`. A `tsl-report/0` document is refused with a clear message. Spec 013 §2, §3, §4 and §6 are updated, and the digest golden is regenerated.

## Why
- **C08.1.** The PROVEN rule is written in `assembleReport` (`verify.ts:529`), `validateReport` (`:750-751`) and the theorems step (`:920`, `:922-924`, which is `pipeline/verify.ts` after T-PIPE-04). Four copies can drift; ARCHITECTURE §6 needs one.
- **C08.2.** `verify.ts` still uses its own set built from the axiom list (T-PIPE-02 made it an import); here it disappears.
- **C08.5.** ASSUMED has no producer. The register (EL-COMP-013 §4) lists trust points, but no report says that a theorem rests on ASSUMED evidence.
- **C08.7.** A `tsl-report/0` does not say which TSIR it is about, so the combined report (T-CLAIM-05) could combine it with evidence about another TSIR.

## Findings addressed
- **C08.1:** fully. The four copies are deleted and `judgeTheorem` is the rule.
- **C08.2:** fully. No axiom list or set remains in `verify.ts` or the pipeline.
- **C08.5:** the `verify` half. Each register entry is ASSUMED in `tsl-report/1`; T-CLAIM-05 prints it per property.
- **C08.7:** the `verify` half (`project.modules`).

## Decision
- **D-08 Decision 2** (the four subjects; the trust point is ASSUMED), **Decision 7** (freshness) and **Decision 8** (the `tsl-report/1` row of the table), plus the CLAIM-02 list under Consequences.
- **D-10 §8:**
  - CLAIM-02 lands after PIPE-04 (S3: PIPE-04 deletes more of `verify.ts`), which supersedes D-08's "land CLAIM-02 first, or rebase";
  - the single list lives in the toolchain module.
- **T-CLAIM-01's `VerifyReportView`** is the contract this report must satisfy. `claims.ts` is not edited here (V8: CLAIM-02 and CLAIM-03 are unordered).

## Read first
- `packages/cli/src/claims.ts` (T-CLAIM-01): `judgeTheorem`, `judgeAssumption`, `CLAIM_LEVEL_DEFINITIONS`, `VerifyReportView`, `claimInvariants`.
- `packages/cli/src/commands/verify.ts` as T-PIPE-04 leaves it:
  - `REPORT_FORMAT` (`:38` on `main`), `assembleReport`: theorem status `:527-573`, register `:481-514`, project `:597-615`;
  - `validateReport` `:643-766`, `reportDigest` `:816`;
  - the internal-error message `:954` (`invalid tsl-report/0`).
- `packages/cli/src/pipeline/verify.ts` (T-PIPE-04): the theorems step moved from `checkLean` `:915-933`.
- `packages/cli/test/verify.test.ts:552-642`: the assembler and validator unit tests, including "the validator rejects an overstated or malformed report" and "a failed kernel replay leaves no theorem PROVEN".
- Spec EL-COMP-013 §2, §3, §4, §6; `features/step-definitions/VerifySteps.ts:1-40`; `scripts/tsl-census-e2e.mjs:13,88` (comments naming the format).

## Deliverables
- **`packages/cli/src/commands/verify.ts`:**
  - `REPORT_FORMAT = "tsl-report/1"`.
  - `assembleReport`:
    - theorem `status` is `judgeTheorem({ name, kernelChecked, axioms }).level`;
    - each register entry gains `level: "ASSUMED"` (from `judgeAssumption`);
    - `project.claimLevels` is `CLAIM_LEVEL_DEFINITIONS`;
    - `project.modules` is `ctx.modules.map((m) => ({ path: m.path, tsirHash: moduleHash(m) }))`, sorted by path.
  - `validateReport`:
    - declares `modules` in `project`, `level` in assumptions, and every `claimLevels` key;
    - deletes its own PROVEN checks (`:750-751`) and appends `claimInvariants(report)`;
    - refuses any other `format` with `report.format: "tsl-report/0" is not tsl-report/1: regenerate the report with ts-lean verify`.
  - The `ALLOWED` set import is deleted.
- **`packages/cli/src/pipeline/verify.ts`:** the theorems step computes UNPROVEN theorems with `judgeTheorem`. Its failure messages are `UNPROVEN: ${judgement.reason}`, and the reason reproduces today's `depends on <axioms>` text. Its detail counts come from the same judgements.
- **`packages/cli/test/verify.test.ts`:** the unit tests are retargeted to `tsl-report/1`, with new cases (see Tests).
- **`packages/cli/test/golden/corpus.report.digest.json`:** regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`, the command documented at `verify.test.ts:13-20`. Only the format, the `claimLevels`, the per-entry `level`, `modules` and the hash/size change; the verdict, steps, summary and theorem statuses are identical.
- **`spec/components/013-tsl-report.md`:**
  - title and §2: `tsl-report/1`, with `project.modules`;
  - §3: PROVEN/UNPROVEN are judged by `claims.judgeTheorem`; BOUNDED, TESTED, REFUTED and ASSUMED are defined (not "reserved") and point to §7, which is T-CLAIM-05's;
  - §4: every register entry carries `level: "ASSUMED"`;
  - §6: `validateReport` re-judges through `claimInvariants`; a `tsl-report/0` is refused;
  - version history and the CCR citation.
- **`features/step-definitions/VerifySteps.ts` and `scripts/tsl-census-e2e.mjs`:** comments name `tsl-report/1`. No behaviour change, since both read fields that are unchanged.

## Interface
No new exports. The report shape changes as follows (EL-COMP-013 §2, amended):
```ts
// tsl-report/1 — additions over tsl-report/0
project: {
  …,                                                            // unchanged keys
  modules: readonly { readonly path: string; readonly tsirHash: string }[],   // sorted by path; moduleHash (D-08 §7)
  claimLevels: typeof CLAIM_LEVEL_DEFINITIONS,                  // all ten levels and non-claims
}
assumptions: readonly { …; readonly level: "ASSUMED" }[]        // judgeAssumption
theorems: readonly { …; readonly status: "PROVEN" | "UNPROVEN" }[]   // judgeTheorem — unchanged values, one rule
```

## Instructions
1. **Claim.** T-CLAIM-01, T-PIPE-04 and T-P2-55 must be `done`. Reserve a CCR.
2. **Write the new `verify.test.ts` unit cases first** (red):
   - `tsl-report/1` format;
   - `project.modules` equals the modules' `moduleHash`;
   - every register entry `level: "ASSUMED"`;
   - a hand-edited PROVEN theorem with `sorryAx` or `kernelChecked: false` is rejected by `validateReport` through `claimInvariants`;
   - a `tsl-report/0` document is refused with the message;
   - `claimLevels` equals `CLAIM_LEVEL_DEFINITIONS`.
3. **Switch `assembleReport`, `validateReport` and the pipeline's theorems step** to the judges. Delete the conditions at (on `main`) `verify.ts:529`, `:750-751`, and the moved `:920`/`:922-924`.
4. **Update `textSummary`** only if it reads a changed field; its output lines stay identical.
5. **Regenerate the digest golden,** and check that only the expected keys changed: `git diff packages/cli/test/golden/corpus.report.digest.json`. Paste the diff summary in the handoff.
6. **Edit spec 013,** add the CCR entry to `spec/README.md` (append-only cell), and update the comments in `VerifySteps.ts` and `tsl-census-e2e.mjs`.
7. **Run the checks:**
   - `pnpm vitest run packages/cli/test/verify.test.ts packages/cli/test/pipeline.test.ts tests/tsl-census-e2e.test.ts` and the BDD verify features (`pnpm vitest run features`);
   - the spec checkers;
   - `pnpm check`;
   - `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface** (`verify.test.ts`, the assembler and validator block, renamed "tsl-report/1 assembly and validation"):
  - module hashes;
  - ASSUMED per register entry;
  - `claimInvariants` rejections (tampered PROVEN, missing `kernelChecked`);
  - `tsl-report/0` refused;
  - `claimLevels` complete.
- **Changed:** the existing validator assertion "rejects an overstated or malformed report" (`:616`) now expects the `claimInvariants` message for the overstated case. Its intent is unchanged.
- **Deleted:** none; the PROVEN rule's own tests live in `claims.test.ts` since T-CLAIM-01.
- **Kept unchanged (regression guards):**
  - the corpus digest golden run (`:67`), with the golden regenerated once here;
  - `--project` runs (`:297`, `:331`, `:346`);
  - `pipeline.test.ts` scenarios (statuses unchanged);
  - `tests/tsl-census-e2e.test.ts`;
  - the BDD verify scenarios (`features/step-definitions/VerifySteps.ts` reads unchanged fields).

## Acceptance criteria
- [ ] `pnpm vitest run packages/cli/test/verify.test.ts packages/cli/test/pipeline.test.ts` → all pass.
- [ ] `pnpm ts-lean verify --gate --report /tmp/r.json --digest /tmp/d.json && diff /tmp/d.json packages/cli/test/golden/corpus.report.digest.json` → no diff (after the regeneration is committed).
- [ ] `jq '.verdict, .steps, .summary, .theorems' packages/cli/test/golden/corpus.report.digest.json` on this branch equals the same `jq` on `main`: no claim changed, only the format.
- [ ] Deletion check: `rg -n 'ALLOWED|t\.axioms\.every|kernelChecked &&|PROVEN with a disallowed axiom|PROVEN without the kernel replay' packages/cli/src --glob '!claims.ts' --glob '!lean/**'` → no match.
- [ ] `rg -nE '(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/cli/src/commands/verify.ts packages/cli/src/pipeline` → no match.
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] Regenerated artifacts (D-11 R2/R3): after the TSIR and Lean generators, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, and `pnpm vitest run packages/cli/test/verify.test.ts` passes. Claims comparison: `diff <(git show main:packages/cli/test/golden/corpus.report.digest.json | jq '{verdict, steps, summary, register, theorems}') <(jq '{verdict, steps, summary, register, theorems}' packages/cli/test/golden/corpus.report.digest.json)` → empty, or every changed line is listed and justified in the handoff. A theorem leaving `PROVEN`, a verdict or step-status change, or a removed register id blocks the merge unless this task names it as expected. Reviewer (PROTOCOL §9, D-11 R4): after rebasing, re-run the generators in order (TSIR goldens → Lean corpus → digest) and repeat the comparison against the rebased `main`.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **Same verdicts, new format.** The digest changes because the format changes, but no theorem's status may change; the `jq` comparison proves it. A changed status means `judgeTheorem` differs from the old rule; stop and fix T-CLAIM-01 under PROTOCOL §10.
- **"A fake theorem reported as PROVEN"** (T-P2-43 review). Attribution (`about`, `<Root>.M.f.fake`) stays exactly as it is. Only the level decision moves.
- **`validateReport` runs before the report is written** (`finish`, `:951-956`). A `claimInvariants` violation is an internal error: the report is not written and the exit code is 1, as today.

## Out of scope
- `analyze` and smt → T-CLAIM-03.
- DRT → T-CLAIM-04.
- The combined per-property report and the gate → T-CLAIM-05.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
