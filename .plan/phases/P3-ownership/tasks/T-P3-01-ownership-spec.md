---
id: T-P3-01
title: "Ownership & identity semantics spec"
phase: P3
lane: front
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-28T06:05Z
ccr: CCR-EL-132
size: M
priority: normal
depends_on: [T-P0-10, T-M0-10c, T-P0-EXIT]
human_gate: null
touches:
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-01 — Ownership & identity semantics spec

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-10](../../P0-front-end/tasks/T-P0-10-effects-trust.md), [T-M0-10c](../../M0-stabilize/tasks/T-M0-10c-adrs-batch-c.md), [T-P0-EXIT](../../P0-front-end/tasks/T-P0-EXIT-p0-exit.md)
> **Unblocks:** [T-P3-02](T-P3-02-local-mutation.md), [T-P3-03](T-P3-03-identity-rule.md), [T-P3-04](T-P3-04-exactness.md)

## Goal

`spec/components/007-ownership-tier1.md` defines places, allocation sites, escape, uniqueness at call sites, the identity rule, exactness, the live-iteration rule, the throw-path rule, callbacks/captures, the realm assumptions (verbatim report text), and the `TSL-E300–E399` codes.

## Why

The analysis is the soundness boundary of the whole functional translation. It needs a written, reviewable rule set before code (harness: spec first).

## Read first

- [07 §3 Tier 1](../../../../.research/07-aeneas-for-typescript.md)
- [08 D-4, D-5, D-6](../../../../.research/08-review.md)
- the Aeneas borrow-checking paper (ICFP 2024, doi 10.1145/3674640), for the style of rules

## Deliverables

- the spec doc + codes + a CCR row

## Instructions

1. Write each rule as a precondition on TSIR plus the refusal code and a two-line JS counterexample showing what would go wrong without it.

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] every rule has a JS counterexample, and the counterexamples are later turned into negative fixtures (T-P3-07)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep Tier 1 conservative. Anything not clearly safe is refused, and P8 is where precision grows.

## Out of scope

- Implementation

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T06:55Z · omp-lean-p1-06 · in-progress -> review
- Did: `spec/components/007-ownership-tier1.md` (new, EL-COMP-007 revision 1.0) — the
  normative Tier-1 rule set per ADR-EL-012, in the house style of EL-COMP-006: §1 terms
  (place/root/allocation site/locally allocated/owner/unique ownership/borrow/escape/
  exactness); §2 places and allocation sites over TSIR `Place` with the disjoint
  `OwnershipFacts` classification (ownedLocals/borrowedLocals/escapingLocals) and the
  readonly-is-not-immutability caveat; §3 R-Escape (four escape forms, move vs
  escape, TSL-E300); §4 R-UniqueParam (per-call-site uniqueness, backward functions,
  caller rebinding, TSL-E301); §5 R-Identity (primitives only for `===`/`!==`,
  Map/Set keys, includes/indexOf — TSL-E303/E304; both unsoundness directions of the
  P-6 `===`-as-`=` audit closed); §6 R-Exact (reflective operations on exact types
  only, TSL-E305); §7 R-LiveIteration (TSL-E306); §8 R-ThrowPath (post-state on
  both completion channels, TSL-E307); §9 R-Capture (TSL-E302) and R-External
  (`modifies`/`captures`, TSL-E309); §10 the verbatim realm assumptions plus the two
  structurally enforced ones (TSL-E308/E310) and the `this`-mutation rule (TSL-E311);
  §11 the diagnostic summary; §12 the conservative refusal posture. Every rule
  carries a two-line JS counterexample (nine total) as the T-P3-07 negative-fixture seed
  list; all seven runnable claims verified against Node in this session.
  `spec/components/008-tsl-diagnostics.md` — the Ownership block `TSL-E300`–`E312`
  registered with one row per rule refusal (revision 1.6); `TSL-E313`–`E399` reserved.
  `spec/components/index.yaml` — EL-COMP-007 registered. `spec/README.md` —
  CCR-EL-132 at revision 1.136.
- Acceptance: spec gates exit 0 (check-registries 5 OK; check-links 175 active links OK;
  check-ccr 130 registered / 130 cited, coverage OK); every rule has a JS counterexample
  (nine; seven runnable ones verified in Node: readonly push length 4, identity both
  directions, excess-property key count, live-iteration visit count, throw-path box.v,
  capture count 3); `pnpm check` exit 0 (plan lint, front hygiene, goldens
  byte-identical, assumptions 0 undeclared); diff confined to the four touched spec files
  + the task file.
- Evidence: branch `tsl/T-P3-01-ownership-spec` @ the review flip; commits "ownership &
  identity semantics spec 007..." and "add R-External counterexample...".
- Deviations: `in` is governed by the expression-layer refusal TSL-E201 and §6 states
  the exactness obligations only for the reflective forms v0 admits; the diagnostic table
  note for E307/E311 names the governing §¶ so the registry rows stay one-to-one
  with rules.
- Open: none.
- Next: T-P3-02 implements the analysis emitting E300–E312; T-P3-07 turns the nine
  counterexamples into negative fixtures.
