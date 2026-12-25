---
id: T-P6-195
title: "The get-then-push update of a local map keyed by a union of string literals or a string enum is refused TSL-E313"
phase: P6
lane: front
status: done
owner: wf169-impl-T-P6-195
claimed_at: 2026-12-25T08:23Z
size: S
priority: normal
depends_on: [T-P6-186]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/test/union-keyed-maps.test.ts"
  - "packages/translate/test/fixtures/union-keyed-maps/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-393
---

# T-P6-195 — get-then-push over an enum key

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf165-impl-T-P6-186`.

## Goal
The function below is extracted and gives Node's map, as it is with `string` for `AB`.

## Why
T-P6-186 maps the map; `mapGetOf` still asks `isPrimitiveType` of the key, which a reference to an enum declaration is not:

```ts
type AB = "a" | "b"
export function grouped(xs: readonly AB[]): Map<AB, AB[]> {
  const m = new Map<AB, AB[]>()
  for (const x of xs) {
    const held = m.get(x)
    if (held === undefined) m.set(x, [x])
    else held.push(x)                       // TSL-E313
  }
  return m
}
```

## Read first
- `mapGetOf` and `desugarMapWriteBacks` in `packages/front/src/lower/receiver-mutation.ts` (it has no declaration table today), their caller in `packages/front/src/lower/module.ts`; EL-COMP-007 §4a

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/union-keyed-maps.test.ts` → exit 0: `grouped` moves from the refusals to a row run in Node and `#guard`ed
- [x] the `--check` of the goldens, corpus and loop generators → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Any other condition of the rewrite.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T08:30Z · wf169-impl-T-P6-195 · in-progress → review
- Did: `receiver-mutation.ts`: `mapGetOf` takes the program's declarations and accepts a key that is an enum declaration (`isPrimitiveKey`: a union of string literals or a string enum, whose values are strings) beside a primitive; `module.ts` passes `declarations(ctx.types)`. Fixture rows `grouped`, `entriesGrouped`, `groupedColors` (`unshift`), `groupedWide` (an enum key into a `Map<string, …>`), and a fourth wrong row in the control. The former refusal `grouped` (over pairs) is now the row `entriesGrouped`; `regrouped` (the key is assigned) stays `TSL-E313`. EL-COMP-007 revision 1.43 §4a, CCR-EL-393.
- Acceptance:
  - `npx vitest run packages/translate/test/union-keyed-maps.test.ts` exit 0, 10 passed
  - `gen-tsir-goldens.mjs --check` exit 0 (53 identical); `gen-corpus-lean.mjs --check` exit 0 (158 identical); `gen-loop-examples.mjs --check` exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-195`, `check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs`: exit 0 each
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`: exit 0 each
  - `npx vitest run --maxWorkers=4` over the `receiver-mutation`, `map-get-ownership`, `ownership-integration`, `t-trk-49-map-read`, `external-and-callback-mutation` (front) and `local-builder-rebinding`, `lambda-builders`, `fresh-shapes` (translate) tests: exit 0, 323 passed
  - run again after the last rebase, which brought in T-P6-197 (`packages/translate/src`): those 9 test files together (333 passed), `typecheck:packages` and the three generators' `--check`, exit 0 each. The spec checks, the hygiene check, the check-steps and the mutations were run before that rebase only
- Tree: 61280261b8b98ef3bd912fb719dfc00084819915 (before this entry); base dd523b230317e8d275bafea1752497d8d5f9fef3
- Baseline-only: not measured, no full check under §9.2
- Probes: 5 mutations, 5 killed, each alone:
  - the enum branch removed → `every row agrees with Node` and 3 more of `union-keyed-maps`
  - its test inverted (`!== "enum"`) → the same 4
  - an empty declaration table at the call in `module.ts` → the same 4
  - `isPrimitiveType` removed → 3 of `local-builder-rebinding` (`union-keyed-maps` alone does not kill it)
  - `!assigned.has(get.key)` removed → `regrouped is refused TSL-E313`
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none
- Deviations: none
- Open: T-P6-201 filed: `m.size` beside a write-back refuses the map, although EL-COMP-007 §4a lists it as admitted. It is so on `main` with a `string` key too.
- Next: accepting any reference as a key (not only an enum) was not tried as a mutant: a map key is only a string, a number, a boolean, a literal or an enum (`isEsMapKey`), and a branded string and `string | number` were probed and are refused earlier (`TSL-E108`, `TSL-E113`).

### 2026-12-25T09:00Z · wf169-rev-T-P6-195 · review → done (approved, merged under §9.2)
- Diff: inside `touches` (`--touches-diff` exit 0), trackers untouched, no other condition of the rewrite changed. `isPrimitiveKey` admits what `isEsMapKey` adds, an enum declaration, whose values are strings.
- Acceptance, re-run: `npx vitest run packages/translate/test/union-keyed-maps.test.ts` exit 0, 10 passed; the goldens, corpus and loop generators `--check` exit 0 each; `pnpm check` deferred to the sentinel (§9.2).
- Mutations, over `union-keyed-maps` and `local-builder-rebinding`, 7 run, 5 killed: an empty table in the first pass alone (4 fail); in the plan pass alone (4); `&&` for `||` (7); `!assigned.has(get.key)` dropped (2, `regrouped` among them); `unshift` not recognised (7). 2 survivors, equivalent on every reachable input: any declaration as a key, and no test of the key at all, because `isEsMapKey` refuses the map of any other key before this pass.
- Probes (throwaway, removed): an enum and a union imported from another file, their aliases, a `keyof` key, a key narrowed to one literal, the test written `!== undefined` with a two-element push: extracted, 15 `#guard`s agree with Node. The entry kept in another local, a shared array `set` into the map, and `h.length` read beside the push: `TSL-E313`.
- Pre-merge gate:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` exit 0, 10215 passed (record 0a20025909764a3f), on base dd523b230; T-P6-199, merged meanwhile, changes only `packages/translate`, so it was not repeated
  - after the rebase onto e1ce4a9be: the same for `packages/translate` exit 0, 4056 passed (record 9a5440c7b9ebd831); generators `--check` (R4: nothing to regenerate); spec checks; the static steps of §9.2 rule 3 with 53, 74 and 79; the source guards; exit 0 each
  - before the rebase: steps 71 (both), 72, 73 and 88, and the 8 extra test files of the wave prompt (312 passed), exit 0 each
- Baseline-only: not measured, no full check under §9.2
- Hub: no active task on `main` lists `lower/module.ts` or EL-COMP-007 beside this one
- Flakes: none · Regenerated artifacts: unchanged · Findings: none
