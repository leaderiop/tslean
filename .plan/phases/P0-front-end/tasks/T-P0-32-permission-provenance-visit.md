---
id: T-P0-32
title: "permission-provenance visit and permissionProvenance: identity-by-reference decision (fixture, assumption or keep refused)"
phase: P0
lane: front
status: in-progress
owner: omp-front-32
claimed_at: 2026-09-29T21:56:07Z
size: S
priority: normal
depends_on: [T-P0-30]
human_gate: H-11
touches:
  - "fixtures/apps/permission-provenance.ts"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/translate/test/**"
  - ".plan/reports/P2-corpus-frontier.md"
  - "proof/Proof/PermissionProvenance.lean"
  - "tests/differential/permission-provenance.differential.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-32 — permission-provenance visit and permissionProvenance: identity-by-reference decision (fixture, assumption or keep refused)

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-30

## Goal

Decide, then do, what happens to `apps/permission-provenance.ts#visit` and `#permissionProvenance` (its caller, TSL-E217 through `visit`). After T-P0-30 the block-bodied lambda inside `reduce` lowers; `visit` is now refused with **TSL-E303** because `seen.some((r) => r === role)` compares two `Role` OBJECTS by reference (spec 007 §5 R-Identity). The refusal is correct: JS compares references, the functional translation would compare structurally, and the recursive `Role` has no `BEq` instance (T-P0-29). Only the owner can choose how to proceed.

## Why (measured 2026-09-29 by T-P0-30 and its reviewer)

- Census before/after T-P0-30 over the whole corpus: exactly one status change, `visit` TSL-E214 -> TSL-E303; `permissionProvenance` stays TSL-E217. The corpus Lean is byte-identical.
- The translate test fixture `packages/translate/test/fixtures/lambda/input.ts` holds the same function with the identity test on the primitive key (`seen: ReadonlyArray<string>`, `r === role.name`): it extracts, is a `partial_fixpoint` through `monotone_reduceM`, type-checks and `#guard`-evaluates (diamond graph: `d` granted once through the first path).

## Decision (human gate H-11 — RESOLVED 2026-09-30: option A, change the fixture)

## Options that were considered (human gate H-11, options and consequences in `.plan/DECISIONS-NEEDED.md`)

- **A. Change the fixture** to compare by the primitive key (`r.name === role.name`, or keep a `seen` list of names). Consequence: the corpus function no longer equals qadi's real reference comparison; the two agree exactly when no two DISTINCT `Role` objects of one graph share a name (qadi's `resolveRoleGraph` forbids duplicate names); the fixture gets a provenance note in `fixtures/README.md`; `visit` and `permissionProvenance` become extracted, emitted, provable (a new proof-port task would follow); the census gains 2 extracted functions.
- **B. Admit an explicit identity-by-structure assumption** for `Role` (ledger entry with the domain argument, emitted `BEq` for the recursive record, theorems stated under "no two distinct roles are structurally equal"). Consequence: R-Identity gets a scoped, audited exception; translator work (derive `BEq` for a nested-inductive record, `eq` emission for it); the emitted `visit` is faithful only under the assumption (a diamond of two distinct but structurally equal roles behaves differently in JS and the model); every future exception needs the same review.
- **C. Keep the refusal** (record TSL-E303 as the final status and ask for no change). Consequence: no code change, `visit`/`permissionProvenance` stay refused (the census keeps 2 refused there), the block-lambda and `reduce` rows keep their tests through the translate fixture.

## Deliverables

- the chosen option implemented: A: fixture + provenance row + regenerated goldens/corpus (`node scripts/gen-tsir-goldens.mjs && node scripts/gen-corpus-lean.mjs`), tests; B: assumption ledger entry, `BEq` emission, tests, spec 007 note (CCR); C: this task closed as `dropped` with the decision recorded.

## Acceptance criteria

- [ ] the owner's decision is recorded under H-11 in `.plan/DECISIONS-NEEDED.md` (Resolved, date, option)
- [ ] A/B: `apps/permission-provenance.ts#visit` and `#permissionProvenance` are absent from `refused` in `fixtures/golden/tsir/manifest.json`, `lake build TsLeanCorpus` and `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0, `pnpm check` exits 0
- [ ] C: the task is `dropped` with the reason in the handoff log

## Pitfalls

- Never weaken R-Identity or the TSL-E303 check to admit `visit`; the wiring lives in `packages/front/src/lower/expr.ts` (`checkIdentityEquality`).
- Option B changes what a proof about `visit` means: state the assumption in every theorem that uses it.

## Out of scope

- Any other identity-based refusal (T-P3-08 owns the remaining R-Identity halves).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (moved from T-P0-30's first acceptance criterion)
- Created while approving T-P0-30 with an amended acceptance. Waiting on H-11.

### 2026-09-30 · omp-orchestrator · H-11 resolved
- The human owner chose **option A** (change the fixture to compare by `name`). Recorded in `.plan/DECISIONS-NEEDED.md` (resolution log). Status needs-human → todo. Implement A per Deliverables; keep R-Identity/TSL-E303 untouched; add the provenance row; then T-P2-27 ports the 14 PermissionProvenance theorems.
