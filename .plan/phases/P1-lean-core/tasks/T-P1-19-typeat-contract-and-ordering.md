---
id: T-P1-19
title: "typeAt diagnostic contract, collect-before-lower ordering, and the union-annotation landing"
phase: P1
lane: lean
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-28T13:05:00Z
size: L
priority: normal
depends_on: [T-P1-18]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/hardening.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/fixtures/union-capability/"
  - "fixtures/golden/tsir/manifest.json"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
---

# T-P1-19 — typeAt diagnostic contract, collect-before-lower ordering, and the union-annotation landing

> **Status:** `claimed` · **Size:** L · **Lane:** lean · **Priority:** high
> **Depends on:** [T-P1-18](T-P1-18-annotation-site-resolution.md)
> **Unblocks:** TSL-C1 re-measurement (E103 below 69)

## Goal

One atomic landing of the three pieces proven in the T-P1-18 diagnosis:
1. **typeAt diagnostic contract:** `expr.ts`'s `typeAt` stops casting mapper diagnostics to `TsirType` — all ~24 call sites propagate the diagnostic (the enclosing expression/function refuses with the mapper's sharp code) instead of silently emitting invalid IR.
2. **Collect-before-lower ordering:** `buildProgram` runs `collectTypeDecls` per file BEFORE `lowerModuleDeclarations`, so alias/ids registrations are live at annotation sites.
3. **The registered-union shortcut:** a checker-constituent re-expansion of a REGISTERED union alias resolves to the union's own ref (`typeToString` prints the alias name; the equality drives the ref).

The 13 corpus tests that pinned the previously-corrupted shapes are updated to the CORRECT shapes (never suppressed), goldens regenerated with the capability, and the census re-run with the determinism proof. Expected: E103 strictly below 69.

## Why

T-P1-18's diagnosis: the ordering fix works but exposed the typeAt cast corruption and the checker-state question; both prerequisites plus the golden regeneration must land together.

## Read first

- T-P1-18's handoff (the full diagnosis + probe evidence)
- T-P1-14's hardening battery

## Deliverables

- the guarded typeAt + ordering + shortcut (this is one landing — the guards without the ordering refuse shapes the ordering makes resolvable)
- the 13 pinned tests updated to the correct shapes, each with its reason in the handoff
- census re-run: E103 before/after (deterministic artifact); goldens regenerated

## Instructions

1. The guards use `"code" in type` narrowing (not casts) — every site returns the diagnostic, propagating the refusal.
2. The 13 test updates record WHAT changed per test in the handoff (declaration moved refused→extracted, code sharpened, manifest growth).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/` passes (all files, including the updated 13) — NOT met: blocked by finding 3 (below); source reverted to the merged-equivalent green state
- [ ] census re-run: E103 strictly below 69 — E103 unchanged at 69; the landing was reverted (finding 3)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never suppress: a test that cannot be updated to a correct shape is a defect to fix, not an expectation to delete.
- The pre-lowering collection must not change module.types content (the post-lowering call re-runs on the shared caches).

## Out of scope

- The unknown/JSON model (P2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T13:20Z · omp-proc-m0-06 · in-progress → review (diagnosis-complete; the atomic landing blocked by a newly-found prerequisite — per §13)
- Did: implemented the atomic landing end-to-end (ordering + the 24-site typeAt diagnostic contract + the registered-union shortcut) and ran it against the full battery. RESULT: the landing WORKS for its target shape — union-typed annotations resolve (usePlan extracts, pickStep instances map with concrete recursive refs) — but the FULL typeAt contract (all 24 sites guarded) surfaced a NEW hard prerequisite blocking the review-ready state:
  **Finding 3 (new): the recursive-union instance REGRESSES under the full contract.** With all 24 sites guarded, the `pickStep__ref(…#Plan)` instance (which maps under the partial contract) NO LONGER forms: some guarded typeAt inside the recursive member-field mapping returns a diagnostic (the Plan self-ref path), refusing the instance. The partial contract (casts at the other 23 sites) masks this; the full contract exposes it. Resolving why the recursive self-ref path returns a diagnostic under full guarding is its own investigation.
  Also re-confirmed: primitives degrade (E100 on `42`) under collect→lower in ANY single client session, and TWO CLIENT SESSIONS DO NOT ISOLATE it — the tsgo server hosts the state (the two-session buildProgram variant still failed lower-expr). True isolation needs server-process restarts between phases (a runner-architecture change, not this slice).
- Acceptance: NOT met (recorded per §13): E103 unchanged at 69; the 13 pinned tests were not updatable because finding 3 blocks the landing; the source is REVERTED to the merged-equivalent green state (22 files / 197 tests; `pnpm check` exit 0; worktree clean). The landed delta is ZERO source change — the deliverable is the diagnosis, now complete to the third layer.
- Evidence: the four-state matrix measured on this branch (partial-guard 196/197 + schema-fail; full-guard 182/196 + 14 pinned breaks; two-session 196/197 + same; reverted 197/197 + all green — every state run against the full battery); probe evidence (DBG-SHORTCUT never fired for the literal — the shortcut is innocent; DBG-MT — the annotation-site miss mechanism).
- Deviations: the dispatch's "the 13 pinned tests get updated to the CORRECT shapes" could not be completed because the correct shape for the recursive instance is contested under the full contract (finding 3) — updating those tests would have pinned another unverified behavior.
- Open (the follow-up slice, PROPOSED — not dispatched): "T-P1-20 typeAt contract + ordering + the recursive self-ref investigation": (a) diagnose why the recursive self-ref discriminator fails under full guarding; (b) land the contract + ordering with (a) resolved; (c) the server-isolation question for the runner; (d) goldens + census.
- Next: Reviewer — the branch is the merged-equivalent green state + this handoff; merge closes the slice as diagnosis-complete (as with T-P1-18). The ccr reservation CCR-EL-138 is RELEASED (no registry change landed).
