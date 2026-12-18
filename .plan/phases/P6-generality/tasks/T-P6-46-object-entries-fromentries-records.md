---
id: T-P6-46
title: "`Object.entries(m)` and `Object.fromEntries(xs)` over a string-keyed plain object (`Record<string, V>`, a TSIR `map`) run with the ECMA-262 own-key order, and the empty literal of `Object.fromEntries([])` (checker type `never[]`, TSL-E116) is typed from the call"
phase: P6
lane: front
status: done
owner: wf112-impl-T-P6-46
claimed_at: 2026-12-18T10:48Z
size: L
priority: normal
depends_on: [T-P2-143, T-P2-158]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/translate/src/facade.ts"
  - "lean/TsLean/Map.lean"
  - "packages/tsir/test/object-entries-records.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/front/test/object-entries-records.test.ts"
  - "packages/front/test/fixtures/object-entries-records/**"
  - "packages/translate/test/object-entries-records.test.ts"
  - "packages/translate/test/fixtures/object-entries-records/**"
  - "packages/translate/test/opaque-entries.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-009]
evidence: []
ccr: CCR-EL-342
---

# T-P6-46 — `Object.entries` / `Object.fromEntries` over records

> **Found by:** T-P2-28's implementer (wf73-impl-T-P2-28, 2026-12-13), PROTOCOL §6 step 5. T-P2-28's Goal assumed "the
> `Object.entries` / `Object.fromEntries` rows" would exist after T-P2-25; T-P2-25 mapped `Record<string, V>` to a TSIR `map`
> but added no such row, and `packages/tsir/src/builtins/es/object.ts` has none (only `Object.hasOwn/keys/values:unknown`, T-P0-45).

## Goal

`Object.entries(m)` with `m: Record<string, V>` (a TSIR `map` sourced from a plain object) yields the `[key, value]` pairs of
`m`'s own enumerable string-keyed properties in ECMA-262 order (§20.1.2.5 EnumerableOwnProperties over
§10.1.11.1 OrdinaryOwnPropertyKeys: array-index keys ascending first, then the other string keys in creation order), and
`Object.fromEntries(xs)` (§20.1.2.7) builds the plain object (a later duplicate key overwrites the value and keeps the first
key's position), each as a translator form with a claim level and DRT rows against Node; and an empty array literal argument
whose checker type is `never[]` (`Object.fromEntries([])`) is typed from the call's contextual result instead of being refused
`TSL-E116` ("`never` is unresolvable in v0").

## Why

- `apps/field-path-project.ts#projectRec` and `#project` (T-P2-28) build their result with `Object.entries(value).map(…)` and
  `Object.fromEntries(entries)` / `Object.fromEntries([])`. Probe on main 01b83a29c (the fixture with the destructuring
  parameter rewritten as `kv[0]`/`kv[1]`): both declarations are refused `TSL-E116` at the two `Object.fromEntries([])` literals
  (offsets 5845 and 6836 of the probe), "`never` is unresolvable in v0".
- T-P2-143 records that the front end refuses `Object.keys/values/entries` on a `Record`-sourced map (TSL-E305) and that DRT
  decodes a `map` to a JS `Map`; a plain-object model of these calls needs T-P2-143's plain-object distinction first.

## Read first

- `.plan/reports/P2-proof-port/T-P2-25.md`, `.plan/phases/P2-translator/tasks/T-P2-143-record-map-reads.md`.
- `packages/tsir/src/builtins/es/object.ts`, `packages/tsir/src/builtins/catalogue.ts` (`FRESH_RESULTS` already lists
  `Object.entries`/`fromEntries` as fresh results), `packages/front/src/types.ts` (the `TSL-E116` `never` site).
- ECMA-262 §20.1.2.5, §20.1.2.7, §10.1.11.1, §7.3.35 (CreateDataPropertyOrThrow: `__proto__` from `fromEntries` is an own key).

## Instructions

1. Decide whether the `JsMap` carrier of a plain-object `map` keeps the ECMA own-key order (array-index keys first) or whether
   `entries` re-orders on read; prove the order lemma in `lean/TsLean` and test it on `{ b: 1, "2": 2, a: 3, "1": 4 }`.
2. Add the `Object.entries:record` and `Object.fromEntries:record` forms (catalogue rows, translator facade, Lean definitions),
   with throws facts (`fromEntries` over an iterable of pairs can throw only on a non-object entry, which a well-typed argument is not).
3. Type the `never[]` empty literal of an argument from the call's instantiated parameter or contextual result (or refuse it with a
   precise code if no context fixes the element type); `Object.fromEntries([])` under a `Record<string, V>` context must extract.
4. DRT rows against Node for both forms, including duplicate keys and array-index keys; regenerate goldens → corpus → digest, the pin
   and both censuses.

## Acceptance criteria

- [x] `(m: Record<string, number>) => Object.entries(m).length`, `(xs: ReadonlyArray<readonly [string, number]>) => Object.fromEntries(xs)` and `(): Record<string, number> => Object.fromEntries([])` extract and agree with Node, including the array-index key order and a duplicate key — `npx vitest run packages/front/test/object-entries-records.test.ts packages/translate/test/object-entries-records.test.ts` → exit 0
- [x] `lake build TsLean TsLeanCorpus TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLean` exit 0
- [x] generators re-run (TSIR goldens → Lean corpus → digest, D-11 R3 claims diff listed); check-steps 72, 74, 77, 80, 71-census-freshness, 88 exit 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A `JsMap` that keeps insertion order alone is wrong for array-index keys: `Object.entries({ b: 1, "1": 2 })` is `[["1", 2], ["b", 1]]`.
- `Map#entries` is a different form (an iterator, insertion order); do not route a real `Map` through these rows.
- Values typed `unknown` (`Record<string, unknown>`) are passed through, which T-P0-46 decides; test with a mappable `V`.

## Out of scope

- `Object.keys`/`values` over records beyond what the same order lemma gives for free (file a follow-up if they need more).
- Destructuring parameters (T-P6-45). The `unknown` passthrough (T-P0-46).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 · wf73-impl-T-P2-28 · created
- Filed by T-P2-28 (PROTOCOL §6 step 5) from the extraction probe of `apps/field-path-project.ts` recorded in T-P2-28's handoff.

### 2026-12-18T11:25Z · wf112-impl-T-P6-46 · in-progress → review
- Did: (claimed fresh on main 25ab59021: the prompt said a reviewer had asked for changes, but the task was `todo` with no branch or worktree; its findings list held only the scope, claim and D-19/D-14 rules, all applied.) Claim narrowed the touches (D-19 V11): `packages/translate/src/**` → `facade.ts`, `lean/TsLean/**` → `Map.lean`, `packages/front/src/types.ts` dropped (no `types/*.ts` module edited), `.reports/tsl/drt/pr.json` dropped (T-P5-17 took it at 99fd4c4ad, D-14; the pin stays fresh, below); + `packages/front/src/ownership/exact.ts`, `packages/tsir/test/object-entries-records.test.ts`, the catalogue golden, spec 007/015/016; later plan commit d2dd28a2b + `packages/translate/test/opaque-entries.test.ts`. CCR-EL-342.
  - Instruction 1 (decision): the carrier KEEPS [[OwnPropertyKeys]] order (the `tsl-value/0` codec already checks it on every plain object, T-P2-158); `fromEntries` establishes it and `ownEntries` reads it as it is. Lean `TsLean/Map.lean`: `arrayIndex?` (canonical numeric string of an integer ≤ 2³² − 2), `ownKeyOrder` (index entries `mergeSort`ed ascending, then the others in creation order), `ownKeyOrder_idem` (the order lemma: the order is a normal form; core `pairwise_mergeSort`/`mergeSort_of_pairwise`, no axioms beyond propext/choice/Quot.sound), `ownEntries`, `fromEntries` (= `ofEntries` over `JsKey.str` keys, so a later duplicate overwrites the value at the first key's position, then `ownKeyOrder`), `fromEntries_ordered`, `fromEntries_nil`. Tested on `{ b: 1, "2": 2, a: 3, "1": 4 }` (→ `1, 2, b, a`, as Node).
  - Instruction 2: forms `Object.entries:record` / `Object.fromEntries:record` (`packages/tsir/src/builtins/forms.ts`, new functions and table rows only), catalogue rows (`es/object.ts`: `entries` keeps its non-throwing read facts; `fromEntries` keeps the conservative row facts for its opaque calls, its form has no `throws`), facade rows `TsLean.JsMap.ownEntries` / `TsLean.JsMap.fromEntries` (pure). A number key, a non-array iterable, another value type and an ES `Map` keep the opaque external. Front: `lower/expr.ts` (local additions only) lowers both forms through a synthesized flow site (the lib parameters hold no declared record; the value type is the object's own); `ownership/exact.ts`: an `Object.entries:record` libCall is no R-Exact finding (the carrier holds every own key; a record never flows into a plain map, TSL-E512); `Object.keys`/`values` of a plain object stay TSL-E305.
  - Instruction 3: `fromEntriesLiteralType` (`lower/expr.ts`) types the EMPTY literal argument of the library's own `Object.fromEntries` (by resolved origin, parentheses skipped) as the list of the call result's `[string, V]` pairs; no context (`T` = `never`) stays TSL-E116 at the call; a user function's `[]` argument and a non-empty literal keep their own typing.
  - Instruction 4: Node-vs-Lean rows (`#guard`, real Lean compiler) in `packages/translate/test/object-entries-records.test.ts` for both forms, round trips, duplicate keys, array-index keys (`"01"`, `"4294967294"`, `"4294967295"`, `"-1"`, `""`), `__proto__`/prototype names, plus 4 control rows that must be rejected. Generators re-run; censuses unchanged.
- Acceptance:
  - [x] `npx vitest run packages/front/test/object-entries-records.test.ts packages/translate/test/object-entries-records.test.ts` → exit 0 (front 9 passed, translate 2 passed; the translate file evaluates 25 Node-derived rows in Lean (24 calls and the order-lemma row)). `packages/tsir/test/object-entries-records.test.ts` → 7 passed.
  - [x] `lake build TsLean TsLeanCorpus TsLeanProofs` → exit 0; `node scripts/check-lean-axioms.mjs TsLean|TsLeanCorpus|TsLeanProofs` → exit 0 each (clean).
  - [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (53) → only `manifest.json`: `v:apps/field-path-project.ts#project` TSL-E116 → TSL-E101 (its `Object.fromEntries([])` under `Record<string, unknown>` is now typed; the next refusal is the `unknown` passthrough, T-P0-46); module goldens unchanged. `gen-corpus-lean.mjs` (158) → only `Apps/FieldPathProject.sourcemap.json` (the same code). `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 937 PROVEN, TSL-C3 271/335 (80.90 %); digest claims part `jq -S '{verdict, steps, summary, register, theorems}'` byte-identical to main (sha256 c4dfc000…); the digest changes only in the report sha. `node scripts/tsl-census.mjs` and `--corpus generality` → no change. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` exit 0 for each of 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 83-builtin-ids, 84-translate-imports, 85-extract-callers, 88-census-generality-fresh, 89-generality-proofs, 80-drt-pr (142 functions, 27604 cases, divergences 0, flaky 0, harness 0: the committed pin is fresh).
  - [x] `node spec/scripts/check-registries.mjs` 5 OK, `check-links` 288 OK, `check-ccr` 335/335.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, toolchain or `schema.ts`; the `vitest.config.ts` hunk is a `SPAWNING_TESTS` membership-only addition, `npx vitest run tests/vitest-projects.test.ts <the two new files>` → passed).
- Pre-review gate: `npx vitest run packages/tsir` → exit 0, 2090 passed. `npx vitest run packages/front` → 8945 passed, 1 failed (`memo-in-tests.test.ts`: the new test extracted in a `beforeAll`), fixed (memoInTests), then `npx vitest run packages/front/test/object-entries-records.test.ts packages/front/test/memo-in-tests.test.ts` → 20 passed. `npx vitest run packages/translate` → 3308 passed, 2 failed (`opaque-entries.test.ts`, the T-BLT-21 guard pinning `Object#entries` opaque), fixed after the d2dd28a2b amendment (`Object#entries` joins its record-only map: over a record no form is selected), then the file alone → 32 passed. `npx vitest run packages/cli` (the digest) → exit 0, 927 passed (incl. verify and the DRT pin freshness test). The 3 known `evaluate-decision.differential` tests are not in these packages.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-46` → exit 0 (all paths inside touches on main); tracker diff against main → empty.
- Mutations (hand-applied, `mutation → killing test`): M1 `plainObjectOf` ignores the `plain` marker → tsir test; M2 entries result value check off → tsir; M3 entries result key check off → tsir; M4 pair-length check off → tsir; M5 fromEntries key check off → tsir; M6 fromEntries value check off → tsir; M7/M8 static-call checks off → tsir; M9 R-Exact exemption removed → front (3 failed); M10 literal typing removed → front; M11 its origin check off → front (`userEmpty`); M12 its parenthesis walk off → front; M14 its empty-only guard off → front (`mixedKeys` would extract with a number key; test added for it); M15 synthesized flow site removed → front (TSL-E305 at the argument); M16 `ownKeyOrder` without the sort → `ownKeyOrder_idem` fails to build, and with the proof `sorry`ed the translate test fails; M17 `fromEntries` without the reorder → `fromEntries_ordered` fails, and `sorry`ed the translate test fails; M18 leading-zero check off, M19 index bound 2³² − 1, M20 digit check off, M21 empty-string check off, M22 descending index order → translate test each. 21 killed. M13 (the result's `plain` check in `fromEntriesLiteralType`) survives as equivalent: the checker types a `fromEntries` call `{ [k: string]: T }` (a plain map) or, under its second overload, `any` (refused before), so an unmarked map never reaches it.
- Hubs: `hub packages/front/src/lower/expr.ts shared 1/2`, `hub packages/tsir/src/builtins/forms.ts shared 1/2`, `hub packages/translate/src/facade.ts shared 1/2`: clean (no other active task lists them on main 2026-12-18; local additions only, no exported or dispatching symbol renamed, moved or re-signed).
- Tree: 98f536c3a912b280c902fae055da982ac7e590e1 (aad847faa, before this entry); base main d2dd28a2b. Load at the end: 9.37 12.39 14.19.
- Baseline-only: n/a (no full run, §7).
- Deviations: 1. `.reports/tsl/drt/pr.json` dropped from touches (T-P5-17 holds it, D-14); not needed: step 80 passes on the committed pin. 2. `.reports/tsl/verify/report.json` (rewritten by the digest generator, report sha only) is held by T-P5-17 (e0d4e8984) and is not in this task's touches: restored, not committed (§6.3(c), finish without it); no gate reads it (the verify test regenerates the report and compares it with the committed digest). 3. Instruction 4's DRT rows are Node-vs-Lean `#guard` rows in the translator test: no corpus function calls these forms yet (field-path-project#project still needs T-P0-46), and adding a corpus fixture would need `fixtures/apps/**` and the pin, which T-P5-17 holds.
- Open: none for this task. T-P2-28 can use the forms once T-P6-45 (destructuring parameters) and T-P0-46 (the `unknown` passthrough) land.
- Next: reviewer: rebase onto main, R4 (goldens → corpus → digest), §9 step 5 (train).

### 2026-12-18T13:05Z · wf112-rev-T-P6-46 · review (approved (train))
- Reviewed head 32b90bd8c on main d2dd28a2b (main did not move: no rebase needed; tree = the reviewed tree). Independent of the implementer's log.
- §9.1 step 1: diff read against Deliverables / Out of scope / Pitfalls. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P6-46` → exit 0 (20 paths, all inside touches on main). Hubs `lower/expr.ts`, `forms.ts`, `facade.ts`: local additions only (new functions, set, table rows, one `?:` arm, one `??` operand); no other active task lists them on main → `hub <each>: clean`.
- Soundness probe (the carrier-order decision, Instruction 1): `ownEntries` reads the carrier as is, so every producer of a plain `map` must give [[OwnPropertyKeys]] order. Probed through the real front end + translator: an object literal typed `Record<string, number>` (`{ b: 1, "1": 2 }`) → TSL-E512 at translation (no record → map conversion); `{ ...m, "1": 2 }` → TSL-E305; `o["1"] = 2` → TSL-E214; so the only producers are the codec (`value.ts` checks `ownKeyOrder`, same array-index rule as Lean's `arrayIndex?`: canonical, ≤ 2³² − 2) and `fromEntries` (`fromEntries_ordered`). Aliasing probes (`Object.entries(m)[0][1].x = 5`, `fromEntries([["a", p]])` then `p.x = 5`, array `push` variants) → refused TSL-E314/E313. `Readonly<Record>`, `Partial<Record>` and `Record<string, number | undefined>` extract to `ownEntries` over `JsMap (Option JsNum)` (the codec keeps an own `undefined`-valued key). `Object.fromEntries(new Map…)` keeps the opaque external.
- Deviations judged: 1 (fresh claim) accepted. 2 (DRT pin dropped) accepted: step 80-drt-pr re-run green on the committed pin. 3 (`.reports/tsl/verify/report.json` not committed) accepted: held by T-P5-17, no gate reads it (verify.test.ts regenerates the report); the committed file only lags in its report sha until T-P5-17 / a later regeneration. 4 (Node-vs-Lean `#guard` rows instead of corpus DRT rows) accepted: no corpus function reaches these forms yet; the rows run the real compiler with Node-computed expectations and 4 rejected controls. 5 (`types.ts` dropped) accepted.
- Acceptance re-run:
  - `npx vitest run packages/front/test/object-entries-records.test.ts packages/translate/test/object-entries-records.test.ts packages/tsir/test/object-entries-records.test.ts` → exit 0, 18 passed (translate rows ran Lean, not skipped).
  - `lake build TsLean TsLeanCorpus TsLeanProofs` → exit 0; `node scripts/check-lean-axioms.mjs TsLean|TsLeanCorpus|TsLeanProofs` → exit 0 each (clean).
  - `gen-tsir-goldens.mjs` (53) and `gen-corpus-lean.mjs` (158) → no diff; `pnpm ts-lean verify --gate --report … --digest …` → verdict pass, TSL-C3 271/335 (80.90 %), digest unchanged vs branch; claims part `jq -S '{verdict, steps, summary, register, theorems}'` main = branch (sha256 c4dfc000…).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` exit 0 each: 70-front-hygiene, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 80-lake-oracle, 80-drt-pr (142 functions, 27604 cases, divergences 0, flaky 0, harness 0), 88-census-generality-fresh.
  - spec: `check-registries` 5 OK, `check-links` 288 OK, `check-ccr` 335/335.
  - [ ] `pnpm check` exits 0: the merge train's full gate (§9.1).
- Reviewer mutations (independent, hand-applied, restored after each): R1 `Object.entries:record` value `sameType` check dropped → killed (tsir test); R2 `fromEntries` string-key check off → killed (tsir + front `numberKeys`); R3 `fromEntries` static-call check dropped → killed (tsir); R5 pair arity check dropped → killed (tsir); R10 synthesized flow site removed → killed (front + translate); R11 R-Exact exemption moved to the other form → killed (front + translate); R12 Lean `arrayIndex?` bound 2³² − 1 → killed (translate Lean rows); R13 Lean leading-zero check removed → killed (translate rows and a control). Survivors, each equivalent on reachable input: R4 `stringCarried` on a plain map's key in `plainObjectOf` (schema.ts already rejects a non-string key on a `plain` map); R6 `view.arguments[0] !== at` (with one argument, the literal under the call is that argument: an array literal callee does not type-check); R7 `ref.member !== "fromEntries"` (no other library call of one `[]` argument has a plain-object result); R8 the result's `plain` check (the implementer's M13: the checker types the call `{ [k: string]: T }`); R9 swapping the `??` operands (the lib's `Iterable<readonly [PropertyKey, T]>` context maps to no list type, so `literalListContext` is `undefined` there). New tests' controls: the 4 control rows are rejected by Lean (R13 also flips one), so the probe is not vacuous.
- Pre-merge gate (main = base, the reviewed tree): `npx vitest run packages/tsir` → 2090 passed; `packages/translate` → 3310 passed; `packages/front` → 8947 passed; `packages/cli` → 927 passed (all exit 0); `npx vitest run tests/vitest-projects.test.ts` → 7 passed. Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0.
- Baseline-only: n/a (no full run here: the train runs it). Load during the review: 5.7–13.7 (1-min ≤ 8 at the gate starts).
- Findings (non-blocking): none requiring change.
- Verdict: approved (train)
train: ready

### 2026-12-18T13:35Z · wf112-train-1 · review → done
- Merge train wf112-train-1 (§9.1), carrying T-P5-17 then T-P6-46; not the reviewer of either task. Boarded on main d2dd28a2b with head 088cf4bbc (handoff ends `train: ready`). Stack position 2: rebased onto T-P5-17 (dbfd1232a).
- Rebase stop at 3fa0a0cb1 on §8 append-only and regenerated files only, resolved by the train (§9.1 step 2) inside the rebased commit 39355e61b: `spec/README.md` keeps both Change History entries in stack order, this task's CCR-EL-342 entry renumbered 1.345 → 1.346 and the Revision bumped to 1.346 (`check-registries` 5 OK, `check-links` 288 OK, `check-ccr` 336/336, all exit 0); `packages/cli/test/golden/corpus.report.digest.json` took T-P5-17's side and was then regenerated.
- R4 on the stack top: `gen-tsir-goldens.mjs` (53) and `gen-corpus-lean.mjs` (158) → no change; `pnpm ts-lean verify --gate --report … --digest …` → verdict pass, 937 PROVEN, TSL-C3 271/335 (80.90 %); digest claims part identical to T-P5-17's (sha256 6eec29ce…), only the report sha changes. Committed as 8cb0f0f33 (af289bdce in the gated stack) `T-P6-46: train wf112-train-1 regenerates packages/cli/test/golden/corpus.report.digest.json after rebase onto T-P5-17`. `.reports/tsl/verify/report.json` (T-P5-17's touch, not this task's) is not committed, as the reviewer accepted (deviation 3): it lags only in its bytes; no gate reads it.
- full gate: train wf112-train-1, `pnpm check` exit 0 on the stack top af289bdce (run-check: all steps passed; vitest 17411 passed, 3 failed = the 3 known `evaluate-decision.differential` tests; baseline-only: yes). Load during the run: 1-min peak about 46, 9.2 at the end.
- After T-P5-17's status commit (task file only) this branch was rebased onto it again without conflict; the tree differs from the gated tree only in T-P5-17's task file.
- `pnpm check` exits 0 ticked from that run. Main did not move during the gate.
