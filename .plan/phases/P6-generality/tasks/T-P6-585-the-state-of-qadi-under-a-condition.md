---
id: T-P6-585
title: "qadi's twelve lost declarations come back: a call that depends on callers is a condition in the report, not a refusal, and the list of keyed reads gets shorter"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-498, T-P6-560]
human_gate: null
touches:
  - "packages/front/src/lower/visible-calls.ts"
  - "packages/front/src/lower/shown-value.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/function-through-a-key.ts"
  - "packages/front/src/keyed-reads.ts"
  - "packages/front/test/support/function-keys.ts"
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/test/keyed-reads-of-the-project.test.ts"
  - "packages/front/test/values-of-a-package.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/**"
kpis: [TSL-S1]
adrs: [ADR-EL-005]
evidence: []
---

# T-P6-585 — The state of qadi, under a condition

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O6 on the coordinator's order. T-P6-498 lands with one criterion not met, because a repair of false results is not held back for it. The criterion stands here now, so nothing is `done` that is not.

## Goal
qadi gets back the declarations that T-P6-461 and T-P6-498 cost it, and no false result comes in without a condition that names it.

## Why
T-P6-498 accepts a program with reads under a key nobody knows under the entry `a:keyed-reads`, unless the program calls a value that the source does not show. qadi (core, one program) has 36 such reads that go on, at 32 places of 22 files, and 225 such calls, so its module state is refused. No single read takes a declaration away: each of the twelve is refused by any read together with any of the calls.

The twelve, extracted on f74e14900 and refused with T-P6-498 (0d21174ae):

| file | declarations |
| --- | --- |
| `Errors.ts` | `ERROR_CODES`, `errorCode`, `ENFORCEMENT_ERROR_CLASSES`, `classifyEnforcementError`, `enforcementErrorTags`, `ENFORCEMENT_ERROR_TAGS`, `enforcementDenialTags`, `ENFORCEMENT_DENIAL_TAGS` |
| `HydrationMetrics.ts` | `MEANINGS`, `hydrationDropMeaning` |
| `PortSpanEncode.ts` | `sharedQuestionKeys` |
| `Signature.ts` | `SIGNATURE_MEANINGS` |

By reading the 225 calls, five call what one of the reads gave: `Compare.ts:172` `VERDICT_OF[op](…)`, `Walk.ts:151` `DENIAL_TEXT[verdict](…)`, `RenderablePredicate.ts:411` `RANGE_UNDER[…][…]({…})`, `PortRemote.ts:183` `leaves[tag]?.(leaf)`, `CustomPredicate.ts:278` `registered(…)`. In each the key or the table comes from a caller. The other 220 call a parameter, a member of one, or what a package made.

## Instructions
1. **A refusal only where the source shows the way** from a keyed read to the call, whoever calls the program. Where the table, the key or the called value comes from callers, it is a condition: the entry says so and names the calls.
2. **One function says what the source shows about a value**: `packages/front/src/lower/shown-value.ts` of T-P6-560. What is missing there is added there.
3. **A read out of a table that the source writes** as a literal, and that nothing touches, gives by one key what stands in it or a member of `Object.prototype`, never Function. It leaves the list. Mind the attacks in T-P6-498 ("Measured"): a called `T[k](…)` can be `__defineGetter__`.
4. The rows of `SEEN_CALLED` and `SEEN_STEPS` in `function-keys.ts` stay refused. A row that turns into a condition is named one by one in the handoff, with its reason, and the reviewer judges it.

## Acceptance criteria
- [ ] The measure of success is qadi: 31 reads that refuse, 16 of them of the three forms, 14 of 117 lost. After this task at most 15 reads refuse, and the entry says how many of the 14 a user gets back with how many lines (word for word from T-P6-498; it stood at 36 reads and twelve lost of 115 when that landed)
- [ ] Each of the twelve is named in the handoff: extracted again, or which read and which call refuse it and what the source would have to show
- [ ] Each form that is accepted has its attacks as rows and a sweep against Node, with no false result that no entry names
- [ ] tempo, zod, our fixtures and qadi are counted before and after
- [ ] Step 89 green for both libraries

## Handoff log
(append-only)
