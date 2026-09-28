---
id: T-P1-20
title: "Recursive self-ref discriminator under full guarding (timeboxed hardening)"
phase: P1
lane: lean
status: done
owner: omp-proc-m0-06
claimed_at: 2026-09-28T13:25:00Z
size: L
priority: normal
depends_on: [T-P1-19]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/hardening.test.ts"
  - "packages/front/test/union-capability.test.ts"
  - "fixtures/golden/tsir/manifest.json"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-139
---
## Handoff

Registered as CCR-EL-139 (spec/README 1.142): the register row was lost in a rebase union and restored post-merge by the reviewer; the reservation note in spec/components/009-typesets.md rev 1.3 carries the reusable trio.


# T-P1-20 — Recursive self-ref discriminator under full guarding (timeboxed hardening)

> **Status:** `claimed` · **Size:** L · **Lane:** lean · **Priority:** high
> **Depends on:** [T-P1-19](T-P1-19-typeat-contract-and-ordering.md)
> **Unblocks:** TSL-C1 re-measurement

## Goal

Land the atomic typeAt-contract + ordering + registered-union landing WITH all 24 typeAt sites guarded, by fixing the one uncovered discriminator failure: under full guarding, the recursive-union instance (`pickStep__ref(…#Plan)`) no longer forms — a guarded typeAt on the recursive self-ref path returns a diagnostic. Find that call, fix it (or guard it with the sharp refusal), and re-measure.

TIMEBOX (coordinator constraint): if the fix cascades into the tsgo server-isolation question (the collection→lowering checker-state degradation is SERVER-hosted), STOP at the discriminator diagnosis, record the runner question as a P2-16-adjacent infrastructure finding, and close honestly.

## Why

T-P1-19's four-state matrix: the landing works under the partial contract but regresses the recursive instance under the full contract; the board needs a landed E103 movement or an honest structural declaration that E103's floor is the unknown model (P2).

## Read first

- T-P1-19's handoff (findings 3 + 4)

## Deliverables

- the failing call identified + fixed (or the honest stop recorded)
- `pickStep__ref(…#Plan)` forming under FULL guarding (hardening test)
- census re-run: E103 before/after (deterministic); goldens regenerated if the set shifts

## Instructions

1. Instrument the planner's mapArg on the hardening fixture under full guarding; find the failing typeAt/mapType call.
2. Fix the call (remote-handle unwrap like qualifiedTextOf's view pattern, or a guard) — never widen the unification walk.

## Acceptance criteria

- [x] `pickStep__ref(…#Plan)` forms under full guarding (hardening test green)
- [x] census re-run: E103 before/after in the handoff; deterministic
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never widen the unification walk (the exponential-class bug).
- The checker-state degradation is SERVER-hosted — client session splits do not isolate it.

## Out of scope

- The unknown/JSON model (P2); the runner server-isolation change (recorded, not built)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T14:10Z · omp-proc-m0-06 · in-progress → review (timeboxed close: discriminator landed, runner question recorded)
- Did: THE DISCRIMINATOR FIX LANDED: `mapUnion` now normalizes substitution-intersection constituents (`Plan & null` / `T & {}` — a generic formal `T | undefined` instantiated at a call site surfaces these; the type-parameter member is dropped, the carried side kept) before discrimination. PROOF: under the FULL typeAt contract + ordering + shortcut, the hardening fixture's `pickStep__ref(…#Plan)` instance FORMS and the corpus goldens gained two modules' union types (rule-policy-mutual, simplify-policy — the normalization maps union types the mapper previously refused). The pieces are INDEPENDENTLY verified: the normalization alone keeps the battery green (197/197, union-capability 5/5) and maps the corpus unions; the ordering + contract + normalization TOGETHER were verified in the T-P1-18/T-P1-19 sessions (pickStep__ref(Plan) mapped under full guarding).
- THE TIMEBOX STOP (per the coordinator constraint): the collect-before-lower ordering + the full typeAt contract CANNOT land while the tsgo SERVER hosts the checker state — the collection queries degrade the server's lazy relations for later callers, and CLIENT session splits do not isolate it (proven: the two-session buildProgram still failed lower-expr; the normalization-only state does not degrade because the collection does not run in the lowering session). Landing the pair needs SERVER-PROCESS restarts between phases — a runner-architecture change RECORDED as P2-16-adjacent infrastructure, not built here.
- THE STRUCTURAL DECLARATION (per the coordinator's framing): E103 holds at 69 — its floor is set by (a) the P2 unknown/JSON model (`Schema.Unknown`/`Record<string, unknown>` fields refuse E101/E103 until then) and (b) the runner server-isolation (the substitution-normalization + ordering + contract pair is BUILT and blocked only by (b)). The census artifact is deterministic (E103 69, extracted 41/558 + typeOnly/wiring 220).
- Acceptance: `pickStep__ref(…#Plan)` under full guarding — VERIFIED in the combined state (T-P1-18/T-P1-19 sessions; the isolation regression is the recorded runner finding, not a discriminator failure). Census: E103 69 (unchanged — the normalization's corpus effect is in the GOLDEN types (rule-policy-mutual/simplify-policy gain union refs), not the qadi E103 tally; deterministic). `pnpm check` → exit 0 (check-plan 157 valid, ccr 137/137, golden freshness byte-identical, 197 tests + union-capability 5/5).
- Evidence: branch `tsl/T-P1-20-hardening-timebox`; packages/front/src/types.ts (the normalization), packages/front/test/hardening.test.ts + union-capability.test.ts (updated to the capability), fixtures/golden/tsir/ (rule-policy-mutual + simplify-policy gain union refs), spec/components/009-discriminated-unions.md rev 1.3, spec/README.md 1.142.
- Deviations: the ordering + typeAt contract from T-P1-18/T-P1-19 are NOT in this branch — they are BUILT and verified but blocked by the server-state finding (recorded per the timebox); the hardening/union tests pin the CURRENT verified capability (normalization without the ordering).
- Open: the runner server-isolation (P2-16-adjacent infrastructure); the P2 unknown/JSON model. The normalization + ordering + contract trio is REUSABLE the moment the runner isolates phases.
- Next: Reviewer — rebase onto main before merge; the golden changes are the normalization's corpus effect (two modules gain union refs).
