---
id: T-P6-424
title: "One `ts-lean verify` replays the same declarations through the kernel up to three times: the libraries are audited in one run, and the introspection takes that verdict for the same compiled files"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T02:56Z
size: M
priority: normal
depends_on: [T-P6-419]
human_gate: null
touches:
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/joint-audit.test.ts"
  - "packages/cli/test/lean-audit.test.ts"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verify-interrupt.test.ts"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-488
---

# T-P6-424 — One verify, one replay

> **Filed 2026-12-27T20:39Z under PROTOCOL §16** by obj-O2, on the coordinator's order. Rewritten 2026-12-28T02:56Z on the coordinator's order, after the measurement below. The file keeps its name.

## Goal
`ts-lean verify` replays each declaration outside the toolchain once, and trusts nothing that it does not trust today.

## Why
CPU seconds of the Lean runs, two runs each, at load 80, on c92b730a1:

| Lean run | today | `TsLean` not replayed | this task (prototype) |
|---|---|---|---|
| audit of a project with one function | 8.8, 9.1 | 5.2, 7.4 | the same as today |
| introspection of that project, no proofs | 5.6, 5.8 | — | 3.4, 3.5 |
| audit of `TsLeanCorpus` | 8.9, 10.1 | — | no run of its own |
| audit of `TsLeanProofs` | 15.3, 15.9 | 12.0, 13.0 | 15.0, 15.4 for both libraries |
| introspection of the proofs | 19.1, 20.1 | — | 11.1, 12.7 |

The proofs reach 10,308 of the 10,402 declarations that both libraries have together, so nearly all of the corpus is audited twice, and the introspection replays 2,877 of them again.

**Closed: the list of hashes.** This task was filed to take over an audited `TsLean` by a committed list of the SHA-256 of its `.olean` files. That saves about 3 s an audit, needs a decision record and a soundness review, and a digest of the toolchain (3.3 s) would eat the gain.

## Instructions
1. The audited libraries of one workspace go through one run of the audit program. Only a clean result is used. Any other one is thrown away, and each library is audited alone, as today, which says which library is to blame.
2. The introspection does not replay when the audit is clean, and prints which declarations it needs. Otherwise it replays, as today.
3. The verdict belongs to exact files: each module that the introspection loads has the same compiled file in the audit, with the same SHA-256 before the audit and after the introspection. Otherwise the introspection runs again and replays, and the report says why.
4. That the audit replayed all that the introspection needs is checked by the program. A declaration that is missing makes the introspection replay, and the report says so.
5. The audit runs before the introspection; the steps of the report keep their order.

## Acceptance criteria
- [ ] A row: a compiled file changes between the two runs → the introspection replays
- [ ] A row: a declaration of the introspection is not in the audit's set → it replays, and the report says so
- [ ] A row for each end of the audit without a full verdict: a finding, a crash, a timeout, killed, cut output, exit code 0 with no closing line → it replays
- [ ] Through `verify`: a false axiom, a declaration put in past the kernel and a `sorry`, each in the generated library and in the proof library, each blamed on the right one; and a project in which both libraries hold the same name
- [ ] A finding in the proofs does not take away the verdict on the generated library
- [ ] `verify` without proofs, `--gate` and an introspection called alone behave as today
- [ ] CPU seconds before and after, on the final head
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
