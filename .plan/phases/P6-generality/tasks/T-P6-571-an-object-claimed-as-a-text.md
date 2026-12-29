---
id: T-P6-571
title: "Where a project never claims an object to be a text, a constant handed to a text's member needs no assumption"
phase: P6
lane: front
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T15:12Z
size: M
priority: critical-path
depends_on: [T-P6-560]
human_gate: null
touches:
  - "packages/front/test/types-that-lie.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/CCR-EL-630.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-630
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

## Amendment, 2026-12-29 (obj-O7-rev-421)
The goal cannot be reached this way, and step 3 is not built. "The second is a place that can be looked for" is not so: 18 programs make an object a text by its type without any way of step 1, the front end records nothing of them, and each changes the constant in Node. An entry that is dropped where no such place is found would be a condition taken away wrongly. What is delivered in its place: those programs and the ones of step 1 as rows, the reason in EL-COMP-005 §2.1, and the measurement of step 4. No rule and no output changes, so nothing is recorded again.

## Acceptance criteria
- [ ] Each way of step 1 is a row that runs in Node, and none is extracted without its entry.
- [ ] The measured places of tempo, std-semver and qadi stand in the handoff.
- [ ] The rule of step 3, put in by hand, turns the rows red.
- [ ] No source of a package changes, so no recording, golden or census number does.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
