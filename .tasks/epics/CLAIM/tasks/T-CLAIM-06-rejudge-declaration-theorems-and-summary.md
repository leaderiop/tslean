---
id: T-CLAIM-06
title: "claimInvariants re-judges every per-declaration theorem status and recomputes the tsl-report/1 summary counts from the recorded evidence"
phase: CLAIM
lane: evidence
status: done
owner: implementer-T-CLAIM-06
claimed_at: 2026-10-05T11:15Z
size: S
priority: critical-path
depends_on: [T-CLAIM-02]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/verify.test.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: null
decision: [D-08]
findings: [C08.1]
fulfils: []
relates: [T-CLAIM-01, T-CLAIM-02, T-CLAIM-05]
---

# T-CLAIM-06 — claimInvariants re-judges per-declaration theorem statuses and the summary counts

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CLAIM-02 review (`[claude-filer20]`). T-CLAIM-02 is `done`.

## Goal
`claimInvariants` of a `tsl-report/1` re-judges **every** claim level the document records: besides the top-level `theorems[].status` (done in T-CLAIM-01/02) it re-judges `declarations[].theorems[].status` through `judgeTheorem`, and recomputes every `summary` count that is derivable from the recorded evidence. A document whose per-declaration status or summary was edited by hand has a located violation.

## Why
- **Soundness hole (reproduced by the T-CLAIM-02 reviewer).** In a passing `tsl-report/1` the reviewer changed one `declarations[i].theorems[j].status` from `PROVEN` to `UNPROVEN` and set `summary.proven` to `99999`; `validateReport` (`packages/cli/src/commands/verify.ts:459`, which ends with `claimInvariants(report)`) returned no problems. Today `verifyViolations` (`claims.ts`, the `theorems.forEach` block) judges only the top-level theorem list; `verify.ts:547-552` only checks that a per-declaration status is one of two words, and `:530-532` only that each summary key is a number.
- The report's headline numbers (`summary.proven`, `summary.unproven`, `declarationsWithProvenTheorems`) and the per-declaration PROVEN are exactly what a reader and the T-CLAIM-05 combiner trust. C08.1 says the one judgement is applied to every recorded level; two recorded levels escape it.

## Findings addressed
- **C08.1:** completes it for `tsl-report/1`: every recorded level (top-level theorem, per-declaration theorem, summary count) is re-judged by the one rule.

## Decision
- **D-08 Decision 1** (one judgement, `claimInvariants` re-judges what a document records) and its "Verification". No new decision.

## Read first
- `packages/cli/src/claims.ts`: `judgeTheorem` (`:100`), `verifyViolations` and `claimInvariants`.
- `packages/cli/src/commands/verify.ts`: the report builder (`:397-447`: how rows' `theorems`, and `summary.*` are produced) and `validateReport` (`:459-590`).
- The T-CLAIM-02 handoff.

## Deliverables
- **`packages/cli/src/claims.ts` (`verifyViolations`):**
  - for every `declarations[i].theorems[j]`: find the top-level theorem of the same `name` (a missing name, or a duplicate name in the top-level list, is a located violation) and require the declaration's `status` to equal `judgeTheorem` of that theorem's recorded `kernelChecked` and `axioms`; also require that the declaration appears in that theorem's `about` (and that every `about` entry that names a declaration of the document lists the theorem in the declaration's row), so a theorem cannot be moved to a declaration it is not about;
  - recompute from the recorded evidence and compare each of `summary.theorems`, `proven`, `unproven` (top-level theorems re-judged), `declarationsWithProvenTheorems` (declarations with at least one re-judged PROVEN theorem), `theoremsAboutNoDeclaration` (`about.length === 0`), `theoremsWithExternalHypotheses` (some hypothesis of kind `external`), and `declarations` (`declarations.length`). A mismatch is `summary.<k>: recorded <x>, re-judged <y>` (the same wording as the smt-analyze summary). `extracted`, `extractionRefused`, `translated`, `translationRefused` and `built` are recomputed from the rows' `extraction.status`, `translation.status` and `build`.
  - shape problems stay with `validateReport`; `claimInvariants` must not throw on a malformed document (a non-object row is a violation).
- **`packages/cli/test/claims.test.ts` and `verify.test.ts`:** the tampered-document cases below.

## Instructions
1. Test first, from a real report (`verify` of the corpus, or the existing fixture builder in `verify.test.ts`), deep-copied and edited:
   - a declaration's PROVEN flipped to UNPROVEN → violation naming `declarations[i].theorems[j]`;
   - a declaration's UNPROVEN flipped to PROVEN (the soundness direction) → violation;
   - `summary.proven` set to 99999, `unproven` lowered, `declarationsWithProvenTheorems` raised → one violation each;
   - a top-level theorem's `axioms` gaining `sorryAx` while the declaration row still says PROVEN → violations on both the top-level and the declaration status;
   - a declaration row naming a theorem that is not in `theorems`, or listed under a declaration the theorem is not `about` → violation;
   - the untouched real report → no violation (the regression guard).
2. Implement; keep `claims.ts` free of `node:fs`.
3. Re-run the verify tests, `node scripts/check-plan.mjs`, and `generators --check` (the digest must not move: no report bytes change).

## Tests replaced (deleted / moved)
- **New at the interface:** the cases above, in `claims.test.ts` (against `claimInvariants`) and one end-to-end in `verify.test.ts` against `validateReport`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** the existing `validateReport` and `claimInvariants` tests; the golden report digest.

## Acceptance criteria
- [x] The tampered report of the T-CLAIM-02 review (one PROVEN→UNPROVEN row plus `summary.proven = 99999`) → `validateReport` returns violations naming the row and `summary.proven`.
- [x] `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/verify.test.ts` passes.
- [x] Mutation proof in the handoff (each fails a named test): `claimInvariants` skips the per-declaration judgement; `judgeTheorem` replaced by "recorded status trusted" for declarations; each summary comparison dropped one at a time (one per key); the `about` membership check removed; a `>=` for `!==` on a count.
- [x] `node scripts/check-plan.mjs` exits 0; `node scripts/gen-*.mjs --check` for the digest exits 0 (no byte moves).
- [x] Cheap gate otherwise (`typecheck:packages`, `check-front-hygiene`); `pnpm check` only if the diff touches `scripts/**`, `vitest.config.*` or `package.json`.

## Pitfalls
- A per-declaration row's theorem list is derived (`row.theorems` from each theorem's `about`); recompute with the same rule as the builder, not a looser one.
- Names are not unique across modules in principle; use the builder's key (theorem `name` is a Lean name and unique in the proof library). Report a duplicate rather than guessing.
- `claimInvariants` is also used by `ts-lean report`/the gate script later (T-CLAIM-05); keep violations located strings.

## Out of scope
- `smt-analyze/3`, DRT and `tsl-claims/0` (T-CLAIM-03, -04, -05).
- Binding `project.modules[].tsirHash` to the declarations (T-CLAIM-05).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T11:30Z · implementer-T-CLAIM-06 · claimed → review
- Did: `claims.ts` gains `declarationViolations` (called from `verifyViolations`): each `declarations[i].theorems[j]` is matched by name to the unique top-level theorem (missing name, duplicate top-level name, duplicate listing in a row, duplicate declaration id are located violations), its status must equal `judgeTheorem` of the recorded `kernelChecked`/`axioms`, the declaration must be in the theorem's `about`, and every `about` entry naming a declaration of the document must be listed in that row; all 12 `summary` counts are recomputed (rows: declarations/extracted/extractionRefused/translated/translationRefused/built; theorems re-judged: theorems/proven/unproven/theoremsAboutNoDeclaration/theoremsWithExternalHypotheses; declarationsWithProvenTheorems) with the wording `summary.<k>: recorded <x>, re-judged <y>`. Never throws on malformed input. `claims.test.ts`: fixture gains declarations/summary; 23 new cases (every tamper of Instructions step 1, one test per summary key in three directions, row-derived counts, malformed docs). `verify.test.ts`: one end-to-end `validateReport` case (the T-CLAIM-02 reviewer's tampering).
- Acceptance: `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/verify.test.ts` exit 0 (95 tests, includes the golden corpus digest); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node scripts/gen-{corpus-lean,tsir-goldens,loop-examples,lean-grids,lean-tokens}.mjs --check` all exit 0. Full `pnpm check` not run: the diff touches no gate-triggering path.
- Tree: see the commit; base 561e6ab4 (claim commit).
- Baseline-only: no
- Probes: 20 mutations of `claims.ts`, all killed by `claims.test.ts`: skip declaration judgement; trust recorded declaration status; `about` forward check removed; `about` reverse check removed; ghost-name check removed; duplicate-name check removed; each of the 12 summary comparisons dropped one at a time; `!==` replaced by `>=` on counts; `proven` counted from the recorded status. No survivors.
- Regenerated artifacts: unchanged (no report bytes move; the golden digest test and all gen-* --check pass; claims-part of the digest unmoved).
- Flakes: none
- Evidence: this task file; branch tsl/T-CLAIM-06-rejudge-declarations
- Deviations: none. Existing claims.test.ts tsl-report/1 fixtures were extended with `declarations`/`summary`/`about`/`hypotheses` (a document now needs them to be consistent); `docOf` derives rows and summary from the recorded theorem statuses so older cases vary only top-level evidence.
- Open: none. Note for T-CLAIM-05: a `tsl-report/1` document without `declarations` or `summary` is now a `claimInvariants` violation.
- Next: the census `cmp` is not required by this task and was not run (nothing written under ../qadi).

### 2026-10-05T13:40Z · reviewer-T-CLAIM-06 · review → done
- Did: reviewed 3182ac90 (base 561e6ab4 = main, no rebase needed). Diff matches Deliverables; claims.ts has no `node:fs`; no gate-triggering path touched.
- Acceptance (re-run unpiped in the worktree): `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/verify.test.ts` exit 0 (95 tests); `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `node scripts/gen-{corpus-lean,tsir-goldens,loop-examples,lean-grids,lean-tokens}.mjs --check` all exit 0.
- Tree: see the merge commit; base 561e6ab4.
- Baseline-only: no
- Probes: throwaway forgery harness (deleted): 45 tampered documents (declaration status flipped both ways, sorryAx / kernelChecked false with PROVEN, duplicate/missing theorem name, about extra/less, row theorems omitted, declarations/summary missing/object/null/array, each of the 12 summary keys up/down/deleted, NaN, 1e308, negative, string counts, `__proto__`/`constructor` names and ids, hypothesis kind) all rejected with located messages, none thrown; 1500 random mutations (1-3 per doc, delete/replace with junk) never made `claimInvariants` or `validateReport` throw. 14 independent source mutations: 12 killed; M1 (drop duplicate-name skip in the reverse check) and M15 (`+ 0`) survive as equivalent (the duplicate is already a violation; `+0` is identity). The untouched corpus digest is byte-identical to main (no diff outside claims.ts/tests/task file; golden digest test passes).
- Regenerated artifacts: unchanged.
- Flakes: none
- Evidence: commit 3182ac90; primary checkout clean of residue.
- Deviations: none
- Open: nits (not blocking): a NaN summary count prints as `recorded null` (JSON.stringify); `extracted/refused/translated/built` counts are re-derived from the rows' own recorded fields, so a coordinated edit of a row status and the summary is not detectable here (rows are bound to steps/TSIR by T-CLAIM-05).
- Next: merged ff-only; trackers regenerated on main.
