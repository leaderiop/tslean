---
id: T-P2-154
title: "Implement D-16 in code and spec in one merge: committed front-core/front-rest scope, verifier scope enforcement, step 67 exit packages tsir + translate + front-core, runner defaults and liveness, DoD rows 45/52 (CCR-EL-309)"
phase: P2
lane: process
status: in-progress
owner: wf78-impl-T-P2-154
claimed_at: 2026-12-14T21:48:02Z
size: M
priority: critical-path
depends_on: [T-P2-94, T-P2-96, T-P2-100, T-P2-101, T-P2-108, T-P2-109, T-P4-26]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "scripts/mutation-ledger.mjs"
  - "scripts/mutation-policy.mjs"
  - "scripts/mutation-runner.mjs"
  - "scripts/check-steps/67-mutation-policy.mjs"
  - "stryker.config.gate.mjs"
  - ".github/workflows/nightly.yml"
  - "tests/mutation-ledger.test.ts"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-runner.test.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/nightly-workflow.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-309
---

# T-P2-154 — Implement D-16: the front-core scope, step 67 and DoD rows 45/52 in one merge

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** critical-path
> **Decision:** [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (owner-delegated panel, 2026-12-14), amending [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) decisions 1, 11 and 12 for front. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check. It is the next merge after the D-16 plan commit: no phase exit and no step-67 claim runs between the two.

## Goal

The code, the check steps and the spec say what D-16 decided, in **one** merge: exits and releases need audit attestations of tsir, translate and **front-core** (a scoped attestation over the committed list `.plan/mutation-scope.json#front-core`) plus the front refusal-guard census; front-rest is measured and reported advisory; the runner's defaults and liveness follow; DoD rows 45 and 52 change through CCR-EL-309.

## Why

D-16 narrows merge-gate 45 for front because gating all of front costs about 1,500 to 2,000+ machine-h per exit set on the shared machine, which stalled P2, while the soundness-relevant front code (admission verdicts and analysis summaries) stays binding. Today `scripts/mutation-policy.mjs:74` has `EXIT_PACKAGES = ["tsir", "front", "translate"]`, the runner attests whole front by default, and DoD row 45 says the whole package. Until this lands, D-16 is a plan decision only (D-16 header): the docs are not described as in force, and no exit runs. A partial landing (code without spec, or the reverse) would leave step 67 and the DoD disagreeing, so it is one merge (panelist 3's code-coherence discipline).

## Read first

- [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) in full (the core list, the core criterion, the census, front-rest, the invariants); D-15 decisions 3, 5, 11 and 12.
- `scripts/mutation-ledger.mjs` (the verifier, manifest shard scope, `isInputPath`); `scripts/mutation-policy.mjs` (`EXIT_PACKAGES`, rule (a), the release/exit checks); `scripts/check-steps/67-mutation-policy.mjs`; `scripts/mutation-runner.mjs` (package order near lines 11 and 887, `liveness()`, `PACKAGES` from `stryker.config.gate.mjs`); `.github/workflows/nightly.yml` (liveness job text).
- `spec/process/definitions-of-done.md` rows 45 and 52 and the Planned-gates row; `spec/README.md` (CCR history); PROTOCOL §14 (the D-16 bullets) and §8 (the evidence row).

## Deliverables

1. `.plan/mutation-scope.json`: `{ "front-core": [...], "front-rest": [...] }`, paths relative to the repo root, exactly the D-16 lists (`ownership/**` and `registry/**` expanded or kept as globs, one convention, documented in the file's companion test). A check (inside step 67 or a new cheap check step, whichever keeps `pnpm check` fast) fails when a `packages/front/src/**/*.ts` file (not `*.d.ts`) is in neither list or in both; a new file goes to core.
2. Verifier (`scripts/mutation-ledger.mjs`): a front attestation is accepted only when its manifest records `scope = front-core`, the recorded scope equals `.plan/mutation-scope.json#front-core` at the attested commit C (`git show C:.plan/mutation-scope.json`), and the merged key set equals the enumeration at C restricted to that scope (out-of-scope mutants dropped before the merge, D-15 decision 3). A front-rest report is never an attestation.
3. Policy (`scripts/mutation-policy.mjs`): `EXIT_PACKAGES` = tsir, translate and front-core (scoped); a new `ADVISORY_PACKAGES` = front-rest; rule (a) (a red package admits only remediation merges) scoped to front-core files for front. The census requirement is read from the record T-P2-155 publishes; until T-P2-155 lands, step 67 at an exit reports the census as missing (a failing exit, not a pass).
4. Runner (`scripts/mutation-runner.mjs`): default order tsir, translate, front-core, with front-rest only in idle slots; `liveness()` reads only `EXIT_PACKAGES`; reports name "front-rest: N at `<sha>` (advisory, D-16)".
5. `nightly.yml`: comment and step text say tsir, translate and front-core.
6. DoD via **CCR-EL-309** (or the next free CCR id if it was taken; cite it): row 45 reads "Stryker measures `@ts-lean/tsir` and `@ts-lean/translate` over the whole package, and `@ts-lean/front` over the committed front-core scope (D-16). A run fails below 80. Nothing in scope is excluded (D-15 decision 8). front-rest is measured and reported advisory. Mutation runs only on the dedicated runner, never on CI."; row 52: exit packages = tsir, translate, front-core plus the front refusal-guard census at 100 %; rule (a) applies to front-core files only; PR-mode admission runs through runner jobs; the Planned-gates row to match; a Change History row and a matching `spec/README.md` line.
7. A grep of the repo for stale "tsir, front and translate" / "front.*attest" statements in live code comments and the spec; fix each in this merge (done task files' history is left as written).

## Instructions

1. Write the tests first (Acceptance). Never run Stryker or `mutation-enumerate.mjs` in tests or in this session; use fixture manifests and fixture enumerations.
2. Implement Deliverables 1 to 5, then the CCR (Deliverable 6), then the grep (Deliverable 7).
3. Do not change the threshold (80), the profiles, the equivalence register or the 2 % stop; do not edit PRD.md.
4. Never stop, restart or edit the live `tsl-mutation-runner` unit or its state directory; the orchestrator restarts it after the merge.

## Acceptance criteria

- [ ] tests pin both lists of `.plan/mutation-scope.json` (exact D-16 members) and show the coverage check failing for a front src file in neither list and in both — `npx vitest run tests/mutation-scope.test.ts`
- [ ] tests show the verifier rejecting a front attestation with no recorded scope, a scope differing from the committed list at C, and a key set differing from the scoped enumeration; and accepting a matching scoped one — `npx vitest run tests/mutation-ledger.test.ts`
- [ ] tests show step 67 passing with tsir + translate + front-core (no full-front attestation) and failing with a narrower front scope or without translate; rule (a) not triggered by a front-rest-only change — `npx vitest run tests/mutation-gate.test.ts`
- [ ] tests show `liveness()` ignoring front-rest and the runner's default order — `npx vitest run tests/mutation-runner.test.ts`
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `npx vitest run tests/check-plan.test.ts` and `node scripts/check-plan.mjs` exit 0
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's, or the merge train §9.1)

## Pitfalls

- The input hash is repo-wide (`isInputPath`): scoping front does not change staleness. Do not add a per-scope input hash.
- `registry/**` includes `.d.ts` files; the mutate scope is `*.ts` minus `*.d.ts`, as today.
- A front attestation from before this merge (full front) is not a front-core attestation unless the verifier can recompute it restricted to the scope with a recorded scope; do not special-case old manifests silently, report them.

## Out of scope

- The census selector and its runner job (T-P2-155); the runner job spool (T-P2-156); raising any score (area tasks, T-P2-64, T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- 2026-12-14 orchestrator: filed (D-16).
