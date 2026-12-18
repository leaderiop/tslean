---
id: T-P2-163
title: "DRT's record walk (`recordParts`, `packages/drt/src/compare.ts`) descends into the values of a string-keyed plain object (the `map` marked `plain`), as it does into an ES `Map`"
phase: P2
lane: drt
status: done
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

- [x] both rows above pass, and fail with the new branch removed — `npx vitest run packages/drt/test/plain-object-record-parts.test.ts` → exit 0
- [x] `npx vitest run packages/drt` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A key of a plain object may be `__proto__`, `constructor` or an array-index name (T-P2-158 draws them): read own
  values by `Object.keys` and `o[k]` on an own key only, never through the prototype chain.

## Out of scope

- The value comparison of plain objects (`cmp` already compares the encoded entries) and any front-end or translator change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-18T02:55Z · wf109-impl-T-P2-163 · in-progress → review
- Did: `packages/drt/src/compare.ts` `recordParts`: a new branch, after the `Map`/`Set` branches and before the record/union
  part logic, for a plain object (not an array, `Map` or `Set`) at a resolved `map` type with `plain: true`: each own
  enumerable string key (`Object.keys`, read `o[key]` on that own key) is walked at the map's value type, path
  `<at>.<key>` (the spelling of `tsrunner.ts` `visit` for a plain object's property: `path + "." + key`, unquoted). The
  `Map` branch is unchanged (a JS `Map` at a `plain`-marked type is still walked by `<key #i>`/`<value #i>`); a plain object
  at an unmarked `map` type is still not entered. Doc comment lists the new path form. New
  `packages/drt/test/plain-object-record-parts.test.ts` (6 tests): the `recordClassPaths` row (`$.x`, `$.y` of a
  `Record<string, R>` result; `$arg1.k`), the pitfall row (own keys `__proto__`, `constructor`, `0` listed; an inherited
  key never visited), the ES-`Map`/unmarked-map row, `captureNode` (an admitted instance fact at `$.x` of a `Record`
  result is no violation; at `$.x.a` it still diverges), the `undeclaredFields` row (`$arg0.y.extra` reported) and
  `captureNode` on an undeclared-mutation argument (`$arg0.x.extra` is a violation; unchanged arg is none).
- Acceptance:
  - `npx vitest run packages/drt/test/plain-object-record-parts.test.ts` exit 0, 6/6 passed; with the branch removed 5/6 fail (M1 below)
  - `npx vitest run packages/drt` exit 0, 23 files, 477 tests passed
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer / merge train §9.1); no §7 exception (a)/(b) applies (diff: one `src` file + one new test)
- Cheap gates: `pnpm typecheck:packages` exit 0 · `node scripts/check-front-hygiene.mjs` exit 0 · `node scripts/check-plan.mjs`
  exit 0 (755 tasks valid, 23 pre-existing warnings) · `node scripts/check-plan.mjs --touches-diff T-P2-163` exit 0 (all inside
  touches on main). No generator's output can change (DRT harness only: no TSIR, translator, Lean or census input).
- Pre-review gate: `npx vitest run packages/drt` (above); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` exit 0
  (141 functions, 27404 cases, agree 24377, outside 3027, divergences 0, flaky 0, harness 0; the pin holds). Load 15-18.
- Tree: d33c18844895d980423d7b064d984595ef29fb64 (impl commit; this handoff commit follows); base 2fe838ad1 (claim on main).
- Baseline-only: n/a (implementer runs no full check, §7).
- Probes (implementer mutations, §7), each against `plain-object-record-parts.test.ts`:
  - M1 new branch removed (`if (false)`) → 5/6 fail (killed: recordClassPaths `$.x` row, pitfall row, captureNode row, both undeclaredFields rows)
  - M2 path spelled `<value #i>` instead of `.<key>` → 5/6 fail (killed, same rows)
  - M3 `plain === true` guard dropped (any `map` type enters a plain object) → 1 fails (killed: "plain object at an unmarked map type is not entered")
  - M4 `Object.keys` replaced by `for…in` (prototype chain) → 1 fails (killed: the inherited-key assertion)
  - M5 values walked at the map's key type → 5/6 fail (killed)
  - survivors: none
- Regenerated artifacts: unchanged (none listed; none touched).
- Flakes: none.
- Evidence: this entry; branch `tsl/T-P2-163-drt-plain-object-record-parts`.
- Deviations: 1. The task's Findings prompt said a reviewer requested changes and the worktree existed; on main the task
  was `status: todo` with no branch or worktree and no review entry, so this is a fresh claim (plan commit 2fe838ad1)
  and a first implementation. Accepted.
- Open: none.
- Next: reviewer per §9; §9.1 train (one `src` file in `packages/drt`, no hub). DRT-harness diff: §9 DRT mutation
  sampling exception applies only if an acceptance command runs `scripts/drt-mutation.mjs`, which this task's does not.


### 2026-12-18T03:05Z · wf109-rev-T-P2-163 · review → review (approved (train))
- Step 1 (diff): `packages/drt/src/compare.ts` `recordParts` gains the plain-object branch (after Map/Set, before the
  record/union part logic; Map branch unchanged) and one new test file; matches Deliverables, Out of scope respected (no
  `cmp`, front-end or translator change), Pitfall honoured (`Object.keys` + own-key read). Path spelling `<at>.<key>`
  checked against `tsrunner.ts` `visit` (`path + "." + key`, same `Object.keys` order). Tracker diff vs main: empty.
  `node scripts/check-plan.mjs --touches-diff T-P2-163` exit 0 (3 paths, all inside touches). Deviation 1 (fresh claim
  rather than a rework): reproduced from main's history (claim 2fe838ad1 from `status: todo`); accepted. Deviation 2
  (no "Map at a plain type is not walked" assertion): correct, the task keeps the Map branch unchanged; accepted.
- Rebased onto main a052f7c88 (only plan commits moved; no conflict); implementation commit 9382de6ae.
- Step 2 (acceptance, rebased tree): `npx vitest run packages/drt/test/plain-object-record-parts.test.ts` exit 0, 6/6;
  `npx vitest run packages/drt` exit 0, 23 files, 477 tests; `pnpm check`: left to the merge train (§9.1).
- Step 3 (independent probes, reviewer's own list, implementation):
  - R3 path `<at>[<key>]` → killed (5 fail) · R4 `plain === true` dropped → killed (unmarked-map row) · R6 only the first
    own key walked → killed (3 fail) · R7 branch gated on `v instanceof Map` (never reached) → killed (5 fail) · R8 values
    walked at `null` type → killed (5 fail)
  - survivors, judged equivalent on every reachable input: R1 `return` after the loop dropped (falls through to the part
    logic, where a `map` type resolves to no record/union decl, so `part` is undefined and the walk returns);
    R2 `depth + 1` → `depth` (only the 64-deep bound; same as the Map/Set branches, no reachable acyclic corpus value
    reaches it); R5 `Object.keys` → `Object.getOwnPropertyNames` (a structured clone's plain object has only enumerable
    own string keys).
  - test mutations: `plain: true` dropped from the test's `PLAIN` type → 5/6 fail; pitfall keys replaced by `a` → 1 fails.
- Step 4/5 (cheap gates + pre-merge gate, rebased tree): `pnpm typecheck:packages` exit 0 · `node scripts/check-front-hygiene.mjs`
  exit 0 · `node scripts/check-plan.mjs` exit 0 (755 valid, warnings only: stale trackers by design on a branch) ·
  `npx vitest run packages/drt` exit 0 (477) · `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` exit 0
  (27404 cases, all steps passed). Load 9.5-12.7. No other check-step's input changes (DRT harness only).
- R4: no regenerated artifact listed or touched. Hubs: none held.
- Baseline-only: n/a (no full check: merge train §9.1).
- Verdict: approved (train)
train: ready

### 2026-12-18T04:00Z · wf109-train-1 · review → in-progress (changes requested)
- Merge train wf109-train-1 (stack on main `b67586212`: T-P2-163, then T-P5-20). Full gate `pnpm check` on the stack top `386f9285f` → exit 1: ratchet 17284 tests, **1 unexpected failure**, 3 known failures (the baseline evaluate-decision.differential tests).
- The failure: `tests/vitest-projects.test.ts > vitest project classification > (d) a test file outside the list must not reach a child-process API (classify it as spawning)`:
  `packages/drt/test/plain-object-record-parts.test.ts (reaches a child-process API via packages/drt/src/run.ts): add it to SPAWNING_TESTS in vitest.config.ts`.
- Bisect (targeted `npx vitest run tests/vitest-projects.test.ts` on stack prefixes, load 19.7): main `b67586212` → 7 passed; prefix T-P2-163 (`d480f5380`) → 1 failed; stack top → 1 failed. Deterministic, not load-related. T-P2-163 is the first red prefix.
- Changes requested:
  - [x] add `packages/drt/test/plain-object-record-parts.test.ts` to `SPAWNING_TESTS` in `vitest.config.ts` (membership-only change: no touches amendment, §8; run `npx vitest run tests/vitest-projects.test.ts packages/drt/test/plain-object-record-parts.test.ts`, §7 (b)), or make the test not import a module that reaches `packages/drt/src/run.ts`;
  - [x] re-review (§9), then `train: ready`.

### 2026-12-18T04:10Z · wf109-impl-T-P2-163 · in-progress → review
- Fix for wf109-train-1's finding: `vitest.config.ts` `SPAWNING_TESTS` gains `packages/drt/test/plain-object-record-parts.test.ts`
  (it imports `captureNode` from `packages/drt/src/run.ts`, which reaches a child-process API), commit `8703d7213`. Membership-only
  config change: no touches amendment (§8), §7 (b) targeted run instead of a full check.
- `npx vitest run tests/vitest-projects.test.ts packages/drt/test/plain-object-record-parts.test.ts` exit 0, 2 files, 13 tests.
- Mutation: entry removed → `tests/vitest-projects.test.ts` rule (d) fails (1 failed / 7); restored → 7/7.
- Cheap gates: `pnpm typecheck:packages` exit 0 · `node scripts/check-front-hygiene.mjs` exit 0 · `node scripts/check-plan.mjs`
  exit 0 · `node scripts/check-plan.mjs --touches-diff T-P2-163` exit 0 (4 paths, all inside) · `npx vitest run packages/drt`
  exit 0, 23 files, 477 tests. Load 17.8-22.7.
- `pnpm check` exits 0: deferred to §9 step 5 (merge train).

### 2026-12-18T04:25Z · wf109-rev-T-P2-163 · review → review (approved (train))
- Re-review after wf109-train-1's change request (§9 step 5 last sentence: steps 1-4 for the new diff, finding-specific
  test and mutation, pre-merge gate).
- Step 1 (new diff): commit `vitest.config.ts` adds one `SPAWNING_TESTS` entry, `packages/drt/test/plain-object-record-parts.test.ts`,
  in sorted position; membership-only, so not §7 exception (b) and inside touches (§8). Tracker diff vs main: empty.
  `node scripts/check-plan.mjs --touches-diff T-P2-163` exit 0 (4 paths, all inside). Implementation and test unchanged since
  the previous review. Deviations: none claimed.
- Rebased onto main `43de18d15` (7 plan-only commits moved; no conflict).
- Step 2 (finding + acceptance, rebased tree): `npx vitest run tests/vitest-projects.test.ts packages/drt/test/plain-object-record-parts.test.ts`
  exit 0, 2 files, 13 tests; `npx vitest run packages/drt` exit 0, 23 files, 477 tests.
- Step 3 (probes): entry removed from `SPAWNING_TESTS` → `tests/vitest-projects.test.ts` rule (d) fails (1 failed / 7, names
  the file via `packages/drt/src/run.ts`), restored → green; implementation re-probe: plain-object branch disabled
  (`if (false && …)`) → 5/6 fail in `plain-object-record-parts.test.ts`. Survivors: none new.
- Step 4/5 (cheap gates + pre-merge gate, rebased tree): `pnpm typecheck:packages` exit 0 · `node scripts/check-front-hygiene.mjs`
  exit 0 · `node scripts/check-plan.mjs` exit 0 (756 valid, warnings only: stale trackers by design on a branch) ·
  `npx vitest run packages/drt` exit 0 (477) · `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` exit 0. Load 15-20.
- R4: no regenerated artifact listed or touched. Hubs: none held.
- Baseline-only: n/a (no full check: merge train §9.1).
- Verdict: approved (train)
train: ready

### 2026-12-18T03:48Z · wf109-train-2 · review → done
- full gate: train wf109-train-2, pnpm check exit 0 on the stack top 7a6d1ff23 (detached, run-check: all steps passed); vitest 3 failed | 17305 passed, the 3 failures are the known-baseline KNOWN-FAILURE evaluate-decision.differential tests (baseline-only); no R4 (no carried task lists a regenerated artifact); main did not move during the gate (3de431481)
- Stack position 1 of 3 (T-P2-163 → T-P5-15 → T-P5-20), cherry-picked onto main 3de431481 without conflicts.
- Ticked "`pnpm check` exits 0" from this run. Merged by the train (--ff-only, PROTOCOL §9.1 step 4).
