---
id: T-P6-146
title: "`mentionsEffect` does not look inside a set's element or a map's key, unlike `mentionsUnknown`, `mentionsRegExp` and `mentionsDate`"
phase: P6
lane: translate
status: done
owner: wf147-impl-T-P6-146
claimed_at: 2026-12-24T19:33Z
size: S
priority: normal
depends_on: [T-P6-143]
human_gate: null
touches:
  - "packages/translate/src/types.ts"
  - "packages/translate/test/no-codec-agreement.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-378
---

# T-P6-146 — a set of Effect values and the codec question

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf146-impl-T-P6-143`, who met it in a probe for T-P6-143 (a text-only task).

## Goal
`noCodecReason` gives one answer for its four carriers at every position of a type, a set's element and a map's key included.

## Why
Measured on `main` at 886cd091f with the `verdicts` helper of `no-codec-agreement.test.ts`, on hand-built TSIR (`throw x` under the opaque carrier): `unknown`, `RegExp` and `Date` are refused with their own reason alone and inside an array, a tuple, an option, a map value, a set and a map key. An `Effect`, an Effect `Option` and an Effect `Result` are refused at the first five and **emitted** as a set's element and as a map's key.

The emitted text is well typed (a set is the untyped `TsLean.JsSet`), so nothing reports it. The front end refuses such a map key (`TSL-E113`, `isMapKey`) but maps a set's element without a check, so the set is the reachable half as far as the types go; no TypeScript program was tried. The row of `TSL-E509` therefore names only an array, a tuple, an option and a map value (T-P6-143).

## Read first
- `mentionsEffect` in `packages/translate/src/types.ts`; `noCodecReason` and `mentionsDate` in `packages/translate/src/codec.ts`; every caller of `mentionsEffect`

## Instructions
1. Try a TypeScript program with a `Set<Option<number>>` parameter and a thrown one first, and record what the front end and the translator do.
2. Add the `set` element and the `map` key to `mentionsEffect`; compare its `fn` case with `mentionsDate`, which also reads `throws`.
3. Add the two positions to the rows of `no-codec-agreement.test.ts` for every carrier.
4. Name the set in the `TSL-E509` row, with the CCR-EL entry of PROTOCOL §8.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/no-codec-agreement.test.ts` → exit 0, with a set and a map key for each carrier; each new case removed is killed
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A set of records or of other objects.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:44Z · wf147-impl-T-P6-146 · in-progress → review
- Did: `mentionsEffect` (`packages/translate/src/types.ts`) reads the element of a set, the key of a map and the `throws` of a function type, the positions `mentionsDate` reads. `no-codec-agreement.test.ts`: one row per carrier and position (array, tuple, option, set, map key, map value, function parameter, result and thrown type, library argument), and the seven value positions also inside a record field. Spec 008 revision 1.110 (the `TSL-E509` row) and `spec/README.md` 1.384, CCR-EL-378.
- Instruction 1, TypeScript programs tried first (throwaway fixtures, extracted by `extractTypeValid`, then `translate`):
  - a parameter `ReadonlySet<Option<number>>` or `Set<Option<number>>`, with or without `throw x`, also of `Result` and `Effect`: the front end refuses it `TSL-E304` (R-Identity). A map with such a key: `TSL-E113`. So the program the task names does not reach the translator;
  - **reachable**: `interface Box { readonly s: ReadonlySet<Option.Option<number>> }` and `function raise(x: readonly Box[]): number { throw x }`. The front end extracts it. Before: `raise` emitted, oracle not refused. After: `raise` is `TSL-E509` (`type Box has no codec: the field s holds an Effect value ...`), and it has no oracle;
  - reading or testing that field (`x.s.has(o)`, `x.s.size`) is `TSL-E304`, so no wrong translation was found there.
- The `fn` case: `throws` was the one position `mentionsDate` read and `mentionsEffect` did not. A function type has no codec form, so only the reason changes, never the verdict.
- Acceptance:
  - `npx vitest run packages/translate/test/no-codec-agreement.test.ts` → exit 0, 75 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` → exit 0 each
  - `npx vitest run packages/translate` → not run: the reviewer's pre-merge gate (§9.2 rules 1 and 3), box unticked
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-146`, `gen-loop-examples.mjs --check`, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` and `--step 71-census-freshness` → exit 0 each.
- Affected test files, one at a time → exit 0: `oracle` 7, `effect-oracle` 12, `effect-oracle-port-data` 5, `effect-data-channel` 5, `throw-values` 5 (all `packages/translate/test`), `tests/t-p5-08-adapter-boundary.test.ts` 5.
- Base: 41ff927fe
- Baseline-only: not judged, no full check (§9.2)
- Probes: implementer mutations, all in `mentionsEffect`, killed by `no-codec-agreement.test.ts`:
  - `set` case removed → `<Effect carrier>: inside a set's element`, `a record field ...` (6 failed)
  - `type.key` removed → `inside a map's key`, `a record field ...` (6 failed)
  - `type.value` removed → `inside a map's value`, `a record field ...` (6 failed)
  - `throws` operand removed → `inside a function's thrown type` (3 failed)
  - `type.throws !== null` guard removed → survived at first; killed after a row was added (`a type that holds none of them ...`, 1 failed)
- Regenerated artifacts: unchanged
- Flakes: none by load. The first run of the affected files, seven in one vitest command, exited 1: 3 files failed at `lake build tsl-oracle` (undefined symbols at the link). `.lake/build/ir/TsLean/String.c.o.export` of this worktree was 736 bytes instead of 178720. Probable cause, not proven: the files run Lake at the same time in one `.lake`. The object was deleted, the build then exited 0, and every file passed alone.
- Evidence: commit of this branch
- Deviations: 1. the claim commit 371731b21 left `check-plan --check-trackers` at exit 1 and the trackers unwritten: `main` already had the V10 error of T-P6-141's claim (T-TRK-52), and the claim script did not stop on it. 028ca95aa (wf147-impl-T-P6-141) fixed the edge and both trackers seconds later. 2. the `throws` operand goes beyond the set and the map key; instruction 2 asked for the comparison.
- Open: none
- Next: the reviewer runs `npx vitest run packages/translate`. Other tasks of the wave also bump the revisions of `spec/README.md` and spec 008, so renumber on rebase.

### 2026-12-24T20:14Z · wf147-rev-T-P6-146 · review → done
- Verdict: approved, merged under §9.2 (D-29). No finding, no change by the reviewer.
- Diff: 5 paths, all inside `touches` on `main`; no tracker edit. `mentionsEffect` now reads the positions of `mentionsDate`, `mentionsRegExp` and `mentionsUnknown`.
- Deviations: 1 (claim commit beside a V10 error of another task) accepted, `check-plan` exits 0. 2 (the `throws` operand) accepted: instruction 2 asks for the comparison, and the form refuses every function type anyway.
- Acceptance, re-run: `npx vitest run packages/translate/test/no-codec-agreement.test.ts` → exit 0, 75 passed; `gen-corpus-lean.mjs --check` → exit 0; `check-registries`, `check-links`, `check-ccr` → exit 0 each; `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 237 files, 3714 passed (record 02b893d2b139b9df).
- Mutations: 14 in `mentionsEffect`, 14 killed by `no-codec-agreement.test.ts`: `set` case removed; `set` always true; map key dropped; map value dropped; key `&&` value; `throws` dropped; its null guard dropped; its guard inverted; `fn` parameters dropped; `fn` result dropped; library arguments dropped; tuple false; tuple `every`; option false.
- Probe (throwaway TypeScript project, removed), on the branch and with `main`'s `types.ts`: `throw x` with `x: readonly Box[]`, `Box { readonly s: ReadonlySet<Option.Option<number>> }`, was emitted through `enc_Record_Box` and is now `TSL-E509`; a function that only reads `x.length` stays emitted and loses its oracle; a record with `ReadonlySet<number>` and `ReadonlyMap<string, number>` keeps its codec; a direct set parameter is `TSL-E304` and a map key `TSL-E113` on both sides.
- Pre-merge gate: the suite above ran on the tree rebased onto 8d81c7006. `main` then moved (T-TRK-54, T-P6-130), so after the second rebase, onto a312a5915: the 8 files the wave prompt names, the two changed test files (`facade`, `translate-form-guard`) and the `effect*`, `oracle*`, `throw-values` and `no-codec-agreement` files → exit 0, 21 files, 512 passed; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`, `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, the three spec checks → exit 0 each. Check-steps 53, 71-census-freshness, 74 and `drt-mutation.mjs --check-fresh` → exit 0 (first rebase).
- R4: no regenerated artifact is listed, and none changed.
- `pnpm check`: deferred to the sentinel (§9.2). Baseline-only: not judged. Flakes: none.
