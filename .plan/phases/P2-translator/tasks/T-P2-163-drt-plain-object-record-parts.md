---
id: T-P2-163
title: "DRT's record walk (`recordParts`, `packages/drt/src/compare.ts`) descends into the values of a string-keyed plain object (the `map` marked `plain`), as it does into an ES `Map`"
phase: P2
lane: drt
status: in-progress
owner: wf109-impl-T-P2-163
claimed_at: 2026-12-18T01:42:38Z
size: S
priority: normal
depends_on: [T-P2-158, T-P5-11]
human_gate: null
touches:
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/plain-object-record-parts*.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-014]
evidence: []
---

# T-P2-163 — DRT's record walk descends into a plain object's values

> **Found by:** wf104-impl-T-P2-158 (open item of its handoff), filed by its reviewer wf107-rev-T-P2-158 (2026-12-17), PROTOCOL §6 step 5.

## Goal

`recordParts` in `packages/drt/src/compare.ts` (the walk under `undeclaredFields` and `recordClassPaths`) enters the own
values of a string-keyed plain object at a `map` type marked `plain` (T-P2-158, `tsir/0.14`), with the paths the runner's
erasure facts use for a plain object (`tsrunner.ts` `visit`: `<path>.<key>`), as it already enters an ES `Map`'s keys and
values (`<key #i>`, `<value #i>`).

## Why

- Since T-P2-158 a `Record<string, V>` value reaches Node, and comes back from it, as a plain object, no longer a JS
  `Map`. `recordParts` only descends into `v instanceof Map`, so a record-typed (or union-typed) part held as a value of a
  plain object is not visited:
  - `undeclaredFields(after, p, …, "$arg<i>")` (post-state of an argument the summary does not declare mutated,
    `run.ts`) misses an undeclared own field added to a record nested in a `Record` argument: the type-guided encoder
    drops that field, so the encoded comparison sees no change (a missed `shape` violation);
  - `recordClassPaths` never lists such a part, so an admitted record-class instance (T-P6-49) held in a `Record` value is
    reported as an erased instance, a spurious harness rejection.
- T-P2-158's reviewer judged both unreachable from the admitted corpus today (writes to a plain object are refused by the
  front end, and no corpus function returns a class instance inside a `Record`), so it did not block that merge; it is a
  latent DRT miss once T-P6-46 (`Object.entries` / `Object.fromEntries`) and more plain-object forms land.

## Read first

- `packages/drt/src/compare.ts` `recordParts`, `undeclaredFields`, `recordClassPaths`; `packages/drt/src/tsrunner.ts`
  `visit` (the erasure paths of a plain object); `packages/drt/src/run.ts` (`captureNode` post-state, `recordClassInstance`).
- `.plan/phases/P2-translator/tasks/T-P2-158-record-plain-object-map.md` (its handoff, "Deviations" 2).
- `.plan/phases/P6-generality/tasks/T-P6-49-drt-record-class-members.md` (how `recordParts` decides `recordClassPaths`).

## Deliverables

- `packages/drt/src/compare.ts`: in `recordParts`, a plain object (not an array, `Map` or `Set`) at a resolved `map`
  type with `plain: true` walks each own enumerable string key's value at the map's value type, path `<at>.<key>`.
- `packages/drt/test/plain-object-record-parts.test.ts`: an `undeclaredFields` row (a `Record<string, R>` argument whose
  nested `R` gained an undeclared own key is reported) and a `recordClassPaths` row (an admitted instance at `$.<key>` of
  a `Record<string, C>` result is listed).

## Instructions

1. Add the branch to `recordParts` (before the record/union part logic); keep the `Map` branch unchanged.
2. Confirm the path spelling against `tsrunner.ts` `visit` for a plain object, so an erased-instance fact at that path is
   accepted by `recordClassPaths`.
3. Mutations per PROTOCOL §7 (the new branch removed; the path spelled `<value #i>`), each killed.

## Acceptance criteria

- [ ] both rows above pass, and fail with the new branch removed — `npx vitest run packages/drt/test/plain-object-record-parts.test.ts` → exit 0
- [ ] `npx vitest run packages/drt` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A key of a plain object may be `__proto__`, `constructor` or an array-index name (T-P2-158 draws them): read own
  values by `Object.keys` and `o[k]` on an own key only, never through the prototype chain.

## Out of scope

- The value comparison of plain objects (`cmp` already compares the encoded entries) and any front-end or translator change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
