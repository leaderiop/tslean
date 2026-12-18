---
id: T-P6-46
title: "`Object.entries(m)` and `Object.fromEntries(xs)` over a string-keyed plain object (`Record<string, V>`, a TSIR `map`) run with the ECMA-262 own-key order, and the empty literal of `Object.fromEntries([])` (checker type `never[]`, TSL-E116) is typed from the call"
phase: P6
lane: front
status: review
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
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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
