---
id: T-P6-294
title: "`push`, `pop` and `sort` on a sealed or frozen local array complete in the model, and Node throws"
phase: P6
lane: front
status: done
owner: wf191-impl-T-P6-294
claimed_at: 2026-12-26T10:45Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/value-sources.test.ts"
  - "packages/front/test/fixtures/sealed-builders/**"
  - "fixtures/README.md"
  - "packages/front/test/sealed-builders.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-409
---

# T-P6-294 — sealed array is no builder

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
A builder is storage the program can still extend and write.

## Why
```ts
export function sealPush(): number { const o = Object.seal([1]); o.push(2); return o.length }   // Node: TypeError, not extensible
```

`value-sources.ts#isFreshStorage` follows the operand that `Object.freeze`, `Object.seal` and `Object.preventExtensions` return, so the local counts as an owned builder and the write is emitted as a concatenation. Lean then proves that the function completes. Field writes on records were protected against this (`isPlainRecordAllocation`, T-P0-48 review F1); array, `Map` and `Set` builders were not (`admittedLocalBuilders`). The three members have no cast in the source for `seal` and `preventExtensions`, so no assumption covers it.

## Read first
- `packages/front/src/value-sources.ts#isFreshStorage`, `packages/front/src/lower/receiver-mutation.ts#admittedLocalBuilders` and `#isPlainRecordAllocation`

## Instructions
1. Red first: `push`, `pop`, `sort`, `splice` after `seal`, `freeze` and `preventExtensions`; through a const, a user function that returns the sealed value, a conditional, and a cast; in a loop that may not run.
2. Use the rule records already have, for every builder kind. Freezing a `Map` or a `Set` does not stop `set` or `add` in JavaScript: keep those accepted and pin them against Node.
3. A builder that is sealed after its last write stays accepted.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/sealed-builders.test.ts packages/front/test/receiver-mutation.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A model of the frozen state.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T11:14Z · wf191-impl-T-P6-294 · in-progress → review
- Did: `value-sources.ts#isWritableStorage` (fresh storage no call restricted) beside `isFreshStorage`. `lower/receiver-mutation.ts` asks for it wherever it asked for freshness before a write: a builder's initialiser, a temporary operand, an array `set` into a map entry; the message says the storage was restricted. `ownership/local.ts#writableResults` (greatest fixpoint, a subset of `freshResults`) is the program-wide fact `extract.ts` re-judges builders by, so a user function that returns a sealed value is covered. `Map`, `Set` and `Date` stay accepted (internal slots). EL-COMP-007 §1 *Writable storage*, §4a; CCR-EL-409. No new diagnostic code.
- Acceptance:
  - `npx vitest run packages/front/test/sealed-builders.test.ts packages/front/test/receiver-mutation.test.ts` → exit 0. Red before: with `receiver-mutation.ts` and `extract.ts` of main, 35 of the 56 tests the file then had fail (first commit). Every fixture export also runs in Node (31 throw `TypeError`, 3 complete and are refused, 16 complete and extract).
  - `pnpm check` exits 0: deferred to the sentinel (§9.2), not run, unticked
- Affected files (last code commit): 35 files, 3322 tests, exit 0 (every `*guard*` test; front ownership, builtins, call-flows, value-sources; translate builders, fresh-shapes, call-result-provenance; cli pipeline, scale-bound). `verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0, digest unchanged.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-294`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, the three spec scripts → exit 0. Check-steps 71 (both), 73, 82, 83, 85 → ok on the last code; 72, 74, 79, 86 → ok on the commit before the last (which changed only how the restricting members are named).
- Tree: 37cdcd2c35f393e8c67c3d54211576dbaf236689 before this entry; base e89d1f697
- Baseline-only: no failing test seen in the final runs; no whole suite was run (§9.2)
- Probes (`mutation → killing test`, all in sealed-builders unless named): initialiser reads freshness → sealPush; temporary reads freshness → freezeSortTemporary; restricting call asks for writable → restrictedTwice; map entry reads freshness → inMapEntry; restricted locals never recorded, temporaries ignored, message off → the message test; restricted always → receiver-mutation T-OUT-09; indirect message off → receiver-mutation indirect rows; re-judged by `freshResults` → fromSealed; restriction test removed → sealPush; every operand-returning call restricts, receiver writers restrict → receiver-mutation fresh temporaries; `Object.assign` restricts → assignedThenPushed; assign judged by owner only → sealPush; slot rule off / map, set, date dropped → sealedMap, preventedSet, sealedDate; slot rule for any type → sealPush; for any static, plain map as a slot → isWritableStorage rows; target, returned-operand, realm tests dropped → the catalogue row; `some` for `every` → receiver-mutation shared conditional; set not passed down → fromOpenOrLiteral; allocation test dropped, empty sources accepted → receiver-mutation; one round of the fixpoint → fromSealedByCallee; some value for every value, assignments unread → fromSealedLater; initialisers unread → fromSealedLocal; fresh filter dropped → the subset test. Two early survivors: a guard the message no longer has (branches reordered, row added) and "set not passed down" (row added). None left.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations:
  1. Touches amended on main before the edits: `value-sources.ts`, `ownership/local.ts`, `extract.ts`, the fixture. `value-sources.test.ts` and `fixtures/README.md` were added too and are not changed.
  2. `tests/builtin-facts-guard.test.ts` refused a list of the three members in the front end. A fact on the catalogue row would be the natural home, but T-P6-293 holds `catalogue.ts`. The rule reads existing facts instead (statics that return the operand they write, not refused by the realm, less `Object.assign` by name); a test over every catalogue row pins that this is exactly freeze, seal, preventExtensions. For the reviewer to judge.
  3. Three shapes that complete in Node are now refused, as the Goal asks for storage that can be extended and written whatever the write: `Object.seal([2, 1]).sort()`, `pop` after `preventExtensions`, `Object.assign(Object.seal({ n: 1 }), { n: 2 })`. Stated in the spec, pinned.
  4. Instruction 3 says a builder sealed after its last write *stays* accepted. Only the copy (`Object.seal([...o])`) was; `return Object.seal(o)` was refused before this task and still is: filed as T-P6-299.
  5. `Object.freeze(new Map())` is `TSL-E100` (`any` from a declaration file), before and after; the rows for `Map` and `Set` use `seal` and `preventExtensions`, and `freeze` is pinned on synthetic TSIR.
- Open: T-P6-299.
- Next: the reviewer runs the package suites of `packages/front` (§9.2 rule 3).

### 2026-12-26T11:39Z · wf191-rev-T-P6-294 · review → done (approved, §9.2)
- Diff: inside the touches on main (`--touches-diff` exit 0), no tracker edit, matches the Goal, the Instructions and *Out of scope*.
- Acceptance re-run: `npx vitest run packages/front/test/sealed-builders.test.ts packages/front/test/receiver-mutation.test.ts` → exit 0 (115 tests). `pnpm check` not run: deferred to the sentinel (§9.2).
- Probes: 50 exported functions of my own (and their helpers), extracted by `main` and by the branch and run in Node (index, `length` and field writes of restricted storage, in-place restriction, dictionaries, `satisfies`, `!`, `??`, `?.`, destructuring, lambdas, generics, `switch`, aliases, map entries, `fill`, `reverse`, classes). No function that throws in Node is extracted on the branch; on `main` 8 were (`satisfies`, `!`, a sealed `slice()`, a sealed `map()`, a callee's `switch`, `fill`, `reverse`, `?.`). Field, index and `length` writes were already refused (`TSL-E314`). No function that completes in Node changed its outcome.
- Mutations: 16 of my own on `value-sources.ts`, `receiver-mutation.ts` and `ownership/local.ts`; 13 killed, 3 survived, each a missing row for storage that must stay accepted. Added by the reviewer: `fromOpenAtTheEnd` kills "the fixpoint starts from the empty set"; `fromOpenBesideSealed` kills "any local's initialiser counts" and "any local's assignment counts". 16 of 16 killed now.
- Also added by the reviewer: the provenance row of the fixture in `fixtures/README.md` (§8).
- Deviations judged: 2 accepted, since the members come from catalogue facts, a new static restricts until someone says otherwise, and the test over every row pins the three; 3 accepted, since the Goal asks for storage that can be extended and written, and the spec says so; 4 and 5 confirmed as behaviour of main before the task, 4 is T-P6-299.
- Pre-merge gate, rebased onto 9e8b112ac: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 245 files, 10840 tests (record ac91f74fc00f6a16); the static steps of §9.2 rule 3 → exit 3 (its pass), all ok; check-steps 71 (both), 72, 73 → ok; the source guards → exit 0 (267); the fixed list of the wave prompt → exit 0 (312); cli `scale-bound`, `pipeline` → exit 0 (70); the digest test → exit 0; typecheck, front hygiene, check-plan, the three spec scripts, `gen-tsir-goldens --check`, `gen-corpus-lean --check` → exit 0.
- R4: no regenerated artifact changes.
- Main moved during the suite (T-P6-227: translator, Lean library, no file of `packages/front`). Rebased onto 30f1e4541; conflict in the Change History of `spec/README.md`, both rows kept, this one is revision 1.410. Run again there, all exit 0: the cheap gates and generators above, the static steps, the guards with `vitest-projects` and the two task files (391 tests), the translator tests of T-P6-227 (`constant-kernel-budget`, `model-run*`, `mutation-model-run*`, `array-to-sorted`, `constant-from-plain-object`: 901 tests), the digest test.
- Baseline-only: no failing test seen
