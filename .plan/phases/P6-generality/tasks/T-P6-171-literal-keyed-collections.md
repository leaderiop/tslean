---
id: T-P6-171
title: "The elements of a `Set<1>` or `Set<true>` and the keys of a `Map<1, V>` are read as strings, so they are silently missing"
phase: P6
lane: translate
status: done
owner: wf158-impl-T-P6-171
claimed_at: 2026-12-25T03:09Z
size: S
priority: critical-path
depends_on: [T-P6-168]
human_gate: null
touches:
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/literal-keyed-collections.test.ts"
  - "packages/translate/test/mutation-emit-facade.test.ts"
  - "packages/translate/test/fixtures/literal-keyed-collections/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-171 — sets and maps keyed by one number or boolean literal

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf157-impl-T-P6-168`.

## Goal
A set of one number or boolean literal, and a map keyed by one, read their elements with the `JsKey` constructor that holds them.

## Why
`setKey` (`packages/translate/src/facade.ts`) answers `JsKey.num` for `num`, `JsKey.bool` for `bool` and `JsKey.str` for every other type, so also for the literal types `1` and `true`. Lean accepts these; each `#eval`ed to `0` on a collection of one element (main at 9983c69cc), where Node answers `1`:

```ts
export function lit1(s: ReadonlySet<1>): number { const xs = [...s]; return xs.length }
export function litT(s: ReadonlySet<true>): number { const xs = [...s]; return xs.length }
export function mlit(m: ReadonlyMap<1, number>): number { let n = 0; for (const x of m) n++; return n }
```

T-P6-168 refuses the element types no constructor holds; a literal's is held, so it is to be modelled, not refused. `Set<1 | 2>` maps to a set of `number` and is right.

## Read first
- `setKey` and its callers in `packages/translate/src/{facade,builders,expr}.ts`; `isMapKey` in `packages/front/src/types/naming.ts`; `keyFormOf` in `packages/tsir/src/value.ts`

## Instructions
1. Record the failures red against Node.
2. Answer the constructor of the literal's kind in `setKey`. Check `has`, `add` and the constructors on such a set too: `s.has(1)` over a `Set<1>` is an opaque external today.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/literal-keyed-collections.test.ts` → exit 0, each row run in Node and `#guard`ed on the emitted Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Element types no `JsKey` constructor holds (T-P6-168).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T03:14Z · wf158-impl-T-P6-171 · in-progress → review
- Did: `setKey` (`packages/translate/src/facade.ts`) answers the `JsKey` constructor of a literal's kind. It is the one function behind every read (`setValues`, `mapEntries`), the constructors and the updates of a local builder, so all follow. 24 fixture functions, 34 rows, each run in Node and `#guard`ed.
- Red first (instruction 1): with the old rule (mutant 5 below) `spreadNum`, `spreadTrue` and `mapNum` evaluate to another value than Node (`did not evaluate to true`; Lean does not evaluate the other reads, whose compiled code it shares with the updates it rejects), and `new Set<1>(xs)`, `s.add(1)`, `s.delete(1)` and `m.set(2, v)` emitted `JsKey.str` over a number, which Lean rejects (`Application type mismatch`).
- `has` and `get` (instruction 2): over a literal key they stay an opaque external, and `new Map<1, V>(entries)` stays `TSL-E205`. The catalogue (`packages/tsir`) decides that, not `setKey`; no value is wrong. Filed as T-P6-181.
- Acceptance:
  - `npx vitest run packages/translate/test/literal-keyed-collections.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates → exit 0 each: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-171`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`; the ten static steps of §9.2 rule 3 → exit 3, the partial pass.
- Affected test files, one run with `--maxWorkers=4` → exit 0, 114 passed: `set-has`, `collection-constructors`, `collection-constructors-annotated`, `local-builder-rebinding`, `map-get-interpreted`, `facade`, `record-map-reads`, `tuples`, `narrow-translator-refusals` (translate) and `tests/vitest-projects.test.ts`. Package suite: not run, the reviewer's (§9.2).
- Tree: 818eb4a8d5c9b4b5af6a70cbd7686535f98dee55 (before this entry); base commit f95f42edb
- Baseline-only: not judged, no full check (§9.2)
- Probes: implementer mutations, 5 of 5 killed by the row test: number literal removed; boolean literal removed; the two swapped; a string literal read as a number; the literal ignored (the old rule).
- hub packages/translate/src/facade.ts: clean (no co-holder at the claim)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commits of this branch
- Deviations: 1. the assignment spoke of a review to answer and an existing branch; there was neither, so this is a new claim, as its notes say. 2. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8). 3. an enum with number members is `TSL-E114` and a `bigint` literal element is `TSL-E100`, so neither reaches `setKey`.
- Open: T-P6-181.
- Next: the reviewer runs `packages/translate`.

### 2026-12-25T03:55Z · wf158-rev-T-P6-171 · review → done
- Verdict: approved; merged first, checked after (§9.2). Full check: deferred to the sentinel (§9.2). Baseline-only: not judged.
- Diff against the task: inside `touches`; no tracker edit; deviations 1 to 3 accepted. `setKey` is behind every read, constructor and update of `facade.ts`, `builders.ts` and `expr.ts`.
- Finding, closed by the reviewer: `packages/translate/test/mutation-emit-facade.test.ts` pinned the defect (`setKey` of the literal `1` was `JsKey.str`), so the first run of the package suite failed (1 of 3953). The implementer did not run that file. The path was added to `touches` on `main`, the row corrected, and rows added for `0`, `true`, `false` and `"a"`.
- Acceptance: `npx vitest run packages/translate/test/literal-keyed-collections.test.ts` → exit 0, 3 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
- Mutations of `setKey`, reviewer's own. Against the task's test, 7 of 7 killed: no number literal; no boolean literal; positive literals only; `true` only; any literal a number; the `bool` kind dropped; the `num` kind dropped. Against the corrected row, 6 of 6 killed: no number literal; no boolean literal; `0` excluded; `false` excluded; any literal a number; any other literal a boolean. A dropped fixture row is reported by the test. `mapKey` always answering a string key survives the task's test: it serves only `has`-like lookups the catalogue does not select for a literal key (T-P6-181), and it is not changed here.
- Probes (24 functions, emitted Lean read): a set widened to `ReadonlySet<number>` or `<boolean>`, a record field, copies of a set and of a map, `new Set(xs)` over `1[]`, `delete` on a map, `1.5` and a template literal type name the right constructor. Sets of mixed literals and of a type parameter are refused; `Array.from` is an opaque external.
- Pre-merge gate: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3972 passed, 261 files (record 103e2e9b444488cc). Exit 0 each: the cheap gates, check-steps 53, 74, 77, 79 and 88, the eight files the wave names (312 passed), the guard tests of §9.2 rule 3 (243 passed). The ten static steps → exit 3, the partial pass.
- After the suite `main` moved by T-TRK-58. Re-run on the rebased tree: the guards and the test files of builders, constructors, sets, maps, the facade and the member facts → exit 0, 910 passed; goldens, corpus and loop examples `--check`, the cheap gates → exit 0; the static steps → exit 3.
- Rebase: `fixtures/README.md` (append-only) conflicted twice; both rows kept.
- hub packages/translate/src/facade.ts: clean (no co-holder)
- Regenerated artifacts (R4): none listed, all unchanged.
- Flakes: none
