---
id: T-P2-96
title: "Mutation ledger, same-commit seeded re-run primitive and attestation verifier (orphan branch mutation-ledger, D-15)"
phase: P2
lane: process
status: in-progress
owner: wf39-impl-T-P2-96
claimed_at: "2026-12-03T06:44Z"
size: L
priority: normal
depends_on: [T-P2-94, T-P2-95]
human_gate: null
touches:
  - "scripts/mutation-ledger.mjs"
  - "scripts/check-steps/66-mutation-attestation.mjs"
  - "tests/mutation-ledger.test.ts"
  - "tests/fixtures/mutation-ledger/**"
  - "stryker.config.gate.mjs"
  - ".gitignore"
  - ".plan/PROTOCOL.md"
  - ".tasks/decisions/D-15-mutation-ledger.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-281
---

# T-P2-96 — Mutation ledger, seeded primitive and verifier

> **Status:** `todo` · **Size:** L · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2 to 6. **§7 exception (a):** the diff touches `scripts/**` and the PROTOCOL, so this is a solo merge with the implementer's one full check. Reserve a CCR in the claim commit (DoD row 45).

## Goal

An attestation of a package at commit C can be produced from evidence runs, stored on the orphan branch `mutation-ledger`, and verified from `main` by a check step; the verifier refuses any evidence that is not a complete, same-commit, full-scope measurement.

## Why

D-15: a file or package mutation claim comes only from one measurement at one pinned commit. The adversarial review showed that a narrowed seeded run carries stale statuses over (`incremental-differ.js:130-155`) at diff-shifted current locations that pass byte-equality, that line-range slices drop cut-spanning mutants, and that handoff-only equivalents inflate a score. This task builds the store and the checks that close those holes; every later attestation task (T-P2-98..101, T-P2-108, T-P2-69) needs it.

## Read first

- D-15 in full; the panel's `challenge` defects 1, 2, 9, 10 (summarised in D-15 Findings).
- Stryker 10.1.1: `@stryker-mutator/core/dist/src/mutants/incremental-differ.js` (`collectReusableTestInfo`, `closeLocations`, lines 130-155), `mutant-test-planner.js` (`mutantCanBeReused`).
- `scripts/mutation-enumerate.mjs` (T-P2-94), `fullDenominatorScore` (T-P2-95), `scripts/check-steps/65-mutation.mjs`.
- PROTOCOL §5, §8 (the EV row), §11.9; `tests/check-plan.test.ts` (parses §8).

## Deliverables

- `scripts/mutation-ledger.mjs`:
  - (a) **merge-by-key** of reports (key = file, mutator, location, replacement), and the **same-commit seeded re-run primitive**: at commit C, full mutate scope, an incremental run seeded with the merged report minus the target set R. The guarantee is "a superset of R" (Stryker also re-runs mutants whose per-test coverage changed in the new dry run).
  - (b) `verify(evidence, C)`, refusing unless all hold: every `report.files` source and every `testFiles` entry is byte-equal to `git show C:<path>`; every seeded run had full scope, or the manifest records each shard's exact mutate scope and every mutant outside it is dropped before the merge; the merged key set equals the T-P2-94 enumeration at C; every mutant of R was executed in its seeded run, and every non-R mutant is byte-identical to the seed or recorded as re-executed; the dry run was green; `profile = audit` (until T-P2-100 lands, the verifier records the profile and refuses to call an `iterate` report an attestation); the input hash matches (package `src`, workspace-dependency `src`, tests, test support, fixtures, vitest `setupFiles`/`globalSetup`/config, stryker configs, skip list, equivalence register, lockfile, Stryker and Node versions); equivalents come only from the committed register (T-P2-109; if it has not landed, no equivalent adjusts the score); the recomputed full-denominator score (T-P2-95) is reported and must be ≥ 80 for a green attestation.
  - (c) `publish`: writes a gzipped full report plus a manifest (commit, input hash, versions, concurrency, sampled load, per-shard mutate scope, provenance chain, status counts, timeout split, the report's sha256) as a commit on the orphan branch `mutation-ledger`, never on `main`. A local cache under `.reports/tsl/mutation/` (added to `.gitignore`) is regenerable and never the authority.
- `scripts/check-steps/66-mutation-attestation.mjs`: reads attestations from the `mutation-ledger` branch by commit and input hash (`git show mutation-ledger:<path>`), re-runs `verify`, and reports the latest attestation per package. Nothing is committed to `main` by it. With no ledger branch present it reports "no attestation" without failing (enforcement is T-P2-108).
- `.plan/PROTOCOL.md` §8 **Evidence** row amended to register the ledger branch as an EV store and `.reports/tsl/mutation/` as its cache, citing D-15; D-15's header note updated to say the amendment landed. This lands as a §5-locked plan commit on `main` (it is a PROTOCOL edit), with `npx vitest run tests/check-plan.test.ts` run before it.
- A CCR changing DoD row 45 (`spec/process/definitions-of-done.md`) to "≥ 80 attested at `<sha>` (`<date>`); PRs since gated diff-scoped (early warning)", with the `spec/README.md` Change History entry.

## Instructions

1. Build the merge and the seeded primitive first; test the primitive at one commit on a small fixture package.
2. Build `verify` clause by clause, each with a refusing test.
3. Create the orphan branch only from code (`git commit-tree` against an empty tree; never switch the primary checkout). The runner (T-P2-101) is the only routine writer; this task's tests use a temporary repository.
4. Add the check step; run `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation`.
5. PROTOCOL §8 amendment and DoD CCR last.

## Acceptance criteria

- [ ] the verifier rejects a carried-over stale Killed mutant from a narrowed seeded run (scope check) — test
- [ ] the verifier rejects a report missing a cut-spanning mutant (key set ≠ enumeration) — test
- [ ] the verifier rejects a handoff-only equivalent (not in the committed register) — test
- [ ] a test shows the seeded primitive executes all of R, may execute more, and leaves every other result byte-identical or recorded as re-executed
- [ ] `publish` writes only to `mutation-ledger` (test: `main`'s ref and tree are unchanged)
- [ ] check-step 66 verifies a fixture attestation from the ledger branch — `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation`
- [ ] PROTOCOL §8 EV row names the ledger and the cache; `npx vitest run tests/check-plan.test.ts` green
- [ ] DoD row 45 reads "attested at `<sha>`" with a CCR; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Pitfalls

- Byte-equality of sources does **not** catch carry-over: carried-over mutants carry current locations and sources. Only full scope (or an enforced recorded shard scope) does.
- Never assert that the seeded run re-tests exactly R.
- Gitignored `.reports/tmp/` files are never evidence.

## Out of scope

- The exactness wrapper (T-P2-97), timeout re-confirmation (T-P2-98), the audit profile (T-P2-100), the runner (T-P2-101), enforcement policy (T-P2-108), the register file (T-P2-109).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-96"; record D-15 was written in the filing commit, and the §8 EV row amendment is assigned here, not done there.
