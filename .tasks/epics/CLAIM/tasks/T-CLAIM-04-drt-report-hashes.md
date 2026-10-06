---
id: T-CLAIM-04
title: "DRT reports record module hashes, and TESTED(K, seed) is defined as agreeing cases"
phase: CLAIM
lane: drt
status: in-progress
owner: implementer-claim04
claimed_at: 2026-10-06T00:30Z
size: S
priority: normal
depends_on: [T-CLAIM-01, T-RUN-03, T-PIPE-05, T-P4-07]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/nightly.json"
  - "spec/components/009-drt-encoding.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014, ADR-EL-015]
evidence: []
ccr: CCR-EL-212
decision: [D-08, D-10]
findings: [C08.4, C08.7]
fulfils: []
relates: [T-P4-05]
---

# T-CLAIM-04 — DRT reports record module hashes, and TESTED(K, seed) is defined as agreeing cases

## Goal
- **The report records its TSIR.** The DRT report becomes `tsl-drt-report/1`, which records `modules: [{path, tsirHash}]` (the `moduleHash` of every TSIR module the run read).
  - `ts-lean drt` computes the hashes; they flow through `DrtOptions` into `DrtReport`.
  - `mergeReports` refuses shards whose module lists differ.
- **drt names no claim level.** The report keeps its gate verdict (`pass`/`fail`, which is about harness health).
- **Spec.** EL-COMP-009 §8.6 defines TESTED(K, seed) with K = agreeing cases and points at `claims.judgeFidelity`.
- **Reports regenerated.** The committed `pr.json` and `nightly.json` are regenerated, byte-identical apart from the format and the `modules` block.

## Why
- **C08.4.** TESTED(K, seed) has no definition any code implements. DRT reports have per-declaration counts but no statement of which of them make K. D-08 §4 decides: K = agreeing cases (`ok + throw`), never out-of-model ones. The definition must be written where the DRT encoding and gate are specified (EL-COMP-009 §8.6), and it must point at the one judge.
- **C08.7.** A `tsl-drt-report/0` does not say which TSIR it tested. The combined report (T-CLAIM-05) would combine TESTED evidence about old TSIR with a PROVEN theorem about new TSIR. The module hashes let `claims.freshness` refuse it as `stale`.

## Findings addressed
- **C08.4:** the evidence and the definition half. T-CLAIM-05 prints TESTED(K, seed) through `judgeFidelity`.
- **C08.7:** the DRT half (`tsl-drt-report/1`).

## Decision
- **D-08 Decision 4** (TESTED definition), **Decision 7** (freshness) and **Decision 8** (the `tsl-drt-report/1` row: "No level words: it stays raw evidence plus the gate verdict"). D-08 CLAIM-04.
- **D-10 §8:**
  - `drt/src/run.ts` order: T-P4-07 → VAL-01 → VAL-02 → VAL-04 → RUN-01 → RUN-03 → CLAIM-04;
  - spec 009 order: … RUN-03 → CLAIM-04;
  - `.reports/tsl/drt/{pr,nightly}.json`: CLAIM-04 → VAL-06.
- **T-CLAIM-01's `DrtReportView`** is the contract (`format: "tsl-drt-report/1"`, `modules`).

## Read first
- `packages/drt/src/run.ts` as T-RUN-03 leaves it. On `main` @ 87316129:
  - `DrtOptions`;
  - `DrtReport` `:665-690` (`format: "tsl-drt-report/0"`);
  - `finalizeReport` (the report literal, `:1086-1101`);
  - `mergeReports` `:1105-1122`.
- `packages/cli/src/commands/drt.ts` after T-PIPE-05: where the modules are read (`readTsirGoldens`), `runDrt`, `runShards` (`--jobs`, `--shard`), and the writing of `<out>/<profile>.json`.
- `packages/tsir/src/canonical.ts#moduleHash` (T-CLAIM-01); `packages/cli/src/claims.ts` (`DrtReportView`, `judgeFidelity`, `freshness`).
- `packages/drt/test/run.test.ts` (fake-oracle section) and `packages/cli/test/drt-gate.test.ts` (determinism: `--jobs` and shards byte-identical).
- Spec EL-COMP-009 §8.6. T-P4-05's handoff: nightly `--jobs 4` took 55.9 s and produced 1 000 070 cases.

## Deliverables
- **`packages/drt/src/run.ts`:**
  - `DrtOptions.modules: readonly { path: string; tsirHash: string }[]` (required);
  - `DrtReport.format: "tsl-drt-report/1"` and `DrtReport.modules` (sorted by path);
  - `finalizeReport` copies `modules`;
  - `mergeReports` checks `modules` equality with the other run parameters (`"drt: shard reports of different runs"`).
- **`packages/cli/src/commands/drt.ts`:** computes `modules` with `moduleHash` over the modules it read, and passes them to `runDrt` and to each shard.
- **Tests:** `packages/drt/test/run.test.ts` and `packages/cli/test/drt-gate.test.ts` supply `modules` in their options builders and gain the new cases (see Tests).
- **`.reports/tsl/drt/pr.json`:** regenerated with `pnpm ts-lean drt --profile pr --out .reports/tsl/drt`.
- **`.reports/tsl/drt/nightly.json`:** regenerated with `pnpm ts-lean drt --profile nightly --jobs 4 --out .reports/tsl/drt`.
- **`spec/components/009-drt-encoding.md` §8.6:**
  - the report is `tsl-drt-report/1` with `modules`;
  - a new paragraph: "TESTED(K, seed) — the claim a DRT run supports for one declaration, judged by `claims.judgeFidelity` (EL-COMP-013 §7): K is the declaration's agreeing cases (`ok + throw`), never out-of-model ones (printed as a parameter); the seed is the run seed; it requires K ≥ 1 and no confirmed or flaky divergence and no harness failure for that declaration. A confirmed divergence makes the declaration's fidelity REFUTED.";
  - the CCR citation.

## Interface
```ts
// packages/drt/src/run.ts (changed)
export interface DrtOptions { …; readonly modules: readonly { readonly path: string; readonly tsirHash: string }[] }
export interface DrtReport {
  readonly format: "tsl-drt-report/1"
  readonly modules: readonly { readonly path: string; readonly tsirHash: string }[]   // sorted by path
  …                                                                                      // unchanged
}
```

## Instructions
1. **Claim.** T-CLAIM-01, T-RUN-03, T-PIPE-05 and T-P4-07 must be `done`. Reserve a CCR.
2. **Tests first** (red): the report carries `modules` equal to the options'; `mergeReports` refuses shards with different `modules`; the format is `tsl-drt-report/1`; `claimInvariants(report)` is `[]` (the view is satisfied, with no level words).
3. **Implement the `run.ts` and `drt.ts` changes.** In the determinism tests, `--jobs 1`, `--jobs 3` and 3 shards merged must stay byte-identical.
4. **Regenerate `pr.json` and `nightly.json`.** Check with `jq 'del(.format, .modules)'` that each equals the same `jq` over the committed `/0` report (same seed, same corpus; VAL-06 regenerates them again later). Record the nightly runtime in the handoff.
5. **Spec 009 §8.6 and the CCR,** then `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `run.test.ts`: `modules` copied into the report and sorted; `mergeReports` refuses mismatched `modules`.
  - `drt-gate.test.ts` "determinism": the reports' `modules` are identical across `--jobs` and shards.
  - A `claimInvariants` check on a produced report → `[]`.
- **Deleted:** none.
- **Kept unchanged (regression guards):**
  - every DRT gate test (mutating proxy, sentinel strings, determinism, fake oracle);
  - check step 80-drt-pr (merge-gate 36);
  - `packages/cli/test/drt.test.ts`.

## Acceptance criteria
- [ ] `pnpm vitest run packages/drt/test/run.test.ts packages/cli/test/drt-gate.test.ts packages/cli/test/drt.test.ts` → all pass.
- [ ] `diff <(git show main:.reports/tsl/drt/pr.json | jq 'del(.format)') <(jq 'del(.format, .modules)' .reports/tsl/drt/pr.json)` → no difference. Do the same for `nightly.json`. Run this on the branch before merging, with `main` at this task's base.
- [ ] `jq '.modules | length' .reports/tsl/drt/pr.json` equals the number of `apps/` modules in `fixtures/golden/tsir/manifest.json`.
- [ ] `rg -nE '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/drt/src` → no match.
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **Hash the modules the run read** (the `apps/` scope after filtering), not all goldens. The combined report compares them with the modules `verify` covered. A mismatch that is only about scope must not look stale: `claims.freshness` compares per module path, so both sides must cover the same modules. Record the scope rule in spec 009.
- **Nightly memory.** Nightly previously ran out of memory under `--only`; keep `profileCases` over the whole corpus (T-P4-05 fix 2), and regenerate with `--jobs 4`.
- **No level words.** "TESTED" appears only in spec prose and in `claims.ts`, never in drt's code or output.

## Out of scope
- Printing TESTED → T-CLAIM-05.
- The value codec, which changes these reports again → T-VAL-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
