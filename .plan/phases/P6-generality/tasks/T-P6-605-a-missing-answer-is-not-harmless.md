---
id: T-P6-605
title: "An answer that the checker does not give is never read as harmless, and the order of the questions changes no result"
phase: P6
lane: front
status: in-progress
owner: obj-O9
claimed_at: 2026-12-29T05:06Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/missing-answers.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/asked-before.ts"
  - "packages/front/test/fixtures/missing-answers/**"
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/test/order-of-questions.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-605 — An answer that the checker does not give is never read as harmless

> **Filed 2026-12-29T05:05Z under PROTOCOL §16** (O1) by obj-O1-rev-430, on the coordinator's order, from the review of T-P6-461/497/498. For a506a7f575ffdb1ad, after T-P6-593 and before T-P6-359. Reviewer: obj-O1-rev-430. Normal since instruction 1 is answered: no answer that has to exist was missing in 39,251 calls.

## Goal
Where the checker gives no symbol, no declaration, no signature or an empty list, the front end refuses or names an entry. It never accepts on that ground. The TSIR of a program does not depend on the order in which the checker was asked.

## Why
The adapter (`tsapi.ts`) gives a missing answer as `undefined` or `[]`. `certain` throws when the checker panicked, but not when it answers "none". A rule that reads "none" as "nothing to worry about" accepts a program that it did not understand.

**No false result is known.** What was measured with the checker alone, TypeScript 7.0.2, one fresh session for each order:

| Program and questions | Answers that depend on the order |
| --- | --- |
| well typed, signatures asked only at calls and `new`: 24 projects and one file of overloaded and generic calls, nine orders | 0 of 156,771 and 0 of 10,674 |
| the same file, signatures asked at every node | 57 of 10,674 |
| not well typed (TS7006), the row below | 1 name |

- **A signature asked at a node that is no call spoils the later answers.** The parameters of the functions around it become `any`, and their members have no symbol. All callers of `resolvedSignature` that I read hand it a call or a `new`, but the adapter takes any node.
- **The first report of this risk was too strong.** It named 193 and 2,071 differences. The script had asked for signatures at nodes that are no calls, and its file had type errors.
- The search looked at names and their types, not at the TSIR, and at a sample of the projects.

The overloaded call with the member. `k` of `z.k` has no symbol when it is asked in source order, and one when it is asked from the end:

```ts
type A = { readonly k: "a"; readonly v: number }
type B = { readonly k: "b"; readonly v: string }
function two(f: (x: A) => number): number
function two(f: (x: B, z: A) => string): string
function two(f: (x: never, z: never) => number | string): number | string { return typeof f === "function" ? 1 : "s" }
export const p = two((x, z) => x.v + z.k)
```

TypeScript reports TS7006 for it, so it is refused today: TSL-E001, and TSL-E002 with `noImplicitAny` off.

## Instructions
1. List every rule of the front end that reads "no symbol", "no declaration", "no signature" or an empty list from the checker as harmless, or as a ground to accept. Each has to refuse, or name an entry, when the answer is missing. Where "none" is a true answer (a type without properties), the list says why. A rule that can accept wrongly is repaired here; add its file to `touches`.
2. Extract each program of the sample twice, with the declarations asked in opposite order, and compare the TSIR. Give a program where the outcome changes, or state that none was found and how it was searched.
3. The overloaded call above is a row: refused, in both orders.
4. `resolvedSignature` of the adapter does not ask the checker at a node that is no call. It fails loudly there, with a row.

## Acceptance criteria
- [ ] The list of instruction 1 is in the handoff, with the answer for each rule
- [ ] Each repaired rule has a row in which the answer is missing
- [ ] The two orders are compared on the sample, with the number of programs and declarations
- [ ] The overloaded call is refused in both orders
- [ ] A signature asked at a node that is no call fails loudly
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
