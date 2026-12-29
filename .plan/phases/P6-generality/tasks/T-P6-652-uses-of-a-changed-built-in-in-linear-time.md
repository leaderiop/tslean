---
id: T-P6-652
title: "Who uses a changed built-in is found in a time that grows with the program, not with its square"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-29T19:30Z
size: M
priority: critical-path
depends_on: [T-P6-574]
human_gate: null
touches:
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/test/changed-built-in-cost.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
---

# T-P6-652 — The uses of a changed built-in in linear time

> **Filed 2026-12-29 under PROTOCOL §16** (O7) by obj-O7 on the coordinator's order. Found while the cause of T-P6-649 was looked for; it is not that cause.

## Goal
`usersOf` and `builtInAssumptions` (`changed-built-in.ts`) take a time that grows about as the program does, and give the same answers in the same order as before, but for one kind of entry that was lost.

**The lost entry (review by a868d9042a7000864, 2026-12-29).** The name in a constant's declaration was left out by `same()`, which compares the kind and the place of two nodes and not their file. So a use of `b` was left out too when it stood in one file where another file declares `b`, and `a:realm.1.f.Date.pkg` was missing without a message. Here the name is no longer left out, so that this cannot happen. `same()` itself and its other callers are a task of their own (coordinator's decision).

## Why
Since T-P6-490 (on main since 2026-12-29) the front end asks which declarations use a built-in that the project changes. For each constant that uses one, `#throughConstants` goes through every name of every file again. In a profile of 10 minutes of processor and waiting time on the test files of `packages/translate/test` (main of that evening) this one function took 52 % of the processor time, and the extraction had not ended.

A user can have it: one polyfill, one constructor that a package is given, or one write whose object the source does not show is enough, and the time grows with constants times names. It starts over for each constructor and each kind of write. No answer is wrong, only late.

## Instructions
1. Collect the names of the project by their symbol once; a constant visits only its own names. What must stay (from the author of T-P6-490): the key is `symbolOf`, not the text; a name on which the checker failed is a use of every constant; a constant whose own symbol it fails to give is used by every name; the name in the declaration is left out; the first entry of a list decides the message.
2. Look at both passes, and at what is done again for each constructor and each kind of write, not only at the innermost loop.
3. The answers and their order stay: compare over all our programs.

## Acceptance criteria
- [ ] A row counts the lookups for two sizes of a program with a changed built-in and many constants made by package calls, and is red when they grow worse than about linearly; the same for several constructors and several kinds of write
- [ ] The front goldens and the extraction of all our programs are the same bytes as before, but for entries lost as above; each of these is named in the handoff log
- [ ] The time of the program that showed it, before and after, is in the handoff log
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
