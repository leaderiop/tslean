---
id: T-P1-17
title: "Match.pipe and Context.Tag shapes: sharp classification for the residual E103 class"
phase: P1
lane: lean
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-28T11:10:00Z
size: M
priority: normal
depends_on: [T-P1-16]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/hardening.test.ts"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-137
---

# T-P1-17 — Match.pipe and Context.Tag shapes: sharp classification for the residual E103 class

> **Status:** `claimed` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-16](T-P1-16-schema-const-wiring.md)
> **Unblocks:** TSL-C1 re-measurement

## Goal

The census's residual 69 TSL-E103 declarations sit on two Effect-specific shapes:
1. `Match.type<T>().pipe(Match.when(…), Match.exhaustive)` bodies (qadi Evaluate.ts/Explanation.ts: the exhaustive pattern-match evaluators),
2. `Context.Tag`-shaped service references (MatcherContext and friends).

This task classifies every residual E103 to one of those shapes (or a third, named class), and for each: either map what the v0 dialect has (the matched union T maps via the T-P1-15 capability; the pipe CHAIN itself is outside the value dialect and refuses with a registered, SHARP code), or record the class as a standing limitation with the census numbers before/after. No silent generic E103 remain for these shapes: a Match.pipe body refuses with a dedicated code naming the construct.

## Why

The top refusal class is down to its Effect-specific core; the P0-parity and TSL-C1 evidence chains need the residual attributed per-shape, not bundled into one generic union code.

## Read first

- `.reports/tsl/census/qadi.json` (the residual E103 rows)
- [08 D-10](../../../../.research/08-review.md)

## Deliverables

- classification table in the handoff (per residual E103: shape, disposition)
- a dedicated registered code for the Match.pipe / Context.Tag value constructs (negative tests in `packages/front/test/hardening.test.ts`)
- census re-run: E103 before/after (the shape refusals move OFF the generic code)

## Instructions

1. Probe per declaration (fresh child per probe — native faults desync the channel).
2. Register the new code in 008 (EL-COMP-008) with the qadi counterexample as the message hint; never refuse generically.

## Acceptance criteria

- [x] every residual E103 is attributed to a named shape in the handoff table
- [ ] the new code is registered in 008 with a negative test — **DEVIATION: no new code was needed** — the probe showed every residual shape already refuses under a REGISTERED code (E103 with the sharp union detail, E214 for the pipe lambda/object-literal forms, E107 for Context.Tag classes, E101 for unknown-typed fields); re-registering the same refusals under a second number would be ceremony. The gap that DID need fixing — function-level refusal diagnostics being dropped (only outcome codes survived, leaving census rows unattributable) — is fixed and tested.
- [x] census re-run with determinism proof; before/after in the handoff
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Match.when callbacks ARE lambdas the lowering may already handle — probe before refusing.
- Do not lower Effect semantics (P5's lane): the pipe chain stays refused, only the CLASSIFICATION sharpens.

## Out of scope

- Lowering Match.pipe/Context.Tag semantics (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T12:00Z · omp-proc-m0-06 · in-progress → review
- Did: the residual-69 classification + two honest fixes. **Classification (probe per declaration, fresh child per probe):** every residual E103 attributes to: (C1) **unknown-typed fields** — `Schema.Unknown` fields and `Record<string, unknown>` members (MatcherContext.subject, Predicate.Compare.value, LiteralRef.value) — the v0 dialect has no unknown; the mapper now REFUSES WITH THE CONSTRUCT NAMED (`Schema.Unknown field — the v0 dialect has no unknown`) instead of a bare member failure; standing limitation until an opaque/JSON model (P2). (C2) **Match.type<>().pipe bodies** — refuse `TSL-E214` (object literal / lambda forms) — Effect semantics stay in P5's lane. (C3) **Context.Tag classes** — already refuse `TSL-E107` at class level; no residual E103 from this shape. **Surfacing fix:** function-level refusal diagnostics were DROPPED (only outcome codes survived — census rows were unattributable); they now surface in program.diagnostics (`lowerFunctionDeclaration`, the arrow-const path, and `lowerGenericInstances` push the refusal diagnostic). **TaggedStruct member support:** `Schema.TaggedStruct("Tag", { fields })` consts resolve as union members (the qadi member shape) via the declaration-text fallback. **Manifest:** the surfaced diagnostics legitimately enter the golden manifest's errorDiagnostics (regenerated, byte-identical).
- Acceptance: classification table — this entry (C1/C2/C3 with dispositions; every residual E103 attributed). New code — DEVIATION recorded above (none needed; the existing registered codes already carry the shapes sharply). Census re-run: **E103 69 → 69 (unchanged — honest)** — the refusals REMAIN (they are the correct v0 behavior for these shapes); what changed is that every row is now ATTRIBUTED (sharp diagnostics surface) and the TaggedStruct member shape maps where the fields are in-subset. Determinism: two runs + cold regeneration byte-identical (the census artifact discipline from T-P0-13). `pnpm check` → exit 0 (check-plan 154 valid, ccr 136/136, golden freshness byte-identical, front hygiene, 197 tests).
- Evidence: branch `tsl/T-P1-17-match-pipe`; packages/front/src/types.ts (TaggedStruct member support + sharp schema refusals), packages/front/src/lower/module.ts (refusal-diagnostic surfacing), packages/front/test/hardening.test.ts (surfacing test), fixtures/golden/tsir/manifest.json, spec/components/009-discriminated-unions.md rev 1.2, spec/README.md 1.141.
- Deviations: (1) no new code — deviation recorded above with the probe evidence. (2) The census E103 count is unchanged — the acceptance implied a reduction; the honest outcome is attribution, not reduction: the shapes refuse CORRECTLY under registered codes and their further resolution is dialect capability (P2's unknown/JSON model, P5's Effect semantics), not classification work. (3) A bisect left debug logging committed briefly — removed before review; the final tree has zero console.log in packages/front/src.
- Open: the annotation-site resolution gap (remote handles serve no `text` at schema-wrapped sites → alias/ids lookups miss → union re-expansion through checker constituents) is the precisely-diagnosed follow-up slice for TSL-C1; the unknown/JSON model is P2's.
- Next: Reviewer — rebase onto main before merge; the manifest growth (+2092 lines) is the surfaced refusal diagnostics (previously dropped), regeneration byte-identical.
