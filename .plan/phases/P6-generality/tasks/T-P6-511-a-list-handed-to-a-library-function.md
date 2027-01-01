---
id: T-P6-511
title: "A list that a constant hands to a library function comes back in qadi: `hydrationDropReasons` and `isHydrationDropReason`, by a change of the program or by a statement about the function"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T02:20Z
size: S
priority: normal
depends_on: [T-P6-467]
human_gate: null
ccr: CCR-EL-808
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/module-state-package.test.ts"
  - "docs/getting-started.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/**"
  - "packages/translate/test/recorded/cc5265cfe0edbb4ae5b56ff2de3290656803c3403ee997c883369c896bceed6c.json.gz"
  - "packages/translate/test/recorded/31b73736d0926988889e9818dde05e2f151c29ac252252290f993ce47798f143.json.gz"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P6-511 — A list that a constant hands to a library function

> **Filed 2026-12-28T13:23Z under PROTOCOL §16** (O6) by obj-O1, on the coordinator's order: the price of T-P6-467 in qadi. Not a part of T-P6-498: neither value is a read under a key.

## Goal
qadi gets `hydrationDropReasons` and `isHydrationDropReason` back, and no statement comes in that nobody has proven or stated.

## Why
`packages/core/src/HydrationMetrics.ts` of qadi:

```ts
export const hydrationDropReasons: ReadonlyArray<HydrationDropReason> = ["ForeignSubject", …]
export const isHydrationDropReason = (word: string): word is HydrationDropReason => hydrationDropReasons.some((one) => one === word)
export const hydrationDroppedTotal = Metric.frequency("…", { …, preregisteredWords: hydrationDropReasons })
```

T-P6-467 refuses the first (TSL-E244): "holds module state that the initializer of hydrationDroppedTotal, which is not extracted, can write". The second reads it (TSL-E217). The type `ReadonlyArray` stops nobody in JavaScript.

## Two ways, and they are not the same
1. **The user's program changes one line.** Nothing new has to be believed, since the library never holds the list.
   - `preregisteredWords: [...hydrationDropReasons]`: the library gets a list of its own. The elements are texts, so there is nothing deeper to share. The program behaves as before, unless the library writes into the list, and then the constant is right only with the copy.
   - `Object.freeze([...])` around the literal: the message of TSL-E244 names this way. A library that does write would throw from then on.
2. **A rule that knows that `Metric.frequency` does not write.** The program stays as it is. That is a claim about code we do not see, for one version of Effect: it is proven, or it is an entry that the report names and that every theorem about the two values carries. Never a silent list of names. Read in one installed build of Effect (`dist/Metric.js`): the constructor keeps the list, and later goes through it with `for … of`. Reading is no proof, and the next version can differ.

The first way is a sentence in the docs and in the message. The second is worth its price only when more programs need it: count them first.

## Not known yet
Neither form of way 1 was tried on qadi. That file alone, with Effect beside it, loses neither value, in the form of today, with the copy and with `Object.freeze` (head ca4e4dc6d): the loss needs the rest of the program. So what else counts as a write there has to be looked at first.

## Acceptance criteria
- [ ] qadi as one program, with the copy and with `Object.freeze`: which of the two values come back, and if none does, which other write is the reason
- [ ] What way 1 needs from the front end, if anything, with rows; a library that writes into what it was given stays a refusal (the rows of `module-state-package.test.ts`)
- [ ] The message names the ways that work, and no other
- [ ] How many real projects of the repository and values of qadi way 2 would win beyond these two. It is built only on the coordinator's word, and then with an entry in the report
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T02:20Z · obj-O5 · claimed
- By order of the coordinator on the head of T-P6-537 (0f4803489), which changes `module-init.ts` and is in its last hold.
- First the measurement: qadi as one program with the copy and with `Object.freeze`, and which values come back.
