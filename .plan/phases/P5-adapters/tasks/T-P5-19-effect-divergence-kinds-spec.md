---
id: T-P5-19
title: "EL-COMP-009 §8 states the Effect divergence kinds and verdicts the DRT gate reports (T-P5-11)"
phase: P5
lane: drt
status: claimed
owner: wf119-impl-T-P5-19
claimed_at: 2026-12-21T19:53Z
size: S
priority: normal
depends_on: [T-P5-11, T-P5-18, T-P4-28, T-P4-29]
human_gate: null
touches:
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-350
---

# T-P5-19 — EL-COMP-009 §8 states the Effect divergence kinds and verdicts the DRT gate reports

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** normal
> **Depends on:** T-P5-11 (the code), T-P5-18 (holds `spec/components/009-drt-encoding.md`), T-P4-28 and T-P4-29 (the pending §8.7 edit of the same section)
> **Filed by:** T-P5-11 (wf107-impl-T-P5-11), PROTOCOL §6 step 5. T-P5-11 wired Effect functions into the DRT gate (`packages/drt/src/effect-gate.ts`) and added divergence kinds and harness verdicts; EL-COMP-009 §8 was held (T-P5-18 claimed it; T-P4-28/T-P4-29 plan the §8.7 text), so T-P5-11 could not edit it (§6.3(c)).

## Goal
EL-COMP-009 §8 (the comparator and the DRT gate) states how an Effect function's run is compared and bucketed, as `packages/drt/src/effect-gate.ts` and `packages/drt/src/compare.ts` do after T-P5-11.

## Why
§7.2 and §7.6 (T-P5-14) define the oracle's Effect answers (`success`, `failure`, `defect`, `unscripted`) and the services script, but §8 lists only the plain-call divergence kinds. After T-P5-11 the gate reports kinds the spec does not name, so a report reader cannot look them up.

## Read first
- `packages/drt/src/effect-gate.ts` (header comment, `captureEffect`, `argumentCheckedScript`, `classifyEffect`) and the `DivergenceKind` / `Verdict` types of `packages/drt/src/compare.ts` after T-P5-11.
- EL-COMP-009 §7.2, §7.6, §8.1–§8.6; EL-COMP-011 §2.
- T-P5-11's handoff log (deviations).

## Deliverables
- §8.1 / §8.2: an Effect function is compared channel by channel; the divergence kinds `<node>/<lean>` over the channels (`success`, `failure`, `defect`; Node also `throw`, `error`, `timeout`, `unencodable`; Lean also `throw`), the same-channel kinds (`success/success`, `failure/failure`, `defect/defect`), and `unscripted` (the model called a declared port operation with an argument list Node did not use, under the argument-checked script); agreements count `success` with `ok` and `failure`/`defect` with `throw`.
- §8.1 harness rows: an interruption, an empty cause, a runner cause, an `ok`/`okPost`/`throwPost` answer to an Effect request, an Effect answer to a plain request, an `unscripted` call naming no declared operation.
- §8.3: the Node-side observations of an Effect run (further cause reasons after the first; an erased fact under a port-call argument; a port call whose arity or argument leaves the operation's declared parameters is `unencodable`).
- §8.4/§8.1 outside: what is judged outside (the arguments, and the argument lists and replies of the scripted rows only; a reply of an operation Node did not call is not in the request).
- §8.6: the blind spot "Effect functions run under sampled port stubs, never the module's own Layers".
- `spec/README.md`: a CCR-EL row (reserved at claim), cited in the Change History of EL-COMP-009.

## Instructions
1. Claim with a reserved CCR-EL (PROTOCOL §8).
2. Describe what the code does, nothing new; if the code and §7.6 disagree, follow PROTOCOL §10.
3. Run the spec gates.

## Acceptance criteria
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] The text matches `packages/drt/src/effect-gate.ts` and `compare.ts` (reviewer reads both)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `tsl-drt-report/1` keeps its shape (new divergence kinds and a blind spot only); do not bump it.

## Out of scope
- Any code change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17 wf107-impl-T-P5-11: filed
- Filed from T-P5-11 (reviewer finding F4, PROTOCOL §6 step 5): the spec section is held by T-P5-18 (claimed) and the subject of T-P4-29 (after T-P4-28). Added to T-P5-EXIT `depends_on`.
