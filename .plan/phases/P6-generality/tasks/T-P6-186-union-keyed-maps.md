---
id: T-P6-186
title: "A map keyed by a union of string literals or a string enum is refused TSL-E113"
phase: P6
lane: front
status: done
owner: wf165-impl-T-P6-186
claimed_at: 2026-12-25T06:00Z
size: S
priority: normal
depends_on: [T-P6-181]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/translate/test/union-keyed-maps.test.ts"
  - "packages/translate/test/fixtures/union-keyed-maps/**"
  - "packages/translate/test/collection-constructors-annotated.test.ts"
  - "packages/translate/test/fixtures/collection-constructors-annotated/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-390
---

# T-P6-186 — maps keyed by a union of string literals

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf161-impl-T-P6-181`.

## Goal
`Map<"a" | "b", V>`, `ReadonlyMap<"a" | "b", V>` and a map keyed by a string enum are mapped, as a set of such elements is.

## Why
T-P6-181 gives `m.get(k)` and `new Map(entries)` a form over every key type carried by a string, but the type mapper refuses the map before a form is selected. Extracted at 8a74326fa plus T-P6-181:

```ts
type AB = "a" | "b"
export function getC(m: ReadonlyMap<Color, number>, k: Color): number { return m.get(k) ?? 0 }                          // TSL-E113, Color a string enum
export function local(k: AB): number { const m = new Map<AB, number>(); m.set(k, 5); return m.get("a") ?? 0 }          // TSL-E113
export function entAB(xs: readonly (readonly [AB, number])[]): number { return new Map<AB, number>(xs).size }          // TSL-E205
export function hasAB(s: ReadonlySet<AB>, k: AB): boolean { return s.has(k) }                                           // modelled
```

The row of `TSL-E113` in spec 008 already tells the user to key by "a string-literal union".

## Read first
- the `Map` branch of `mapObject`, `isMapKey` and the `Set` branch in `packages/front/src/types/structural.ts`; `conversionKind` and `mapGetRejection` in `packages/tsir/src/builtins/forms.ts`; `setKey` in `packages/translate/src/facade.ts`; spec 015 §2

## Instructions
1. Admit a key type that maps to an enum declaration (a union of string literals or a string enum). Name every other user of `isMapKey` in the handoff and say whether it changes; a `Record<"a" | "b", V>` is a record, not a map.
2. Check the readers of a map's key type: iteration, `set`, `delete`, the get-then-push rewrite, the `tsl-value/0` codec and the oracle.
3. Run the generators of §7; a corpus or census change is listed in the handoff.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/union-keyed-maps.test.ts` → exit 0, each row run in Node and `#guard`ed on the emitted Lean
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Key types no `JsKey` constructor holds.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T06:28Z · wf165-impl-T-P6-186 · in-progress → review
- Did: `packages/front/src/types/naming.ts`: `isEsMapKey` (a map key of its own, or a reference to an `enum` declaration), read by the alias spelling of `Map`/`ReadonlyMap`; `packages/front/src/types/structural.ts`: the `Map` branch of `mapObject` reads it. No translator, codec or form change was needed. The other users of `isMapKey` do not change: the `Record` branch of `mapObject`, the `Record` alias spelling (`type R = Record<"a" | "b", V>` stays `TSL-E113`: it is a record, not a map; a checker-typed one is a record already) and the index signature (its key is `string` wherever it maps).
- Readers of the key type (instruction 2): `get`, the constructors (`conversionKind`) and `set`/`delete`/iteration (`setKey`, which gives `JsKey.str` to a reference) are rows run in Node and `#guard`ed; the codec and the oracle key form is `KeyKind.strIn [members]` (asserted). `m.has` is an opaque external and `[...m]` is `TSL-E512`, both as over `string` keys. The get-then-push rewrite takes a key of a primitive type only: `TSL-E313`, a row here, filed as T-P6-195.
- `collection-constructors-annotated`: its refusal block pinned the lifted limit; `refusals.ts` became `keyed.ts` and its three functions are now extracted rows.
- Acceptance:
  - `npx vitest run packages/translate/test/union-keyed-maps.test.ts` → exit 0, 10 passed
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical; `gen-loop-examples.mjs --check` → exit 0
  - 16 test files (the task's two, `collection-constructors`, `literal-keyed-{lookups,collections}`, `map-get-interpreted`, `tuples`, `variant-in-map`, front `types`, `set-of-nils`, `receiver-mutation`, those using `lower-panic-sweep`, `tests/vitest-projects`) with `--maxWorkers=4` → exit 0, 585 passed
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-186`, spec `check-registries`/`check-links`/`check-ccr` → exit 0 each
  - check-steps `71-census-freshness`, `71-tsir-determinism`, `88-census-generality-fresh` → exit 0 each; the ten static steps of §9.2 rule 3 → exit 3 (its pass)
  - `pnpm check` → deferred to the sentinel (§9.2)
  - These ran before the last rebase, which brought in T-P6-188 only (`translate/src/unknown-match.ts` and its test); the task tests were run again on the rebased tree.
- Tree: 7a737c5c8b23801519eec44aef337bc4cae3fab0 before this entry; base 5c89d7143902e924e3f29fb9aced628055a624c8
- Baseline-only: not run (§9.2)
- Probes: 6 mutations, 6 killed, all by `union-keyed-maps.test.ts` unless named: `isEsMapKey` without the enum → the Node rows; every reference admitted → `mixedKey`, and `types.test.ts` "refuses a non-primitive map key"; only an enum admitted → the Node rows; alias spelling back to `isMapKey` → the fixture's `t:` outcomes (survived first; the assertion was added); the alias of a `Record` admits an enum → `Fields`; `mapObject` back to `isMapKey` → the Node rows.
- Regenerated artifacts: unchanged; no census change
- Hubs: none held
- Flakes: none
- Evidence: this branch
- Deviations: (1) touches amended on `main`: `naming.ts` (`isMapKey` and the alias spelling live there), the annotated-constructor fixtures, spec 015 and 016 (each stated the lifted limit). §6 step 3 order was missed for `naming.ts`: the first amend script stopped on a false match (`open-function-types/**` of T-P6-177), the uncommitted edit was made all the same, and the amend landed minutes later, before any commit; no active task held the file. (2) the `SPAWNING_TESTS` entry of the new test.
- Open: T-P6-194 (critical-path, older than this task): the TSIR of a TypeScript string enum holds its member names, not its values, so the codec rejects every real value of `enum Color { Red = "red" }`, now as a map's key too, as already alone and in a set. Emitted Lean is not affected. T-P6-195: get-then-push over an enum key.
- Next: the reviewer runs the pre-merge gate of §9.2 (suites of `packages/front` and `packages/translate`).

### 2026-12-25T06:57Z · wf165-rev-T-P6-186 · review → done
- Verdict: approved (§9.2). No code change and no row added by the review.
- Diff: inside `touches` on `main`; tracker diff empty. The `Record` branches and the index signature keep `isMapKey`, as the instructions ask. Deviation 1 (the uncommitted edit of `naming.ts` before its amend landed) is a slip of §6 step 3 without effect: the amend 853bf7828 is on `main` and no active task held the file. Deviation 2 is the exempt `SPAWNING_TESTS` hunk.
- Acceptance: the task test and `collection-constructors-annotated` → exit 0, 15 passed; `gen-tsir-goldens --check` → exit 0, 53; `gen-corpus-lean --check` → exit 0, 158; `gen-loop-examples --check` → exit 0.
- Mutations: 13 by hand, against the two files above and `packages/front/test/types.test.ts`. 11 on the changed lines, 11 killed: `isEsMapKey` without the enum, with any reference, with any known declaration, without the own keys; the alias spelling with `isMapKey` for `ReadonlyMap` only, for `Map` only, with an enum for `Record`, without a check; `mapObject` with `isMapKey`, with it for `Map` only, without a check. 2 on unchanged lines survive (an enum key at the `Record` branch of `mapObject` and at the index signature): no source reaches them with an enum key, a checker-typed `Record<"a" | "b", V>` is a record already.
- Probes (throwaway, not kept), extracted and most `#guard`ed: a key through an alias of an alias, imported, imported as a namespace member, `keyof P`, `Exclude`, a template literal, the tag of a union, a type parameter instantiated at a union and at an enum, nested maps, a `switch` over `e[0]`, a count update, alias spellings before their key is declared. `Color.Red` as an expression stays `TSL-E213`, so no emitted key is a member's name.
- Pre-merge gate, on the tree rebased onto 8e9821f15: `heavy.mjs --kind suite` `packages/front` → exit 0, 10179 passed (record d05950f0473e9a1f); `packages/translate` → exit 0, 4034 passed (record ee9cdfa2bb58a41b); check-steps `71-census-freshness` (a first run was ended by the reviewer's own 560 s limit; run again without one), `71-tsir-determinism`, `88-census-generality-fresh` → exit 0; the ten static steps → exit 3 (its pass); source guards → exit 0, 259 passed; the ten named files of the wave with the two of the task → exit 0, 327 passed; cheap gates and the spec checks → exit 0.
- `main` moved (T-P6-191 and plan commits; `packages/translate/src/{expr,model-run}.ts`): rebased onto d58bf6b18, one append-only conflict in `fixtures/README.md`, both rows kept. Run again: cheap gates, spec checks, static steps, the three generators, the guards with `vitest-projects` (266 passed), the task's tests with those of T-P6-191 and of the map forms (11 files, 138 passed) → green.
- R4: no regenerated artifact listed, none changed.
- `pnpm check`: deferred to the sentinel (§9.2). Baseline-only: not run.
- Open: T-P6-194 and T-P6-195, both on `main`, T-P6-EXIT waits on them.
