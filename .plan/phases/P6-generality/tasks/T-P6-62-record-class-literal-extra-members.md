---
id: T-P6-62
title: "An object literal of a record class type that carries members beyond the record's fields is refused, not silently narrowed to the record"
phase: P6
lane: front
status: done
owner: wf95-impl-T-P6-62
claimed_at: "2026-12-16T13:46Z"
size: M
priority: critical-path
depends_on: [T-P6-49]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/class-type-positions.test.ts"
  - "packages/front/test/record-class-literal*.test.ts"
  - "packages/front/test/fixtures/class-member-kinds/admitted.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: null
---

# T-P6-62 — An object literal of a record class type that carries members beyond the record's fields is refused, not silently narrowed to the record

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P6-49](T-P6-49-drt-record-class-members.md)
> **Filed by:** T-P6-49 (wf88-impl-T-P6-49), from the whole-corpus DRT run of the T-P6-09 fixture.

## Goal

A function that builds an object literal at the type of a class the front end admits as a record (T-P6-05, T-P6-09) is translated only when the literal's own properties are exactly the record's fields. A literal that also gives the class's get accessors, methods or other members own properties is refused, located, instead of being lowered to the record of its fields (which drops those own properties).

## Why

T-P6-49 runs the DRT over the whole module `packages/front/test/fixtures/class-member-kinds/admitted.ts`. `literalRect` (`return { w: 1, h: 2, kind: "rect", area: 7, perimeter: 0, scaledArea: () => 0, sumWith: () => 0 }`, result `Rect`) is extracted (pinned by `packages/front/test/class-member-kinds.test.ts`, "a literal of the class type is the record of its fields, with its own `area`"), and the model returns the record `{ w: 1, h: 2, kind: "rect" }`. Node returns an object with four more own properties, two of them functions: the DRT reports a confirmed `unencodable/ok` divergence (`() => 0 could not be cloned`). TypeScript's excess-property check does not fire, because the class type declares those members. The model silently drops observable own properties: a wrong translation (critical-path). `packages/cli/test/drt-class-member-kinds.test.ts` pins that divergence as the only one in the module, until this task.

## Read first

- `packages/front/src/types.ts` `recordClassShape` (what the record of a class is) and the object-literal lowering in `packages/front/src/lower/expr.ts` (how a literal is checked against a record type)
- the T-P6-09 and T-P6-49 handoff logs; `packages/cli/test/drt-class-member-kinds.test.ts`

## Deliverables

- the refusal (an existing code if one fits, else a new one in the front block with its row in `spec/components/008-tsl-diagnostics.md` and a CCR, amending touches per PROTOCOL §6 step 3): a literal at a record class type with an own property that is not a field of the record
- tests: `literalRect` refused, located at the extra property; a literal with exactly the record's fields still admitted (and agreeing in the DRT)
- `packages/cli/test/drt-class-member-kinds.test.ts`: no divergence left in the module (`verdict` pass)

## Acceptance criteria

- [x] `literalRect` is refused with the chosen code, located (front test)
- [x] a literal with only the record's fields at the class type is admitted (front test)
- [x] `npx vitest run packages/cli/test/drt-class-member-kinds.test.ts` → the whole module: 0 divergences, 0 harness, verdict pass
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): train wf95-train-2 full gate, exit 0

## Pitfalls

- `packages/front/src/types.ts` and `packages/front/src/lower/expr.ts` are §8.1 shared hubs: local edits only, cap 2.
- A literal at an interface or alias record type is unaffected: TypeScript's excess-property check already covers it (verify rather than assume).

## Out of scope

- How the DRT compares an instance of a record class (T-P6-49).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16T14:36Z · wf95-impl-T-P6-62 · in-progress → review
- Did: `packages/front/src/lower/expr.ts`: new `recordClassMemberProperty` (with `ownKeysOf`, `literalPropertyNamed`), called by `lowerObjectLiteral` once its sources are collected (so it covers the plain, `spreadUpdate` and `spreadMerge` forms). For each part of the literal's contextual type (`unionParts`) whose type symbol is a class of the program (`programClassOf`) and maps to an admitted record class (`recordClassOf`), a literal key that is a method or `get` accessor of the class's shape (`recordClassShape`: own and inherited) is refused **TSL-E214** (existing code, same trigger family as `plainObject`'s "object literal key … is not a field of the record"; no spec change, no CCR), located at that property (a computed name or a key from a spread literal: at the literal). Judging by the class's own members keeps a literal of another union part admitted (`TagA | TagC`). Positions covered: return, annotation, `T | undefined`, array element, argument, nested field, spread update, async result, conditional spread of literals, shorthand, a class imported from another module, an inherited accessor.
  - Tests: new `packages/front/test/record-class-literal-extra-members.test.ts` (5 tests, temp fixture); `class-member-kinds.test.ts` (`literalRect` now refused TSL-E214, `literalInit` extracted); fixture `admitted.ts` (+`literalInit`, a literal of `Init` with exactly its fields; `literalRect`'s comment); `packages/cli/test/drt-class-member-kinds.test.ts` (RUN: `literalRect` out, `literalInit` in; no divergence, verdict pass); `class-type-positions.test.ts` (touches amended on main, 37bf095dd: its `build`/`choose` are literals of `Tag` carrying the method `m`, now TSL-E214, so `k2`/`kChoose` become TSL-E217 instead of TSL-E305 at the key count).
  - A first version read `properties` and `canonicalSymbol` of the part: `lower-panic.test.ts` (held by T-P6-45, not editable here, §6.3(c)) flagged an unswept `certain` site and a new (class-member-kinds, properties) pair; the shipped version reads only queries the sweep already covers, and `lower-panic.test.ts` passes unchanged.
- Acceptance:
  - `literalRect` refused TSL-E214 at `area: 7` (line/column asserted): `npx vitest run packages/front/test/record-class-literal-extra-members.test.ts packages/front/test/class-member-kinds.test.ts packages/front/test/class-type-positions.test.ts` → exit 0, 71 passed
  - literal with only the record's fields admitted: same run (`literalInit` → `object` of `t:…#Init`; temp fixture `exact`, `eitherTag`, `iface` extracted)
  - `npx vitest run packages/cli/test/drt-class-member-kinds.test.ts` → exit 0, 2 passed (divergences `[]`, totals.divergences 0, harness 0, verdict `pass`, every function ok > 0)
  - `pnpm check` exits 0: deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → exit 0 (737 tasks valid, warnings only); `node scripts/check-plan.mjs --touches-diff T-P6-62` → exit 0 (7 paths, all inside touches on main).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 162 files, 8754 passed; `npx vitest run packages/cli` → exit 0, 36 files, 890 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh → each exit 0 ("all steps passed"). No regenerated artifact changes.
- Hubs: `hub packages/front/src/lower/expr.ts: clean` (`git merge-tree --write-tree --name-only tsl/T-P6-45-destructuring-parameters HEAD` → exit 0, after rebasing onto main 37bf095dd); `hub packages/front/src/types.ts: not edited` (co-holder T-P6-66). Edits are local: new functions and one call in `lowerObjectLiteral`.
- Tree: see `git rev-parse HEAD^{tree}` of this commit; base main 37bf095dd.
- Baseline-only: n/a (no full check by the implementer, §7)
- Probes (implementer mutations, each applied alone, run against the three front test files above):
  - call in `lowerObjectLiteral` removed → killed (record-class-literal "literalRect … refused", "every contextual position"; class-member-kinds E310 test; class-type-positions build/choose)
  - `members.has(key)` replaced by "any key outside the record's fields" → killed ("a literal with exactly the record's fields, a literal of another union part …")
  - getters left out of `members` → killed (literalRect); methods left out → killed (methodFirst, build/choose)
  - `program === undefined` guard inverted → killed (5 tests, incl. "only a class part of the contextual type is mapped")
  - `contextual === undefined` guard inverted → killed
  - first class part only (`continue` → `return undefined`) → killed (`secondPart`, `TagA | TagC`)
  - accessor/method wording inverted → killed (message asserts)
  - location fallback to the literal always → killed (line/column asserts)
  - `when` keys of a conditional spread dropped → killed (`conditionalSpread`)
  - shorthand properties not located → killed (`shorthand`); property-kind filter removed in `literalPropertyNamed` → killed (`spreadFirst`, `...area` before `area: 3`)
  - earlier versions' survivors were removed rather than kept: the `!fields.has(key)` filter (redundant once members are methods ∪ getters) and the explicit computed-name test (`staticPropertyKey` has no key for a computed name).
- Regenerated artifacts: unchanged (72, 74, 75, 88 pass on the branch).
- Flakes: none.
- Evidence: commits cdf798e10, abe4c6505, 9d6f669a1, 0a3d46815 on tsl/T-P6-62-record-class-literal-extra-members.
- Deviations: (1) touches amended on main for `packages/front/test/class-type-positions.test.ts` (37bf095dd, reason above), accepted §6.3(b). (2) The refusal fires only on keys that are methods/accessors of the class; a key that is no member of the class keeps the existing `plainObject` check (TSL-E214 "not a field of the record") or TypeScript's excess-property error (asserted for both an interface and a class type).
- Open: filed T-P6-67 (e4abdca0d, critical-path, depends on T-P6-62): a value of a wider record type (not a literal at the class type: `const o = { …, area: 7 }; return o` as `Rect`, `{ x, y, z }` as `Pt`) still flows to a record class type and is narrowed to its record; the probe shows both extracted.
- Next: reviewer: §9 step 5 (full gate or train). `lower-panic.test.ts` passes unchanged; if a later edit adds an adapter read to `recordClassMemberProperty`, that test needs a sweep entry (held by T-P6-45 now).

### 2026-12-16T15:50Z · wf95-rev-T-P6-62 · review → in-progress (changes requested)
- Reviewed: diff `main...HEAD` (base main 37bf095dd, no rebase needed) against Deliverables / Out of scope / Pitfalls and §7. Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P6-62` → exit 0 (7 paths inside touches on main). Hub `packages/front/src/lower/expr.ts`: local edits only (3 new functions, one call in `lowerObjectLiteral`); `git merge-tree --write-tree --name-only tsl/T-P6-45-destructuring-parameters HEAD` → exit 0 (clean). Deviations (1) fresh claim, (2) touches amendment 37bf095dd, (3) no new adapter reads (lower-panic.test.ts unchanged), (4) T-P6-67 filed: each checked and accepted.
- Acceptance re-run (reviewer):
  - `npx vitest run packages/front/test/record-class-literal-extra-members.test.ts packages/front/test/class-member-kinds.test.ts packages/front/test/class-type-positions.test.ts` → exit 0, 3 files, 71 passed
  - `npx vitest run packages/cli/test/drt-class-member-kinds.test.ts` → exit 0, 2 passed (0 divergences, 0 harness, verdict pass)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (737 tasks valid, 28 warnings).
- Reviewer mutations (src/lower/expr.ts, each alone, against the three front test files):
  - M1 `ownKeysOf`: else branch of a `when` source dropped (`...ownKeysOf(source.then)` only) → **SURVIVED** (71/71 pass). Not equivalent: probe (temp fixture) `class Opt { readonly a: number = 0; m?(): number }` + `export function condElse(b: boolean): Opt { return { a: 1, ...(b ? {} : { m: () => 2 }) } }` is refused TSL-E214 on the branch but **extracted** under the mutant (the record of `Opt` drops the own `m` Node keeps when `b` is false). `conditionalSpread` gives the members in both branches, so it cannot see which branch is read.
  - M2 `isRecordClassRefusal(shape)` guard removed → survived; equivalent (`recordClassOf(...)` is defined only for an admitted record class, whose shape is never a refusal).
  - M3 `mapped.k !== "ref"` guard removed → survived; equivalent (`recordClassOf(ctx.types, undefined)` is undefined).
  - M4 `keys.find` → `keys.findLast` → killed (record-class-literal "literalRect … at its `area`", "every contextual position").
  - M5 `literalPropertyNamed` ignores the key (first assignment wins) → killed (same two tests).
- Probes (throwaway, deleted): refused TSL-E214 as intended: `id<Rect>({…})`, `{…} satisfies Rect`, `{…} as Rect`, `ReadonlyArray<Rect>` element, tuple element, arrow result, optional method `m` given (`optMethod`), method/get syntax in the literal (TSL-E214 "unsupported object literal member", pre-existing); admitted: `{ a: 1 }` at `Opt`, `Readonly<Rect>` / `Partial<Rect>` (mapped records that keep every key, no drop). `id({ w, h, area, scaled })` returned at `Rect` is extracted: a wider value flowing to the class type, T-P6-67's scope (its Goal covers any value, so no new task).
- Findings (checklist):
  - [ ] **F1 (blocking, §7 survivor):** add a test that kills M1: a record class with an optional method (e.g. `m?(): number`) and a literal whose member key comes only from the **else** branch of a conditional spread (`{ a: 1, ...(b ? {} : { m: () => 2 }) }` → TSL-E214), and preferably the mirror with the key only in the then branch. Record it as `mutation → killing test` in the next handoff.
  - [ ] F2 (nit, not blocking): over-refusal in a union with a non-class part that declares the member's key as a field: `export interface Wide { readonly w: number; readonly area: number }` + `function unionOther(): Rect | Wide { return { w: 1, area: 2 } }` is refused TSL-E214 (judged by `Rect`'s getter `area`) though the literal is a `Wide`. Completeness only, no unsoundness; either pin it in a test with a comment, or note it in the handoff as accepted.
- Baseline-only: n/a (no full gate: outcome is changes requested).

### 2026-12-16T16:20Z · wf95-impl-T-P6-62 · in-progress → review
- Did: answered the review findings; tests only, `packages/front/src/lower/expr.ts` unchanged since 0a3d46815.
  - F1 (fixed): `packages/front/test/record-class-literal-extra-members.test.ts` adds a record class `Opt { readonly a: number = 0; m?(): number }`. It also adds `condElse` (`{ a: 1, ...(b ? {} : { m: () => 2 }) }`, where `m` comes only from the else branch) and its mirror `condThen` (`m` only from the then branch). Both are asserted refused TSL-E214 at the literal, with the message "object literal of class type Opt with its own property `m`, a member that is not a field (a method)".
  - F2 (pinned, accepted): same file adds `interface Wide { readonly w: number; readonly area: number }` and `unionOther(): Rect | Wide { return { w: 1, area: 2 } }`. It is asserted refused TSL-E214 at `area: 2` (judged by `Rect`'s getter), with a comment that marks it as an accepted over-refusal: it costs completeness only and is sound, because every class part of the contextual type judges the keys.
- Mutations (each applied alone to `ownKeysOf`, run against the three front test files: record-class-literal-extra-members, class-member-kinds, class-type-positions):
  - M1, else branch of a `when` source dropped (`...ownKeysOf(source.then)` only) → killed: 1 failed / 70 passed, "at every contextual position" (`condElse: expected … to match { status: 'refused' }`)
  - mirror, then branch dropped (`...ownKeysOf(source.else)` only) → killed: 1 failed / 70 passed, same test (`condThen`)
  - M2/M3 (reviewer): equivalent, as the reviewer recorded; no action.
- Acceptance: `npx vitest run packages/front/test/record-class-literal-extra-members.test.ts` → exit 0, 5 passed; with class-member-kinds and class-type-positions → 71 passed. The earlier acceptance lines are unchanged (no source change). `pnpm check` exits 0: deferred to §9 step 5.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-62` → exit 0.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 162 files, 8754 passed. This fix changes no check-step input (only a front test file) and no cli file, so the earlier runs of steps 71/72/73/74/75/88 and of `packages/cli` stand.
- Hubs: unchanged since the last entry (`expr.ts` not edited in this fix).
- Baseline-only: n/a (no full check by the implementer, §7)
- Flakes: none.
- Next: reviewer: §9 step 5 (full gate or train).

### 2026-12-16T16:45Z · wf95-rev-T-P6-62 · review → review (approved (train))
- Reviewed (second pass, §9 after a change request): fix commit 248d54276 changes only `packages/front/test/record-class-literal-extra-members.test.ts` and this task file; `packages/front/src/lower/expr.ts` unchanged since 0a3d46815. Base main 37bf095dd = merge-base (no rebase needed). Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P6-62` → exit 0 (7 paths inside touches on main). Hub `packages/front/src/lower/expr.ts` (co-holder T-P6-45): `git merge-tree --write-tree --name-only tsl/T-P6-45-destructuring-parameters HEAD` → exit 0, clean; `packages/front/src/types.ts`: not edited.
- Findings: F1 fixed (condElse/condThen added, see mutations); F2 pinned as an accepted over-refusal (sound, completeness only), accepted.
- Acceptance re-run (reviewer): `npx vitest run packages/front/test/record-class-literal-extra-members.test.ts packages/front/test/class-member-kinds.test.ts packages/front/test/class-type-positions.test.ts packages/cli/test/drt-class-member-kinds.test.ts` → exit 0, 4 files, 73 passed (DRT module: 0 divergences, 0 harness, verdict pass).
- Reviewer mutations (`ownKeysOf`, each alone, against the three front test files):
  - M1 else branch of a `when` source dropped → killed, 1 failed / 70 passed ("at every contextual position": `condElse` expected refused)
  - M1b then branch dropped → killed, 1 failed / 70 passed (same test, `condThen`)
  - M6 `when` sources ignored entirely → killed (same test)
  - M2/M3 from the first pass: equivalent, unchanged.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (737 tasks valid, 28 warnings).
- Pre-merge gate (§9 step 5, on HEAD 248d54276 over main 37bf095dd): `npx vitest run packages/front` → exit 0, 162 files, 8754 passed; `npx vitest run packages/cli` → exit 0, 36 files, 890 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh → each exit 0 ("all steps passed").
- R4: no regenerated artifact listed in touches; none changed (72, 74, 75, 88 pass).
- Full gate: not run by the reviewer (merge train §9.1; not a solo exception). `pnpm check` exits 0 stays for the train.
- Baseline-only: n/a (no full gate by the reviewer).
- Flakes: none.
- Verdict: approved (train)
train: ready

### 2026-12-16T16:25Z · wf95-train-1 · review → in-progress (changes requested, train red)
- Train wf95-train-1 (stack on main 37bf095dd: T-P6-63 then T-P6-62, clean cherry-picks, no R4 artifact). Full gate on the stack top 3f4657115: `pnpm check` exit 1, 5 failed / 17011 passed; 3 are the known evaluate-decision.differential baseline, 2 are new.
- Bisect (targeted reruns of `packages/tsir/test/spread-calls.test.ts`): main 37bf095dd green; this branch alone (4dcfd349f, on main) red; stack top red. (T-P6-63 is bounced separately for an unrelated vitest-projects failure.)
- Changes requested:
  - [ ] `packages/tsir/test/spread-calls.test.ts` "every call that still spreads an array is listed as bounded, and every listed call still exists" fails (T-CHK-16, C09.14): unlisted call spreads `packages/front/src/lower/expr.ts:2415: keys.push(...source.fields.map((field) => field.name))` and `:2416: keys.push(...ownKeysOf(source.then), ...ownKeysOf(source.else))` in `ownKeysOf`. Use the bounded-stack helper (`pushAll`) or plain loops rather than listing them, re-run spread-calls.test.ts, the front suite and the reviewer's mutations of `ownKeysOf`, then back to review.
- Load at bisect: 29.38 29.30 32.94. Not a flake: deterministic static scan.
- train: bounced (wf95-train-1)

### 2026-12-16T18:05Z · wf95-impl-T-P6-62 · in-progress → review
- Did: answered the train finding (wf95-train-1, T-CHK-16 / C09.14). `ownKeysOf` in `packages/front/src/lower/expr.ts` no longer spreads into `keys.push(...)`: the `props` case pushes each field name in a `for … of` loop, and the `when` case loops over `[...ownKeysOf(source.then), ...ownKeysOf(source.else)]` (an array spread, not a call spread). Same keys, same order; nothing added to `BOUNDED`.
- Finding:
  - [x] spread-calls (T-CHK-16): `npx vitest run packages/tsir/test/spread-calls.test.ts` → exit 0, 9 passed
- Mutations (each applied alone to `ownKeysOf`, run against record-class-literal-extra-members, class-member-kinds, class-type-positions):
  - else branch dropped (then only) → killed, 1 failed / 70 passed ("at every contextual position", `condElse`)
  - then branch dropped (else only) → killed, 1 failed / 70 passed (same test, `condThen`)
  - `when` sources ignored → killed, 1 failed / 70 passed (same test)
  - `props` field keys dropped → killed, 4+ failed (record-class-literal "literalRect … at its `area`", "at every contextual position", "an accessor read … TSL-E310"; class-type-positions "build, choose …")
- Acceptance: `npx vitest run packages/tsir/test/spread-calls.test.ts packages/front/test/record-class-literal-extra-members.test.ts packages/front/test/class-member-kinds.test.ts packages/front/test/class-type-positions.test.ts` → exit 0, 4 files, 80 passed; `npx vitest run packages/cli/test/drt-class-member-kinds.test.ts` → exit 0, 2 passed. `pnpm check` exits 0: deferred to §9 step 5 (train).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (737 tasks valid, 28 warnings; stale-tracker warning expected on a branch); `node scripts/check-plan.mjs --touches-diff T-P6-62` → exit 0 (7 paths inside touches on main).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 162 files, 8754 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh → each exit 0 ("all steps passed").
- Hubs: `packages/front/src/lower/expr.ts`: local edit inside this task's own new function `ownKeysOf` only.
- Baseline-only: n/a (no full check by the implementer, §7). Load during runs: 42–75 (1-min), no flakes seen.
- Next: reviewer / train: re-board (§9.1).

### 2026-12-16T17:22Z · wf95-rev-T-P6-62 · review → review (approved (train))
- Reviewed (third pass, §9 after the train bounce wf95-train-1): fix commit changes only `ownKeysOf` in `packages/front/src/lower/expr.ts` (two call spreads → `for … of` loops; the `when` case loops over an array spread) plus this task file. Rebased onto main b3ae67868 (main moved by plan commits only, no package file). Tracker diff on the branch: empty. `node scripts/check-plan.mjs --touches-diff T-P6-62` → exit 0 (7 paths inside touches on main). No call spread left in the task's diff (`git diff main...HEAD -- packages/front/src/lower/expr.ts | grep '\.\.\.'`: only array/Set spreads). Hub `packages/front/src/lower/expr.ts` (only other active holder T-P6-45): `git merge-tree --write-tree --name-only tsl/T-P6-45-destructuring-parameters HEAD` → exit 0, clean; local edit inside this task's own function. `packages/front/src/types.ts`: not edited.
- Finding: train finding (spread-calls T-CHK-16) fixed: `npx vitest run packages/tsir/test/spread-calls.test.ts` → pass (in the run below).
- Acceptance re-run (reviewer, rebased tree): `npx vitest run packages/tsir/test/spread-calls.test.ts packages/front/test/record-class-literal-extra-members.test.ts packages/front/test/class-member-kinds.test.ts packages/front/test/class-type-positions.test.ts packages/cli/test/drt-class-member-kinds.test.ts` → exit 0, 5 files, 82 passed (DRT module: 0 divergences, 0 harness, verdict pass).
- Reviewer mutations (`ownKeysOf`, each alone, against the three front test files; file restored after):
  - R1 `props` field keys not pushed → killed, 4 failed / 67 passed
  - R2 `when`: then branch only → killed, 1 failed / 70 passed (`condElse`)
  - R3 `when`: else branch only → killed, 1 failed / 70 passed (`condThen`)
  - R4 `when` sources ignored → killed, 1 failed / 70 passed
  - R5 `props`: first field key only → killed, 4 failed / 67 passed
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0.
- Pre-merge gate (§9 step 5, rebased HEAD over main b3ae67868): `npx vitest run packages/front` → exit 0, 162 files, 8754 passed; `npx vitest run packages/cli` → exit 0, 36 files, 890 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh → each exit 0 ("all steps passed").
- R4: no regenerated artifact listed in touches; none changed (72, 74, 75, 88 pass).
- Implementer deviation (load guard broken on its pre-review runs): noted; the reviewer's own gate runs reproduce green, so no evidence depends on it. Reviewer runs at 1-min load 26–48 (vitest/check-steps, not under the §14 claim/full-check guard); no flakes.
- Full gate: not run by the reviewer (merge train §9.1; not a solo exception). `pnpm check` exits 0 stays for the train.
- Baseline-only: n/a (no full gate by the reviewer).
- Flakes: none.
- Verdict: approved (train)
train: ready

### 2026-12-16T20:12Z · wf95-train-2 · review → done
- Train wf95-train-2 (§9.1) carried T-P6-63 then T-P6-62. First full gate on main b3ae67868 (stack 636d7bfaa): red only on a load flake, `packages/drt/test/tsrunner.test.ts` "a nested timer (20 ms then 20 ms) that exits is the same" (`faults()` length 0, load ~40-50 at the time); re-run alone passed 1/1 and the whole file 131/131 (load 24.12 / 27.35, §11 rule 10). Main then moved (T-P6-45 merged, front/src/lower + regenerated goldens): stack rebuilt on main 595853e27 and gated again (§9.1 step 6).
- Rebase onto main 595853e27 (after T-P6-45, the other holder of hub `packages/front/src/lower/expr.ts`) applied cleanly: no conflict, no hub resolution needed (§8.1 rule 4 n/a); the gated stack top includes both.
- full gate: train wf95-train-2, `pnpm check` exit 0 on stack top a99cb1c78 over main 595853e27 ("run-check: all steps passed"; ratchet 17048 tests, 0 unexpected, 3 known failures still failing = the baseline evaluate-decision.differential KNOWN-FAILUREs; baseline-only). R4: no carried task lists a regenerated artifact; steps 72/74/75/88 green in the gate.
- Status: done.
