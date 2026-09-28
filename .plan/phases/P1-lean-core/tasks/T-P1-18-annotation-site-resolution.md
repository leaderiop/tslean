---
id: T-P1-18
title: "Type declarations collected before lowering (annotation-site resolution)"
phase: P1
lane: lean
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-28T12:20:00Z
size: M
priority: normal
depends_on: [T-P1-17]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/fixtures/union-capability/"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
---

# T-P1-18 — Type declarations collected before lowering (annotation-site resolution)

> **Status:** `claimed` · **Size:** M · **Lane:** lean · **Priority:** high
> **Depends on:** [T-P1-17](T-P1-17-match-pipe-context-tag.md)
> **Unblocks:** TSL-C1 re-measurement

## Goal

DBG-MT evidence (T-P1-17): at a union-typed annotation site (`const subject = (path: string): ValueRef => …`) the mapper sees `typeName=undefined, idsHit=false, aliasHit=false` — because `collectTypeDecls`' alias/ids pre-pass runs only at `typeDeclarations` time, AFTER all lowering: during lowering the aliases map is empty and every union-typed annotation re-expands through checker constituents whose members hide their tags → `TSL-E103` (not discriminated). The fix: collect each file's type declarations BEFORE lowering it (the same ordering the mono planner contexts already use), so ids/aliases (incl. T-P1-15's union registrations) are live at annotation sites.

## Why

The residual 69 E103s are the largest attributed class after the panic fix; this ordering is their precise root cause.

## Read first

- `.reports/tsl/census/qadi.json`
- T-P1-17's handoff (DBG-MT evidence)

## Deliverables

- buildProgram collects `collectTypeDecls(types, [file])` before `lowerModuleDeclarations` per file
- annotation-site test: a function annotated with a T-P1-15 union alias extracts (no E103)
- census re-run: E103 before/after; if net movement requires the P2 unknown model, that is recorded per §13

## Instructions

1. Idempotence: collectTypeDecls re-runs must stay cheap and identical (the decl/ids caches are the contract).
2. The double collection (pre-lowering + the existing typeDeclarations call) must not change module.types content.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/union-capability.test.ts` passes, including the new annotation-site test — the annotation-site test was REVERTED with the ordering fix (see handoff: the fix exposed a latent typeAt contract violation; completing it is the follow-up slice's work)
- [x] census re-run: E103 before/after in the handoff (deterministic artifact) — E103 unchanged at 69; the ordering fix was REVERTED after it exposed a deeper prerequisite (handoff carries the full diagnosis + probe evidence)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The pre-lowering collection shares the context's decls/ids maps with the post-lowering call — a non-idempotent collection would double-register.
- Interfaces already resolve through the shared decls map — their behavior must not change.

## Out of scope

- The unknown/JSON model (P2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T12:45Z · omp-proc-m0-06 · in-progress → review (diagnosis + partial per the dispatch's §13 allowance)
- Did: CLOSED THE DIAGNOSIS of the residual 69 E103s; the ordering fix was implemented, PROVEN to resolve the unions, and then REVERTED because it exposed a deeper prerequisite. The full chain, with probe evidence:
  1. **Ordering root cause confirmed:** `collectTypeDecls`' alias/ids registrations run only at `typeDeclarations` time (after all lowering) — annotation sites resolve against empty maps. Pre-collecting per file BEFORE `lowerModuleDeclarations` made the T-P1-15 unions resolve at annotation sites: `usePlan` and `pickStep__ref(…#Plan)` instances EXTRACTED, `identity = (m: Matcher): Matcher => m` EXTRACTED (probe evidence in the session; the DBG-A instrumentation showed both collections mapping Matcher with correct self-ref fields).
  2. **Exposed prerequisite (why it was reverted):** with the ordering fix, `lower-expr` fails 5 tests — ordinary literal nodes (`42`) now type as `any` (TSL-E100) during lowering, i.e. the collection→lowering session ORDER changes checker answers (the lazy-relation degradation P106 documented, now observed on primitives). Independently, the ordering EXPOSED a latent `typeAt` contract violation: `expr.ts`'s `typeAt` casts mapper diagnostics to `TsirType` (`as TsirType`) — silently emitting invalid IR (schema validation fails: `args[1].type` = a raw diagnostic object). A guarded version (24 call sites propagate instead of cast) compiles and is mechanically complete, but the corpus then fails 13 tests — those tests PIN the previously-corrupted shapes. Both must land TOGETHER with the golden regeneration as one dedicated slice.
  3. **Census before/after:** E103 69 → 69 (unchanged; the fix was reverted). The merged census artifact is unchanged and deterministic.
- Acceptance: the annotation-site test and the census movement are NOT met — recorded per the dispatch's §13 allowance ("if it turns out … a hard prerequisite for any movement, record that honestly and the slice completes as diagnosis+partial"). `pnpm check` → exit 0 on the reverted (merged-equivalent) tree; 22 files / 197 tests green; worktree clean.
- Evidence: this branch's session; the probe scripts' outputs (DBG-MT `typeName=undefined idsHit=false aliasHit=false at=184` — the annotation-site miss; DBG-A — the union mapping correctly self-referencing at collection time; the 13-failure run demonstrating the exposed typeAt corruption). The guarded typeAt implementation is mechanically proven (compiles; guards at 24 sites) and re-appliable in the follow-up.
- Deviations: (1) source REVERTED to the merged state — the branch carries the diagnosis + the task registration only; (2) `ccr: CCR-EL-138` REMOVED from this task — no registry change landed, so no CCR is consumed (the reservation is released for reuse).
- Open (the follow-up slice, PROPOSED — not dispatched): "typeAt diagnostic contract + collection ordering": (a) propagate mapper diagnostics at expr.ts's typeAt sites instead of casting; (b) land the pre-lowering collection ordering; (c) investigate the collection→lowering checker-state degradation (P106's lazy-relation lens) or adopt a two-session design; (d) regenerate goldens; (e) re-measure TSL-C1 — expected to move E103 materially.
- Next: Reviewer — nothing to merge unless the diagnosis-only closure is acceptable; the follow-up proposal awaits coordinator + human review before any dispatch.
