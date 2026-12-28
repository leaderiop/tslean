---
id: T-P6-462
title: "An object literal whose conditional spread decides which member of a union it is stops the translator, and with it the whole program"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-28T02:52Z
size: S
priority: normal
depends_on: [T-P6-438]
human_gate: null
touches:
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/src/lower/expr/total-pure.ts"
  - "packages/translate/test/literal-at-a-union.test.ts"
  - "packages/front/test/literal-at-a-union.test.ts"
  - "packages/front/test/spread-with-an-empty-array.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-union/**"
  - "packages/translate/test/recorded/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "spec/changes/CCR-EL-487.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-487
---

# T-P6-462 — A literal at a union is one literal for each side of the conditional that decides the member

> **Filed 2026-12-28T02:52Z under PROTOCOL §16** by obj-O5, on the coordinator's order. Found by the review of T-P6-438; older than that task.

## Goal
An object literal with a conditional spread at a tagged union is translated, or refused for its declaration alone. It never stops the run.

## Why
```ts
const t: U = { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }) }
```
throws `ts-lean internal error: spreadMerge needs a record type` in the translator, and no declaration of the program is translated.

## Read first
- `packages/front/src/lower/expr/object-type.ts`, `packages/translate/src/expr/spread-merge.ts`

## Instructions
1. The literal is the conditional with one literal in each arm, so that each is one member. Nothing that calls or can be observed is moved or written twice.
2. What that rule does not cover is refused at the literal.
3. Say which other `internal error` of `packages/translate/src` a program that the front end accepts can reach, and what a net would cost.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/literal-at-a-union.test.ts` → exit 0, red before the change
- [x] Functions equal Node in real Lean: one member on every side, two members, sources before and after, several conditionals, nested ones, a boolean tag, a type nobody wrote, a claimed record
- [x] Refused with `TSL-E214`: a source beside the conditional that calls, a test that calls after a source, a side with a key that its member does not declare
- [x] compare-outputs: no program changes
- [x] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The net itself.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T02:58Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the front end's own test, and the test of literals with an empty list, two of whose refused programs are now translated.

### 2026-12-28T03:19Z · obj-O5 · handoff (review)
- **Tree:** branch `tsl/O5-internal-errors`, worktree `../tsl-O5-internal-errors`, code 329bf97f1, tree 9e6cf4de841fdd56076dfa91f7c7d4c8dec64716, on T-P6-438 at 7578ae0fd. Spec: CCR-EL-487, EL-COMP-016 1.34, EL-COMP-008 1.136, `spec/README.md` 1.456 (to renumber at the landing).
- **Cause:** `literalRecordType` keeps the checker's type of a literal when it maps. The type of `{ ...u, ...(c ? { x: 8 } : { k: "d" as const, y: 4 }) }` is the tagged union itself, and a `spreadMerge` at a union has no slots.
- **Rule** (`literalAtUnion`, `packages/front/src/lower/expr/object-type.ts`): the literal is the member its tag names; `writtenTag` now carries the tag through a conditional, so one that gives the same tag again decides nothing. Where the sides end with different tags, the last conditional that gives the tag becomes a `cond` with one literal in each arm, and so on in each arm. A conditional whose two arms each give the tag on one side only doubles the literals (the reviewer's finding); more than 64 are refused.
- **What moves:** the sources before that conditional run after its test, and the sources around it are written in both arms. So they must be plain reads (`isPlainRead`: reads and computations, no call), and the test too when a source stands before it. The second arm holds copies, without the assertion of `"c" as const`: an assumption stands at one place.
- **Refused `TSL-E214` at the literal:** a source around the conditional that calls, also inside another conditional, a list or a record; a test that calls after a source. Seven programs. An eighth, with a key too many on one side, has `TSL-E103` from the checker's type.
- **Acceptance:**
  - [x] 21 functions equal Node in real Lean and a wrong answer is rejected; before, the file stopped the translator. For the false claims (`claimedSame`, `claimedOther` at 2 and 30) Lean gives a model failure and no value.
  - [x] The front's test: the member and the sources of each arm for 9 literals, no assumption at two places, the refusals.
  - [x] compare-outputs against 7578ae0fd, 653 programs: one changed, `spread-with-an-empty-array`. Its `tagSides` and `tagOneSide` were refused `TSL-E116` ("the tag is not one the program fixes"); each side fixes it, so they are translated now, and the expectation of that test is changed for these two. `emptyList`, `emptyListAfter` and `inList` run such literals in Lean. One program is new.
  - [x] Mutants: 25, of which 23 killed, five of them by rows added for them. One more (`sameLiteral`) showed a condition that nothing can meet, which is removed. `lands` survives: the mark `LANDED` on a literal whose own type is refused. What holds such a literal has a refused type too and takes the type of its place without the mark. It is kept, because `landing.ts` states it of every literal typed by its place.
  - [ ] `pnpm check`: at the landing.
- **Checks:** 758 tests in the files of literals, spreads and names; `record-tsir --check` named two stale recordings, made again; steps 12, 60, 70, 71 (both), 72, 82 and the five spec checks: 0. The census of step 71 is fresh.
- **The other internal errors:** 25 places. About 70 small programs aimed at the calls of optional functions, the clock, jumps, lone surrogates, spreads and claims reach none of them. That is a search, no proof. The net is T-P6-464; the table of T-OUT-08 is corrected.
- **Not run:** the gate, a whole package suite, the DRT mutation run, Stryker.

### 2026-12-28T03:38Z · a868d9042a7000864 (obj-O1-rev-430) · review of 57d08329c: approved
- 46 functions agree with Node or are a model failure under a false claim; the throws keep their order; what may not be moved is refused. One sentence was wrong: conditionals nested in both arms double the literals with each repetition. He asked for the sentence to be corrected or for a bound, and need not see the bound again.

### 2026-12-28T03:38Z · obj-O5 · after the review
- More than 64 literals are refused (rows `doubled`, 38 literals, run in Lean; `tooMany`). The copy for the other arm keeps the types of its expressions as the same objects (found by a6d5d3ccf06a634c7: T-P6-382 shares the parts of a type, and a copy of them is exponential). Three mutants (no bound, a bound of 32, types copied): killed.

### 2026-12-28T03:42Z · a868d9042a7000864 (obj-O1-rev-430) · review of bd250025d: approved
- The bound ends the split at the first literal over 64; `type` and `to` hold a type in every expression. Lands with T-P6-438 in the gate of the first train.
