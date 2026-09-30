---
id: T-PS-15
title: "SMT precision: unconfirmed-but-sound answers found by the T-PS-10 review (fraction order duality, record inputs in replay, re-solve after an unconfirmed havoc model)"
phase: PS
lane: smt
status: in-progress
owner: omp-smt-2
claimed_at: 2026-09-30T01:16:00Z
size: M
priority: normal
depends_on: [T-PS-11]
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/**"
  - "packages/cli/test/smt-differential.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
kpis: [TSL-C6]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-165
---

# T-PS-15 — SMT precision follow-ups from the T-PS-10 review

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Found by:** the T-PS-10/12/11 review (omp-reviewer, 2026-09-30). None of these is a soundness defect: each ends `unconfirmed` or `unknown` where a sharper encoding would answer BOUNDED or REFUTED.

## Goal

Fewer `unconfirmed`/`unknown` answers on true properties and on real bugs, with BOUNDED and REFUTED as sound as today (the differential harness stays green).

## Why (measured, depth 3)

1. **Order duality over fractions.** `requires a === a && b === b; if (!(a < b) && !(a >= b)) return -1; return 1` with `ensures __result > 0` is true in JavaScript, but `a < b` and `b <= a` take independent havoc values (`hv_lt`, `hv_le`) when a fraction is involved, so the solver finds a havoc model (`a = -0.5, b = 8855`) that replay does not confirm → `unconfirmed`. For non-NaN operands `a < b` is exactly `!(b <= a)`; relating the two havoc functions (and `numEq` with both) keeps soundness and closes this.
2. **Record inputs are not replayable.** `recField(p: P, q: Q)` with `p.x === q.y` gets an exact counterexample that `reifyInputs` rejects (`model sort for ref is not decodable`), reported as an "encoder bug". Decode record datatypes (`mk:<Name>` constructor applications) into plain objects.
3. **No re-solve after an unconfirmed havoc model.** When replay does not confirm a non-exact model, the driver stops; blocking that model (or its fraction identities) and asking again may reach a confirmable one (CEGAR-style, bounded retries).
4. **`Math.floor(x)` alone is a library call** (unsupported → `unknown`); only `Math.floor(a / b)` is recognized. Encode it (exact on integers, havoc on fractions), next to the recognized floor division of spec 006 §3.1.

## Acceptance criteria

- [ ] each item above has a harness or unit test pinning the sharper verdict, checked against Node
- [ ] no BOUNDED contradicted by the harness grids; every exact counterexample still confirms
- [ ] spec 010 updated with a CCR if the encoding rules change
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
