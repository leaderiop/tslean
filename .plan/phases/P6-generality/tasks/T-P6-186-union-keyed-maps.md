---
id: T-P6-186
title: "A map keyed by a union of string literals or a string enum is refused TSL-E113"
phase: P6
lane: front
status: review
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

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
