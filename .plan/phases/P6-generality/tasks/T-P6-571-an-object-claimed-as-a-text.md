---
id: T-P6-571
title: "Where a project never claims an object to be a text, a constant handed to a text's member needs no assumption"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-560]
human_gate: null
touches:
  - "packages/front/src/lower/made-members.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-571 — An object claimed as a text

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O1 on the coordinator's order: the cheaper way before calls are followed.

## Goal
The entry of T-P6-560 falls away where the source shows that the false type it speaks of is nowhere stated.

## Why
T-P6-560 keeps a constant such as `K` in `s.replace(K, "")` and says in `a:unwritten.K.<n>` that no value is a function where its type shows none. For that to go wrong a program needs two untrue types: a member whose name the source does not show holds a function under a type that denies it, and the object with that member is claimed to be a text. The first is common and harmless (`out[unit] = value`). The second is a place that can be looked for: tempo has 48 declarations that rest on four such constants.

## Instructions
1. List the ways by which something that is no text gets the type of a text: `as`, `<T>`, `!`, `satisfies` under one of them, a type predicate, an assertion function, an overload whose body gives something else, `any` that flows into it, a declaration without a body, code of a package that nobody read, a member read out of a dictionary or a list by a key that may be absent, a variable read before it has a value. Look first at what the front end records already (`a:cast.<n>`, `a:trust-<n>`).
2. A caller outside the project is one of them. If the entry `c:callers` (EL-COMP-013 §4) says that already, name it instead of a new one.
3. Where the program has none, the entry is not made. Where it has some, the entry names them.
4. Measure tempo, std-semver and qadi first: how many such places each has, by file and line. Only if tempo has some does following the calls to them pay; then bring the number to the coordinator.

## Acceptance criteria
- [ ] Each way of step 1 is a row that runs in Node, and none is extracted without its entry.
- [ ] The measured places of tempo, std-semver and qadi stand in the handoff.
- [ ] Each changed recording, golden and census number has a cause.
- [ ] Hand-applied mutants of each new branch are killed.
- [ ] Step 89 green for both libraries.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
