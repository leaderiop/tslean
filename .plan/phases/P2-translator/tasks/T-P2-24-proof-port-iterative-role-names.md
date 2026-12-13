---
id: T-P2-24
title: "Proof port follow-up: IterativeRoleNames (flattenPermissions, flattenAll, roleNames) once extracted"
phase: P2
lane: translate
status: claimed
owner: wf73-impl-T-P2-24
claimed_at: 2026-12-13T17:27Z
size: M
priority: normal
depends_on: [T-P2-11k, T-P0-31, T-P0-74, T-P0-75]
human_gate: null
touches:
  - "proof/TsLeanProofs/IterativeRoleNames.lean"
  - ".plan/reports/P2-proof-port/T-P2-24.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-24 — IterativeRoleNames proofs, unblocked by T-P0-31

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11k](T-P2-11k-proof-port-k.md) (the blocked-theorem table), [T-P0-31](../../P0-front-end/tasks/T-P0-31-generic-recursive-interfaces.md) (extracts the three functions)

## Goal

T-P2-11k found nothing to prove in `iterative-role-names`: `Role` is refused TSL-E122 and `flattenPermissions`, `flattenAll`, `roleNames` TSL-E118 (`fixtures/golden/tsir/manifest.json`); only `Permission` is emitted. When T-P0-31 extracts them, port the 15 blocked legacy theorems of `proof/Proof/IterativeRoleNames.lean` (`names_rec_leaf`, `names_rec_self_mem`, `names_rec_inherits_parent`, `names_self_mem`, `names_inherits_parent`, `three_level_witness`, `flatten_rec_leaf`, `flatten_rec_own_mem`, `flatten_rec_inherits_parent`, `flatten_own_mem`, `flatten_inherits_parent`, `flatten_two_level_witness`, `flattenAll_nil`, `flattenAll_mem_of_role`, `flattenAll_two_role_witness`) over the EMITTED functions in `proof/TsLeanProofs/IterativeRoleNames.lean`.

## Facts to build on

- The TS functions walk an explicit stack with an IDENTITY-keyed `seen: Set<Role>` on a possibly cyclic object graph; the legacy model was a structural recursion over finite trees. Read the emitted Lean first: if the identity-keyed set is not modelled (primitive-key `JsSet` only), the legacy membership theorems need an explicit, satisfiable premise (finite acyclic graph) and the cyclic case is a recorded divergence, not a silent restatement.
- `mem_dedupStrings` is already proved over the emitted dedup (`TsLeanProofs.SecurityLabel.mem_dedupStrings`, T-P2-21).
- Loops are `partial_fixpoint` (unfolding equations and fixpoint induction only): restate with explicit termination premises where a total result is needed.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [ ] every one of the 15 theorems is listed in `.plan/reports/P2-proof-port/T-P2-24.md` (proved / restated / blocked with reason)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-11T14:14Z · wf43-impl-T-P0-31 · todo (plan amendment, PROTOCOL §6 step 5)
- depends_on += T-P0-74, T-P0-75. T-P0-31 maps `Role<string>` (the declaration `Role__str`), so the three functions are no longer refused TSL-E118, but they are still refused: `flattenPermissions`, `flattenAll` TSL-E110 (return type `ReadonlySet<PermissionKey>`, a template literal type), `roleNames` TSL-E313 (`stack.pop()` on a local array). T-P0-74 and T-P0-75 carry those gaps.
