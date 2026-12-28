---
id: T-P6-485
title: "Half of the questions to the checker are asked again within one extraction"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-481, T-P6-484]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-485 — Questions that are asked again

> **Filed 2026-12-28T08:12Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
It is known what the repeated questions cost, and a question whose answer is proved to be the same is asked once, if that is worth it.

## Why
Over 201 fixture projects of the front end, 1,008,128 requests went to the checker process, and 520,513 of them had been asked before in the same extraction, word for word. 25,020 of those got another answer in some byte. The ones that were looked at differ in `objectFlags`, which the checker fills in late, and in the id of a symbol that is made on demand. So an answer may not simply be kept. Without a repeated request that differs were, among others, `getPropertiesOfType`, `getSignaturesOfType`, `isTupleType`, `isArrayType`, `isTypeAssignableTo`, `getAliasedSymbol` and `typeToString`; that they did not differ there is no proof that they cannot.

## Instructions
1. FIRST the measurement, after T-P6-481 is on main: the processor time of the repeated requests by kind, on both sides of the pipe, as a share of an extraction. Small programs, a large one, and one with injected panics.
2. Under about 5 % of an extraction: close the task with the number.
3. Else a memo only for the kinds whose answer is PROVED equal, from the source of the checker and by a comparison over the recorded programs. It lives as long as one opening of a project.
   One kind after the other, each with its gain. A kind whose answers differ in flags or ids stays out until the difference is explained.
   Measure again on top of T-P6-484, which removes repeated reads of union members (coordinator, 2026-12-28). It comes after the
   `lower-panic` files and T-P6-479, and belongs to O7: it serves large programs.
4. The probe of the injected panics (`probeNativeReads`) still sees every read, also one that the memo answers: the sweeps fault reads by their place.

## Acceptance criteria
- [ ] The table of instruction 1
- [ ] Closed with the number; or: for each kind with a memo the proof, equal TSIR over the recorded programs, the same reads for the probe, and the processor time before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T08:37Z · obj-O3-375 · measured beforehand, on bf76485b2 of T-P6-481
- **How:** a memo around the client's requests within one extraction (the first answer stands), as an upper bound. Processor time of both processes together, the median of 15 runs in turns (qadi: 4). "Never different" are the kinds that gave no other answer over the 201 fixture projects: `getSignaturesOfType`, `getPropertiesOfType`, `isTupleType`, `isArrayType`, `isTypeAssignableTo`, `getSourceFileNames`, `getResolvedSignature`, `getAliasedSymbol`, `typeToString`, `getConstraintOfTypeParameter`.

| Program | Requests | Asked again | No memo | All kinds | Kinds never different | These and `getSymbolAtLocation` |
|---|---|---|---|---|---|---|
| fixture origin | 638 | 171 | 453 ms | −2 % | +1 % | +3 % |
| fixture panic | 8,606 | 4,167 | 398 ms | −12 % | +1 % | −6 % |
| fixture expr | 8,049 | 3,254 | 679 ms | −8 % | +3 % | −3 % |
| qadi's core, one project | 302,613 | 210,507 | 10,878 ms | −36 % | −18 % | −25 % |

- Two runs without a memo differ by up to 7 % on the small programs, so the small numbers there say nothing.
- The content hash of the program was the same in every way of these four. That is no proof: outcomes and diagnostics were not compared, and 25,020 repeated answers do differ in some byte.
- **So:** the tests on small programs gain little; a large program of a user gains much. Above the limit of 5 %, so the task goes on, for the kinds with a proof.
- Not measured yet: a program with injected panics.
