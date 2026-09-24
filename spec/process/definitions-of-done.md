# Definitions of Done

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-PROC-02 |
> | Revision       | 1.40 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Process Specification |
> | Change History | 1.40 (2026-09-24): CCR-EL-042 — DoD 7 gate gains the decision-fold check (fixtures/apps/decision-fold.ts + proof/Proof/DecisionFold.lean): 9 theorems; the differential drives the real qadi evaluate through its service lattice.<br>1.39 (2026-09-24): CCR-EL-041 — DoD 7 gate gains the policy-trees check (fixtures/apps/policy-trees.ts + proof/Proof/ChainSafety.lean): the recursive corpus dialect with machine-checked Option-nested termination; 6 theorems gated (CCR-EL-041).<br>1.38 (2026-09-23): ELIR/1 refinement — the recursive tree-walk withdrawn (Option-nesting blocks Lean's below-inference; the narrowing->match emission stays); recorded until the below-inference lands (CCR-EL-039 addendum).<br>1.37 (2026-09-23): ELIR/1 recursion spike — emitter annotates self-recursive defs (termination_by + decreasing_by); narrowing->match emission recorded as the named ELIR/1 item.<br>1.36 (2026-09-23): INV-QD-021 node-count correspondence + totality theorems over the explanation fragments; per-fragment string theorem withdrawn as future work (CCR-EL-040).<br>1.35 (2026-09-23): differential-caught Gte/Lt polarity inversion repaired in the predicate-agreement corpus; maintenance event recorded (CCR-EL-039 addendum).<br>1.34 (2026-09-23): INV-QD-018 agreement at the fixed shapes, all axiom-free; recursive-tree walk recorded as ELIR/1 candidate (CCR-EL-039).<br>1.33 (2026-09-23): Spiral 2 tranche 2 — INV-QD-014/005/010 proven; SUB-R-021 top-level values; IR bool node (CCR-EL-038).<br>1.32 (2026-09-23): Spiral 2 tranche 1 — INV-QD-019/023 lattice laws; SUB-R-020 .filter; differential join/meet (CCR-EL-037).<br>1.31 (2026-09-23): Gate G3 CLOSED — owner attestations embedded in the pack; 12/12 criteria PASS; productization GO (scoped) (CCR-EL-036).<br>1.30 (2026-09-23): Gate G3 evidence pack assembler (scripts/g3-pack.mjs, .reports/g3/) — 9/9 mechanical criteria PASS; 3 human slots explicit (CCR-EL-035).<br>1.29 (2026-09-23): DP-P05 differential harness in the merge gate (vitest include extended) (CCR-EL-034).<br>1.28 (2026-09-23): DoD 17 leg extended — combining-algorithms kernel: INV-QD-016/017 proven, register coverage 5/5, Gate-G3 criterion met (CCR-EL-033).<br>1.27 (2026-09-23): DoD 17 leg extended — decisions-fail-closed kernel: INV-QD-007/006 proven, register coverage 3/5 (CCR-EL-032).<br>1.26 (2026-09-23): DP-P04 symbolic tranche — INV-QD-015 general forms over arbitrary labels; Core find?/none lemma pair; DoD 17 unit extended to 10 theorems + 11 audit lines (CCR-EL-031); library converse tranche backfilled (CCR-EL-030).<br>1.25 (2026-09-23): DoD 17 — label-lattice pilot kernel: INV-QD-015 proved axiom-free (CCR-EL-029).<br>1.24 (2026-09-23): Phase-2 pilot selected and chartered (qadi decision engine) (CCR-EL-028).<br>1.23 (2026-09-23): DoD 13 via lake build; Lake workspace landed (CCR-EL-027).<br>1.22 (2026-09-23): DP-M16 Gate G2 evidence pack; §92 11/11 PASS; DP-G2 accepted (CCR-EL-026).<br>1.21 (2026-09-23): DP-M14 docs v1 published in docs/ (CCR-EL-025).<br>1.20 (2026-09-23): DP-M15 remapped proof-failure diagnostics (CCR-EL-023); DP-M13 maintenance dashboard (CCR-EL-024).<br>1.19 (2026-09-23): DoD 16 — contract layer integrity (CCR-EL-022); CLI completed with report subcommand + usage doc (CCR-EL-021).<br>1.18 (2026-09-23): DoD 15 — el-report/0 verification reports, P4-complete, freshness-validated per merge (CCR-EL-020).<br>1.17 (2026-09-23): DoD 14 — source-map + proofSpan traceability checker (CCR-EL-019).<br>1.16 (2026-09-23): DoD 13 — EffectLean.Core library unit + --prelude in the accounting leg (CCR-EL-018).<br>1.15 (2026-09-23): DoD 12 wired — IR format spec node-kind consistency (EL-COMP-002) (CCR-EL-017).<br>1.14 (2026-09-23): DoD 11 wired — extraction dashboard over the rule-tagged corpus (positive 15/15, negative 19/19, exact-code match) (CCR-EL-016).<br>1.13 (2026-09-23): DP-M02 adapter layer + E050 version gate; DoD 10 covers adapter isolation (CCR-EL-015).<br>1.12 (2026-09-23): CI runs the full gate toolchained on push/PR (CCR-EL-014).<br>1.11 (2026-09-23): DoD 10 wired — subset-rules bidirectional consistency (MOD-EL-002 R-4) (CCR-EL-013).<br>1.10 (2026-09-23): DP-G1 gate decision GO recorded; §91.14 attested (CCR-EL-012).<br>1.9 (2026-09-22): DP-G1 evidence pack + timed refactor trial recorded; lean-toolchain pin added (CCR-EL-011).<br>1.8 (2026-09-22): transfer_conserves_general (full n-account conservation) added to the DoD 9 proof unit — DP-G1 conservation obligation closed (CCR-EL-010).<br>1.7 (2026-09-22): DoD 9 wired — general-n accounting lemmas (credit/debit total conservation over ANY ledger shape), axiom-audited (CCR-EL-009).<br>1.6 (2026-09-22): DoD 8 wired — authorization corpus (Use Case C, REQ-EL-003): E-channel extraction + three theorems (success-implies-held, revocation-denies, denial-is-typed), axiom-audited (CCR-EL-008).<br>1.5 (2026-09-22): DoD 7 hardened — CLI-appended axiom probe, sorryAx rejection (fault-injected canary blocks with exit 2), stdout capture for real axiom reporting, temp-dir cleanup; S09 sequence-conservation theorems added (CCR-EL-007).<br>1.4 (2026-09-22): S07-class conservation theorem (transfer_conserves_two_account, universal over balances and amount for the two-account ledger shape) added to DoD 7 (CCR-EL-006).<br>1.3 (2026-09-22): Proof gates enter the merge chain — DoD 6 (payment idempotency, zero axioms) and DoD 7 (transfer safety: rejection preserves accounts, typed InsufficientFunds on empty ledger); planned-gate reservations renumbered 8+; corpus outcome widened to a full record (Failed carries the UNCHANGED accounts structurally) (CCR-EL-005).<br>1.2 (2026-09-22): Extractor parser gap RESOLVED — parsing moved to the official TS 7 Go parser via the tools/tsgoparse bridge (CCR-EL-004); no TS 5.x dependency remains.<br>1.1 (2026-09-22): BDD suite enters the merge gate as DoD 5 (10 scenarios green, 5 deferred via @skip — divergence #2 recorded in CCR-EL-002); planned-gate reservations renumbered 6–11; toolchain baseline pinned to latest per directive: effect 4.0.0-rc.117 (exact pin — qadi rc-ABI rationale), @effect/vitest + @effect/platform-node 4.0.0-rc.117, vitest 5.0.1, TypeScript 7.0.2 (CCR-EL-002).<br>1.0 (2026-09-22): Initial release — DP-0 gate set implemented (DoD 1–4), planned gates recorded with their DP-phase triggers per the anti-scope rule (EL-COUNCIL-07-SPECS §11). | Extractor parser gap RESOLVED — parsing moved to the official TS 7 Go parser via the tools/tsgoparse bridge (CCR-EL-004); no TS 5.x dependency remains.<br>1.1 (2026-09-22): BDD suite enters the merge gate as DoD 5 (10 scenarios green, 5 deferred via @skip — divergence #2 recorded in CCR-EL-002); planned-gate reservations renumbered 6–11; toolchain baseline pinned to latest per directive: effect 4.0.0-rc.117 (exact pin — qadi rc-ABI rationale), @effect/vitest + @effect/platform-node 4.0.0-rc.117, vitest 5.0.1, TypeScript 7.0.2 (CCR-EL-002).<br>1.0 (2026-09-22): Initial release — DP-0 gate set implemented (DoD 1–4), planned gates recorded with their DP-phase triggers per the anti-scope rule (EL-COUNCIL-07-SPECS §11). |

_Previous: [Requirement Identifier Scheme](./requirement-id-scheme.md)_

---

## Merge gate

`pnpm check` must pass. It runs, in order:

| # | Command | Gate |
| - | ------- | ---- |
| 1 | `node spec/scripts/check-registries.mjs` | Every `index.yaml` entry resolves on disk; no orphan `.md` outside its registry |
| 2 | `node spec/scripts/check-links.mjs` | Every relative markdown link in `spec/` and `.harness/` resolves (fenced/inline-code exempt; gitignored targets count as broken) |
| 3 | `node spec/scripts/check-doc-examples.mjs` | Every ```typescript fence in `spec/` compiles (syntax-level until DP-1 — recorded gap below) |
| 4 | `node spec/scripts/check-ccr.mjs` | Every `CCR-EL-NNN` citation resolves against the Document History register, both directions |
| 5 | `pnpm vitest run` | Acceptance scenarios pass — use-case layer (S01, S02, S06, S08) executes against the reference fixture apps; deferred scenarios report skipped, never silently |
| 6 | `cli check payment-service --proof PaymentIdempotency.lean` | Proof gate: `no_additional_charge_on_stored` stays PROVEN — any regression (corpus, extractor, emitter, or proof) fails the chain with exit 2 |
| 7 | `cli check ledger-service --proof TransferSafety.lean` | Proof gate: rejection safety — failed transfers carry the UNCHANGED accounts and the typed error, for all states |
| 8 | `cli contract payment-port` + `cli contract service-port` | Contract gate (CCR-EL-046): every extracted port covered by an indexed reviewed artifact; ops consistent; witnesses resolve |
| 9 | `cli check` × 11 further legs (service-port, payment-port, label-lattice, decisions-fail-closed, combining-algorithms, evaluator-kernels, decision-fold, predicate-agreement, policy-trees/ChainSafety, ledger-accounting, + the witness rule inside every leg) | Proof gates for the full corpus incl. the svc-0 port goldens; spec non-vacuity witness audit (CCR-EL-045) |
| 10 | `lake build EffectLean` | Prelude compiles; shared lemmas type-check |
| 11 | `check-source-maps` / `check-ir-doc` / `check-subset-rules` / `check-contracts` | Determinism (maps byte-identical), IR-doc bidirectionality, subset-rule bidirectionality, contract-citation integrity |
| 12 | `extraction-dashboard` + `verification-report --validate` | Extraction success/negative tallies (17/17 + 19/19, 0 misfires); el-report/0 validates with all P4 fields |
| 13 | `cli check permission-key --proof PermissionKey.lean` | §93 pilot proof gate: permission_key_injective — colon-free segments never collide on the lookup key (CCR-EL-048; the census on the real qadi Permission.ts lives in .reports/pilot/) |

Toolchain gates (tsc, lint, proof gate, mutation) enter this chain as the packages they protect land — each has a trigger in the planned-gates table below, never scaffolded empty.

**CI runs this command and nothing else** — `.github/workflows/check.yml`. A workflow enumerating its own steps would be a second definition of done, and this table would drift from it (qadi CCR-QD-036: the workflow was added with exactly this rule). Adding a gate means editing `package.json`'s `check` script and this table together; `check-dod-table` (DoD 10, DP-1) will enforce that equality mechanically. Gate numbers are appended, never inserted — they are cross-reference anchors (SPD-C5).

### Recorded gaps (dated, per VAL-P7 — a standing gap is recorded, not discovered)

- **DoD 3 is syntax-level.** `check-doc-examples` drives the installed `tsc` CLI (TypeScript 7 / tsgo — the JS API surface was removed in 7.0, so the gate parses the classic `file(line,col): error TSxxxx:` output) with `--noResolve`: syntax and local semantics, imports unresolved — there are no package types to check against yet. Upgrade to a full `ts.Program`-equivalent compile at DP-1. The diagnostic parser is fault-proven (a `const = ;` fence fails the gate with correct file:line mapping). Precedent for recording rather than hiding: qadi's dated `format:check` standing gap.
- **Extractor parser = the official TS 7 Go parser** via the `tools/tsgoparse` Go bridge (parses with microsoft/TypeScript tsc/internal/parser, emits JSON AST). Requires: Go >= 1.27 and a local microsoft/TypeScript checkout (default sibling ../TypeScript, override via TSC_CHECKOUT) — build with scripts/build-tsgoparse.sh. The bridge binary is gitignored and rebuilt by the script; `effect-lean check` fails with a clear message when missing. History: the first extractor build pinned typescript@5.9.3 because the tsgo 7.0.2 npm surface exposes no JS parse API (verified against the Effect tsgo monorepo source); replaced by the Go bridge per the same-version directive (CCR-EL-004).
- **DoD 5 executes the runtime-behavior subset.** S01, S02 (payment) and S06, S08 (transfer) run against the reference fixture apps; the model-oracle scenarios (S03–S05, S07, S09 — `@oracle:proof`) carry `@skip`, the @effect-cucumber designed deferral, and report as skipped in every run. They lose the tag and gain steps when the extractor exists (DP-1). This is divergence **#2** from the artifact 04 §4 mirrors (divergence #1: `@REQ-EL` tags) — both recorded in CCR-EL-002.
- **No type-level gate yet.** `.test-d.ts`/tstyche tier enters with the first package (planned table).

## Planned gates (anti-scope rule: added only when the artifact they protect exists)

| DoD n (reserved) | Gate | Protects | Trigger |
| ---------------- | ---- | -------- | ------- |
| 8 | `check-traceability.mjs` | ID scheme obligations 2/3/7 (REQ tags, URS double-ref, INV/ADR rows) | First BEH/INV entries authored (DP-1) |
| 9 | `check-api-surface.mjs` | `spec/overview.md` names every export | First public package (DP-1) |
| 10 | `check-verdicts.mjs` | `report.json` status/gate equals scenario anchors (BDD-D6) | `effect-lean check` CLI exists (DP-1) |
| 17 | `docs/` v1 (Getting Started, Supported Effect API, Unsupported Features, Troubleshooting) + `scripts/maintenance-dashboard.mjs` | DP-M14 documentation set; DP-M13 KPI-res-03 maintenance ledger (CCR-EL-047) | Land with the Phase-1 close |
| 11 | `check-prd-anchors.mjs` | Every `PRD §n` citation resolves uniquely (post OP-3 reconciliation this should hold; the checker makes it hold permanently) | DP-1 |
| 12 | `check-dod-table.mjs` | The DoD table equals the `check` script chain | First gate addition after DP-0 (DP-1) |
| 13+ | `stryker run` per package | Mutation score ≥ 80 | First src package (DP-1) |

## Per-change checklist

- [ ] Behaviour change is reflected in the relevant `spec/behaviors/*.md` — in the same change (qadi AGENTS §11 rule; `.harness/05-implementation/` IMPL-P set).
- [ ] A new constraint has an invariant in `invariants.md` naming its enforcement mechanism.
- [ ] A new design choice with a real alternative has an ADR; narrowing recorded in both ADRs' Status and `decisions/index.yaml`.
- [ ] New identifiers appear in `spec/traceability.md` and the directory `index.yaml`.
- [ ] New user-visible behaviour has a Gherkin scenario tagged `@REQ-EL-NNN` with the five anchors (EL-COUNCIL-04-BDD §3).
- [ ] New/changed fixtures are listed in `fixtures/README.md` (provenance table, both directions).
- [ ] PR flags set where applicable: specification / contract / proof / generated-model changed (PRD §115).
- [ ] A normative spec edit carries a `CCR-EL-NNN` register row (DoD 4 enforces the citation).

## What "done" excludes

A requirement is not done because code exists that appears to satisfy it. It is done when a test would fail if the behaviour regressed — and, for this program, when the proof gate accepts its invariant and the evidence record exists (qadi `definitions-of-done.md`; `.harness/04-behavior-testing/` TEST-P set).

## Coverage policy

Thresholds will be configured to **fail the run**, not to be reported for someone to notice. Where coverage highlights an uncovered branch, the first question is whether the branch should exist — qadi simplified code twice instead of testing it (qadi precedent; adopted as policy, not anecdote).
