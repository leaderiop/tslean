---
id: T-P6-585
title: "qadi's twelve lost declarations come back: a call that depends on callers is a condition in the report, not a refusal, and the list of keyed reads gets shorter"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T01:05Z
size: M
priority: critical-path
depends_on: [T-P6-498]
human_gate: null
touches:
  - "packages/front/src/lower/visible-calls.ts"
  - "packages/front/src/lower/text-makers.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/function-through-a-key.ts"
  - "packages/front/src/keyed-reads.ts"
  - "packages/front/test/support/function-keys.ts"
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/test/keyed-reads-of-the-project.test.ts"
  - "packages/front/test/keys-that-a-caller-decides.test.ts"
  - "packages/front/test/text-makers.test.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "packages/front/test/values-of-a-package.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/**"
kpis: [TSL-S1]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-588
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

## Measured before the work (a throwaway copy of the front end on 0d21174ae; no row and no recording moved)
**Who decides the key of each of the 36 reads of qadi.** In 35 the key comes from a caller, at least in part: a parameter, a member of one, `this`, or what a package decoded. The other is a counter (`Role.ts:187`). So no read of qadi is shown by the source alone to be Function, and none of the twelve needs a refusal.

| kept constant | read, and what decides its key |
| --- | --- |
| `ERROR_CODES` (with `errorCode`) | `Errors.ts:461` `ERROR_CODES[self._tag]`: `self` is the caller's |
| `ENFORCEMENT_ERROR_CLASSES` (with `classifyEnforcementError` and the four lists of tags) | `Errors.ts:549` `ENFORCEMENT_ERROR_CLASSES[self._tag]`: the same |
| `MEANINGS` (with `hydrationDropMeaning`) | `HydrationMetrics.ts:200` `MEANINGS[reason]`: `reason` is the caller's |
| `sharedQuestionKeys`, `SIGNATURE_MEANINGS` | none of its own; they are lost with the rest |

**The rule to build:** a read refuses only where the program itself makes the key (`["con", "structor"].join("")`) and the text is not in sight. A key that a caller decides makes the read a condition. What calls the value is asked for the first kind only, as today.

**Tried on the 457 refused rows of `function-keys.ts`:** 360 are refused by a read together with a call that is not shown. By this rule 8 of them turn into a condition, and Node leaves the state in all 8 (rows of `STILL_REFUSED`). No row that changes the state is let through. The looser rule, "a caller decides it at least in part", lets two through (`Reflect.get`: `parameter` and `twice`), so it is out.

**Not solved by the copy:** five reads of qadi still count as made by the program, because it goes by the names of members and does not follow a function's result: `LAWS[strategy]` (`defaultFieldStrategy("AnyOf")`), `FLIP[ctx.polarity]`, `frame.keys[frame.cursor]`, and `frame.items[index]` and `frame.keys[index]`. The function of T-P6-560 has to follow results and the values of a table.

**The other way was tried and is no good:** to ask of each unshown call whether a keyed read can reach it. Followed by the names of members, 121 of 246 calls of qadi reach one, nearly all by names that only happen to be the same (`cause`, `value`, `length`).

## Prepared
Branch `tsl/T-P6-585`, 851809a01, on the join of T-P6-461, 497 and 498 (cfe8b5d69). The count in the refusal is done. Twelve rows are red until the rule is built: the twelve declarations of qadi in their shapes, the eight rows that turn into a condition, and three programs that say who gives the key. Three more, where the program makes the key, are refused and must stay so.

T-P6-560 leaves to this task, in `shown-value.ts`: whether a caller or the program decides a value that is not shown, the values of a table read under an unknown key, and `isUntouched` for such a read and for an exported `const`. A member of a literal can be an accessor, which gets the object as `this`: a read leaves the table as it was only where the literal has no accessor, no spread and no `__proto__`. The list of what counts as shown stays short.

## Acceptance criteria
- [ ] The refusal says how many reads there are, and names the first form as a way out (from T-P6-498, where it is met in part: the refusal names the first read and the first call)
- [ ] A row for a key that a caller decides, false in Node when the caller gives "constructor", accepted with the entry that names the read
- [ ] The measure of success is qadi: 31 reads that refuse, 16 of them of the three forms, 14 of 117 lost. After this task at most 15 reads refuse, and the entry says how many of the 14 a user gets back with how many lines (word for word from T-P6-498; it stood at 36 reads and twelve lost of 115 when that landed)
- [ ] Each of the twelve is named in the handoff: extracted again, or which read and which call refuse it and what the source would have to show
- [ ] Each form that is accepted has its attacks as rows and a sweep against Node, with no false result that no entry names
- [ ] tempo, zod, our fixtures and qadi are counted before and after
- [ ] Step 89 green for both libraries

## Handoff log
(append-only)
