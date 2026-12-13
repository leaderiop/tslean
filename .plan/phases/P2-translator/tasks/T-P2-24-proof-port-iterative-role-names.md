---
id: T-P2-24
title: "Proof port follow-up: IterativeRoleNames (flattenPermissions, flattenAll, roleNames) once extracted"
phase: P2
lane: translate
status: review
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

> **Status:** `review` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11k](T-P2-11k-proof-port-k.md) (the blocked-theorem table), [T-P0-31](../../P0-front-end/tasks/T-P0-31-generic-recursive-interfaces.md) (extracts the three functions)

## Goal

T-P2-11k found nothing to prove in `iterative-role-names`: `Role` is refused TSL-E122 and `flattenPermissions`, `flattenAll`, `roleNames` TSL-E118 (`fixtures/golden/tsir/manifest.json`); only `Permission` is emitted. When T-P0-31 extracts them, port the 15 blocked legacy theorems of `proof/Proof/IterativeRoleNames.lean` (`names_rec_leaf`, `names_rec_self_mem`, `names_rec_inherits_parent`, `names_self_mem`, `names_inherits_parent`, `three_level_witness`, `flatten_rec_leaf`, `flatten_rec_own_mem`, `flatten_rec_inherits_parent`, `flatten_own_mem`, `flatten_inherits_parent`, `flatten_two_level_witness`, `flattenAll_nil`, `flattenAll_mem_of_role`, `flattenAll_two_role_witness`) over the EMITTED functions in `proof/TsLeanProofs/IterativeRoleNames.lean`.

## Facts to build on

- The TS functions walk an explicit stack with an IDENTITY-keyed `seen: Set<Role>` on a possibly cyclic object graph; the legacy model was a structural recursion over finite trees. Read the emitted Lean first: if the identity-keyed set is not modelled (primitive-key `JsSet` only), the legacy membership theorems need an explicit, satisfiable premise (finite acyclic graph) and the cyclic case is a recorded divergence, not a silent restatement.
- `mem_dedupStrings` is already proved over the emitted dedup (`TsLeanProofs.SecurityLabel.mem_dedupStrings`, T-P2-21).
- Loops are `partial_fixpoint` (unfolding equations and fixpoint induction only): restate with explicit termination premises where a total result is needed.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [x] every one of the 15 theorems is listed in `.plan/reports/P2-proof-port/T-P2-24.md` (proved / restated / blocked with reason)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-11T14:14Z · wf43-impl-T-P0-31 · todo (plan amendment, PROTOCOL §6 step 5)
- depends_on += T-P0-74, T-P0-75. T-P0-31 maps `Role<string>` (the declaration `Role__str`), so the three functions are no longer refused TSL-E118, but they are still refused: `flattenPermissions`, `flattenAll` TSL-E110 (return type `ReadonlySet<PermissionKey>`, a template literal type), `roleNames` TSL-E313 (`stack.pop()` on a local array). T-P0-74 and T-P0-75 carry those gaps.

### 2026-12-13T18:55Z · wf73-impl-T-P2-24 · claimed → in-progress → review
- Did: all 15 blocked legacy theorems proved (3) or restated (12) over the EMITTED `roleNames`, `flattenPermissions`, `flattenAll` in `proof/TsLeanProofs/IterativeRoleNames.lean` (32 theorems: the 15 legacy names plus the exact, total characterisations `roleNames_spec`, `flattenPermissions_spec`, `flattenAll_spec`, built on `TsLean.Loop.run_bind_sat_of_wf` with the measure "sum of `sizeOf` over the stack" and the invariant `WalkInv` over the inductive `Reach`). 0 blocked. Report `.plan/reports/P2-proof-port/T-P2-24.md` (per-theorem table, the seen-set/cycle analysis, Node values of the witnesses, mutation probes).
- The T-P2-11k note (identity-keyed `seen`, cyclic graph): the emitted loop has no `seen` set; `Record_Role__str` is inductive, so every Lean role is a finite acyclic tree and the finite-acyclic premise is the type (no extra hypothesis). Diamonds give the same set (re-adding is a no-op, the specs hold whatever the sharing); a cyclic TS graph has no Lean value: recorded divergence in the report, nothing claimed about it.
- Witness order: `three_level_witness` is restated to Node's insertion order `["clerk","manager","admin"]` (legacy `["admin","manager","clerk"]` was its re-synthesis order); the two flatten witnesses keep the legacy order, which is Node's. Node values re-run at the base with `node --experimental-strip-types` on `fixtures/apps/iterative-role-names.ts`.
- Acceptance:
  - `~/.elan/bin/lake build TsLeanProofs` → exit 0 (90 jobs, `TsLeanProofs.IterativeRoleNames` built)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (88 source files, 7571 kernel-replayed); `#print axioms` on `three_level_witness`, `names_inherits_parent`, `flattenAll_mem_of_role`, `flattenAll_two_role_witness` → only `propext`, `Classical.choice`, `Quot.sound`
  - `pnpm check` exits 0 → deferred to §9 step 5 (the reviewer's; the first acceptance box stays unticked for that reason)
  - every one of the 15 theorems listed in the report (proved / restated, 0 blocked) → ticked
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (690 tasks valid, 4 warnings, all pre-existing overlaps between other tasks). No generator output can change (no generator input touched).
- Pre-review gate: no `packages/<pkg>` touched (no vitest suite applies); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0 (`76-lake-proofs ok`).
- Implementer mutations (proof-level; the task adds no code guard): legacy witness order → killed by `three_level_witness`; flatten witness keys swapped → `flatten_two_level_witness`; second role's key dropped → `flattenAll_two_role_witness`; empty leaf name set → `names_rec_leaf`; non-empty `flattenAll []` → `flattenAll_nil`; `Reach.step` removed in `inv_step` → `inv_step`; measure = stack length → `roleNames_spec`/`flattenPermissions_spec`; spec claiming only the own name → `roleNames_spec`. 0 survivors.
- Environment: the worktree's `.lake/build` was cloned from the warm sibling `../tsl-T-P6-43` (the primary checkout's `.lake` is cold, 19 MB); Lake rebuilt the stale modules.
- Files: only `touches` (`git diff --stat main...HEAD`: the proof file, the report, this task file).
- Open: none. Next: T-P2-EXIT no longer waits on IterativeRoleNames.
